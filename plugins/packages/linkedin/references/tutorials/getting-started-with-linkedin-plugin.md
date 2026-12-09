# Getting Started with the LinkedIn Plugin

This tutorial walks you step by step from cloning the repository to running your first authenticated LinkedIn profile audit and dual-source job research report using `@vitoria-rodrigues/plugin-linkedin`.

---

## Prerequisites

Before you start, confirm you have:

- **Node.js `>= 20.0.0`** (`22 LTS` or `24 LTS` recommended)
- **pnpm `>= 10.0.0`**
- **Google Chrome** or **Microsoft Edge** installed locally (used only for one-time sign-in and ephemeral headless TLS refreshes)

---

## Step 1: Clone the Repository and Install Dependencies

```bash
git clone https://github.com/Vitoria-Rodrigues/agent-mesh.git
cd agent-mesh
pnpm install
```

`pnpm install` installs all workspace dependencies, including the Playwright runtime resolved dynamically on demand during login and profile cache refreshes.

---

## Step 2: Create Your Local Environment File

Copy the root environment template to `.env`:

```bash
# Linux / macOS
cp .env.example .env

# Windows (PowerShell)
Copy-Item .env.example .env
```

All LinkedIn settings ship with safe, low-resource defaults (`LINKEDIN_ENGINE=native`, `LINKEDIN_AUTO_IMPORT_SESSION=true`, `LINKEDIN_PROFILE_CACHE_TTL_MS=3600000`). You do not need to edit `.env` to complete this tutorial.

> [!IMPORTANT]
> Never commit `.env`, session files, or personal resumes to Git. All private runtime data is stored under `$PLUGIN_DATA` (default: `~/.antigravity/data/linkedin`).

---

## Step 3: Build the LinkedIn MCP Server Bundle

Compile the self-contained CommonJS bundles (`dist/bin.cjs` and `dist/index.cjs`):

```bash
pnpm mcp:linkedin:build
```

---

## Step 4: Sign In Once to LinkedIn

Run the interactive login helper:

```bash
pnpm linkedin:login
```

1. Google Chrome (falling back to Microsoft Edge or Chromium) opens at `https://www.linkedin.com/login` using an isolated profile in `$PLUGIN_DATA/browser-profile`.
2. Sign in normally, including any 2FA or verification challenge directly in the browser window.
3. Once the `li_at` cookie is issued, the script writes `$PLUGIN_DATA/session.json`, verifies your profile via `/voyager/api/me`, and closes the browser window automatically.

Expected terminal output:

```text
[linkedin:login] Opened chrome at https://www.linkedin.com/login
[linkedin:login] Sign in to your LinkedIn account in the browser window. The window will close automatically once login succeeds...
[linkedin:login] Session saved locally to ~/.antigravity/data/linkedin/session.json
[linkedin:login] Verified profile: Your Name (https://www.linkedin.com/in/your-handle)
```

---

## Step 5: Add a Resume to the Local Vault

Place at least one resume file (`.md`, `.txt`, or `.pdf`) in your local candidate vault:

- **Windows**: `C:\Users\<your-user>\.antigravity\data\linkedin\resumes\`
- **Linux / macOS**: `~/.antigravity/data/linkedin/resumes/`

Recommended naming convention:

- `resume-general.md`
- `resume-frontend.md`
- `resume-backend.md`
- `resume-fullstack.md`

---

## Step 6: Validate the Plugin Package

Confirm TypeScript types and plugin manifest compliance:

```bash
pnpm --filter @vitoria-rodrigues/mcp-linkedin run typecheck
pnpm plugins:validate
```

---

## Step 7: Run Your First Workflows

Open Antigravity or Claude Code with the LinkedIn plugin active and try these two prompts:

1. **Profile and ATS audit**:
   ```text
   Analyze my LinkedIn profile and local resume for ATS readiness targeting Senior Full Stack TypeScript roles.
   ```
2. **Job research artifact**:
   ```text
   Find 10 remote TypeScript Backend Engineer jobs and hiring posts on LinkedIn in Brazil and generate a Markdown report with requirements and direct apply links.
   ```

---

## Next Steps

- To audit resumes, rewrite STAR bullets, or benchmark seniority levels, read [Auditing Profiles and Resumes for ATS](../how-to-guides/auditing-profile-and-resumes-for-ats.md).
- To customize job discovery filters and Fit Score triage, read [Discovering Jobs and Generating Reports](../how-to-guides/discovering-jobs-and-generating-reports.md).
- To inspect all 12 MCP tools and environment variables, read [MCP Tools and Configuration Reference](../reference/mcp-tools-and-configuration.md).
