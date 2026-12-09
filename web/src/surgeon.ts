import { $, api, auth, el, type Session } from "./api.ts";
import { setupChat } from "./chat.ts";
import { startFakeCamera, startRealCamera, type Camera } from "./fakeCamera.ts";
import { SignalingClient } from "./signaling.ts";

const user = auth.user;
if (!auth.token || user?.role !== "surgeon") location.href = "/index.html";

$("#who").textContent = user?.name ?? "";
$("#logout").addEventListener("click", () => {
  auth.clear();
  location.href = "/index.html";
});

const sessionList = $("#sessions");
const studio = $("#studio");
const preview = $("#preview") as HTMLVideoElement;
const status = $("#status");
const viewerCount = $("#viewer-count");
const inviteBox = $("#invite");
const goLive = $("#go-live") as HTMLButtonElement;
const endBtn = $("#end") as HTMLButtonElement;
const useRealCamera = $("#real-camera") as HTMLInputElement;

let current: Session | undefined;
let camera: Camera | undefined;
let client: SignalingClient | undefined;
let recorder: MediaRecorder | undefined;
const chunks: Blob[] = [];
const peers = new Map<string, RTCPeerConnection>();
let iceServers: RTCIceServer[] = [];

async function loadSessions() {
  const sessions = (await api.sessions()).filter((s) => s.surgeonName === user?.name);
  sessionList.replaceChildren(
    ...sessions.map((s) => {
      const item = el(
        "li",
        { class: `session status-${s.status}` },
        el("strong", {}, s.title),
        el("span", { class: "meta" }, `${s.patientName} - ${s.status}`),
      );
      if (s.status !== "ended") {
        const open = el("button", {}, "Open");
        open.addEventListener("click", () => openStudio(s));
        item.append(open);
      } else if (s.recordingUrl) {
        item.append(el("a", { href: `/replay.html?session=${s.id}` }, "Replay"));
      }
      return item;
    }),
  );
}

$("#new-session").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target as HTMLFormElement;
  const data = new FormData(form);
  try {
    await api.createSession(String(data.get("title")), String(data.get("patientName")));
    form.reset();
    await loadSessions();
  } catch (err) {
    alert((err as Error).message);
  }
});

function openStudio(s: Session) {
  current = s;
  studio.hidden = false;
  $("#studio-title").textContent = `${s.title} (${s.patientName})`;
  status.textContent = "Ready";
  goLive.disabled = false;
  endBtn.disabled = true;
  inviteBox.textContent = "";
}

async function connectPeer(peerId: string) {
  if (!camera || !client) return;
  peers.get(peerId)?.close();
  const pc = new RTCPeerConnection({ iceServers });
  peers.set(peerId, pc);
  for (const track of camera.stream.getTracks()) pc.addTrack(track, camera.stream);
  pc.onicecandidate = (ev) => {
    if (ev.candidate) client!.send({ type: "signal", to: peerId, data: { candidate: ev.candidate } });
  };
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  client.send({ type: "signal", to: peerId, data: { sdp: pc.localDescription } });
}

goLive.addEventListener("click", async () => {
  if (!current) return;
  goLive.disabled = true;
  try {
    iceServers = await api.iceServers();
    camera = useRealCamera.checked ? await startRealCamera() : startFakeCamera(current.patientName ?? "");
    preview.srcObject = camera.stream;

    await api.start(current.id);

    chunks.length = 0;
    recorder = new MediaRecorder(camera.stream, { mimeType: "video/webm" });
    recorder.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
    recorder.start(1000);

    client = new SignalingClient(current.id, auth.token!);
    client.on("joined", (msg) => {
      viewerCount.textContent = String(msg.viewerCount);
      for (const p of msg.peers) connectPeer(p.peerId);
    });
    client.on("peer-joined", (msg) => connectPeer(msg.peerId));
    client.on("peer-left", (msg) => {
      peers.get(msg.peerId)?.close();
      peers.delete(msg.peerId);
    });
    const answered = new Map<string, Promise<void>>();
    client.on("signal", async (msg) => {
      const pc = peers.get(msg.from);
      if (!pc) return;
      if (msg.data.sdp) {
        const p = pc.setRemoteDescription(msg.data.sdp);
        answered.set(msg.from, p);
        await p;
      }
      if (msg.data.candidate) {
        await answered.get(msg.from);
        await pc.addIceCandidate(msg.data.candidate);
      }
    });
    client.on("viewers", (msg) => (viewerCount.textContent = String(msg.count)));
    client.on("open", () => (status.textContent = "LIVE"));
    client.on("disconnected", () => (status.textContent = "Reconnecting..."));
    setupChat(client, $("#chat"));
    client.connect();

    status.textContent = "LIVE";
    status.classList.add("live");
    endBtn.disabled = false;
    await loadSessions();
  } catch (err) {
    goLive.disabled = false;
    alert(`Could not go live: ${(err as Error).message}`);
  }
});

$("#create-invite").addEventListener("click", async () => {
  if (!current) return;
  const invite = await api.createInvite(current.id);
  const url = `${location.origin}${invite.url}`;
  inviteBox.replaceChildren(el("code", {}, url), " ", el("span", { class: "meta" }, `valid until ${new Date(invite.expiresAt).toLocaleString()}`));
  navigator.clipboard?.writeText(url).catch(() => {});
});

endBtn.addEventListener("click", async () => {
  if (!current || !recorder) return;
  endBtn.disabled = true;
  status.textContent = "Ending...";
  client?.send({ type: "end" });

  const stopped = new Promise((resolve) => (recorder!.onstop = resolve));
  recorder.stop();
  await stopped;

  for (const pc of peers.values()) pc.close();
  peers.clear();
  client?.close();
  camera?.stop();
  preview.srcObject = null;

  await api.end(current.id);
  status.textContent = "Uploading recording...";
  await api.uploadRecording(current.id, new Blob(chunks, { type: "video/webm" }));
  status.textContent = "Ended";
  status.classList.remove("live");
  studio.hidden = true;
  await loadSessions();
});

loadSessions().catch((err) => alert(err.message));
