# RFC: Agent Skills for LibreChat (Org + User)

- Status: Draft
- Authors: LibreChat Contributors
- Date: 2026-02-13
- Target Release: Multi-phase rollout (see Rollout Plan)

## 1. Summary

This RFC proposes first-class Agent Skills support in LibreChat using the SKILL.md format (YAML frontmatter + markdown instructions), with:

- Org-managed skills synced from git repositories
- User-managed skills that persist across conversations
- Skill invocation from chat via slash command UX
- Version pinning so org updates affect new conversations only
- Fail-closed security review for org skills before publish

The design intentionally excludes dynamic content injection features (for example, shell or inline API execution directives).

## 2. Problem Statement

LibreChat currently supports prompts, agents, presets, MCP servers, and role-based access control, but does not have a dedicated skills primitive that can be:

- centrally distributed by organizations,
- safely evaluated before use,
- governed with ACL/role permissions,
- and invoked as modular behavior in chat.

Organizations need a durable, reviewable way to ship reusable behavior to all users without requiring users to copy system prompts manually.

## 3. Goals and Non-Goals

### 3.1 Goals

- Add a persistent Skill model and immutable SkillVersion model.
- Support org-level git sync for skill sources.
- Add review/evaluation workflow for org skills (fail-closed).
- Support user forks of org skills with admin control to disable forking.
- Support per-conversation skill activation and slash invocation.
- Enforce deterministic precedence and context token budgets.
- Ensure org skill updates apply only to new conversations.

### 3.2 Non-Goals

- Dynamic content injection (shell, command execution, inline remote fetch directives inside skills).
- Skills modifying other skills.
- Marketplace implementation in MVP (the RFC includes extension points only).

## 4. Decisions (Settled)

- Security gate mode: **Fail-closed** for org skills.
- Org skills persist by default.
- User skills persist by default.
- Org updates apply to new conversations only.
- User fork/customization of org skills is supported and admin-toggleable.

## 5. Current Architecture Mapping

This proposal maps to existing LibreChat components:

- Config loading/validation:
  - `api/server/services/Config/loadCustomConfig.js`
  - `packages/data-provider/src/config.ts`
- Startup config exposure:
  - `api/server/routes/config.js`
- Permissions and ACL:
  - `packages/data-provider/src/permissions.ts`
  - `packages/data-provider/src/accessPermissions.ts`
  - `api/server/services/PermissionService.js`
  - `api/server/routes/roles.js`
- Context instruction composition patterns:
  - `packages/api/src/agents/context.ts`
  - `api/server/services/createRunBody.js`
- Slash command UX in chat:
  - `client/src/hooks/Input/useHandleKeyUp.ts`
  - `client/src/components/Chat/Input/PromptsCommand.tsx`

## 6. Data Model

## 6.1 Skill (mutable metadata + publication state)

Collection: `skills`

Core fields:

- `skillId: string` (stable identifier, unique)
- `scope: 'user' | 'org' | 'global'`
- `ownerId: ObjectId | string` (user or org/project owner)
- `name: string`
- `slug: string`
- `description: string`
- `source: { type: 'upload' | 'git' | 'marketplace', repoUrl?, repoPath?, branch?, commit? }`
- `state: 'candidate' | 'evaluating' | 'approved' | 'published' | 'blocked' | 'archived'`
- `latestVersionId: ObjectId`
- `publishedVersionId: ObjectId | null`
- `forkingAllowed: boolean` (org policy)
- `forkedFromSkillId?: string`
- `createdBy`, `updatedBy`, timestamps

## 6.2 SkillVersion (immutable content)

Collection: `skillVersions`

Core fields:

- `skillId: ObjectId`
- `version: string` (semantic or generated)
- `digest: string` (content hash)
- `frontmatter: object`
- `body: string` (markdown instructions)
- `compatibility: object` (model/endpoint conditions)
- `invocation: { userInvocable: boolean, modelInvocable: boolean }`
- `estimatedTokens: number`
- `evaluation: {
  status: 'pending' | 'pass' | 'fail' | 'error',
  score?: number,
  findings?: Array<{ code: string, severity: 'low' | 'med' | 'high', message: string }>,
  evaluatorName?: string,
  evaluatorModel?: string,
  runId?: string,
  completedAt?: Date
}`
- `publishedAt?: Date`
- timestamps

