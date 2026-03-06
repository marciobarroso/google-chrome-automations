---
inclusion: auto
---

# Autonomous Spec Generation Workflow

This steering file defines the autonomous specification generation pipeline. When activated, the agent generates complete spec artifacts (requirements.md, design.md, tasks.md) for each module in the project, adapting content to the detected project type.

## Trigger

This workflow is activated when:
- The developer explicitly says "generate specs autonomously" or similar.
- The `run-next-spec` hook triggers and there are planned modules without specs.
- The developer requests spec generation for a specific module.

## Source of Truth

The single source of truth for spec tracking is `.kiro/specs/README.md`. This file contains:
- The full list of modules/features to be specified.
- Current status of each spec (⚪ Not Started, 📋 Planned, 🔵 In Progress, 🟢 Complete, etc.).
- Dependency map between specs.
- Links to generated artifacts.

## Pre-Generation: Setup

1. Read `.kiro/specs/README.md` to get the full module list and dependency map.
2. Read the project root `README.md` for project context.
3. Determine `projectType` from Config_Kiro or run Project Detector if not set:
   - `pom.xml` with `spring-boot-starter` → `java-spring`
   - `nest-cli.json` or `package.json` with `@nestjs/core` → `nestjs`
   - `vite.config.ts` with `@originjs/vite-plugin-federation` → `microfrontend`
   - `package.json` with `react` → `react-spa`
4. Derive `projectCategory`: `backend` for nestjs/java-spring, `frontend` for react-spa/microfrontend.
5. Load the corresponding Tech Overlay from `.kiro/steering/tech-overlays/{projectType}.md` if it exists.

## Pipeline: Per-Module Spec Generation

For each module, execute the following steps in order:

### Step 1: Identify Next Module

1. Scan `.kiro/specs/README.md` for the next module eligible for spec generation.
2. Eligibility rules:
   - Status is ⚪ (Not Started) — no specs generated yet.
   - All dependency modules are at least 📋 (Planned) — their specs exist.
3. If no eligible module is found, report completion and stop.

### Step 2: Generate requirements.md

1. Create the spec directory: `.kiro/specs/{module-name}/`.
2. Generate `requirements.md` following the **EARS pattern** (Easy Approach to Requirements Syntax):
   - **Ubiquitous:** "THE {system} SHALL {requirement}"
   - **Event-driven:** "WHEN {event}, THE {system} SHALL {requirement}"
   - **State-driven:** "WHILE {state}, THE {system} SHALL {requirement}"
   - **Conditional:** "IF {condition}, THEN THE {system} SHALL {requirement}"
   - **Optional:** "WHERE {feature} is configured, THE {system} SHALL {requirement}"
3. Structure the requirements document with:
   - Introduction section explaining the module purpose.
   - Glossary of domain terms.
   - Numbered requirements grouped by user story.
   - Each requirement has numbered acceptance criteria.
4. The EARS pattern is universal — it does not change based on `projectType`.

### Step 3: Generate design.md

The design document structure adapts based on `projectType` and `projectCategory`.

#### For Backend Projects (nestjs, java-spring)

Generate design.md including:
- **Overview:** Module purpose, key design decisions.
- **Architecture:** Hexagonal Architecture diagram showing:
  - Domain layer (entities, value objects, domain services — zero framework imports).
  - Ports (inbound and outbound interfaces).
  - Adapters (inbound: controllers/handlers, outbound: repositories/clients).
  - Application services (use cases, orchestration).
  - Infrastructure (configuration, framework wiring).
- **API Definitions:** REST endpoints, request/response schemas, status codes.
- **Data Models:** Entity definitions, database schemas, relationships.
- **Error Handling:** Error types, HTTP status mapping, exception hierarchy.
- **Correctness Properties:** Formal properties for property-based testing.

If the Tech Overlay for the project type exists, follow its specific architectural guidelines (e.g., NestJS module structure, Spring Boot package layout).

#### For Frontend Projects (react-spa, microfrontend)

