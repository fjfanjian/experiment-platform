// Queue types (from experiment-queue)
export interface QueueItem {
  id: number
  queue_name: string
  name: string | null
  command: string
  working_dir: string | null
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'interrupted'
  priority: number
  tags: Record<string, string> | null
  metadata_json: Record<string, unknown> | null
  queue_order: number
  conda_env: string | null
  run_id: string | null
  logs_path: string | null
  pid: number | null
  created_by: string
  started_at: string | null
  completed_at: string | null
  created_at: string
}

export interface QueueCounts {
  pending: number
  running: number
  completed: number
  failed: number
  cancelled: number
  interrupted: number
}

// Pipeline types (from AutoResearchClaw)
export type RunStatus = 'created' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled'
export type StageStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped'

export interface ResearchRun {
  id: number
  run_id: string
  topic: string
  status: RunStatus
  current_stage: number
  total_stages: number
  checkpoint_json: Record<string, unknown> | null
  config_yaml: string | null
  artifacts_path: string | null
  created_at: string
  started_at: string | null
  completed_at: string | null
}

export interface PipelineStage {
  id: number
  run_id: string
  stage_number: number
  stage_name: string
  status: StageStatus
  result_json: Record<string, unknown> | null
  log_path: string | null
  error_message: string | null
  started_at: string | null
  completed_at: string | null
}

// Unified experiment types
export type ExperimentSourceType = 'queue' | 'pipeline'

export interface ExperimentSummary {
  id: number
  source_type: ExperimentSourceType
  source_id: string
  name: string
  status: string
  tags: Record<string, string> | null
  started_at: string | null
  completed_at: string | null
  created_at: string
}

// Resource types
export type ResourceType = 'gpu' | 'cpu' | 'remote_ssh' | 'colab' | 'docker'
export type ResourceStatus = 'available' | 'in_use' | 'offline' | 'reserved'

export interface ComputeResource {
  id: number
  resource_type: ResourceType
  name: string
  hostname: string | null
  gpu_model: string | null
  gpu_count: number
  gpu_memory_mb: number
  cpu_cores: number
  ram_gb: number
  status: ResourceStatus
  metadata_json: Record<string, unknown> | null
  last_heartbeat: string | null
}

export interface TmuxSession {
  id: number
  session_name: string
  queue_item_id: number | null
  run_id: string | null
  status: 'active' | 'dead' | 'unknown'
  pid: number | null
}

// Event types (WebSocket)
export interface EventMessage {
  type: string
  payload: Record<string, unknown>
  timestamp: string
}

// Dashboard
export interface DashboardStats {
  queue: QueueCounts
  pipeline: {
    total_runs: number
    active_runs: number
    completed_runs: number
    failed_runs: number
    papers_generated: number
  }
  resources: {
    total_gpus: number
    available_gpus: number
    active_tmux_sessions: number
    active_sandboxes: number
  }
}

// Health
export interface HealthStatus {
  status: string
  db: string
  version: string
}
