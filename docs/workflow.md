# Workflow (coordinating agent only)

Implementers don't need this file. They work from their task brief.

## Process
1. **Grill-me with Sia before every task.** One question at a time. Cover: what the task builds
   and why; the Interfaces (names, signatures, JSON shapes); tests and their exact values; any
   call the plan leaves open; what the reviewer will check. No code until Sia confirms.
   Decisions that differ from or add to the plan go in STATUS.md under Decisions.
2. **superpowers:subagent-driven-development.** A fresh implementer per task (sub-agents allowed),
   a separate opus review agent after each task, then one final review of the whole branch.
   The reviewer reports pass or a list of fixes; the implementer fixes; the reviewer re-checks.
3. After each finished task: update STATUS.md, add the task to docs/build-log.md.
4. Never run `next build` while a dev server is running from the same folder. Both write web/.next and
   the running app goes stale. If one is running, run tests and lint only.

## Models by level of work
| Work | Model | Examples |
|---|---|---|
| Mechanical: setup, config, copying a known shape | `haiku` | Task 1 scaffolding, Task 2 list-building script, wiring a route to an existing service |
| Standard implementation | `sonnet` | API routes, schemas, screens, Games and Stats tabs |
| Tricky logic, and every review | `opus` | Wordle scoring, ladder BFS and generation, Sudoku generator and solver, engine and picker, Elo, all review agents |

## Git
- One branch per task: `type/short-description`, e.g. `chore/scaffold`, `feat/word-lists`,
  `feat/word-guess-logic`. Never commit to `main`.
- Remote: `git@github-personal:siapatodia8/puzzle-feed.git`.
- One PR per task. The active `gh` account is the work one, so open PRs with
  `GH_TOKEN=$(gh auth token --user siapatodia8) gh pr create ...`.
- Sia merges after the review passes and CI is green. Merge with **squash and merge** (one commit on
  main, clean message), then delete the branch; never another method without asking Sia.
- Commits never carry a `Co-Authored-By` line.
- Parallel work goes in git worktrees (Task 9 may run alongside Tasks 6-8).

## CI
`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`. Two parallel jobs:
- `api`: `uv sync --locked` (fails if `uv.lock` is out of date), then `uv run pytest -v`. A Postgres 17 service
  runs beside it and `TEST_POSTGRES_URL` points at it, so the migration tests also run on Postgres (locally they
  skip). The other API tests use in-memory SQLite.
- `web`: `npm ci`, `npm test`.

Tests only: no deploy, lint or coverage. See results on the PR's Checks tab or the repo's Actions tab.

## Handoff
Never on your own. Near ~70% context (check `/context`), say so in one line ("Context is at about
70%. Say 'hand off' when you want me to.") and keep working. Only when Sia says "hand off":
1. Finish the current step and run the tests.
2. Commit (prefix `wip:` if unfinished).
3. Update STATUS.md and commit it.
4. Print the resume prompt below.

Resume prompt:
```
Read CLAUDE.md, STATUS.md and docs/workflow.md, then the task named under Next.
Continue from the Next step using superpowers:subagent-driven-development.
Run a grill-me session with me before each task. Near ~70% context, tell me; hand off only when I say so.
```

## Doc budgets
CLAUDE.md 100 lines, api/CLAUDE.md 150, web/CLAUDE.md 150, docs/workflow.md 150, STATUS.md 100;
docs/build-log.md grows. Each rule lives in one file; others link to it. Split a file before it
exceeds its budget and leave a link behind.
