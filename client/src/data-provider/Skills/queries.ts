import { QueryKeys, dataService } from 'librechat-data-provider';
import { useQuery } from '@tanstack/react-query';
import type { UseQueryOptions, QueryObserverResult } from '@tanstack/react-query';
import type {
  SkillDetailResponse,
  SkillListResponse,
  SkillPreferencesResponse,
  SkillReviewEvidenceResponse,
  SkillReviewQueueResponse,
  SkillRepositoriesResponse,
} from 'librechat-data-provider';

export const useSkillsQuery = (
  config?: UseQueryOptions<SkillListResponse>,
): QueryObserverResult<SkillListResponse> => {
  return useQuery<SkillListResponse>([QueryKeys.skills], () => dataService.listSkills(), {
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    ...config,
  });
};

export const useSkillPreferencesQuery = (
  config?: UseQueryOptions<SkillPreferencesResponse>,
): QueryObserverResult<SkillPreferencesResponse> => {
  return useQuery<SkillPreferencesResponse>(
    [QueryKeys.skillPreferences],
    () => dataService.getSkillPreferences(),
    {
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      ...config,
    },
  );
};

export const useSkillQuery = (
  id: string,
  config?: UseQueryOptions<SkillDetailResponse>,
): QueryObserverResult<SkillDetailResponse> => {
  return useQuery<SkillDetailResponse>([QueryKeys.skill, id], () => dataService.getSkill(id), {
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    ...config,
    enabled: Boolean(id) && (config?.enabled ?? true),
  });
};

export const useSkillReviewQueueQuery = (
  limit?: number,
  config?: UseQueryOptions<SkillReviewQueueResponse>,
): QueryObserverResult<SkillReviewQueueResponse> => {
  return useQuery<SkillReviewQueueResponse>(
    [QueryKeys.skillReviewQueue, limit ?? 100],
    () => dataService.listSkillReviewQueue(limit),
    {
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      ...config,
    },
  );
};

export const useSkillReviewEvidenceQuery = (
  id: string,
  config?: UseQueryOptions<SkillReviewEvidenceResponse>,
): QueryObserverResult<SkillReviewEvidenceResponse> => {
  return useQuery<SkillReviewEvidenceResponse>(
    [QueryKeys.skillReviewEvidence, id],
    () => dataService.getSkillReviewEvidence(id),
    {
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      ...config,
      enabled: Boolean(id) && (config?.enabled ?? true),
    },
  );
};

export const useSkillRepositoriesQuery = (
  config?: UseQueryOptions<SkillRepositoriesResponse>,
): QueryObserverResult<SkillRepositoriesResponse> => {
  return useQuery<SkillRepositoriesResponse>(
    [QueryKeys.skillRepositories],
    () => dataService.listSkillRepositories(),
    {
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      ...config,
    },
  );
};
