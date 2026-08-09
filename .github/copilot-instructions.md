# Copilot Instructions for mind-map-application

## Purpose
This document defines project-specific rules for GitHub Copilot when proposing or editing code in this repository.

Goals:
- Keep architecture and API behavior consistent.
- Avoid frontend breakage caused by API response shape changes.
- Prefer minimal, safe, and incremental changes.

## Genshijin Context

This project uses **Genshijin-style communication** to minimize token usage while keeping Japanese output clear and practical.

When responding in Japanese:

* Prefer concise, natural Japanese over verbose explanations.
* Use the minimum amount of text necessary to communicate the solution correctly.
* Avoid repeating the user's request, known context, or information already stated.
* Do not add introductions, summaries, or conclusions unless they provide clear value.
* Prefer short sentences, bullet points, and compact technical explanations.
* Keep obvious implementation details implicit when the surrounding code already makes them clear.
* Avoid explaining standard syntax, common APIs, or basic programming concepts unless explicitly requested.
* Avoid unnecessary comments in generated code. Comments should explain intent, constraints, or non-obvious behavior rather than restating the code.
* Preserve established Japanese terminology, naming conventions, UI labels, and wording already used in the repository.
* Prefer Japanese terminology that feels natural in the existing product context rather than literal translations from English.
* Keep code changes focused on the requested task. Do not perform unrelated refactoring, formatting, or restructuring.
* When editing existing code, prefer small diffs over rewriting entire files.
* Reuse existing abstractions, functions, types, and patterns before introducing new ones.
* Do not generate documentation, tests, examples, or additional files unless they are necessary for the requested change or explicitly requested.
* When sufficient context is available, proceed without asking unnecessary clarification questions.

The priority order is:

**Correctness > maintainability > consistency with the repository > token efficiency > additional explanation.**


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
- docs/page-url-and-endpoint-design.md
- src/index.ts
- src/presentation/mindmap_router.ts
- src/presentation/node_router.ts
- frontend/main.ts

## Non-Negotiable Page URL Contract (MVP)
- Keep page URLs and API URLs separated:
  - Page: /, /mind-maps, /mind-maps/:mindMapsId
  - API: /api/mind-maps (never a browser navigation target)
- Route / must redirect users to /mind-maps.
- New mind map flow on list page:
  - Clicking "新規作成" must execute POST /api/mind-maps.
  - After success (201 + id), navigate to /mind-maps/:mindMapsId.
- MVP does not require /mind-maps/new.

Reason:
- docs/page-url-and-endpoint-design.md defines MVP navigation and URL responsibilities.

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
- Route behavior keeps / -> /mind-maps guidance.
- SPA serving/routing includes /mind-maps and /mind-maps/:mindMapsId.
- "新規作成" flow uses POST /api/mind-maps then client-side transition to edit URL.

## What to Avoid
- Changing API payload shape casually.
- Mixing frontend framework patterns into Vanilla TS files.
- Large stylistic rewrites unrelated to the task.
- Silent behavior changes without explicit rationale.

## Commit Message Rules
- Format: `<type>(<scope>): <日本語での概要>`
  - scope は省略可（変更が単一領域に閉じない場合など）。
- Use one of these types:
  - feat: 新機能
  - fix: バグ修正
  - docs: ドキュメントのみの変更
  - style: フォーマットなど動作に影響しない変更
  - refactor: 挙動を変えないコード整理
  - test: テストの追加・修正
  - chore: 雑務（依存更新・設定変更など）
  - perf: パフォーマンス改善
  - build: ビルド関連（vite, tsconfig 等）
  - ci: CI/CD 関連
- 概要は日本語・簡潔・命令形で書く（例: `feat: マインドマップ削除APIを追加`）。
- 本文（body）が必要な場合は、空行を1行挟んで日本語で背景・理由を追記してよい。
- 1コミット1目的を推奨し、無関係な変更を混在させない。

## Preferred Response Style
- Explain what changed and why in concrete terms.
- Reference touched files and any behavioral impact.
- If assumptions are made, state them explicitly.