## 6.3 Conversation Skill Snapshot

Conversation metadata gains immutable references:

- `activeSkillVersionIds: ObjectId[]`
- optional `skillResolutionMeta` (ordering, budget decisions)

This guarantees “org updates affect new conversations only.”

## 7. Config Changes (`librechat.yaml`)

Add a top-level `skills` object to schema validation and app config:

```yaml
skills:
  enabled: true
  sync:
    intervalMinutes: 60
    timeoutSeconds: 30
    maxRepoSizeMB: 50
  repositories:
    - id: acme-core
      url: https://github.com/acme/agent-skills.git
      branch: main
      scope: org
      autoSync: true
      forkingAllowed: true
      requireApproval: true
  limits:
    maxSkillsPerUser: 50
    maxActiveSkillsPerConversation: 5
    maxSkillBodyChars: 20000
    maxSkillTokens: 4000
    maxSkillBudgetPercent: 0.35
  policy:
    failClosed: true
    allowDynamicInjection: false
```

## 8. Sync Mechanism

## 8.1 Ingestion Flow

1. Scheduler/webhook triggers sync per configured repo.
2. Pull/fetch target commit.
3. Discover `SKILL.md` files.
4. Parse frontmatter + markdown body.
5. Normalize + hash content.
6. Create/update `Skill` and append immutable `SkillVersion`.
7. Set state to `evaluating` and enqueue review pipeline.

## 8.2 Publication Flow (Fail-Closed)

A version can be published only if:

- format/schema validation passes,
- static policy checks pass,
- evaluator checks pass,
- and admin approval is recorded (configurable, default required for org).

On timeout or evaluator error: mark `blocked` and do not publish.

## 8.3 Git Update Semantics

- Each commit can create new candidate versions.
- Existing conversations are unchanged (pinned version IDs).
- New conversations resolve latest published version per precedence rules.

## 9. Security Model

## 9.1 Threats

- Malicious skill instructions that attempt policy override or exfiltration.
- Unsafe cross-skill interactions/conflicting directives.
- Token-budget denial (oversized skill payloads).

## 9.2 Controls

- No dynamic content injection support.
- Strict parser and schema validation.
- Static denylist checks (unsafe patterns, prohibited directives).
- Evaluator-based semantic risk scoring.
- Mandatory publish gate (fail-closed).
- Immutable versioning + audit log of approvals.
- Permission checks for create/share/publish/fork operations.

## 9.3 Evaluator Integration (Cisco-style)

Introduce pluggable evaluators:

- `safety-policy-evaluator` (required)
- `prompt-injection-evaluator` (required)
- optional domain evaluators

Evaluator contract:

- Input: full normalized skill content + metadata + org policy profile
- Output: pass/fail/error, score, findings, evidence ID

Publish gate rule:

- If any required evaluator is not `pass`, publishing is denied.

## 10. Permission and ACL Model

## 10.1 Role Permission Type

Add `PermissionTypes.SKILLS` with defaults analogous to prompts/agents:

- `USE`
- `CREATE`
- `SHARE`
- `SHARE_PUBLIC`
- `PUBLISH` (new)
- `FORK` (new)
- `REVIEW` (new)

## 10.2 Resource Type

Add `ResourceType.SKILL` in ACL resource enums and AccessRole records.

Standard access roles:

- `skill_viewer` (VIEW)
- `skill_editor` (VIEW+EDIT)
- `skill_owner` (VIEW+EDIT+DELETE+SHARE)
- `skill_publisher` (publish capability via role permission)

## 10.3 Reuse Existing Services

Reuse `PermissionService` for principal grants, effective permission checks, and resource filtering.

## 11. Skill Resolution and Conflict Handling

## 11.1 Precedence

Instruction precedence (highest to lowest):

1. Platform safety/system constraints
2. Org locked skills
3. User forked skills
4. User personal persistent skills
5. Conversation/session invoked skills

If conflict is detected with locked org policy:

- publish is blocked by evaluator or policy gate,
- or invocation is denied with a user-visible error (defense in depth).

