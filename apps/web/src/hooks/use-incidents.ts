import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { monitoringApi } from '@/lib/api'

export const incidentKeys = {
  all: ['incidents'] as const,
  lists: () => [...incidentKeys.all, 'list'] as const,
  list: (params: Record<string, unknown>) => [...incidentKeys.lists(), params] as const,
  details: () => [...incidentKeys.all, 'detail'] as const,
  detail: (id: string) => [...incidentKeys.details(), id] as const,
  events: (id: string) => [...incidentKeys.detail(id), 'events'] as const,
}

export function useIncidents(params?: {
  projectId?: string
  status?: string
  severity?: string
  page?: number
  pageSize?: number
}) {
  return useQuery({
    queryKey: incidentKeys.list(params ?? {}),
    queryFn: () => monitoringApi.listIncidents(params),
    staleTime: 10_000,
    refetchInterval: 20_000,
  })
}

export function useIncident(id: string) {
  return useQuery({
    queryKey: incidentKeys.detail(id),
    queryFn: () => monitoringApi.getIncident(id),
    enabled: !!id,
    staleTime: 5_000,
    refetchInterval: (query) => {
      const data = query.state.data
      if (!data) return false
      const activeStatuses = ['open', 'investigating', 'fixing']
      return activeStatuses.includes(data.status) ? 10_000 : false
    },
  })
}

export function useIncidentEvents(id: string) {
  return useQuery({
    queryKey: incidentKeys.events(id),
    queryFn: () => monitoringApi.getIncidentEvents(id),
    enabled: !!id,
    staleTime: 5_000,
    refetchInterval: 10_000,
  })
}

export function useAcknowledgeIncident() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => monitoringApi.acknowledgeIncident(id),
    onSuccess: (_, id) => {
      void qc.invalidateQueries({ queryKey: incidentKeys.detail(id) })
      void qc.invalidateQueries({ queryKey: incidentKeys.lists() })
    },
  })
}

export function useResolveIncident() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => monitoringApi.resolveIncident(id),
    onSuccess: (_, id) => {
      void qc.invalidateQueries({ queryKey: incidentKeys.detail(id) })
      void qc.invalidateQueries({ queryKey: incidentKeys.lists() })
    },
  })
}
