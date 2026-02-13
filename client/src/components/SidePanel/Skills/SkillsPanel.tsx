import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, GitFork, ShieldCheck } from 'lucide-react';
import { useRecoilState } from 'recoil';
import { Button, FilterInput, Spinner, TextareaAutosize, Input, useToastContext } from '@librechat/client';
import { PermissionTypes, Permissions, SystemRoles, type SkillRecord } from 'librechat-data-provider';
import {
  useDeleteSkillMutation,
  useForkSkillMutation,
  useGetStartupConfig,
  useSkillRepositoriesQuery,
  useSkillQuery,
  useSkillPreferencesQuery,
  useSkillsQuery,
  useUpdateSkillRepositoryForkPolicyMutation,
  useUpsertSkillMutation,
  useUpdateSkillPreferencesMutation,
} from '~/data-provider';
import { useAuthContext, useHasAccess } from '~/hooks';
import store from '~/store';
import AdminSkillsReviewQueue from './AdminSkillsReviewQueue';

type DraftState = {
  id?: string;
  name: string;
  description: string;
  instructions: string;
};

const emptyDraft: DraftState = {
  name: '',
  description: '',
  instructions: '',
};

function isOrgScoped(skill: SkillRecord) {
  return skill.scope === 'org' || skill.scope === 'global';
}

