---
trigger: always_on
---

# LinkedIn Professional Domain Rules

0. Autonomous Domain Mandate:
   - When requested to review, optimize, or tailor a LinkedIn profile, search or triage job postings, discover hiring posts shared by people, generate job application link reports, or manage candidate resumes, the agent MUST autonomously engage the LinkedIn domain skills and tools without waiting for explicit tool invocations from the user.

1. No-Direct-Application Invariant:
   - Direct resume submission and automated Easy Apply execution are STRICTLY PROHIBITED.
   - The agent MUST NEVER submit job applications on behalf of the user.
   - Instead, all job discovery workflows MUST deliver direct application links inside a structured Markdown artifact (via `linkedin-job-researcher`) so the candidate applies manually with full control.

2. Outreach Confirmation Invariant:
   - Under NO circumstances may the agent send connection invitations (`connect_with_person`) or dispatch direct messages (`send_message`, `reply_to_conversation`) autonomously.
   - All outreach mutations MUST present a structured review diff and require explicit, positive user confirmation (`confirm_send: true`).

3. Low-Resource & Dual-Source Discovery Discipline:
   - Prefer the lightweight native HTTP-first MCP engine (`LINKEDIN_ENGINE=native`, default) over headless browser engines to minimize CPU, RAM, and search latency on resource-constrained machines.
   - Job discovery MUST cover both official LinkedIn job postings (`search_jobs`) and LinkedIn posts from people sharing open company roles (`search_job_posts` or `search_opportunities_combined`), strictly respecting the user-requested opportunity count (`limit` / `total_limit`).

4. Candidate Resume Isolation Invariant:
   - All candidate CVs, cover letters, and tailored resumes MUST reside strictly within `$PLUGIN_DATA/resumes/` (or the directory indicated by `LINKEDIN_RESUMES_DIR`).
   - The agent MUST NEVER write personal resumes or credentials into version-controlled git source trees.

5. Zero-Emoji Invariant:
   - Emojis are strictly forbidden across all profile recommendations, ATS audits, job reports, artifacts, and recruiter messages.

6. Plugin Documentation Context (`references/` — Diátaxis Framework):
   - When onboarding users, auditing ATS readiness, generating job reports, configuring environment variables, or troubleshooting LinkedIn sessions, consult the plugin's authoritative Diátaxis documentation under `../references/`:
     - **Tutorials**: [Getting Started with the LinkedIn Plugin](../references/tutorials/getting-started-with-linkedin-plugin.md)
     - **How-To Guides**: [Auditing Profiles and Resumes for ATS](../references/how-to-guides/auditing-profile-and-resumes-for-ats.md), [Discovering Jobs and Generating Reports](../references/how-to-guides/discovering-jobs-and-generating-reports.md), [Managing Sessions and Troubleshooting](../references/how-to-guides/managing-sessions-and-troubleshooting.md)
     - **Reference**: [MCP Tools and Configuration Reference](../references/reference/mcp-tools-and-configuration.md), [ATS Keyword & Parsing Matrix](../references/reference/ats-keyword-matrix.md)
     - **Explanation**: [Architecture and Session Caching](../references/explanation/architecture-and-session-caching.md), [Safety Guardrails and Anti-Bot Design](../references/explanation/safety-guardrails-and-anti-bot-design.md)
