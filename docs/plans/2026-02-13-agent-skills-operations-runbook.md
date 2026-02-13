# Agent Skills Operations Runbook

- Date: 2026-02-13
- Scope: Production operation of org/user Agent Skills in LibreChat.

## 1. Preflight Setup

1. Enable `skills.enabled: true` in `librechat.yaml`.
2. Configure at least one `skills.repositories` source with a stable `id`.
3. Keep `skills.policy.failClosed: true`.
4. Keep `skills.policy.allowDynamicInjection: false`.
5. Confirm role permissions for `PermissionTypes.SKILLS` include only intended roles.
6. Optionally stage rollout with `skills.rollout.roles`.

## 2. Sync Operations

1. Trigger sync: `POST /api/skills/sync` (admin).
2. Inspect recent sync runs: `GET /api/skills/sync/runs`.
3. If repo fetch fails, validate:
   - repo URL/branch availability
   - outbound network policy
   - `skills.sync.timeoutSeconds`
   - `skills.sync.maxRepoSizeMB`

## 3. Review and Publish

1. Open review queue: `GET /api/skills/review/queue`.
2. Evaluate candidate: `POST /api/skills/:id/evaluate`.
3. Publish only passing versions: `POST /api/skills/:id/publish`.
4. Fail-closed behavior:
   - publish is blocked on `fail`/`error`/missing evaluation.

## 4. Runtime Monitoring

Track these event families in logs/audit:

1. `sync` events: per-repo success/error/skipped/blocked.
2. `evaluation` events: pass/fail, finding count, reviewer ID.
3. `publish` events: blocked/published, reviewer ID.
4. `runtime` events: pinned/resolved/blocked, dropped skill count, budget usage.

## 5. Incident Response

### 5.1 Malicious or risky skill published

1. Set skill state to blocked (or unpublish via admin workflow).
2. Disable forking at repo level:
   - `PUT /api/skills/repositories/:repoId/fork-policy` with `forkingAllowed=false`.
3. Trigger sync to re-evaluate upstream versions.
4. Review recent `evaluation` and `publish` audit events.

### 5.2 Evaluator outage or instability

1. Keep fail-closed behavior enabled.
2. Pause publishing operations until evaluator health recovers.
3. Continue sync ingestion; candidates can remain queued.

### 5.3 Runtime budget failures

1. Inspect runtime audit for dropped/blocked reasons.
2. Adjust limits conservatively:
   - `maxActiveSkillsPerConversation`
   - `maxSkillTokens`
   - `maxSkillBudgetPercent`

## 6. Rollback

1. Immediate stop: set `skills.enabled: false`.
2. Role-targeted stop: set `skills.rollout.enabled: false` or narrow `skills.rollout.roles`.
3. Force cache refresh/restart instance after config changes.
4. Verify `/api/config` startup payload reflects updated skills settings.

## 7. Migration Script

To backfill missing org/global `forkingAllowed` flags:

```bash
node config/migrate-skills-defaults.js --dry-run
node config/migrate-skills-defaults.js
```

Use dry-run first in production.
