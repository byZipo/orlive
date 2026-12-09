import { $, api, auth } from "./api.ts";

const id = Number(new URLSearchParams(location.search).get("session"));

async function main() {
  if (!auth.token) {
    location.href = "/index.html";
    return;
  }
  const session = await api.session(id);
  $("#title").textContent = session.title;
  $("#meta").textContent = `${session.surgeonName} - ${session.patientName ?? ""} - ${session.startedAt ?? ""}`;
  if (!session.recordingUrl) {
    $("#player").replaceWith("No recording for this session.");
    return;
  }
  ($("#player") as HTMLVideoElement).src = session.recordingUrl;
}

main().catch((err) => ($("#meta").textContent = err.message));
