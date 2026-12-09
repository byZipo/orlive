import { $, api, auth } from "./api.ts";
import { setupChat } from "./chat.ts";
import { SignalingClient } from "./signaling.ts";

const params = new URLSearchParams(location.search);
const inviteToken = params.get("invite");
const video = $("#remote") as HTMLVideoElement;
const overlay = $("#overlay");
const viewerCount = $("#viewer-count");

async function getAccess(): Promise<{ token: string; sessionId: number }> {
  if (inviteToken) {
    const stored = sessionStorage.getItem(`orlive.invite.${inviteToken}`);
    if (stored) return JSON.parse(stored);
    const form = $("#join") as HTMLFormElement;
    form.hidden = false;
    const name = await new Promise<string>((resolve) =>
      form.addEventListener("submit", (ev) => {
        ev.preventDefault();
        resolve(String(new FormData(form).get("name") ?? ""));
      }),
    );
    form.hidden = true;
    const res = await api.redeemInvite(inviteToken, name);
    const access = { token: res.token, sessionId: res.sessionId };
    sessionStorage.setItem(`orlive.invite.${inviteToken}`, JSON.stringify(access));
    return access;
  }
  const sessionId = Number(params.get("session"));
  if (!auth.token || !sessionId) {
    location.href = "/index.html";
    throw new Error("Not authenticated");
  }
  return { token: auth.token, sessionId };
}

async function main() {
  let access;
  try {
    access = await getAccess();
  } catch (err) {
    overlay.textContent = (err as Error).message;
    return;
  }
  const session = await api.session(access.sessionId, access.token);
  $("#title").textContent = session.title;
  $("#surgeon").textContent = session.surgeonName;
  $("#room").hidden = false;

  const iceServers = await api.iceServers();
  const client = new SignalingClient(access.sessionId, access.token);
  let pc: RTCPeerConnection | undefined;
  let remoteSet: Promise<void> = Promise.resolve();

  client.on("joined", (msg) => {
    viewerCount.textContent = String(msg.viewerCount);
    overlay.textContent = msg.live ? "Connecting to the OR..." : "Waiting for the surgeon to go live";
  });
  client.on("viewers", (msg) => (viewerCount.textContent = String(msg.count)));
  client.on("signal", async (msg) => {
    if (msg.data.sdp?.type === "offer") {
      pc?.close();
      pc = new RTCPeerConnection({ iceServers });
      pc.ontrack = (ev) => {
        video.srcObject = ev.streams[0];
        overlay.hidden = true;
      };
      pc.onicecandidate = (ev) => {
        if (ev.candidate) client.send({ type: "signal", to: msg.from, data: { candidate: ev.candidate } });
      };
      const current = pc;
      remoteSet = current.setRemoteDescription(msg.data.sdp);
      await remoteSet;
      const answer = await current.createAnswer();
      await current.setLocalDescription(answer);
      client.send({ type: "signal", to: msg.from, data: { sdp: current.localDescription } });
    } else if (msg.data.candidate && pc) {
      // Candidates can arrive while the offer is still being applied.
      await remoteSet;
      await pc.addIceCandidate(msg.data.candidate);
    }
  });
  client.on("surgeon-left", () => {
    overlay.hidden = false;
    overlay.textContent = "The surgeon's connection dropped, waiting...";
  });
  client.on("ended", () => {
    pc?.close();
    client.close();
    video.srcObject = null;
    overlay.hidden = false;
    overlay.textContent = "The session has ended. Thank you for watching.";
  });
  client.on("disconnected", () => ($("#conn").textContent = "reconnecting..."));
  client.on("open", () => ($("#conn").textContent = "connected"));

  setupChat(client, $("#chat"));
  client.connect();

  $("#leave").addEventListener("click", () => {
    client.send({ type: "leave" });
    client.close();
    pc?.close();
    video.srcObject = null;
    overlay.hidden = false;
    overlay.textContent = "You left the session.";
  });
}

main();
