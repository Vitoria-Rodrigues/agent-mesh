# Applicant Tracking System (ATS) Keyword & Parsing Matrix

Technical reference detailing how modern Applicant Tracking Systems (Workday, Taleo, Greenhouse, Lever, Ashby, Gupy, and LinkedIn Recruiter) parse, normalize, and rank candidate resumes and LinkedIn profiles.

---

## 1. ATS Parsing Rules & Token Extraction

Modern ATS parsers convert candidate CVs and profiles into normalized entity graphs:

1. **Standard Section Headers**:
   - Required canonical headers: `Experience` (or `Work Experience`), `Education`, `Skills`, `Projects`, `Certifications`.
   - Non-standard headers (such as `What I Do` or `My Journey`) cause parser misclassification or dropped sections.
2. **Deterministic Date Formats**:
   - Use unambiguous date formats: `YYYY-MM` or `Month YYYY` (for example, `2024-01 - Present` or `Jan 2022 - Dec 2023`).
3. **Keyword Frequency vs. Density**:
   - Repeating the same keyword more than 4-5 times triggers keyword-stuffing heuristics.
   - Embed core technologies inside contextual achievement bullets rather than isolated comma-separated lists alone.

---

## 2. Hard Skills Taxonomy by Role Target

| Role Target | Core Languages & Runtimes | Distributed Architecture & Cloud | Specialized AI / Tooling |
| :--- | :--- | :--- | :--- |
| **Staff AI Engineer** | TypeScript, Python, Node.js, Go | Docker, Kubernetes, Fastify, gRPC, Redis | Model Context Protocol (MCP), Playwright, Vector DBs, LangChain |
| **Principal Full Stack** | TypeScript, React, Next.js, GraphQL | Microfrontends, Turborepo, AWS/GCP, PostgreSQL | Design Systems, CI/CD, Vite, Tailwind |
| **Lead Backend Engineer** | TypeScript, Node.js, Go, Rust | Kafka, RabbitMQ, PostgreSQL, Kubernetes | Microservices, Event Sourcing, Distributed Tracing |

---

## 3. Headline Formula & STAR Bullet Specification

### Headline Structure

```text
[Target Role / Seniority] | [Core Technologies / Domains] | [Value Proposition / Scale]
```

Avoid generic buzzwords without evidence (such as `Passionate coder` or `Problem solver`).

### STAR Framework Specification

Every experience bullet evaluated or rewritten by `linkedin-profile-architect` adheres to the STAR structure:

- **Situation / Task**: Business or architectural context and engineering challenge.
- **Action**: Specific languages, frameworks, patterns, and systems authored or led.
- **Result**: Quantifiable business impact, latency reduction, uptime gain, or build-time improvement.

| Quality | Example |
| :--- | :--- |
| **Poor** | "Worked on microservices and MCP servers." |
| **STAR Optimized** | "Architected self-contained dual-transport MCP servers using TypeScript and Fastify, reducing agent tool response latency by 42% across 14 enterprise services." |
| **Poor** | "Optimized build times in the monorepo." |
| **STAR Optimized** | "Migrated 8 micro-packages to Turborepo with pnpm catalogs, decreasing CI/CD verification cycles from 18 minutes to 4.5 minutes." |
