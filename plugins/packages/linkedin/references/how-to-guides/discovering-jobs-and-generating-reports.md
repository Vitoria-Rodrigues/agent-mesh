# Discovering Jobs and Generating Reports

This how-to guide explains how to run dual-source job discovery (official LinkedIn job postings + people's hiring posts), generate structured Markdown application-link artifacts, calculate Fit Scores (`0-100`), and draft gated recruiter outreach.

---

## Task 1: Generate a Custom Markdown Job Report Artifact

Use `linkedin-job-researcher` whenever you want a curated list of opportunities with direct clickable application links for manual submission.

Specify your exact criteria in the prompt:

```text
Search for 15 LinkedIn opportunities (official job postings and recruiter hiring posts) and generate a structured Markdown artifact.
Criteria:
- Quantity: 15
- Role / Stack: Frontend Engineer (React, TypeScript, Next.js)
- Seniority: Mid-Level
- Location: Brazil
- Workplace model: remote
- Date posted: past week
```

### Supported Search Parameters

| Criterion | Accepted Values / Examples |
| :--- | :--- |
| **Quantity (`total_limit`)** | Any integer from `1` to `50` (default `10` if omitted). |
| **Workplace model (`workplace_type`)** | `remote`, `hybrid`, `on-site`, or `any`. |
| **Date posted (`date_posted`)** | `past_24h`, `past_week`, `past_month`, or `any`. |
| **Source coverage (`include_posts`)** | `true` (default: combines official postings + hiring posts) or `false` (official postings only). |

Each entry in the generated artifact includes:
1. Summary table entry (role, company/author, source, location, apply link).
2. Brief 2-3 sentence description.
3. Extracted requirements list.
4. Direct application or post URL for manual submission.

---

## Task 2: Rank Opportunities by Fit Score (`0-100`) and Triage into Tiers

Use `linkedin-job-operator` to evaluate opportunities against your live profile and local resumes:

```text
Search 10 hybrid or remote Data Engineer roles in Sao Paulo, compare them against my LinkedIn profile and local resumes, compute a Fit Score (0-100) for each with reasoning, and classify them into Tier 1, Tier 2, Tier 3, or Dismissed.
```

### Fit Score Weighting & Triage Thresholds

- **Hard Prerequisites Match**: `50%`
- **Domain & Problem Fit**: `25%`
- **Bonus & Nice-to-Have Skills**: `15%`
- **Logistics & Alignment**: `10%`

| Tier | Fit Score Range | Recommended Action |
| :--- | :--- | :--- |
| **Tier 1 (Priority Manual Application)** | `>= 85` | Hand off to `linkedin-job-researcher` and apply manually first. |
| **Tier 2 (High Alignment)** | `75 - 84` | Apply after tailoring key resume bullets. |
| **Tier 3 (Stretch Role)** | `65 - 74` | Review gaps before deciding to apply. |
| **Dismissed** | `< 65` or misaligned | Remove from queue via `dismiss_job`. |

---

## Task 3: Draft Recruiter Outreach (Human-in-the-Loop)

Use `linkedin-outreach-operator` to inspect a recruiter or hiring manager profile and draft a personalized note (`<= 300` characters) or InMail (`<= 600` characters):

```text
Inspect the recruiter profile "alex-rivera-talent" and draft a connection note under 300 characters referencing my TypeScript and MCP server experience. Show me the draft first and do not send without my confirmation.
```

Outreach tools (`connect_with_person`, `send_message`, `reply_to_conversation`) remain blocked until you explicitly confirm (`confirm_send: true`).

---

## Related Documentation

- [MCP Tools and Configuration Reference](../reference/mcp-tools-and-configuration.md)
- [Safety Guardrails and Anti-Bot Design](../explanation/safety-guardrails-and-anti-bot-design.md)
