import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { verifyToken, type Claims } from "./auth.ts";
import { db } from "./db.ts";

interface Peer {
  id: string;
  ws: WebSocket;
  user: Claims;
  sessionId: number;
}

interface Room {
  surgeon?: Peer;
  peers: Map<string, Peer>;
  viewerCount: number;
}

const rooms = new Map<number, Room>();

function getRoom(sessionId: number): Room {
  let room = rooms.get(sessionId);
  if (!room) {
    room = { peers: new Map(), viewerCount: 0 };
    rooms.set(sessionId, room);
  }
  return room;
}

function send(ws: WebSocket, msg: unknown) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function everyone(room: Room): Peer[] {
  return room.surgeon ? [room.surgeon, ...room.peers.values()] : [...room.peers.values()];
}

function broadcast(room: Room, msg: unknown) {
  for (const p of everyone(room)) send(p.ws, msg);
}

function chatHistory(sessionId: number) {
  return db
    .prepare("SELECT id, author, role, text, sent_at AS sentAt FROM chat_messages WHERE session_id = ? ORDER BY id")
    .all(sessionId);
}

function handleJoin(ws: WebSocket, msg: { sessionId: number; token: string }): Peer | undefined {
  let user: Claims;
  try {
    user = verifyToken(msg.token);
  } catch {
    send(ws, { type: "error", error: "Invalid token" });
    ws.close();
    return;
  }
  const sessionId = Number(msg.sessionId);
  if (user.role === "viewer" && user.sessionId !== sessionId) {
    send(ws, { type: "error", error: "This invite is for another session" });
    ws.close();
    return;
  }

  const room = getRoom(sessionId);
  const peer: Peer = { id: randomUUID(), ws, user, sessionId };

  if (user.role === "surgeon") {
    room.surgeon = peer;
    send(ws, {
      type: "joined",
      peerId: peer.id,
      viewerCount: room.viewerCount,
      peers: [...room.peers.values()].map((p) => ({ peerId: p.id, name: p.user.name, role: p.user.role })),
      history: chatHistory(sessionId),
    });
    for (const p of room.peers.values()) send(p.ws, { type: "surgeon-joined" });
  } else {
    room.peers.set(peer.id, peer);
    if (user.role === "viewer") room.viewerCount++;
    send(ws, {
      type: "joined",
      peerId: peer.id,
      live: Boolean(room.surgeon),
      viewerCount: room.viewerCount,
      history: chatHistory(sessionId),
    });
    if (room.surgeon) send(room.surgeon.ws, { type: "peer-joined", peerId: peer.id, name: user.name, role: user.role });
    broadcast(room, { type: "viewers", count: room.viewerCount });
  }
  return peer;
}

function handleLeave(peer: Peer) {
  const room = getRoom(peer.sessionId);
  if (peer.user.role === "surgeon") {
    if (room.surgeon?.id === peer.id) {
      room.surgeon = undefined;
      broadcast(room, { type: "surgeon-left" });
    }
    return;
  }
  room.peers.delete(peer.id);
  if (peer.user.role === "viewer") room.viewerCount--;
  if (room.surgeon) send(room.surgeon.ws, { type: "peer-left", peerId: peer.id });
  broadcast(room, { type: "viewers", count: room.viewerCount });
}

export function attachSignaling(server: Server) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws) => {
    let peer: Peer | undefined;

    ws.on("message", (raw) => {
      let msg: any;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === "join") {
        peer = handleJoin(ws, msg);
        return;
      }
      if (!peer) return;
      const room = getRoom(peer.sessionId);

      switch (msg.type) {
        case "signal": {
          const target = room.surgeon?.id === msg.to ? room.surgeon : room.peers.get(msg.to);
          if (target) send(target.ws, { type: "signal", from: peer.id, data: msg.data });
          break;
        }
        case "chat": {
          const text = String(msg.text ?? "").trim().slice(0, 500);
          if (!text) break;
          const result = db
            .prepare("INSERT INTO chat_messages (session_id, author, role, text) VALUES (?, ?, ?, ?)")
            .run(peer.sessionId, peer.user.name, peer.user.role, text);
          broadcast(room, {
            type: "chat",
            message: {
              id: Number(result.lastInsertRowid),
              author: peer.user.name,
              role: peer.user.role,
              text,
              sentAt: new Date().toISOString(),
            },
          });
          break;
        }
        case "end":
          if (peer.user.role === "surgeon") broadcast(room, { type: "ended" });
          break;
        case "leave":
          handleLeave(peer);
          break;
      }
    });

    ws.on("close", () => {
      if (peer) handleLeave(peer);
    });
  });
}
