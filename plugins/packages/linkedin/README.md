# LinkedIn Agent Plugin (`@vitoria-rodrigues/plugin-linkedin`)

> [!NOTE]
> Portuguese step-by-step guide and prompt examples available in [README.pt-BR.md](./README.pt-BR.md).

Lightweight, HTTP-first domain plugin (`v2.0.0`, `agent-plugins.org` v1.0.0) providing live LinkedIn profile audits, ATS resume alignment, dual-source job discovery (official LinkedIn postings + people's hiring posts), structured Markdown application-link artifacts, and human-in-the-loop recruiter outreach.

---

## 1. Quick-Start Cheatsheet

Prerequisites: **Node.js `>= 20.0.0`**, **pnpm `>= 10.0.0`**, and **Google Chrome** or **Microsoft Edge**.

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Copy local environment template (safe defaults out of the box)
cp .env.example .env            # PowerShell: Copy-Item .env.example .env

# 3. Build the native HTTP-first LinkedIn MCP server bundle
pnpm mcp:linkedin:build

# 4. Sign in once to LinkedIn (saves session to $PLUGIN_DATA/session.json)
pnpm linkedin:login

# 5. Validate types and plugin manifest
pnpm --filter @vitoria-rodrigues/mcp-linkedin run typecheck
pnpm plugins:validate
```

Optional candidate resume vault (`.md`, `.txt`, `.pdf`):
- **Linux / macOS**: `~/.antigravity/data/linkedin/resumes/`
- **Windows**: `C:\Users\<your-user>\.antigravity\data\linkedin\resumes\`

> [!IMPORTANT]
> Automated Easy Apply is permanently disabled. Job discovery workflows deliver direct clickable links in a Markdown artifact for manual submission, and all outreach mutations require explicit confirmation (`confirm_send: true`).

---

## 2. Core Capabilities & Skills

| Skill | Summary | Deep-Dive Guide |
| :--- | :--- | :--- |
| [`linkedin-profile-architect`](./skills/linkedin-profile-architect/SKILL.md) | Live profile retrieval (`get_my_profile`), ATS resume audits, STAR bullet rewrites, and Junior/Mid/Senior gap analyses. | [Auditing Profiles & Resumes](./references/how-to-guides/auditing-profile-and-resumes-for-ats.md) |
| [`linkedin-job-researcher`](./skills/linkedin-job-researcher/SKILL.md) | Dual-source search (official postings + hiring posts) for `1-50` roles, generating a Markdown report with descriptions, requirements, and apply links. | [Discovering Jobs & Reports](./references/how-to-guides/discovering-jobs-and-generating-reports.md) |
| [`linkedin-job-operator`](./skills/linkedin-job-operator/SKILL.md) | Multi-filter job discovery, quantitative Fit Score (`0-100`) against profile/resumes, and Tier 1-3 triage. | [Discovering Jobs & Reports](./references/how-to-guides/discovering-jobs-and-generating-reports.md) |
| [`linkedin-outreach-operator`](./skills/linkedin-outreach-operator/SKILL.md) | Recruiter profile inspection and gated connection notes (`<= 300` chars) / InMail drafts (`confirm_send: true`). | [Discovering Jobs & Reports](./references/how-to-guides/discovering-jobs-and-generating-reports.md) |

### Starter Prompts

- **ATS audit**: *"Audit my LinkedIn profile and local resume for ATS readiness targeting Senior Full Stack TypeScript roles."*
- **Job artifact**: *"Find 15 remote TypeScript Frontend Engineer jobs and hiring posts in Brazil and generate a Markdown report with requirements and apply links."*
- **Fit triage**: *"Compare 10 Backend Engineer roles against my LinkedIn profile and resumes and rank them by Fit Score."*
- **Outreach (gated)**: *"Draft a connection note under 300 characters to `<profile-slug>` referencing my TypeScript and MCP experience."*

---

## 3. Documentation (`references/` — Diátaxis Framework)

Full documentation is organized under `./references/` following the [Diátaxis](https://diataxis.fr/) framework:

| Quadrant | Document | Focus |
| :--- | :--- | :--- |
| **Tutorials** | [Getting Started with the LinkedIn Plugin](./references/tutorials/getting-started-with-linkedin-plugin.md) | End-to-end onboarding from clone to first audit and job report. |
| **How-To Guides** | [Auditing Profiles and Resumes for ATS](./references/how-to-guides/auditing-profile-and-resumes-for-ats.md) | ATS checks, STAR bullet rewrites, and seniority gap analyses. |
| **How-To Guides** | [Discovering Jobs and Generating Reports](./references/how-to-guides/discovering-jobs-and-generating-reports.md) | Dual-source search filters, Markdown artifacts, Fit Score triage, and outreach. |
| **How-To Guides** | [Managing Sessions and Troubleshooting](./references/how-to-guides/managing-sessions-and-troubleshooting.md) | Login renewal, manual `li_at` fallback, cache refresh, and error codes. |
| **Reference** | [MCP Tools and Configuration Reference](./references/reference/mcp-tools-and-configuration.md) | All 12 MCP tools, 16 environment variables, `$PLUGIN_DATA` paths, and hooks. |
| **Reference** | [ATS Keyword & Parsing Matrix](./references/reference/ats-keyword-matrix.md) | ATS parser rules, hard-skill taxonomies, headline formula, and STAR spec. |
| **Explanation** | [Architecture and Session Caching](./references/explanation/architecture-and-session-caching.md) | Native HTTP-first engine, ephemeral Chrome-TLS Voyager fetch, and launcher resolution. |
| **Explanation** | [Safety Guardrails and Anti-Bot Design](./references/explanation/safety-guardrails-and-anti-bot-design.md) | No-Direct-Application invariant, human-in-the-loop gates, pacing, and isolation. |

---

## 4. Directory Layout & Navigation

```text
plugins/packages/linkedin/
├── README.md                    # Quick-start cheatsheet & documentation index (this file)
├── README.pt-BR.md              # Portuguese step-by-step guide & prompt catalog
├── plugin.json                  # Agent Plugins v1.0.0 manifest
├── package.json                 # Scoped npm manifest (@vitoria-rodrigues/plugin-linkedin)
├── mcp.json / mcp_config.json   # Dual-standard stdio launcher bindings
├── hooks.json                   # PreToolUse safety & no-direct-apply gates
├── rules/AGENTS.md              # Always-on domain rules & Autonomous Domain Mandate
├── scripts/                     # Sovereign launcher & safety hook handler
├── skills/                      # 4 modular domain skills (SKILL.md)
└── references/                  # Diátaxis documentation hub
    ├── tutorials/
    ├── how-to-guides/
    ├── reference/
    └── explanation/
```

### Related Documentation

- [Portuguese Step-by-Step Guide (`README.pt-BR.md`)](./README.pt-BR.md)
- [LinkedIn Domain Rules (`rules/AGENTS.md`)](./rules/AGENTS.md)
- [LinkedIn MCP Server (`@vitoria-rodrigues/mcp-linkedin`)](../../../mcp/servers/linkedin/README.md)
- [Plugins Subsystem Overview](../../README.md)
- [Agent Mesh Monorepo Root](../../../README.md)