Generate design.md including:
- **Overview:** Module purpose, key design decisions.
- **Component Structure:** Component tree, props interfaces, composition patterns.
- **State Management:** Local state, shared state, server state (React Query/SWR).
- **UI Interactions:** User flows, form handling, validation, loading/error states.
- **Routing:** Route definitions, guards, lazy loading.
- **API Integration:** Service layer, data fetching patterns, error handling.
- **Correctness Properties:** Formal properties for property-based testing.

If the Tech Overlay exists, follow its component and state management guidelines.

#### For Microfrontend Projects (additional sections)

In addition to the frontend sections above, include:
- **Module Federation Configuration:** Shell and remote setup.
- **Exposed Modules:** What this remote exposes to the shell.
- **Consumed Modules:** What this module consumes from other remotes.
- **Shared Dependencies:** React, ReactDOM, and other shared libraries configured as singletons.

### Step 4: Generate tasks.md

Generate `tasks.md` with:
- Tasks categorized by type (Backend Tasks, Frontend Tasks, Infrastructure Tasks).
- Each task numbered sequentially.
- Explicit dependencies using `(depends on: N)` syntax.
- Checkpoint tasks for test stages (e.g., "**Checkpoint**: Run unit tests for backend").
- Optional property-based test tasks marked with italics.
- Tasks ordered to respect the dependency graph.

Task granularity guidelines:
- Each task should be completable in a single commit.
- Tasks should be atomic — one concern per task.
- Database/schema tasks come first.
- Validation/DTO tasks follow data model tasks.
- Service/business logic tasks follow validation.
- Controller/UI tasks come last.
- Test checkpoint tasks after each logical group.

### Step 5: Create Config_Kiro

Create `.config.kiro` in the spec directory with:
```json
{
  "specId": "<generated-uuid>",
  "specName": "<module-name>",
  "specType": "feature",
  "workflowType": "requirements-first",
  "projectType": "<detected-type>",
  "projectCategory": "<derived-category>",
  "toolchain": { /* populated from detection */ },
  "techOverlay": "<path-or-null>",
  "status": "planned",
  "progress": { "total": <task-count>, "completed": 0, "inProgress": 0 },
  "dependencies": ["<dependency-spec-names>"],
  "startedAt": null,
  "lastUpdated": "<current-iso-timestamp>",
  "completedAt": null,
  "branch": "feature/<module-name>",
  "notes": ""
}
```

### Step 6: Update README.md

1. Update `.kiro/specs/README.md`:
   - Move the module from Not Started (⚪) to Planned (📋).
   - Add links to the generated artifacts (requirements.md, design.md, tasks.md).
   - Update the summary counters at the top.
2. Commit the generated specs: `docs({module-name}): generate spec artifacts`.

### Step 7: Next Module

Loop back to Step 1 to process the next eligible module. Continue until all modules are specified or no more eligible modules exist.

## Dependency Map Rules

- Read the dependency map from `.kiro/specs/README.md`.
- A module's specs can be generated even if its dependencies are only 📋 (Planned) — the dependency constraint is for *execution*, not *generation*.
- However, the generated design.md should reference interfaces/contracts from dependency modules.
- If a dependency module's specs don't exist yet, note the dependency as "pending" in the design and generate placeholder interfaces.

## Adaptation by Project Type

| Artifact | Backend (nestjs, java-spring) | Frontend (react-spa, microfrontend) |
|----------|-------------------------------|-------------------------------------|
| requirements.md | EARS pattern (universal) | EARS pattern (universal) |
| design.md | Hexagonal architecture, ports/adapters, API definitions | Component structure, state management, UI interactions |
| tasks.md | Backend-categorized tasks with dependencies | Frontend-categorized tasks with dependencies |

For `microfrontend`, design.md additionally includes Module Federation configuration (shell/remote, exposed modules, shared deps) as defined in the Tech Overlay.

## Rules

1. **Always follow EARS pattern** for requirements — no exceptions.
2. **Always respect the dependency map** from README.md when ordering spec generation.
3. **Always create Config_Kiro** for each new spec with correct metadata.
4. **Always update README.md** after generating each module's specs.
5. **Always commit** after each module's specs are generated.
6. **Adapt design.md** to the project type — do not use backend patterns for frontend or vice versa.
7. **All content in English** — requirements, design, tasks, comments, commits.
8. **Never overwrite existing specs** — if a spec directory already exists with content, skip it and report to the developer.
