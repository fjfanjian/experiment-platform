import type { QueueItem, QueueCounts } from '@/types'

const BASE_URL = '/api/v1'
const DEFAULT_TIMEOUT = 30_000

async function request<T>(path: string, options?: RequestInit & { timeout?: number }): Promise<T> {
  const url = `${BASE_URL}${path}`
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)

  try {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...options?.headers },
      signal: controller.signal,
      ...options,
    })
    if (!res.ok) {
      const error = await res.json().catch(() => ({ message: res.statusText }))
      throw new Error(error.message || error.detail || `HTTP ${res.status}`)
    }
    return res.json()
  } finally {
    clearTimeout(timer)
  }
}

// Health
export const healthApi = {
  check: () => request<{ status: string; db: string; version: string }>('/health'),
}

// Dashboard
export const dashboardApi = {
  stats: () => request<Record<string, unknown>>('/dashboard/stats'),
  activity: () => request<unknown[]>('/dashboard/activity'),
}

// Queue
export const queueApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return request<{ items: QueueItem[]; total: number }>(`/queue${qs}`)
  },
  counts: () => request<QueueCounts>('/queue/counts'),
  get: (id: number) => request<{ item: unknown }>(`/queue/${id}`),
  add: (data: Record<string, unknown>) =>
    request<{ item: unknown }>('/queue', { method: 'POST', body: JSON.stringify(data) }),
  delete: (id: number) => request<{ ok: boolean }>(`/queue/${id}`, { method: 'DELETE' }),
  cancel: (id: number, force = false) =>
    request<{ ok: boolean }>(`/queue/${id}/cancel`, { method: 'POST', body: JSON.stringify({ force }) }),
  retry: (id: number, atTop = false) =>
    request<{ item: unknown }>(`/queue/${id}/retry`, { method: 'POST', body: JSON.stringify({ at_top: atTop }) }),
  reorder: (id: number, position: number) =>
    request<{ item: unknown }>(`/queue/${id}/reorder`, { method: 'PUT', body: JSON.stringify({ position }) }),
  log: (id: number, tail?: number) =>
    request<{ lines: string[] }>(`/queue/${id}/log${tail ? '?tail=' + tail : ''}`),
}

// Pipeline
export const pipelineApi = {
  stages: () => request<{ stages: { number: number; name: string; phase: string }[] }>('/pipeline/stages'),
  start: (data: { topic: string; auto_approve?: boolean }) =>
    request<{ run_id: string; status: string; output_dir: string }>('/pipeline/start', { method: 'POST', body: JSON.stringify(data) }),
  stop: () => request<{ status: string }>('/pipeline/stop', { method: 'POST' }),
  status: () => request<{ status: string; run_id?: string; current_stage?: number; current_stage_name?: string }>('/pipeline/status'),
}

// Runs
export const runsApi = {
  list: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : ''
    return request<{ runs: unknown[]; total: number }>(`/runs${qs}`)
  },
  get: (runId: string) => request<Record<string, unknown>>(`/runs/${runId}`),
  logs: (runId: string, tail?: number) =>
    request<{ lines: string[]; total_lines: number }>(`/runs/${runId}/logs${tail ? '?tail=' + tail : ''}`),
  artifacts: (runId: string) =>
    request<{ run_id: string; tree: { name: string; path: string; type: string; children?: unknown[] } }>(`/runs/${runId}/artifacts`),
  artifact: (runId: string, path: string) =>
    request<{ path: string; mime_type: string; content: string; encoding?: string }>(`/runs/${runId}/artifacts/${path}`),
  metrics: (runId: string) => request<{ run_id: string; metrics: unknown }>(`/runs/${runId}/metrics`),
  hitl: (runId: string) => request<{ run_id: string; session: unknown; waiting: unknown }>(`/runs/${runId}/hitl`),
}

// Daemon
export const daemonApi = {
  status: () => request<{ running: boolean; pid: number | null }>('/daemon/status'),
  start: () => request<{ ok: boolean; pid?: number }>('/daemon/start', { method: 'POST' }),
  stop: () => request<{ ok: boolean }>('/daemon/stop', { method: 'POST' }),
}

// Config field types (mirrors AutoResearchClaw backend)
export type FieldType = 'string' | 'int' | 'float' | 'boolean' | 'select' | 'password' | 'taglist' | 'text'

export interface FieldMeta {
  group: string
  label: string
  type: FieldType
  required: boolean
  options?: string[]
  min?: number
  max?: number
  step?: number
  sensitive?: boolean
  placeholder?: string
  default?: unknown
}

export interface ConfigGroup {
  key: string
  label: string
}

export interface ConfigFieldsResponse {
  groups: ConfigGroup[]
  fields: Record<string, FieldMeta>
}

export interface FullConfigResponse {
  config_path: string
  config: Record<string, unknown>
}

export interface ConfigSaveResponse {
  success: boolean
  message: string
  config_path: string
}

export const configApi = {
  get: () => request<Record<string, unknown>>('/config'),
  update: (data: Record<string, unknown>) =>
    request<Record<string, unknown>>('/config', { method: 'PUT', body: JSON.stringify(data) }),
  fields: () => request<ConfigFieldsResponse>('/config/fields'),
  full: () => request<FullConfigResponse>('/config/full'),
  save: (data: Record<string, unknown>) =>
    request<ConfigSaveResponse>('/config/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),
}

// Resources
export const resourcesApi = {
  list: () => request<unknown[]>('/resources'),
  tmuxSessions: () => request<unknown[]>('/resources/tmux'),
  sandboxes: () => request<unknown[]>('/resources/sandboxes'),
}

// External Services
export interface ServiceHealth {
  name: string
  display_name: string
  description: string
  service_type: string
  url: string
  reachable: boolean
  status: string
  error?: string
  // experiment-queue specific
  engine_running?: boolean
  counts?: Record<string, number>
  running_item?: Record<string, unknown> | null
  // AutoResearchClaw specific
  version?: string
  active_connections?: number
  pipeline?: Record<string, unknown> | null
  projects?: Record<string, unknown> | null
  // generic extras
  [key: string]: unknown
}

export const servicesApi = {
  list: () => request<{ services: ServiceHealth[]; total: number }>('/services'),
  get: (name: string) => request<ServiceHealth>(`/services/${encodeURIComponent(name)}`),
  proxy: (name: string, path: string) =>
    request<unknown>(`/services/${encodeURIComponent(name)}/proxy/${path}`),
}

