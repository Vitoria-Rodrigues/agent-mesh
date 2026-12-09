# Managing Sessions and Troubleshooting

This how-to guide covers authenticating or refreshing your LinkedIn session, supplying a manual cookie fallback, and resolving common runtime errors.

---

## Task 1: Authenticate or Re-Authenticate via Chrome

Run the interactive login script whenever you set up a new machine or your saved session expires:

```bash
pnpm linkedin:login
```

This creates or updates `$PLUGIN_DATA/session.json` (with `0600` permissions on POSIX) and stores the isolated browser profile under `$PLUGIN_DATA/browser-profile`.

---

## Task 2: Use a Manual `li_at` Cookie Instead of `pnpm linkedin:login`

If you cannot or prefer not to open Chrome via Playwright:

1. Sign in to `https://www.linkedin.com` in your desktop browser.
2. Open `DevTools -> Application -> Cookies -> https://www.linkedin.com`.
3. Copy the value of the `li_at` cookie.
4. Set `LINKEDIN_SESSION_COOKIE=<value>` in the monorepo `.env` file.

> [!WARNING]
> Never commit `.env` or paste `li_at` values into chat logs, issues, or Git history.

---

## Task 3: Force a Profile Cache Refresh

If you recently edited your LinkedIn profile and `get_my_profile` still returns older fields within the 1-hour TTL window, pass `refresh: true` (or ask the agent to refresh your LinkedIn profile ignoring cache).

---

## Troubleshooting Reference

| Symptom / Error Code | Cause | Resolution |
| :--- | :--- | :--- |
| `session_missing` | Neither `$PLUGIN_DATA/session.json` nor `LINKEDIN_SESSION_COOKIE` is present. | Run `pnpm linkedin:login` once in your terminal and complete sign-in in Chrome. |
| `session_expired` | The persisted `li_at` cookie expired or was invalidated by LinkedIn. | Run `pnpm linkedin:login` again to refresh `$PLUGIN_DATA/session.json`. |
| `session_challenged` | LinkedIn triggered a security verification checkpoint or CAPTCHA. | Run `pnpm linkedin:login`, complete the verification interactively in Chrome, and retry. |
| `rate_limited` (`429`) | Too many profile requests were sent in a short window. | Wait several minutes and avoid calling `get_my_profile` with `refresh: true` repeatedly. |
| Stale profile data | Cached response served within `LINKEDIN_PROFILE_CACHE_TTL_MS`. | Invoke `get_my_profile` with `{ "refresh": true }`. |
| Resume not listed | File is outside `$PLUGIN_DATA/resumes/` or uses an unsupported extension. | Place `.md`, `.txt`, or `.pdf` files directly inside `$PLUGIN_DATA/resumes/`. |

---

## Related Documentation

- [MCP Tools and Configuration Reference](../reference/mcp-tools-and-configuration.md)
- [Architecture and Session Caching](../explanation/architecture-and-session-caching.md)
