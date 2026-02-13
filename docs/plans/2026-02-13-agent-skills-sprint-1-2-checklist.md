# Agent Skills Sprint 1-2 Checklist

- Date: 2026-02-13
- Scope: Execute Milestones M0 and M1 in strict dependency order.
- Source backlog: `/Users/matthewmcguire-air/Documents/librechat skills/LibreChat/docs/plans/2026-02-13-agent-skills-implementation-backlog.md`

## Sprint 1 (M0 Foundation)

## 1. Contracts and Enums

- [ ] Add `PermissionTypes.SKILLS` and `TSkillsPermissions`.
- [ ] Add `Permissions.PUBLISH`, `Permissions.FORK`, `Permissions.REVIEW`.
- [ ] Add `ResourceType.SKILL` and `AccessRoleIds.SKILL_*`.
- [ ] Wire skill permission updates in roles API (`/api/roles/:roleName/skills`).

## 2. Config Schema

- [ ] Add top-level `skills` block to config schema.
- [ ] Add interface-level `skills` permissions object.
- [ ] Surface `skills` defaults through app interface loading.
- [ ] Update `librechat.example.yaml` with skills config example.

## 3. Data Schemas

- [ ] Add `Skill` schema/model/types.
- [ ] Add `SkillVersion` schema/model/types.
- [ ] Export new schema/model/type symbols from index files.

## 4. Access Control Plumbing

- [ ] Extend access role seed defaults for `skill_viewer|editor|owner`.
- [ ] Extend access role schema enum for `skill` resource type.
- [ ] Extend API/client resource maps to include `ResourceType.SKILL`.

## 5. Validation and Smoke Tests

- [ ] `npm run build:packages` (or equivalent workspace build)
- [ ] Run targeted tests:
- `packages/data-provider` permissions/config tests
- `packages/data-schemas` model/schema tests
- roles and access-permissions route tests

## Sprint 2 (M1 Sync Pipeline)

## 6. SKILL.md Ingestion Core

- [ ] Create SKILL.md parser and normalizer service.
- [ ] Create digest/hash service.
- [ ] Add parser unit tests for valid/invalid frontmatter and body limits.

## 7. Repo Sync Engine

- [ ] Add sync service for configured repositories.
- [ ] Add idempotent upsert behavior (no duplicate version by digest).
- [ ] Add sync scheduler bootstrap at startup.

## 8. Candidate Lifecycle

- [ ] Persist candidate versions and state transitions (`candidate -> evaluating`).
- [ ] Add sync audit records (success/failure + reason).

## 9. Admin Sync API

- [ ] Add routes for force sync + status listing.
- [ ] Add permission checks for admin-only operations.
- [ ] Add controller tests for sync endpoints.

## 10. Sprint 2 Exit Checks

- [ ] Force sync from sample repo creates candidate skills.
- [ ] Re-run sync without changes is a no-op.
- [ ] Changed SKILL.md generates a new immutable `SkillVersion`.
- [ ] Sync failures are visible in audit/status API responses.

## Critical Path (Do Not Reorder)

1. Enums and permissions (`SKILLS`, `SKILL`, `SKILL_*` roles)
2. Data schemas (`Skill`, `SkillVersion`)
3. Config schema additions
4. Access role seed updates
5. Sync implementation
6. Admin sync endpoints

## Blockers to Watch

- `Record<ResourceType, ...>` maps will break at compile time until `SKILL` is added.
- Role defaults must include `SKILLS` once `permissionsSchema` includes it.
- Access role seed must include `SKILL_*` roles once `ResourceType.SKILL` exists.
