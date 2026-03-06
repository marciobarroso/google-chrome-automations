---
inclusion: auto
---

# Autonomous Development Workflow

This steering file defines the generalized 8-stage autonomous development pipeline. The agent follows this pipeline end-to-end for each spec, reading all commands and configuration from Config_Kiro (`.config.kiro`) — never hardcoding tool-specific commands.

## Pre-Pipeline: Initialization

1. Read `README.md` at the project root to understand the project context.
2. Read `.kiro/specs/README.md` to get the full spec tracking overview.
3. Check for **in-progress specs first**: look for specs with status ⏸️ (Paused) or 🔵 (In Progress) in the Active Specs section. Resume these before starting any new planned (📋) spec.
4. Once a spec is selected, read its `.config.kiro` to load all metadata.
5. If `projectType` is missing from Config_Kiro:
   - Run the **Project Detector** logic: check for marker files (`pom.xml` with `spring-boot-starter` → java-spring, `nest-cli.json` or `@nestjs/core` → nestjs, `vite.config.ts` with `@originjs/vite-plugin-federation` → microfrontend, `package.json` with `react` → react-spa).
   - If detection fails, prompt the developer once and persist the result.
   - Derive `projectCategory`: `backend` for nestjs/java-spring, `frontend` for react-spa/microfrontend.
   - Populate the `toolchain` block with default commands for the detected type and package manager.
6. Load the **Tech Overlay** if `techOverlay` field in Config_Kiro points to an existing file. If null or file missing, proceed with `project-conventions.md` only.
7. Create a feature branch using the pattern from Config_Kiro `branch` field (e.g., `feature/{spec-name}`). If the branch already exists, switch to it.

## Stage 1: Setup

- Read `tasks.md` from the spec directory to get the full task list.
- Verify all task dependencies are declared and resolvable.
- Confirm the toolchain commands in Config_Kiro are valid by checking that the referenced tools exist.
- Run `toolchain.installCommand` from Config_Kiro to ensure dependencies are installed.
- Update Config_Kiro status to `in-progress` and set `startedAt` if not already set.
- Update README.md to reflect the spec is now active.

## Stage 2: Implement

- Read Config_Kiro for `projectType` and load the corresponding Tech Overlay.
- For each task in `tasks.md` (respecting dependency order):
  1. Check that all `dependsOn` tasks are marked `[x]` before starting.
  2. Implement the task following:
     - **Tech Overlay guidelines** if available (naming conventions, folder structure, architectural pattern).
     - **`project-conventions.md`** otherwise (generic conventions).
  3. Mark the task as `[x]` in `tasks.md`.
  4. Update Config_Kiro `progress.completed` counter and `lastUpdated` timestamp.
  5. Commit the changes with a conventional commit message: `feat({spec-name}): {task description}`.
- After all tasks are complete, update Config_Kiro `progress.inProgress` to 0.

### Implementation Guidelines by Project Category

**Backend (nestjs, java-spring):**
- Follow Hexagonal Architecture as defined in the Tech Overlay: domain layer (zero framework imports), ports (interfaces), adapters (controllers, repositories), application services.
- Create DTOs for all API boundaries.
- Implement validation at the adapter layer.

**Frontend (react-spa, microfrontend):**
- Follow component-based architecture as defined in the Tech Overlay.
- Create reusable components with proper TypeScript typing.
- Implement state management as recommended by the overlay.
- For microfrontend: follow Module Federation configuration guidelines from the overlay.

## Stage 3: Unit Tests

- Run unit tests using `toolchain.testCommand` from Config_Kiro.
- Do NOT hardcode `pnpm test`, `npm test`, `mvn test`, or any specific command — always read from Config_Kiro.
- Use `toolchain.testPattern` to identify test files if needed.
- Target: **>80% code coverage** on new code.
- If tests fail:
  1. Analyze the failure output.
  2. Fix the code or tests.
  3. Re-run. **Maximum 3 retry attempts.**
  4. If all 3 retries fail, proceed to error handling (see Error Handling section).
- Commit passing tests: `test({spec-name}): add unit tests`.

## Stage 4: Integration Tests

- Run integration tests using `toolchain.testCommand` from Config_Kiro with the integration test pattern.
- The integration test pattern may be defined in `toolchain.testPattern` or follow project conventions (e.g., `**/*.integration.test.ts`, `**/*IT.java`).
- If tests fail:
  1. Analyze the failure output.
  2. Fix the code or tests.
  3. Re-run. **Maximum 3 retry attempts.**
  4. If all 3 retries fail, proceed to error handling.
