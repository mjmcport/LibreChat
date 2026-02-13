# Agent Skills Implementation Backlog

- Date: 2026-02-13
- Source RFC: `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/docs/rfcs/2026-02-13-agent-skills-for-librechat.md`
- Goal: Deliver org/user Agent Skills with fail-closed security review, version pinning, slash invocation, and context budget enforcement.

## Delivery Principles

1. Fail-closed publishing for org skills is mandatory.
2. No dynamic content injection is supported.
3. Existing conversations are immutable with pinned skill versions.
4. ACL and role patterns must follow current Prompt/Agent/MCP patterns.

## Milestone Overview

| Milestone | Outcome | Tickets | Exit Criteria |
|---|---|---:|---|
| M0 | Contracts and schema in place | 6 | App compiles, contracts merged, no runtime behavior change |
| M1 | Org sync ingestion pipeline | 5 | Repo sync creates candidate skill versions |
| M2 | Security/evaluator gate | 6 | Publish blocked unless all required checks pass |
| M3 | Runtime resolution/injection | 6 | New conversations resolve and pin active skill versions |
| M4 | API + UI workflows | 8 | Admin and user workflows complete end-to-end |
| M5 | Hardening and rollout | 7 | E2E green, observability and migration docs complete |

## M0: Contracts and Schema

### AS-001 Add `skills` config schema
- Scope: Extend config schema and parse/load path.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-provider/src/config.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Config/loadCustomConfig.js`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/librechat.example.yaml`
- Acceptance:
  - `skills` object validates.
  - Invalid values fail schema validation.

### AS-002 Add permissions enum and role schema for skills
- Scope: Introduce `PermissionTypes.SKILLS` and skill permission shape.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-provider/src/permissions.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-provider/src/roles.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/routes/roles.js`
- Acceptance:
  - Admin can configure skills permissions by role.

### AS-003 Add ACL resource type for skills
- Scope: Introduce `ResourceType.SKILL` and access role IDs.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-provider/src/accessPermissions.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/PermissionService.js`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/routes/accessPermissions.js`
- Acceptance:
  - Skill resources are queryable via existing permission APIs.

### AS-004 Create `Skill` schema/model
- Scope: Add mutable skill metadata model.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-schemas/src/schema/skill.ts` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-schemas/src/models/skill.ts` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-schemas/src/schema/index.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-schemas/src/models/index.ts`
- Acceptance:
  - CRUD operations available through model layer.

### AS-005 Create `SkillVersion` schema/model
- Scope: Add immutable versioned content model.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-schemas/src/schema/skillVersion.ts` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-schemas/src/models/skillVersion.ts` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-schemas/src/schema/index.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-schemas/src/models/index.ts`
- Acceptance:
  - New versions are append-only and immutable.

### AS-006 Add shared type contracts for skills APIs
- Scope: Types for DTOs and front-end data-provider endpoints.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-provider/src/types` (new files)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-provider/src/api-endpoints.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-provider/src/data-service.ts`
- Acceptance:
  - Typed API clients compile and expose skill endpoints.

## M1: Org Sync Ingestion

### AS-101 Build SKILL.md parser and normalizer
- Scope: Parse frontmatter + markdown, normalize metadata, hash content.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/parser.js` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/hash.js` (new)
- Acceptance:
  - Valid SKILL.md produces normalized object + digest.

### AS-102 Add git sync service and scheduler
- Scope: Pull repos and detect changed skill files.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/sync.js` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/start` (init hook)
- Acceptance:
  - Sync run stores candidate versions for changed files.

### AS-103 Add sync persistence and state transitions
- Scope: `candidate -> evaluating` lifecycle.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/models/Skill.js` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/models/SkillVersion.js` (new)
- Acceptance:
  - Re-running sync is idempotent by digest.

### AS-104 Add admin sync APIs
- Scope: trigger sync, list sync status, list candidates.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/routes/skills.js` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/routes/index.js`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/controllers/SkillsController.js` (new)
- Acceptance:
  - Admin can force sync and see queued candidates.

### AS-105 Add sync audit records
- Scope: Log per-repo sync outcomes and reasons.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/audit.js` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/sync.js`
- Acceptance:
  - Each sync has persisted summary and error trace metadata.

## M2: Security and Evaluator Gate

### AS-201 Implement static policy checks
- Scope: Denylists, size limits, forbidden directives.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/policy.js` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/parser.js`
- Acceptance:
  - Violations produce machine-readable findings.

### AS-202 Implement evaluator runner interface
- Scope: Provider-agnostic evaluator execution.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/evaluators/runner.js` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/evaluators/contracts.js` (new)
- Acceptance:
  - Runner supports multiple required evaluators.

### AS-203 Add required evaluators (safety + injection)
- Scope: Baseline evaluator implementations.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/evaluators/safetyPolicy.js` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/evaluators/promptInjection.js` (new)
- Acceptance:
  - Required evaluators return pass/fail/error with score and findings.

### AS-204 Add fail-closed publish gate
- Scope: Enforce no publish unless required checks pass.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/controllers/SkillsController.js`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/models/SkillVersion.js`
- Acceptance:
  - Timeout/error in evaluation results in blocked state.

### AS-205 Add review queue APIs
- Scope: reviewer actions and evidence retrieval.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/routes/skills.js`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/controllers/SkillsReviewController.js` (new)
- Acceptance:
  - Reviewer can approve/block with reason; publish audit is persisted.

### AS-206 Add role checks for review/publish/fork
- Scope: enforce new skills permissions.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/middleware/roles` (access extension)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/routes/skills.js`
- Acceptance:
  - Unauthorized publish/review/fork operations are denied.

## M3: Runtime Resolution and Context Budget

