import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { buildApi } from '@/lib/api'
import type { BuildTask } from '@/types/api'

export const taskKeys = {
  all: ['tasks'] as const,
  lists: () => [...taskKeys.all, 'list'] as const,
  list: (params: Record<string, unknown>) => [...taskKeys.lists(), params] as const,
  details: () => [...taskKeys.all, 'detail'] as const,
  detail: (id: string) => [...taskKeys.details(), id] as const,
}

export function useTasks(params?: {
  projectId?: string
  status?: string
  page?: number
  pageSize?: number
}) {
  return useQuery({
    queryKey: taskKeys.list(params ?? {}),
    queryFn: () => buildApi.listTasks(params),
    staleTime: 10_000,
    refetchInterval: 15_000,
  })
}

export function useTask(id: string) {
  return useQuery({
    queryKey: taskKeys.detail(id),
    queryFn: () => buildApi.getTask(id),
    enabled: !!id,
    staleTime: 5_000,
    refetchInterval: (query) => {
      const data = query.state.data
      if (!data) return false
      const activeStatuses: BuildTask['status'][] = ['running', 'waiting_approval']
      return activeStatuses.includes(data.status) ? 5_000 : false
    },
  })
}

export function useCreateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Partial<BuildTask>) => buildApi.createTask(data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: taskKeys.lists() })
    },
  })
}

export function useRetryTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => buildApi.retryTask(id),
    onSuccess: (_, id) => {
      void qc.invalidateQueries({ queryKey: taskKeys.detail(id) })
      void qc.invalidateQueries({ queryKey: taskKeys.lists() })
    },
  })
}

export function useCancelTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => buildApi.cancelTask(id),
    onSuccess: (_, id) => {
      void qc.invalidateQueries({ queryKey: taskKeys.detail(id) })
      void qc.invalidateQueries({ queryKey: taskKeys.lists() })
    },
  })
}