export default function SkillsPanel() {
  const { showToast } = useToastContext();
  const { user } = useAuthContext();
  const { data: startupConfig } = useGetStartupConfig();
  const skillsEnabled = startupConfig?.skills?.enabled !== false;
  const isAdmin = user?.role === SystemRoles.ADMIN;

  const canCreate = useHasAccess({
    permissionType: PermissionTypes.SKILLS,
    permission: Permissions.CREATE,
  });
  const canFork = useHasAccess({
    permissionType: PermissionTypes.SKILLS,
    permission: Permissions.FORK,
  });
  const canDelete = canCreate;

  const [searchQuery, setSearchQuery] = useState('');
  const [showComposer, setShowComposer] = useState(false);
  const [draft, setDraft] = useState<DraftState>(emptyDraft);
  const [activeSkillIds, setActiveSkillIds] = useRecoilState(store.activeSkillIds);

  const { data, isLoading } = useSkillsQuery({ enabled: skillsEnabled });
  const { data: preferencesData } = useSkillPreferencesQuery({ enabled: skillsEnabled });
  const { data: repositoriesData } = useSkillRepositoriesQuery({
    enabled: skillsEnabled && isAdmin,
  });
  const { data: editDetail } = useSkillQuery(draft.id ?? '', {
    enabled: showComposer && Boolean(draft.id),
  });

  useEffect(() => {
    const incoming = preferencesData?.skillPreferences?.activeSkillIds;
    if (Array.isArray(incoming)) {
      setActiveSkillIds(incoming);
    }
  }, [preferencesData?.skillPreferences?.activeSkillIds, setActiveSkillIds]);

  useEffect(() => {
    if (!draft.id || !editDetail || draft.instructions.trim().length > 0) {
      return;
    }
    const latestVersion =
      editDetail.versions.find((version) => version._id === editDetail.skill.latestVersionId) ??
      editDetail.versions[editDetail.versions.length - 1];
    if (!latestVersion?.body) {
      return;
    }
    setDraft((current) => ({
      ...current,
      instructions: latestVersion.body,
    }));
  }, [draft.id, draft.instructions, editDetail]);

  const upsertMutation = useUpsertSkillMutation({
    onSuccess: () => {
      showToast({
        message: draft.id ? 'Skill updated' : 'Skill created',
        status: 'success',
      });
      setShowComposer(false);
      setDraft(emptyDraft);
    },
    onError: (error) => showToast({ message: error.message, status: 'error' }),
  });

  const deleteMutation = useDeleteSkillMutation({
    onSuccess: () => showToast({ message: 'Skill deleted', status: 'success' }),
    onError: (error) => showToast({ message: error.message, status: 'error' }),
  });

  const forkMutation = useForkSkillMutation({
    onSuccess: () => showToast({ message: 'Skill forked into your workspace', status: 'success' }),
    onError: (error) => showToast({ message: error.message, status: 'error' }),
  });

  const updatePreferencesMutation = useUpdateSkillPreferencesMutation({
    onError: (error) => showToast({ message: error.message, status: 'error' }),
  });
  const updateRepoForkPolicyMutation = useUpdateSkillRepositoryForkPolicyMutation({
    onSuccess: () => showToast({ message: 'Fork policy updated', status: 'success' }),
    onError: (error) => showToast({ message: error.message, status: 'error' }),
  });

  const visibleSkills = useMemo(() => {
    const skills = data?.skills ?? [];
    if (!searchQuery.trim()) {
      return skills;
    }
    const query = searchQuery.toLowerCase();
    return skills.filter((skill) => {
      return (
        skill.name.toLowerCase().includes(query) ||
        skill.skillId.toLowerCase().includes(query) ||
        (skill.description ?? '').toLowerCase().includes(query)
      );
    });
  }, [data?.skills, searchQuery]);

  const toggleSkill = (skillId: string) => {
    const exists = activeSkillIds.includes(skillId);
    const next = exists ? activeSkillIds.filter((id) => id !== skillId) : [...activeSkillIds, skillId];
    setActiveSkillIds(next);
    updatePreferencesMutation.mutate({ activeSkillIds: next });
  };

  const onEdit = (skill: SkillRecord) => {
    setDraft({
      id: skill.skillId,
      name: skill.name,
      description: skill.description ?? '',
      instructions: '',
    });
    setShowComposer(true);
  };

  const onSave = () => {
    const payload = {
      name: draft.name,
      description: draft.description,
      instructions: draft.instructions,
    };
    if (!payload.name.trim() || !payload.instructions.trim()) {
      showToast({ message: 'Name and instructions are required', status: 'error' });
      return;
    }
    upsertMutation.mutate({
      id: draft.id,
      payload,
    });
  };

  if (!skillsEnabled) {
    return (
      <div className="mt-2 rounded-lg border border-border-light p-3 text-xs text-text-secondary">
        Skills are disabled by server configuration.
      </div>
    );
  }

  return (
    <div className="mt-2 flex h-full flex-col gap-2">
      <div className="flex items-center gap-2">
        <FilterInput
          inputId="skills-filter"
          label="Filter skills"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          containerClassName="flex-1"
        />
        {canCreate && (
          <Button
            variant="outline"
            size="icon"
            className="shrink-0 bg-transparent"
            aria-label="Create skill"
            onClick={() => {
              setDraft(emptyDraft);
              setShowComposer(true);
            }}
          >
            <Plus className="size-4" />
          </Button>
        )}
      </div>

      {showComposer && (
        <div className="space-y-2 rounded-lg border border-border-light bg-surface-secondary p-2">
          <Input
            value={draft.name}
            placeholder="Skill name"
            onChange={(e) => setDraft((current) => ({ ...current, name: e.target.value }))}
          />
          <Input
            value={draft.description}
            placeholder="Short description"
            onChange={(e) => setDraft((current) => ({ ...current, description: e.target.value }))}
          />
          <TextareaAutosize
            minRows={6}
            value={draft.instructions}
            placeholder="Skill instructions"
            className="w-full rounded-md border border-border-light bg-token-main-surface-primary p-2 text-sm"
            onChange={(e) => setDraft((current) => ({ ...current, instructions: e.target.value }))}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setShowComposer(false);
                setDraft(emptyDraft);
              }}
            >
              Cancel
            </Button>
            <Button
              variant="submit"
              size="sm"
              disabled={upsertMutation.isLoading}
              onClick={onSave}
            >
              {draft.id ? 'Save' : 'Create'}
            </Button>
          </div>
        </div>
      )}

      {isAdmin && (
        <div className="space-y-2 rounded-lg border border-border-light bg-surface-secondary p-2">
          <div>
            <p className="text-sm font-medium text-text-primary">Repository fork policy</p>
            <p className="text-xs text-text-secondary">
              Toggle whether org users can fork skills from each synced repository.
            </p>
          </div>
          {(repositoriesData?.repositories ?? []).length === 0 ? (
            <p className="text-xs text-text-secondary">No repositories configured.</p>
          ) : (
            <div className="space-y-2">
              {(repositoriesData?.repositories ?? []).map((repo) => (
                <div
                  key={repo.id}
                  className="flex items-center justify-between rounded-md border border-border-light px-2 py-1.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm text-text-primary">{repo.id}</p>
                    <p className="text-xs text-text-secondary">
                      scope: {repo.scope ?? 'org'} • approval: {repo.requireApproval === false ? 'optional' : 'required'}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    disabled={updateRepoForkPolicyMutation.isLoading}
                    onClick={() =>
                      updateRepoForkPolicyMutation.mutate({
                        repoId: repo.id,
                        forkingAllowed: repo.forkingAllowed === false,
                      })
                    }
                  >
                    {repo.forkingAllowed === false ? 'Enable forking' : 'Disable forking'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-6">
          <Spinner />
        </div>
      ) : (
        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {visibleSkills.map((skill) => {
            const active = activeSkillIds.includes(skill.skillId);
            return (
              <div
                key={skill.skillId}
                className="rounded-lg border border-border-light bg-surface-secondary p-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text-primary">{skill.name}</p>
                    <p className="text-xs text-text-secondary">
                      {skill.scope} • {skill.state}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      onClick={() => toggleSkill(skill.skillId)}
                    >
                      {active ? 'Deactivate' : 'Activate'}
                    </Button>
                    {canCreate && skill.scope === 'user' && (
                      <Button
                        size="icon"
                        variant="outline"
                        className="size-7"
                        onClick={() => onEdit(skill)}
                        aria-label="Edit skill"
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                    )}
                    {canFork && isOrgScoped(skill) && skill.forkingAllowed !== false && (
                      <Button
                        size="icon"
                        variant="outline"
                        className="size-7"
                        onClick={() => forkMutation.mutate({ id: skill.skillId })}
                        aria-label="Fork skill"
                      >
                        <GitFork className="size-3.5" />
                      </Button>
                    )}
                    {canDelete && skill.scope === 'user' && (
                      <Button
                        size="icon"
                        variant="outline"
                        className="size-7"
                        onClick={() => {
                          if (!window.confirm(`Delete skill "${skill.name}"?`)) {
                            return;
                          }
                          deleteMutation.mutate({ id: skill.skillId });
                        }}
                        aria-label="Delete skill"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-xs text-text-secondary">{skill.description ?? 'No description'}</p>
                {isOrgScoped(skill) && (
                  <div className="mt-2 flex items-center gap-1 text-xs text-text-secondary">
                    <ShieldCheck className="size-3.5" />
                    <span>
                      Org provenance. Review status: {skill.state}.
                      {skill.forkingAllowed === false ? ' Forking is disabled by admin policy.' : ''}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
          {visibleSkills.length === 0 && (
            <p className="rounded-lg border border-border-light p-3 text-xs text-text-secondary">
              No skills found.
            </p>
          )}
        </div>
      )}

      <AdminSkillsReviewQueue />
    </div>
  );
}
