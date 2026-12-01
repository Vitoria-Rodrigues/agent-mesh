---
trigger: always_on
---

# GitHub Developer Workflow Rules

0. Autonomous Domain Mandate:
   - When requested to commit changes, create branches, open pull requests, review CI/CD workflows, or diagnose GitHub Actions failures, the agent MUST autonomously engage the GitHub Flow skills (`github-flow-operator`, `github-actions-operator`) without waiting for explicit skill invocations from the user.

1. Cryptographic SSH Commit Signing:
   - When an SSH signing key is configured in the environment (`git config user.signingkey`), all Git commits and annotated tags MUST be signed with SSH keys: `git commit -S -m "..."`.
   - In environments without configured signing keys, standard Conventional Commits (`git commit -m "..."`) are permitted.
   - Never push unsigned commits to any organizational repository where branch signing protection is active.

2. Conventional Commits Standard:
   - All commit messages must strictly adhere to Conventional Commits v1.0.0: `<type>[optional (<scope>)][!]: <description>`.
   - Permitted types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
   - Commit headers must target `<= 72` characters and must never exceed `100` characters.
   - **Diff-Based Type Classification**: ALWAYS inspect the actual staged diff (`git diff --staged`) before selecting `<type>`. NEVER default to `feat` for bug fixes (`fix`), CI/CD workflows (`ci`), documentation (`docs`), styling/formatting (`style`), refactoring (`refactor`), build/dependency updates (`build`), maintenance/config (`chore`), tests (`test`), or performance (`perf`).
   - **Atomic Commits**: Keep commits atomic; split unrelated changes into separate commits (and separate branches/PRs when they are independent deliverables).

3. Trunk-Based GitHub Flow & Atomic Branch Isolation:
   - `main` (or `master`) is the single long-lived trunk branch. Every distinct logical task, feature, bugfix, or concern MUST have its own short-lived, task-scoped branch created fresh from an updated `main` (`git checkout main && git pull --ff-only && git checkout -b <type>/<slug>`).
   - Branch names must use deterministic prefixes matching the primary intent of the task: `feat/<slug>`, `fix/<slug>`, `docs/<slug>`, `chore/<slug>`, `refactor/<slug>`, `ci/<slug>`, `perf/<slug>`, `test/<slug>`, `build/<slug>`, `style/<slug>`, `revert/<slug>`, `hotfix/<slug>`.
   - **No Catch-All or Recycled Branches**: NEVER reuse an existing branch for unrelated work or mixed change categories (e.g., do not commit application features onto a `ci/<slug>` branch, and do not keep pushing new unrelated work onto a branch whose PR was already opened or merged).
   - **Mandatory Pre-Work and Pre-Commit Branch Verification**: Always check `git branch --show-current` before starting work or committing; if on `main`/`master` or on a branch whose prefix/scope does not match the current task, switch to `main`, sync, and create a new appropriately prefixed branch.
   - Direct commits and direct pushes to protected branches (`main`, `master`) are strictly blocked; changes must pass pull request reviews and status checks.

4. Secret Hygiene:
   - Never commit or log plaintext API keys, Personal Access Tokens (PAT), or private keys.
   - All secrets must be sourced from Infisical or environment variable expansion.

5. Zero-Emoji Invariant:
   - Emojis are strictly forbidden across all commit messages, PR titles, PR descriptions, comments, and documentation.