## 11.2 No Skill-to-Skill Mutation

Skills are purely instruction modules and cannot mutate or write to other skills.

## 12. Context Window Budget

## 12.1 Budget Rules

- Hard `maxActiveSkillsPerConversation`.
- Hard per-skill token cap.
- Overall skill budget cap as percent of available input context per selected model.

## 12.2 Runtime Algorithm

1. Resolve candidate skills by precedence.
2. Estimate tokens per resolved version.
3. Drop/compact lowest-precedence optional skills until budget is satisfied.
4. If still over budget, reject invocation and return actionable message.

Budget checks run before final prompt assembly.

## 13. Chat Invocation UX

- Add skills command behavior alongside existing slash commands.
- Candidate UX:
  - `/skill <name>` explicit command, or
  - direct `/name` completion in command popover.
- Invocation changes active skills for current conversation/session only (configurable persist toggle).

## 14. API Surface (Proposed)

- `GET /api/skills` list visible skills
- `POST /api/skills` create user skill (upload/paste)
- `GET /api/skills/:id` details + versions
- `PUT /api/skills/:id` update mutable metadata
- `DELETE /api/skills/:id`
- `POST /api/skills/:id/fork`
- `POST /api/skills/:id/evaluate` (admin/reviewer)
- `POST /api/skills/:id/publish` (admin/reviewer with publish permission)
- `POST /api/skills/sync` (admin)
- `PUT /api/skills/preferences` user persistence and defaults
- `POST /api/skills/invoke` conversation activation

## 15. Implementation Plan

## Phase 0: Contracts and Schema

- Add config schema for `skills`.
- Add `PermissionTypes.SKILLS` and `ResourceType.SKILL`.
- Add `Skill` and `SkillVersion` models.

## Phase 1: Sync Engine

- Build repo poller/webhook endpoints.
- Parse SKILL.md and persist versions.
- Add candidate/evaluating lifecycle.

## Phase 2: Security and Evaluation

- Implement static policy checks.
- Implement evaluator runner interface + required gates.
- Add admin review queue and publish/block actions.

## Phase 3: Runtime Integration

- Add skill resolution service with precedence + budget.
- Add conversation snapshot pinning.
- Inject resolved skills into instruction composition path.

## Phase 4: UI

- Admin screens: repo config, review queue, findings, publish controls.
- User screens: my skills, org skills, fork flow, default activations.
- Chat slash invocation and active skill indicators.

## Phase 5: Hardening and Rollout

- E2E tests for sync, evaluator failures, publish flows, runtime budget enforcement.
- Observability: sync outcomes, evaluator metrics, blocked publish reasons.
- Gradual rollout flags: config-gated by instance/org.

## 16. Migration and Backward Compatibility

- No breaking change to existing prompts/agents.
- Existing conversations remain unchanged.
- New fields are additive and behind config feature flag.

## 17. Testing Strategy

- Unit:
  - parser/validation,
  - precedence resolver,
  - budget algorithm,
  - evaluator gate transitions.
- Integration:
  - repo sync -> evaluate -> publish lifecycle,
  - ACL checks for skill CRUD/publish/fork.
- E2E:
  - slash invocation,
  - conversation pinning across org updates,
  - fail-closed behavior on evaluator timeout/error.

## 18. Observability and Audit

Track and persist:

- Sync runs: repo, commit, discovered skills, changed versions.
- Evaluation runs: evaluator, latency, result, findings.
- Publish actions: actor, reason, version, timestamp.
- Runtime resolution: active versions, dropped skills due to budget.

## 19. Open Questions

- Should org admins be allowed to mark a repo as “trusted fast path” (still fail-closed but auto-approve when evaluator fully passes)?
- Should user forks auto-rebase visibility be provided (notification only, no auto-merge)?
- Should invocation support one-shot mode (`/skill name once`) in MVP?

## 20. Acceptance Criteria (MVP)

- Org repo sync imports SKILL.md to candidate versions.
- Evaluator + policy gates block publication on any required check failure.
- Admin can publish approved versions.
- Users can activate org/user skills and invoke via chat command.
- Skills are pinned per conversation; org updates do not alter existing conversations.
- Dynamic content injection remains unsupported.
