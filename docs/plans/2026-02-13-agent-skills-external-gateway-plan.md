# Agent Skills External Gateway Plan

- Date: 2026-02-13
- Branch: `codex/skills-external-gateway-mode`
- Goal: Preserve internal skills implementation while adding a switchable external gateway mode to avoid full-repo long-term ownership.

## 1. Mode Strategy

Add a dual-mode provider switch under `skills.provider.mode`:

- `internal` (default): current in-repo skills lifecycle remains active.
- `external`: LibreChat becomes a thin adapter and resolves/invokes skills through a gateway service.

## 2. Gateway Contract (OpenAPI-style)

```yaml
openapi: 3.1.0
info:
  title: Skills Gateway API
  version: 1.0.0
paths:
  /v1/skills:
    get:
      summary: list published, user-visible skills
  /v1/skills/invoke:
    post:
      summary: add/remove/set active skills for conversation
  /v1/skills/resolve:
    post:
      summary: resolve/pin versions + return instructions payload
  /v1/admin/skills/sync:
    post:
      summary: trigger sync
  /v1/admin/skills/sync-runs:
    get:
      summary: list sync runs/candidates
  /v1/admin/repos:
    get:
      summary: list skill repositories
  /v1/admin/repos/{repoId}/fork-policy:
    put:
      summary: toggle forking policy per repo
```

Expected `/v1/skills/resolve` response shape:

```json
{
  "instructions": "# Active Skills ...",
  "activeSkillVersionIds": ["ver_1"],
  "activeSkillIds": ["repo:security-review"],
  "resolutionMeta": {
    "pinned": false,
    "dropped": [],
    "usedTokens": 420,
    "totalBudget": 4000
  }
}
```

## 3. Cut List (from LibreChat to Gateway ownership)

Move these internals out of LibreChat ownership for external mode:

- `api/server/services/Skills/sync.js`
- `api/server/services/Skills/parser.js`
- `api/server/services/Skills/hash.js`
- `api/server/services/Skills/policy.js`
- `api/server/services/Skills/evaluators/*`
- `api/server/services/Skills/budget.js`
- `api/server/services/Skills/conflicts.js`
- `api/server/services/Skills/resolution.js`
- `api/server/services/Skills/audit.js`
- `api/server/controllers/SkillsReviewController.js`

LibreChat keeps:

- route/controller adapter (`/api/skills`)
- chat slash UX invoke path
- runtime `resolve` callout integration
- RBAC gate checks and rollout flags

## 4. Cisco Skill Scanner Integration

Gateway evaluation pipeline invokes:

- [`cisco-ai-defense/skill-scanner`](https://github.com/cisco-ai-defense/skill-scanner)

Pipeline:

1. Fetch candidate `SKILL.md`.
2. Run scanner.
3. Normalize findings into gateway evaluation contract.
4. Enforce fail-closed publish.

## 5. Phased Implementation

1. Add provider config (`internal|external`) and gateway settings.
2. Add gateway service client in LibreChat server.
3. Route/controller proxy for list/invoke/admin sync/repo policy when external mode.
4. Switch chat runtime resolution to provider-aware resolver.
5. Keep internal mode as fallback.
6. Add integration tests for external mode adapter behavior.

