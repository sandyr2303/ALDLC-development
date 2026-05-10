import { useEffect, useRef, useCallback, useState } from 'react'
import type { AgentEvent, AgentRunState, WebSocketMessage } from '@/types/agent-events'

export interface UseAgentStreamOptions {
  projectId?: string
  agentId?: string
  onEvent?: (event: AgentEvent) => void
  enabled?: boolean
}

export interface AgentStreamState {
  connected: boolean
  runs: Map<string, AgentRunState>
  recentEvents: AgentEvent[]
  error: string | null
}

const WS_URL = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/agent-events`
const MAX_RECENT_EVENTS = 100

export function useAgentStream(options: UseAgentStreamOptions = {}) {
  const { projectId, agentId, onEvent, enabled = true } = options
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reconnectAttemptsRef = useRef(0)
  const mountedRef = useRef(true)

  const [state, setState] = useState<AgentStreamState>({
    connected: false,
    runs: new Map(),
    recentEvents: [],
    error: null,
  })

  const connect = useCallback(() => {
    if (!enabled || !mountedRef.current) return

    try {
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws

      ws.onopen = () => {
        if (!mountedRef.current) return
        reconnectAttemptsRef.current = 0
        setState((prev) => ({ ...prev, connected: true, error: null }))

        // Subscribe to events for the given project/agent
        const subscribeMsg: WebSocketMessage = {
          type: 'subscribe',
          payload: { projectId, agentId },
        }
        ws.send(JSON.stringify(subscribeMsg))
      }

      ws.onmessage = (rawMsg: MessageEvent<string>) => {
        if (!mountedRef.current) return
        try {
          const msg = JSON.parse(rawMsg.data) as WebSocketMessage
          if (msg.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong' }))
            return
          }
          if (msg.type === 'event' && msg.payload) {
            const event = msg.payload as AgentEvent
            onEvent?.(event)

            setState((prev) => {
              const newEvents = [event, ...prev.recentEvents].slice(0, MAX_RECENT_EVENTS)
              const newRuns = new Map(prev.runs)

              if (event.type === 'RUN_STARTED') {
                newRuns.set(event.runId, {
                  runId: event.runId,
                  agentId: event.agentId,
                  taskId: event.taskId,
                  status: 'running',
                  stepIndex: 0,
                  totalSteps: 0,
                  totalCostUsd: 0,
                  totalTokens: 0,
                  model: event.model,
                  startedAt: event.timestamp,
                })
              } else if (event.type === 'STEP_STARTED') {
                const run = newRuns.get(event.runId)
                if (run) {
                  newRuns.set(event.runId, {
                    ...run,
                    currentStep: event.stepName,
                    stepIndex: event.stepIndex,
                    totalSteps: event.totalSteps,
                  })
                }
              } else if (event.type === 'COST_UPDATE') {
                const run = newRuns.get(event.runId)
                if (run) {
                  newRuns.set(event.runId, {
                    ...run,
                    totalCostUsd: event.totalCostUsd,
                    totalTokens: event.totalTokens,
                    model: event.model,
                  })
                }
              } else if (event.type === 'RUN_FINISHED') {
                const run = newRuns.get(event.runId)
                if (run) {
                  newRuns.set(event.runId, {
                    ...run,
                    status: 'finished',
                    totalCostUsd: event.totalCostUsd,
                    totalTokens: event.totalTokens,
                  })
                }
              } else if (event.type === 'RUN_ERROR') {
                const run = newRuns.get(event.runId)
                if (run) {
                  newRuns.set(event.runId, { ...run, status: 'error' })
                }
              } else if (event.type === 'APPROVAL_REQUIRED') {
                const run = newRuns.get(event.runId)
                if (run) {
                  newRuns.set(event.runId, { ...run, status: 'waiting_approval' })
                }
              } else if (event.type === 'STATE_SNAPSHOT') {
                newRuns.set(event.runId, event.state)
              }

              return { ...prev, runs: newRuns, recentEvents: newEvents }
            })
          }
        } catch {
          // ignore malformed messages
        }
      }

      ws.onerror = () => {
        if (!mountedRef.current) return
        setState((prev) => ({ ...prev, error: 'WebSocket connection error' }))
      }

      ws.onclose = () => {
        if (!mountedRef.current) return
        setState((prev) => ({ ...prev, connected: false }))

        // Exponential backoff reconnect
        const delay = Math.min(1000 * 2 ** reconnectAttemptsRef.current, 30_000)
        reconnectAttemptsRef.current += 1
        reconnectTimerRef.current = setTimeout(connect, delay)
      }
    } catch (err) {
      setState((prev) => ({
        ...prev,
        error: err instanceof Error ? err.message : 'Failed to connect',
      }))
    }
  }, [enabled, projectId, agentId, onEvent])

  useEffect(() => {
    mountedRef.current = true
    connect()

    return () => {
      mountedRef.current = false
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current)
      }
      if (wsRef.current) {
        wsRef.current.close()
        wsRef.current = null
      }
    }
  }, [connect])

  const sendMessage = useCallback((msg: WebSocketMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg))
    }
  }, [])

  return {
    ...state,
    sendMessage,
    runList: Array.from(state.runs.values()),
  }
}
