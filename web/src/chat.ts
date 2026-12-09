import { el } from "./api.ts";
import type { SignalingClient } from "./signaling.ts";

interface ChatMessage {
  id: number;
  author: string;
  role: string;
  text: string;
  sentAt: string;
}

function renderMessage(list: HTMLElement, m: ChatMessage) {
  const time = new Date(m.sentAt.endsWith("Z") || m.sentAt.includes("T") ? m.sentAt : `${m.sentAt}Z`);
  list.append(
    el(
      "li",
      { class: `msg role-${m.role}` },
      el("span", { class: "author" }, m.author),
      el("span", { class: "time" }, time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })),
      el("p", {}, m.text),
    ),
  );
  list.scrollTop = list.scrollHeight;
}

export function setupChat(client: SignalingClient, panel: HTMLElement) {
  const list = panel.querySelector<HTMLElement>(".chat-list")!;
  const form = panel.querySelector<HTMLFormElement>("form")!;
  const input = form.querySelector<HTMLInputElement>("input")!;

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    client.send({ type: "chat", text });
    input.value = "";
  });

  client.on("joined", (msg) => {
    for (const m of msg.history as ChatMessage[]) renderMessage(list, m);
    client.on("chat", (chat) => renderMessage(list, chat.message));
  });
}
