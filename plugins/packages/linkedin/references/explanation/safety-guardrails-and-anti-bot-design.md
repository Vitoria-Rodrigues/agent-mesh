# Safety Guardrails and Anti-Bot Design

This document explains the security model, human-in-the-loop governance boundaries, and anti-bot pacing principles built into `@vitoria-rodrigues/plugin-linkedin` (v2.0.0).

---

## 1. Why Automated Easy Apply Is Permanently Prohibited

Automated job application submission carries two severe risks for candidates:

1. **Career and Reputation Risk**: Submitting unreviewed resumes or inaccurate screening answers to employers can permanently disqualify a candidate from a company's ATS for 6-12 months.
2. **Account Enforcement Risk**: Automated form submission on LinkedIn is one of the highest-signal triggers for account restrictions and CAPTCHA challenges.

For these reasons, the plugin enforces the **No-Direct-Application Invariant** across three layers:
- **Tool Surface**: Direct submission and Easy Apply tools are permanently excluded from `@vitoria-rodrigues/mcp-linkedin`.
- **Hook Layer**: [`hooks.json`](../../hooks.json) intercepts any attempted `submit_easy_apply` or `get_easy_apply_form` invocation via [`confirm-application-submission.cjs`](../../scripts/hooks/confirm-application-submission.cjs) and blocks it before execution.
- **Workflow Design**: `linkedin-job-researcher` concludes every discovery cycle by delivering a structured Markdown artifact containing brief descriptions, extracted requirements, and direct clickable links so the candidate applies manually with full control.

---

## 2. Human-in-the-Loop Outreach Governance

Every write operation that interacts with other LinkedIn members (`connect_with_person`, `send_message`, `reply_to_conversation`) is classified as **Gated**:

- Agents must first present the exact recipient, character count (`<= 300` chars for connection notes, target `<= 600` chars for InMail), and draft body to the user.
- Execution is blocked unless explicit user authorization (`confirm_send: true`) is supplied.
- Generic mass connection requests and repetitive outreach templates are prohibited by `linkedin-outreach-operator`.

---

## 3. Anti-Bot Pacing and Session Protection

LinkedIn monitors request velocity, bulk scraping bursts, and TLS/session consistency. The native HTTP-first engine mitigates these vectors by design:

1. **Zero Credential Scraping**: The plugin never asks for plaintext LinkedIn passwords. Authentication happens interactively in your local Chrome window (`pnpm linkedin:login`) and persists only session tokens inside `$PLUGIN_DATA/session.json` (`0600` on POSIX).
2. **Profile Cache TTL (1 Hour Default)**: Repeated prompts referencing your profile read from `$PLUGIN_DATA/profile-cache.json` instead of hitting `/voyager/api/me` on every turn.
3. **Bounded Parallelism & Request Timeouts**: Job detail lookups are capped at `LINKEDIN_MAX_CONCURRENCY` (`1-4`, default `3`) with a strict `LINKEDIN_REQUEST_TIMEOUT_MS` (default `10000` ms) and 5-minute in-memory response caching.
4. **Exact User-Requested Limits**: `search_opportunities_combined` honors the user's `total_limit` (`1-50`) strictly, avoiding unnecessary pagination and detail-page fan-out.
5. **Conservative Outreach Pacing**: Keep manual-approved connection requests focused and low-volume (target <= 15 tailored requests per day).

---

## 4. Candidate Resume and Secret Isolation

All personal data — `session.json`, `profile-cache.json`, `browser-profile/`, and `resumes/` — resides strictly under `$PLUGIN_DATA` (default `~/.antigravity/data/linkedin`), completely outside any version-controlled Git working tree. Session cookies (`li_at`, `JSESSIONID`) are never printed to stdout/stderr or committed to source control.

---

## Related Documentation

- [LinkedIn Domain Rules](../../rules/AGENTS.md)
- [MCP Tools and Configuration Reference](../reference/mcp-tools-and-configuration.md)
- [Architecture and Session Caching](./architecture-and-session-caching.md)
