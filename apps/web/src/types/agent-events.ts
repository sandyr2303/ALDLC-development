/**
 * AG-UI Protocol event stream types for streaming agent events over WebSocket.
 * Based on the AG-UI (Agent-UI) protocol specification.
 */

export type AgentEventType =
  | 'RUN_STARTED'
  | 'RUN_FINISHED'
  | 'RUN_ERROR'
  | 'STEP_STARTED'
  | 'STEP_FINISHED'
  | 'TEXT_MESSAGE_START'
  | 'TEXT_MESSAGE_CONTENT'
  | 'TEXT_MESSAGE_END'
  | 'TOOL_CALL_START'
  | 'TOOL_CALL_END'
  | 'STATE_SNAPSHOT'
  | 'STATE_DELTA'
  | 'COST_UPDATE'
  | 'APPROVAL_REQUIRED'
  | 'APPROVAL_RESOLVED'

export interface BaseAgentEvent {
  type: AgentEventType
  timestamp: string
  runId: string
  agentId: string
  projectId?: string
}

export interface RunStartedEvent extends BaseAgentEvent {
  type: 'RUN_STARTED'
  taskId: string
  taskType: string
  model: string
}

export interface RunFinishedEvent extends BaseAgentEvent {
  type: 'RUN_FINISHED'
  taskId: string
  totalCostUsd: number
  totalTokens: number
  durationMs: number
}

export interface RunErrorEvent extends BaseAgentEvent {
  type: 'RUN_ERROR'
  taskId: string
  errorCode: string
  errorMessage: string
}

export interface StepStartedEvent extends BaseAgentEvent {
  type: 'STEP_STARTED'
  stepName: string
  stepIndex: number
  totalSteps: number
}

export interface StepFinishedEvent extends BaseAgentEvent {
  type: 'STEP_FINISHED'
  stepName: string
  stepIndex: number
  costUsd: number
  tokensUsed: number
  durationMs: number
}

export interface TextMessageStartEvent extends BaseAgentEvent {
  type: 'TEXT_MESSAGE_START'
  messageId: string
  role: 'assistant' | 'tool'
}

export interface TextMessageContentEvent extends BaseAgentEvent {
  type: 'TEXT_MESSAGE_CONTENT'
  messageId: string
  delta: string
}

export interface TextMessageEndEvent extends BaseAgentEvent {
  type: 'TEXT_MESSAGE_END'
  messageId: string
}

export interface ToolCallStartEvent extends BaseAgentEvent {
  type: 'TOOL_CALL_START'
  toolCallId: string
  toolName: string
  args: Record<string, unknown>
}

export interface ToolCallEndEvent extends BaseAgentEvent {
  type: 'TOOL_CALL_END'
  toolCallId: string
  toolName: string
  result?: unknown
  errorMessage?: string
}

export interface StateSnapshotEvent extends BaseAgentEvent {
  type: 'STATE_SNAPSHOT'
  state: AgentRunState
}

export interface StateDeltaEvent extends BaseAgentEvent {
  type: 'STATE_DELTA'
  delta: Partial<AgentRunState>
}

export interface CostUpdateEvent extends BaseAgentEvent {
  type: 'COST_UPDATE'
  stepCostUsd: number
  totalCostUsd: number
  tokensUsed: number
  totalTokens: number
  model: string
}

export interface ApprovalRequiredEvent extends BaseAgentEvent {
  type: 'APPROVAL_REQUIRED'
  approvalId: string
  title: string
  findings: string
  recommendation: string
  riskLevel: 'low' | 'medium' | 'high' | 'critical'
  confidenceScore: number
  risks: string[]
}

export interface ApprovalResolvedEvent extends BaseAgentEvent {
  type: 'APPROVAL_RESOLVED'
  approvalId: string
  resolution: 'approved' | 'redirected'
  redirectInstructions?: string
}

export type AgentEvent =
  | RunStartedEvent
  | RunFinishedEvent
  | RunErrorEvent
  | StepStartedEvent
  | StepFinishedEvent
  | TextMessageStartEvent
  | TextMessageContentEvent
  | TextMessageEndEvent
  | ToolCallStartEvent
  | ToolCallEndEvent
  | StateSnapshotEvent
  | StateDeltaEvent
  | CostUpdateEvent
  | ApprovalRequiredEvent
  | ApprovalResolvedEvent

export interface AgentRunState {
  runId: string
  agentId: string
  taskId: string
  status: 'running' | 'finished' | 'error' | 'waiting_approval'
  currentStep?: string
  stepIndex: number
  totalSteps: number
  totalCostUsd: number
  totalTokens: number
  model: string
  startedAt: string
  estimatedCompletionAt?: string
}

export interface WebSocketMessage {
  type: 'event' | 'ping' | 'pong' | 'subscribe' | 'unsubscribe'
  payload?: AgentEvent | { projectId?: string; agentId?: string }
}
