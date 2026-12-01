# Conventional Commits Reference Specification

All commits across `Vitoria-Rodrigues` must strictly conform to Conventional Commits v1.0.0.

---

## 1. Commit Structure

```
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

### Constraints
- Zero emojis permitted in type, scope, subject, body, or footer.
- The description must be in lowercase, imperative mood ("add", "fix", not "added", "fixes").
- Subject line must not end with a period.
- Maximum subject line length: 72 characters.

---

## 2. Permitted Types

| Type | Purpose | Example |
| :--- | :--- | :--- |
| `feat` | A new user-facing or agent capability | `feat(auth): add universal auth token renewal` |
| `fix` | A bug fix | `fix(router): resolve timeout probe race condition` |
| `docs` | Documentation only changes | `docs(readme): update mani workspace instructions` |
| `style` | Formatting, missing semi-colons, no code logic change | `style(linter): format yaml indentation` |
| `refactor` | Code change that neither fixes a bug nor adds a feature | `refactor(plugins): extract shared catalog deps` |
| `perf` | Code change that improves performance | `perf(turborepo): cache build output artifacts` |
| `test` | Adding missing tests or correcting existing tests | `test(mcp): add integration test for failover probe` |
| `build` | Changes affecting build system or external dependencies | `build(deps): bump pnpm catalog version` |
| `ci` | Changes to CI configuration files and scripts | `ci(workflows): add ssh signature verification check` |
| `chore` | Other changes that don't modify src or test files | `chore(mani): update workspace orchestration manifest` |
| `revert` | Reverts a previous commit | `revert(mcp): revert commit abc1234` |

---

## 3. Branch Prefix and Commit Type Alignment

- Branch prefixes (`feat/<slug>`, `fix/<slug>`, `ci/<slug>`, `docs/<slug>`, `refactor/<slug>`, `chore/<slug>`, `style/<slug>`, `test/<slug>`, `build/<slug>`, `perf/<slug>`, `revert/<slug>`, `hotfix/<slug>`) MUST match the primary semantic intent of the branch.
- **Anti-Pattern — Defaulting to `feat`**: Never classify bug fixes, CI workflows, styling tweaks, refactoring, or documentation updates as `feat`. Inspect `git diff --staged` before choosing `<type>`.
- **Anti-Pattern — Catch-All Branches**: Never reuse an existing `ci/<slug>`, `docs/<slug>`, or `fix/<slug>` branch for unrelated feature work or mixed deliverables. Return to `main` and create a fresh branch for each distinct task.

---

## 4. Cryptographic SSH Signature

When an SSH signing key is configured (`git config user.signingkey`), all commits must include the `-S` flag:
```bash
git commit -S -m "feat(scope): concise description"
```
In environments without configured signing keys, standard Conventional Commits (`git commit -m "feat(scope): concise description"`) are permitted.