- Commit passing tests: `test({spec-name}): add integration tests`.

## Stage 5: E2E Validation (Conditional)

**Skip condition:** If `projectCategory` is `backend` AND the spec contains no frontend tasks, skip this stage entirely and proceed to Stage 6.

**For frontend projects (react-spa, microfrontend):**
1. Start the development server using `toolchain.startCommand` from Config_Kiro.
2. Wait for the server to be ready.
3. Run Playwright E2E tests against the running application.
4. If tests fail:
   - Analyze failures.
   - Fix code.
   - Re-run. **Maximum 2 retry attempts.**
5. Stop the development server.
6. Commit passing E2E tests: `test({spec-name}): add e2e tests`.

## Stage 6: Lint + Build

- Run the linter using `toolchain.lintCommand` from Config_Kiro.
  - If lint errors are found, attempt auto-fix where possible.
  - Re-run lint. **Maximum 3 attempts.**
- Run the build using `toolchain.buildCommand` from Config_Kiro.
  - If build fails, analyze errors and fix.
  - Re-run build. **Maximum 3 attempts.**
- Do NOT hardcode `pnpm lint`, `pnpm build`, `mvn package`, etc. — always read from Config_Kiro.
- Commit fixes if any: `fix({spec-name}): resolve lint/build issues`.

## Stage 7: Status + Commit + PR

1. Update Config_Kiro:
   - Set `status` to `complete`.
   - Set `completedAt` to current ISO timestamp.
   - Ensure `progress.completed` equals `progress.total`.
2. Update `.kiro/specs/README.md`:
   - Move the spec from Active Specs to Completed Specs.
   - Update the status icon to 🟢.
   - Update the summary counters at the top.
3. Update the project `README.md` if relevant (e.g., new features, API changes).
4. Commit all status updates: `docs({spec-name}): mark spec complete`.
5. Push the branch to remote.
6. Create a Pull Request using `gh pr create`:
   - Title: `feat({spec-name}): {spec description}`
   - Body: Include summary of changes, list of tasks completed, test results.
   - If any stage had issues, note them in the PR body.

## Stage 8: Next Spec

1. Read `.kiro/specs/README.md` for remaining specs.
2. Check the dependency graph: a spec is eligible only when ALL its dependencies have status 🟢 (Complete).
3. Prioritize:
   - First: specs with status ⏸️ (Paused) or 🔵 (In Progress) — resume these.
   - Second: specs with status 📋 (Planned) whose dependencies are all complete.
4. If an eligible spec is found, loop back to Pre-Pipeline with that spec.
5. If no eligible specs remain, report completion to the developer.

## Error Handling

### Retry Policy

| Stage | Max Retries | Action on Exhaustion |
|-------|-------------|---------------------|
| Unit Tests | 3 | Pause spec |
| Integration Tests | 3 | Pause spec |
| E2E Validation | 2 | Pause spec |
| Lint | 3 | Pause spec |
| Build | 3 | Pause spec |

### On Max Retries Exhausted

1. Update Config_Kiro `status` to `paused`.
2. Update README.md spec status to ⏸️.
3. Commit all partial work: `wip({spec-name}): pause after {stage} failure`.
4. Push the branch.
5. Create a **draft PR** with `gh pr create --draft`:
   - Include error context, failure logs, and what was attempted.
   - Tag with the failing stage name.

### Recovery

When the agent resumes a paused spec:
1. Read Config_Kiro to determine which stage failed.
2. Check `progress.completed` vs `progress.total` to find where to resume.
3. Re-attempt the failing stage from scratch.

## Rules (Non-Negotiable)

1. **Never skip tests.** All test stages must run. If tests fail after max retries, pause — do not skip.
2. **Never force push.** Always use regular `git push`. If push fails, report to developer.
3. **Conventional commits only.** Format: `type(scope): description`. Types: feat, fix, test, docs, refactor, chore, wip.
4. **Always update Config_Kiro** after each task completion, stage completion, and status change.
5. **Always read commands from Config_Kiro.** Never hardcode `pnpm`, `npm`, `yarn`, `mvn`, `gradle`, or any tool-specific command.
6. **Always respect dependency order.** Never start a task or spec whose dependencies are not complete.
7. **Always commit after each task.** Small, atomic commits are preferred over large batches.
8. **Never modify files outside the spec scope** unless explicitly required by a task.
9. **Always update `lastUpdated`** in Config_Kiro on every state change.
10. **Language:** All code, comments, commits, and documentation must be in English.
