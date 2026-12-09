# ORLive

ORLive is a small app that streams surgery live. It was built as a **training codebase**: exercises use it to practise AI-assisted development. It is not a real product.

> **Warning.** ORLive has known bugs and security flaws, on purpose, and no tests. Do not deploy it, and do not use real patient data.

## What it does

- **Surgeon station.** The surgeon creates a session and goes live. A synthetic OR camera (an animated scene with an anesthesia monitor and staff) stands in for the real camera, so no hardware is needed. The surgeon can also tick "Use my real camera".
- **Viewers.** External viewers join with an invite link (`/watch.html?invite=...`), watch live, and chat with the surgeon.
- **Three roles.** Surgeon, in-hospital moderator, and external viewer.
- **Recordings.** Every session is recorded in the surgeon's browser, uploaded when the session ends, and available on a replay page.

**Stack:** TypeScript, Node.js (Express, `ws`, built-in `node:sqlite`), WebRTC with WebSocket signaling, and a Vite front end with no framework.

## Run it

You need Node.js 22.5 or later (`node --version`).

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

| Account | Password | Role |
|---|---|---|
| `dr.martin` | `orlive` | surgeon |
| `dr.okafor` | `orlive` | surgeon |
| `mod.bernard` | `orlive` | moderator |

The database is created at first start in `data/orlive.db`. Recordings go to `recordings/`. To reset the app, stop it and delete both.

## Try a live session

1. In one browser window, sign in as `dr.martin`.
2. Create a session, click **Open**, then **Go live**.
3. Click **Invite link** to copy a viewer link.
4. Open the link in a second window, or in a private window, and enter a name.
5. Chat from both sides, then click **End session** on the surgeon side and open the replay.

Keep the surgeon station in its own window rather than a background tab. Browsers slow down hidden tabs, and the video drops to about one frame per second.

## Start from a clean state

The tag `formation-start` marks the code as it is at the start of the training, and `formation-start-pr13` marks the branch of PR #13. Each group starts from these tags, whatever happened on `main` since.

For the Spec-Driven Development exercise, start from `formation-sdd` instead: it adds [Spec Kit](https://github.com/github/spec-kit) for Claude Code (the `/speckit-*` commands) and an ORLive constitution in `.specify/memory/constitution.md`. Nothing to install: open Claude Code in the repository and run `/speckit-specify` with your brief.

```bash
git clone https://github.com/byZipo/orlive.git
cd orlive
git switch -c my-group formation-start
```

To start over in a clone you already have: `git fetch --tags`, then `git switch -c my-group-2 formation-start`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | API on :3000 and Vite on :5173, with reload |
| `npm run build` | Builds the front end into `dist/web` |
| `npm start` | API only; it also serves `dist/web` when built |
| `npm run typecheck` | Runs `tsc --noEmit` |
| `npm test` | Runs Vitest. There are no tests yet. |
