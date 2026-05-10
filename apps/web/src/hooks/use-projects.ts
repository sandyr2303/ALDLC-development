import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { projectsApi } from '@/lib/api'
import type { Project } from '@/types/api'

export const projectKeys = {
  all: ['projects'] as const,
  lists: () => [...projectKeys.all, 'list'] as const,
  list: (params: Record<string, unknown>) => [...projectKeys.lists(), params] as const,
  details: () => [...projectKeys.all, 'detail'] as const,
  detail: (id: string) => [...projectKeys.details(), id] as const,
  knowledge: (id: string) => [...projectKeys.detail(id), 'knowledge'] as const,
  rules: (id: string) => [...projectKeys.detail(id), 'rules'] as const,
}

export function useProjects(params?: { page?: number; pageSize?: number; status?: string }) {
  return useQuery({
    queryKey: projectKeys.list(params ?? {}),
    queryFn: () => projectsApi.list(params),
    staleTime: 30_000,
  })
}

export function useProject(id: string) {
  return useQuery({
    queryKey: projectKeys.detail(id),
    queryFn: () => projectsApi.get(id),
    enabled: !!id,
    staleTime: 15_000,
  })
}

export function useProjectKnowledge(id: string, params?: { page?: number; pageSize?: number }) {
  return useQuery({
    queryKey: projectKeys.knowledge(id),
    queryFn: () => projectsApi.getKnowledge(id, params),
    enabled: !!id,
    staleTime: 60_000,
  })
}

export function useProjectRules(id: string) {
  return useQuery({
    queryKey: projectKeys.rules(id),
    queryFn: () => projectsApi.getRules(id),
    enabled: !!id,
    staleTime: 60_000,
  })
}

export function useCreateProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Partial<Project>) => projectsApi.create(data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectKeys.lists() })
    },
  })
}

export function useUpdateProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Project> }) =>
      projectsApi.update(id, data),
    onSuccess: (_, { id }) => {
      void qc.invalidateQueries({ queryKey: projectKeys.detail(id) })
      void qc.invalidateQueries({ queryKey: projectKeys.lists() })
    },
  })
}

export function useTriggerIndex() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => projectsApi.triggerIndex(id),
    onSuccess: (_, id) => {
      void qc.invalidateQueries({ queryKey: projectKeys.detail(id) })
    },
  })
}
