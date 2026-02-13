import { MutationKeys, QueryKeys, dataService } from 'librechat-data-provider';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationOptions } from '@tanstack/react-query';
import type {
  SkillDetailResponse,
  SkillEvaluateResponse,
  SkillPreferencesResponse,
  SkillPublishResponse,
  SkillRecord,
  SkillVersionRecord,
  SkillInvokeVariables,
  SkillPreferencesVariables,
} from 'librechat-data-provider';

type SkillUpsertPayload = {
  content?: string;
  instructions?: string;
  name?: string;
  description?: string;
  version?: string;
  compatibility?: Record<string, unknown>;
};

type SkillUpsertVariables = {
  id?: string;
  payload: SkillUpsertPayload;
};

export const useInvokeSkillMutation = (
  options?: UseMutationOptions<
    { skillId: string; activeSkillIds: string[]; persisted: boolean },
    Error,
    SkillInvokeVariables
  >,
) => {
  const queryClient = useQueryClient();

  return useMutation(
    [MutationKeys.invokeSkill],
    (variables: SkillInvokeVariables) => dataService.invokeSkill(variables),
    {
      ...options,
      onSuccess: (data, variables, context) => {
        queryClient.invalidateQueries([QueryKeys.skillPreferences]);
        queryClient.invalidateQueries([QueryKeys.conversation, variables.conversationId]);
        options?.onSuccess?.(data, variables, context);
      },
    },
  );
};

export const useUpdateSkillPreferencesMutation = (
  options?: UseMutationOptions<SkillPreferencesResponse, Error, SkillPreferencesVariables>,
) => {
  const queryClient = useQueryClient();

  return useMutation(
    (variables: SkillPreferencesVariables) => dataService.updateSkillPreferences(variables),
    {
      ...options,
      onSuccess: (data, variables, context) => {
        queryClient.invalidateQueries([QueryKeys.skillPreferences]);
        options?.onSuccess?.(data, variables, context);
      },
    },
  );
};

export const useUpsertSkillMutation = (
  options?: UseMutationOptions<SkillDetailResponse, Error, SkillUpsertVariables>,
) => {
  const queryClient = useQueryClient();

  return useMutation(
    [MutationKeys.createSkill],
    async (variables: SkillUpsertVariables) => {
      if (variables.id) {
        return dataService.updateSkill(variables.id, variables.payload);
      }
      return dataService.createSkill(variables.payload);
    },
    {
      ...options,
      onSuccess: (data, variables, context) => {
        queryClient.invalidateQueries([QueryKeys.skills]);
        queryClient.invalidateQueries([QueryKeys.skill, data.skill.skillId]);
        options?.onSuccess?.(data, variables, context);
      },
    },
  );
};

export const useDeleteSkillMutation = (
  options?: UseMutationOptions<{ deleted: boolean; skillId: string }, Error, { id: string }>,
) => {
  const queryClient = useQueryClient();

  return useMutation(
    [MutationKeys.deleteSkill],
    (variables: { id: string }) => dataService.deleteSkill(variables.id),
    {
      ...options,
      onSuccess: (data, variables, context) => {
        queryClient.invalidateQueries([QueryKeys.skills]);
        queryClient.invalidateQueries([QueryKeys.skill, data.skillId]);
        queryClient.invalidateQueries([QueryKeys.skillPreferences]);
        options?.onSuccess?.(data, variables, context);
      },
    },
  );
};

export const useForkSkillMutation = (
  options?: UseMutationOptions<
    { skill: SkillRecord; version: SkillVersionRecord; forkedFrom: string },
    Error,
    { id: string }
  >,
) => {
  const queryClient = useQueryClient();

  return useMutation([MutationKeys.forkSkill], (variables: { id: string }) => dataService.forkSkill(variables.id), {
    ...options,
    onSuccess: (data, variables, context) => {
      queryClient.invalidateQueries([QueryKeys.skills]);
      options?.onSuccess?.(data, variables, context);
    },
  });
};

export const useEvaluateSkillMutation = (
  options?: UseMutationOptions<
    SkillEvaluateResponse,
    Error,
    { id: string; versionId?: string }
  >,
) => {
  const queryClient = useQueryClient();

  return useMutation(
    [MutationKeys.evaluateSkill],
    (variables: { id: string; versionId?: string }) =>
      dataService.evaluateSkill(variables.id, { versionId: variables.versionId }),
    {
      ...options,
      onSuccess: (data, variables, context) => {
        queryClient.invalidateQueries([QueryKeys.skills]);
        queryClient.invalidateQueries([QueryKeys.skillReviewQueue]);
        queryClient.invalidateQueries([QueryKeys.skillReviewEvidence, variables.id]);
        options?.onSuccess?.(data, variables, context);
      },
    },
  );
};

export const usePublishSkillMutation = (
  options?: UseMutationOptions<SkillPublishResponse, Error, { id: string; versionId?: string }>,
) => {
  const queryClient = useQueryClient();

  return useMutation(
    [MutationKeys.publishSkill],
    (variables: { id: string; versionId?: string }) =>
      dataService.publishSkill(variables.id, { versionId: variables.versionId }),
    {
      ...options,
      onSuccess: (data, variables, context) => {
        queryClient.invalidateQueries([QueryKeys.skills]);
        queryClient.invalidateQueries([QueryKeys.skillReviewQueue]);
        queryClient.invalidateQueries([QueryKeys.skillReviewEvidence, variables.id]);
        options?.onSuccess?.(data, variables, context);
      },
    },
  );
};

export const useUpdateSkillRepositoryForkPolicyMutation = (
  options?: UseMutationOptions<
    { repoId: string; forkingAllowed: boolean; modifiedSkills: number },
    Error,
    { repoId: string; forkingAllowed: boolean }
  >,
) => {
  const queryClient = useQueryClient();

  return useMutation(
    [MutationKeys.updateSkillRepositoryForkPolicy],
    (variables: { repoId: string; forkingAllowed: boolean }) =>
      dataService.updateSkillRepositoryForkPolicy(variables.repoId, {
        forkingAllowed: variables.forkingAllowed,
      }),
    {
      ...options,
      onSuccess: (data, variables, context) => {
        queryClient.invalidateQueries([QueryKeys.skillRepositories]);
        queryClient.invalidateQueries([QueryKeys.skills]);
        options?.onSuccess?.(data, variables, context);
      },
    },
  );
};
