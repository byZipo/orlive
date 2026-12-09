# ORLive Constitution

ORLive streams live surgery to three kinds of people: the surgeon, a moderator inside the hospital, and external viewers. These principles apply to every feature. Specs, plans and tasks must respect them; `/speckit-analyze` flags any conflict.

The existing code predates this constitution and breaks some of these rules on purpose (it is a training codebase). New work must comply, and must not extend an existing violation.

## Core Principles

### I. Patient data stays out of reach (NON-NEGOTIABLE)

The patient's name, the images of the operating room, the faces of the staff and what the anesthesia monitor shows are health data (GDPR art. 9).

- They never appear in a URL, a log line, an error message, an analytics event or a link meant to be shared.
- Fixtures, seeds, screenshots and test videos use invented names and the synthetic OR camera, never real data.
- An external viewer sees the minimum needed to follow the procedure. When in doubt, hide it.

### II. Access is decided on the server, per role

- Every HTTP endpoint and every WebSocket message checks, on the server, the caller's role (surgeon, moderator, viewer) and their link to the session (owner, invited, hospital staff).
- Hiding a button in the UI is never an access control.
- Access given to people outside the hospital is time-limited and can be revoked. Expiry is checked every time the access is used, not only when it is created.
- Tokens and links are random and unguessable. They never encode an identifier or personal data.

### III. Latency budget: 300 ms

- Glass-to-glass latency for viewers stays at or under 300 ms. Surgeons already notice anything above.
- Every spec that touches the live stream states its expected impact on latency. Every plan says how it will be measured.
- No processing on the server in the media path unless a measurement shows it fits the budget.

### IV. Test first

- Every functional requirement comes with acceptance scenarios (Given / When / Then).
- Tasks write the Vitest test first, see it fail, then implement.
- Every access rule has at least one negative test: wrong role, other session, expired or forged token.

### V. Traceability

- Sensitive actions are recorded in an audit log: going live, ending a session, creating or revoking an invite or a share link, turning a privacy protection off, deleting a recording. Each entry says who, what, when and which session, with no patient data.
- Each requirement can be followed from the spec to its tasks and its tests, in the spirit of IEC 62304.

### VI. Keep it small

- Use the existing stack: TypeScript, Node.js, Express, `ws`, `node:sqlite`, Vite without a framework.
- No new dependency unless the plan explains why the existing stack cannot do it.
- Prefer the smallest change that meets the spec. No speculative options or settings.

## Constraints

- Secrets (JWT secret, TURN credentials) come from the environment and are never committed. `.env` and `recordings/` are never read into an AI prompt.
- Recordings are stored on the server, under names that are not guessable and do not contain patient data.
- Any default that affects privacy is the most protective one, for example privacy on by default for external viewers.

## Workflow

1. `/speckit-specify`: what and why only, written for the product team. No technical choice in the spec.
2. `/speckit-clarify`: answer every open question before planning.
3. `/speckit-plan`: the how. The plan includes a "Constitution check" against the six principles above.
4. `/speckit-tasks`, then `/speckit-analyze` to check spec, plan and tasks agree.
5. `/speckit-implement`, one task at a time.

A person reads and corrects each artifact before moving to the next step. An AI review is an extra pair of eyes. The approval of a merge stays human.

## Governance

This constitution takes precedence over other practices in the repository. A change to it goes through a pull request that explains why, and bumps the version: major when a principle is removed or redefined, minor when one is added, patch for wording.

**Version**: 1.0.0 | **Ratified**: 2026-12-09 | **Last Amended**: 2026-12-09
