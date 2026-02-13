import { useMemo } from 'react';
import { Button, Spinner, useToastContext } from '@librechat/client';
import { PermissionTypes, Permissions, type SkillRecord } from 'librechat-data-provider';
import {
  useEvaluateSkillMutation,
  usePublishSkillMutation,
  useSkillReviewQueueQuery,
} from '~/data-provider';
import { useHasAccess } from '~/hooks';

function queueFilter(skill: SkillRecord) {
  return ['candidate', 'evaluating', 'approved', 'blocked'].includes(skill.state);
}

export default function AdminSkillsReviewQueue() {
  const { showToast } = useToastContext();
  const canReview = useHasAccess({
    permissionType: PermissionTypes.SKILLS,
    permission: Permissions.REVIEW,
  });
  const canPublish = useHasAccess({
    permissionType: PermissionTypes.SKILLS,
    permission: Permissions.PUBLISH,
  });

  const { data, isLoading } = useSkillReviewQueueQuery(100, {
    enabled: canReview || canPublish,
  });

  const evaluateMutation = useEvaluateSkillMutation({
    onSuccess: () => showToast({ message: 'Skill evaluation completed', status: 'success' }),
    onError: (error) => showToast({ message: error.message, status: 'error' }),
  });

  const publishMutation = usePublishSkillMutation({
    onSuccess: () => showToast({ message: 'Skill published', status: 'success' }),
    onError: (error) => showToast({ message: error.message, status: 'error' }),
  });

  const queue = useMemo(
    () => (data?.skills ?? []).filter(queueFilter),
    [data?.skills],
  );

  if (!canReview && !canPublish) {
    return null;
  }

  return (
    <div className="mt-3 space-y-2 border-t border-border-light pt-3">
      <h3 className="text-sm font-semibold text-text-primary">Admin review queue</h3>
      <p className="text-xs text-text-secondary">
        Org skills are fail-closed. Publish is blocked until required evaluations pass.
      </p>

      {isLoading ? (
        <div className="flex items-center justify-center p-3">
          <Spinner />
        </div>
      ) : queue.length === 0 ? (
        <p className="text-xs text-text-secondary">No skills currently require review.</p>
      ) : (
        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {queue.map((skill) => (
            <div
              key={skill.skillId}
              className="rounded-lg border border-border-light bg-surface-secondary px-2 py-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-text-primary">{skill.name}</p>
                  <p className="text-xs text-text-secondary">
                    {skill.skillId} • state: {skill.state}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {canReview && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      disabled={evaluateMutation.isLoading}
                      onClick={() => evaluateMutation.mutate({ id: skill.skillId })}
                    >
                      Evaluate
                    </Button>
                  )}
                  {canPublish && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      disabled={publishMutation.isLoading}
                      onClick={() => publishMutation.mutate({ id: skill.skillId })}
                    >
                      Publish
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
