import { $, api, auth, el } from "./api.ts";

const loginForm = $("#login") as HTMLFormElement;
const joinForm = $("#join-code") as HTMLFormElement;
const staff = $("#staff");

loginForm.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const data = new FormData(loginForm);
  try {
    const res = await api.login(String(data.get("username")), String(data.get("password")));
    auth.save(res.token, res.user);
    route();
  } catch (err) {
    $("#login-error").textContent = (err as Error).message;
  }
});

joinForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const code = String(new FormData(joinForm).get("code")).trim();
  if (code) location.href = `/watch.html?invite=${encodeURIComponent(code)}`;
});

async function showModerator() {
  $("#public").hidden = true;
  staff.hidden = false;
  $("#who").textContent = auth.user!.name;
  $("#logout").addEventListener("click", () => {
    auth.clear();
    location.reload();
  });
  const sessions = await api.sessions();
  $("#all-sessions").replaceChildren(
    ...sessions.map((s) => {
      const actions = el("span", { class: "actions" });
      if (s.status === "live") actions.append(el("a", { href: `/watch.html?session=${s.id}` }, "Watch"));
      if (s.status !== "ended") {
        const invite = el("button", {}, "Invite link");
        invite.addEventListener("click", async () => {
          const inv = await api.createInvite(s.id);
          prompt("Send this link to the viewer:", `${location.origin}${inv.url}`);
        });
        actions.append(invite);
      }
      if (s.recordingUrl) actions.append(el("a", { href: `/replay.html?session=${s.id}` }, "Replay"));
      return el(
        "li",
        { class: `session status-${s.status}` },
        el("strong", {}, s.title),
        el("span", { class: "meta" }, `${s.surgeonName} - ${s.patientName} - ${s.status}`),
        actions,
      );
    }),
  );
}

function route() {
  const user = auth.user;
  if (!auth.token || !user) return;
  if (user.role === "surgeon") location.href = "/surgeon.html";
  else if (user.role === "moderator") showModerator().catch(() => {
    auth.clear();
    location.reload();
  });
}

route();
