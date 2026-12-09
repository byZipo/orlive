import { $, api, auth, type Session } from "./api.ts";

const params = new URLSearchParams(location.search);
const id = Number(params.get("session"));
const share = params.get("share");

async function load(): Promise<Session | undefined> {
  if (share) return api.sharedReplay(share);
  if (!auth.token) {
    location.href = "/index.html";
    return;
  }
  return api.session(id);
}

async function main() {
  const session = await load();
  if (!session) return;
  $("#title").textContent = session.title;
  $("#meta").textContent = `${session.surgeonName} - ${session.patientName ?? ""} - ${session.startedAt ?? ""}`;
  if (!session.recordingUrl) {
    $("#player").replaceWith("No recording for this session.");
    return;
  }
  ($("#player") as HTMLVideoElement).src = session.recordingUrl;

  if (!share && auth.user?.role !== "viewer") {
    const btn = $("#share") as HTMLButtonElement;
    btn.hidden = false;
    btn.addEventListener("click", async () => {
      const { url } = await api.shareReplay(session.id);
      const full = `${location.origin}${url}`;
      await navigator.clipboard?.writeText(full).catch(() => {});
      $("#share-link").textContent = full;
    });
  }
}

main().catch((err) => ($("#meta").textContent = err.message));