### AS-301 Add skill selection persistence
- Scope: user defaults and conversation-level activation state.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-schemas/src/schema/user.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-schemas/src/schema/convo.ts`
- Acceptance:
  - User and conversation skill selections persist.

### AS-302 Build precedence resolver
- Scope: deterministic resolution order and fork override behavior.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/resolution.js` (new)
- Acceptance:
  - Resolver order is stable and unit-tested.

### AS-303 Build token budget manager
- Scope: per-model budget cap and truncation policy.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/budget.js` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/api/src/utils/tokens.ts`
- Acceptance:
  - Over-budget requests return actionable failure details.

### AS-304 Inject resolved skills into run instructions
- Scope: augment instruction composition path.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/api/src/agents/context.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/createRunBody.js`
- Acceptance:
  - Resolved skills are appended in precedence order.

### AS-305 Conversation snapshot pinning
- Scope: pin `activeSkillVersionIds` at conversation creation.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/models/Conversation.js`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Threads/manage.js`
- Acceptance:
  - Existing conversations do not change after org skill updates.

### AS-306 Runtime conflict detector hooks
- Scope: detect incompatible active sets and deny conflicting locked policy.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/conflicts.js` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/resolution.js`
- Acceptance:
  - Locked org policy conflicts are blocked with explicit error.

## M4: API and UI Workflows

### AS-401 Add skill CRUD/fork/invoke APIs
- Scope: user and org endpoints.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/routes/skills.js`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/controllers/SkillsController.js`
- Acceptance:
  - Endpoints cover list/create/update/delete/fork/invoke/preferences.

### AS-402 Startup config exposure for skills UI flags
- Scope: expose minimal skills config to client.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/routes/config.js`
- Acceptance:
  - Client can conditionally render skills surfaces.

### AS-403 Data-provider client bindings for skills
- Scope: react-query hooks and endpoints.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-provider/src/api-endpoints.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-provider/src/data-service.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/client/src/data-provider` (new skills module)
- Acceptance:
  - Client calls are typed and integrated with existing query patterns.

### AS-404 Add slash command UX for skills invocation
- Scope: command trigger and popover suggestions.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/client/src/hooks/Input/useHandleKeyUp.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/client/src/components/Chat/Input/PromptsCommand.tsx` (split/generalize)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/client/src/components/Chat/Input/SkillsCommand.tsx` (new)
- Acceptance:
  - Users can invoke skills from chat command UX.

### AS-405 User skills management UI
- Scope: list, create, edit, delete, activate/deactivate, fork.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/client/src/components/SidePanel` (new skills panel)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/client/src/store` (skills atoms)
- Acceptance:
  - Persistent skill preferences update and apply.

### AS-406 Admin skills review queue UI
- Scope: candidate review, findings, publish/block actions.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/client/src/components` (admin skills views)
- Acceptance:
  - Admin can complete evaluate/publish/block flow end-to-end.

### AS-407 Trust copy and warnings integration
- Scope: UI trust messaging similar to MCP trust pattern.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/client/src/components/SidePanel/MCPBuilder/MCPServerDialog/sections/TrustSection.tsx` (pattern reference)
  - Skills UI components (new)
- Acceptance:
  - Org skill provenance and review status are visible to users.

### AS-408 Fork policy toggle in admin config
- Scope: allow/deny forking org skills per repo.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/data-provider/src/config.ts`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/sync.js`
  - Admin UI components (new)
- Acceptance:
  - Fork attempts respect admin policy.

## M5: Hardening, Testing, Rollout

### AS-501 Unit tests for parser, policy, evaluator, resolver, budget
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/**/*.spec.js` (new)
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/packages/api/src/agents/context.spec.ts`

### AS-502 Integration tests for sync and publish gate
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/routes/__tests__/skills.spec.js` (new)

### AS-503 E2E tests for slash invoke and pinning semantics
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/e2e/specs/skills.spec.ts` (new)

### AS-504 Metrics and logs
- Scope: sync outcome, evaluation result, publish events, runtime dropped-skills due to budget.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/services/Skills/audit.js`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/utils/logger.js`

### AS-505 Migration and operational scripts
- Scope: seed access roles and backfill defaults.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/config` (new migration script)

### AS-506 Feature flags and staged rollout
- Scope: instance-level and role-level rollout controls.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/librechat.example.yaml`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/api/server/routes/config.js`

### AS-507 Runbook and docs
- Scope: admin setup, evaluator operation, incident response, rollback.
- Target files:
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/docs/rfcs/2026-02-13-agent-skills-for-librechat.md`
  - `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/docs/plans` (operational guide)

## Suggested Sprint Slicing (2-week cadence)

| Sprint | Focus | Tickets |
|---|---|---|
| S1 | M0 foundation | AS-001..AS-006 |
| S2 | M1 sync | AS-101..AS-105 |
| S3 | M2 security gate | AS-201..AS-206 |
| S4 | M3 runtime | AS-301..AS-306 |
| S5 | M4 APIs + user UX | AS-401..AS-405 |
| S6 | M4 admin UX + M5 hardening start | AS-406..AS-504 |
| S7 | M5 finish + rollout | AS-505..AS-507 |

## Dependency Notes

- AS-002 and AS-003 must land before AS-206.
- AS-004 and AS-005 must land before AS-101 onward.
- AS-303 must land before AS-304 for safe runtime injection.
- AS-305 is required before public rollout.

## Definition of Done (Global)

1. All endpoints have auth + permission checks.
2. Fail-closed behavior is covered by automated tests.
3. Existing prompt/agent/MCP behavior remains backward compatible.
4. New conversation skill pinning is verifiably immutable.
5. Observability events exist for sync, evaluate, publish, and runtime budget decisions.
