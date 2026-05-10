import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { requirementsApi } from '@/lib/api'
import type { RequirementSpec } from '@/types/api'

export const specKeys = {
  all: ['specs'] as const,
  lists: () => [...specKeys.all, 'list'] as const,
  list: (params: Record<string, unknown>) => [...specKeys.lists(), params] as const,
  details: () => [...specKeys.all, 'detail'] as const,
  detail: (id: string) => [...specKeys.details(), id] as const,
  sources: (projectId: string) => [...specKeys.all, 'sources', projectId] as const,
}

export function useSpecs(params?: {
  projectId?: string
  status?: string
  page?: number
  pageSize?: number
}) {
  return useQuery({
    queryKey: specKeys.list(params ?? {}),
    queryFn: () => requirementsApi.list(params),
    staleTime: 20_000,
  })
}

export function useSpec(id: string) {
  return useQuery({
    queryKey: specKeys.detail(id),
    queryFn: () => requirementsApi.get(id),
    enabled: !!id,
    staleTime: 15_000,
  })
}

export function useDataSources(projectId: string) {
  return useQuery({
    queryKey: specKeys.sources(projectId),
    queryFn: () => requirementsApi.getSources(projectId),
    enabled: !!projectId,
    staleTime: 30_000,
  })
}

export function useApproveSpec() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => requirementsApi.approve(id),
    onSuccess: (_, id) => {
      void qc.invalidateQueries({ queryKey: specKeys.detail(id) })
      void qc.invalidateQueries({ queryKey: specKeys.lists() })
    },
  })
}

export function useRejectSpec() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      requirementsApi.reject(id, reason),
    onSuccess: (_, { id }) => {
      void qc.invalidateQueries({ queryKey: specKeys.detail(id) })
      void qc.invalidateQueries({ queryKey: specKeys.lists() })
    },
  })
}

export function useCreateSpec() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Partial<RequirementSpec>) => requirementsApi.create(data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: specKeys.lists() })
    },
  })
}

export function useSyncSource() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ projectId, sourceId }: { projectId: string; sourceId: string }) =>
      requirementsApi.syncSource(projectId, sourceId),
    onSuccess: (_, { projectId }) => {
      void qc.invalidateQueries({ queryKey: specKeys.sources(projectId) })
    },
  })
}
