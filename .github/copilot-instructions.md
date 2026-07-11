# Copilot Instructions for mind-map-application

## Purpose
This document defines project-specific rules for GitHub Copilot when proposing or editing code in this repository.

Goals:
- Keep architecture and API behavior consistent.
- Avoid frontend breakage caused by API response shape changes.
- Prefer minimal, safe, and incremental changes.

## Project Snapshot
- Backend: Node.js + Express + TypeScript
- Frontend: Vanilla TypeScript + Vite + MindElixir
- Database: PostgreSQL
- Current baseline layering: presentation (routers) + dataaccess (gateways/records)
- Note: this layering is a current baseline, not a final fixed architecture. Future finer-grained splits are expected.

## Source of Truth
When in doubt, prioritize these files:
- docs/openapi.yaml
- docs/webapi-design.md
- src/index.ts
- src/presentation/mindmap_router.ts
- src/presentation/node_router.ts
- frontend/main.ts

## Non-Negotiable API Contract
- For GET /api/mind-maps/:mindMapsId, return normalized JSON directly as:
  - { id, name, nodes }
- Do not wrap payload with an extra object such as { result: ... }.
- Keep node fields compatible with frontend expectations:
  - id, mindmap_id, text, parent_id, sort_order

Reason:
- frontend/main.ts (buildMindElixirData) depends on nodes array shape.

## Architecture Rules
- Respect current layer boundaries as a baseline:
  - presentation/: HTTP routing, request validation, response shaping.
  - dataaccess/: SQL and persistence logic.
- Treat current layering as transitional. If a change requires additional layers/modules for maintainability, propose and apply incremental decomposition with clear rationale.
- Add new endpoints in presentation and delegate DB operations to dataaccess unless a requested architectural change introduces a new dedicated layer.
- Register new routers in src/index.ts.

## Naming and File Conventions
- Keep existing naming style:
  - *_router.ts for route handlers
  - *_gateway.ts for DB access classes
  - *_record.ts for record/value objects
- Prefer explicit class names such as MindMapGateway, NodeGateway.

## Code Style
- Variables: use camelCase.
- Classes: use PascalCase.
- Class fields: prefix with _ and use camelCase.
- Class methods: use camelCase.
- Functions: use camelCase.
- Entry points: keep standard entry points such as main() lowercase.
- File names: use lower_snake_case for backend source files.

## Backend Implementation Guidelines
- Follow existing async/await style.
- Keep error handling explicit and user-safe.
- Preserve current response semantics unless requirement explicitly changes.
- Do not introduce broad refactors when a localized fix is sufficient.

## Frontend Implementation Guidelines
- Frontend stays on Vanilla TypeScript + Vite.
- Do not introduce React/Vue/Svelte unless explicitly requested.
- Keep MindElixir transformation logic in frontend-side adapter code.

## Data and DB Guidelines
- Respect current relational model (mind_maps and nodes, parent_id + sort_order).
- Keep SQL changes backward-compatible unless migration intent is explicit.
- If schema changes are needed, add incremental SQL under db/init/ with ordered filenames.

## Development Workflow
Prefer these commands:
- npm run dev
- npm run dev:client
- npm run dev:all
- npm run build
- npm run build:client

Environment assumptions:
- Backend default port: 3000
- Frontend dev server: 5173

## Testing Policy
- Current state: no established automated test suite in package scripts.
- Near-term direction: plan for Vitest introduction.
- Until tests are introduced, Copilot should:
  - Suggest clear manual verification steps for API and UI flows.
  - Avoid claiming tests passed when none were run.

## Change Safety Checklist
Before finalizing changes, Copilot should verify:
- API response shape remains compatible with frontend/main.ts.
- Router changes are registered in src/index.ts when needed.
- TypeScript build impact is considered for touched backend/frontend files.
- Changes are scoped to the requested task and avoid unrelated edits.

## What to Avoid
- Changing API payload shape casually.
- Mixing frontend framework patterns into Vanilla TS files.
- Large stylistic rewrites unrelated to the task.
- Silent behavior changes without explicit rationale.

## Preferred Response Style
- Explain what changed and why in concrete terms.
- Reference touched files and any behavioral impact.
- If assumptions are made, state them explicitly.
