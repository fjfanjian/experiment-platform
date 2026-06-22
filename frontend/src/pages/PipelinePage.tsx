import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Play, Square, RefreshCw, CheckCircle2, ChevronRight,
  Loader2, FlaskConical, Activity, Zap, AlertTriangle,
  Clock, Filter, ArrowUpDown, ArrowUp, ArrowDown,
  ChevronLeft, Layers, Search, BarChart3, FileText, RotateCcw,
} from 'lucide-react'
import { pipelineApi, runsApi } from '@/api/client'
import { wsClient } from '@/api/ws'
import type { ResearchRun } from '@/types'

/* ------------------------------------------------------------------ */
/*  Constants & helpers                                                */
/* ------------------------------------------------------------------ */
const PAGE_SIZE = 9

type StatusFilter = 'all' | 'running' | 'completed' | 'failed' | 'cancelled'
type SortField = 'created_at' | 'status' | 'current_stage'
type SortDirection = 'asc' | 'desc'

const FILTER_TABS: { key: StatusFilter; label: string; icon: typeof Activity }[] = [
  { key: 'all', label: '全部', icon: Layers },
  { key: 'running', label: '运行中', icon: Activity },
  { key: 'completed', label: '已完成', icon: Zap },
  { key: 'failed', label: '失败', icon: AlertTriangle },
  { key: 'cancelled', label: '已取消', icon: Square },
]

const SORT_OPTIONS: { key: SortField; label: string }[] = [
  { key: 'created_at', label: '创建时间' },
  { key: 'status', label: '状态' },
  { key: 'current_stage', label: '当前阶段' },
]

interface StageInfo {
  number: number
  name: string
  phase: string
}

interface RunStatus {
  status: string
  run_id?: string
  topic?: string
  current_stage?: number
  current_stage_name?: string
  total_stages?: number
  stages_done?: number
  stages_failed?: number
  output_dir?: string
  error?: string
}

function statusLabel(s: string) {
  const map: Record<string, string> = {
    created: '已创建',
    running: '运行中',
    paused: '已暂停',
    completed: '已完成',
    failed: '失败',
    cancelled: '已取消',
  }
  return map[s] || s
}

function statusDotColor(s: string) {
  switch (s) {
    case 'created': return 'bg-slate-400'
    case 'running': return 'bg-sky-400'
    case 'paused': return 'bg-amber-400'
    case 'completed': return 'bg-emerald-400'
    case 'failed': return 'bg-rose-400'
    case 'cancelled': return 'bg-slate-400'
    default: return 'bg-slate-400'
  }
}

function statusRingColor(s: string) {
  switch (s) {
    case 'running': return 'border-sky-500/40 hover:border-sky-400'
    case 'completed': return 'border-emerald-500/30 hover:border-emerald-500/60'
    case 'failed': return 'border-rose-500/30 hover:border-rose-500/60'
    case 'cancelled': return 'border-slate-500/20 hover:border-slate-500/40'
    default: return 'border-[var(--border)]'
  }
}

function statusBadgeClass(s: string) {
  switch (s) {
    case 'running': return 'bg-sky-500/10 text-sky-400 border-sky-500/20'
    case 'completed': return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
    case 'failed': return 'bg-rose-500/10 text-rose-400 border-rose-500/20'
    case 'cancelled': return 'bg-slate-500/10 text-slate-400 border-slate-500/20'
    default: return 'bg-slate-500/10 text-slate-400 border-slate-500/20'
  }
}

function formatTime(t: string | null) {
  if (!t) return '—'
  const d = new Date(t)
  return d.toLocaleString('zh-CN', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

function elapsedSince(start: string | null) {
  if (!start) return ''
  const ms = Date.now() - new Date(start).getTime()
  const sec = Math.floor(ms / 1000)
  if (sec < 60) return `${sec}s`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ${sec % 60}s`
  const hr = Math.floor(min / 60)
  return `${hr}h ${min % 60}m`
}

function getPhaseLabel(phase: string) {
  const labels: Record<string, string> = {
    'A': '规划阶段',
    'B': '检索阶段',
    'C': '筛选阶段',
    'D': '提取阶段',
    'E': '综合阶段',
    'F': '写作阶段',
    'G': '审校阶段',
    'H': '导出阶段',
  }
  return labels[phase] || `阶段组 ${phase}`
}

/* ------------------------------------------------------------------ */
/*  Stat Card                                                          */
/* ------------------------------------------------------------------ */
function StatCard({
  label, value, active, onClick, icon: Icon, accent,
}: {
  label: string
  value: number
  active: boolean
  onClick: () => void
  icon: typeof Activity
  accent: string
}) {
  return (
    <button
      onClick={onClick}
      className={`relative flex flex-col items-start p-4 rounded-2xl border transition-all duration-200 text-left w-full
        ${active
          ? 'bg-[var(--bg-elev)] border-[var(--border-strong)] shadow-themed'
          : 'bg-[var(--bg-elev)]/60 border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elev)]'
        }`}
    >
      <div className={`flex items-center gap-2 mb-2 ${active ? 'text-[var(--text)]' : 'text-[var(--muted)]'}`}>
        <Icon className="w-4 h-4" />
        <span className="text-xs font-semibold tracking-wide uppercase">{label}</span>
      </div>
      <span className={`text-3xl font-extrabold tabular-nums ${accent}`}>
        {value}
      </span>
      {active && (
        <div className={`absolute bottom-0 left-4 right-4 h-0.5 rounded-full ${accent.replace('text-', 'bg-')}`} />
      )}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/*  Running Hero Card                                                  */
/* ------------------------------------------------------------------ */
function RunningHero({
  runStatus, stages, onStop, onViewDetail,
}: {
  runStatus: RunStatus
  stages: StageInfo[]
  onStop: () => void
  onViewDetail: () => void
}) {
  const current = runStatus.current_stage ?? 0
  const total = runStatus.total_stages ?? 23
  const progress = total > 0 ? (current / total) * 100 : 0

  const phaseLabels = useMemo(() => {
    const map: Record<string, string> = {}
    stages.forEach((s) => { map[s.number] = s.phase })
    return map
  }, [stages])

  const currentPhase = phaseLabels[current] || ''

  return (
    <div
      onClick={onViewDetail}
      className="relative overflow-hidden rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/5 to-transparent p-5 cursor-pointer hover:border-sky-400 transition-all duration-200"
      style={{ boxShadow: '0 0 30px rgba(56,189,248,0.08), inset 0 0 0 1px rgba(56,189,248,0.06)' }}
    >
      {/* Animated scanline */}
      <div className="absolute inset-0 pointer-events-none opacity-20"
        style={{
          background: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(56,189,248,0.03) 2px, rgba(56,189,248,0.03) 4px)',
        }}
      />

      <div className="relative">
        {/* Top row */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-sky-500" />
              </span>
              <span className="text-xs font-bold text-sky-400 tracking-wider uppercase">当前研究</span>
              <span className="text-[11px] text-[var(--muted)] font-mono">{runStatus.run_id}</span>
            </div>
            <h2 className="text-base font-bold text-[var(--text)] truncate leading-snug">
              {runStatus.topic || '无主题'}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={onStop}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 transition-colors"
            >
              <Square className="w-3.5 h-3.5" />终止
            </button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs text-sky-400 font-semibold">
              阶段 {current}/{total} · {runStatus.current_stage_name || '执行中'}
            </span>
            <span className="text-[11px] text-[var(--muted)]">
              {currentPhase ? `${getPhaseLabel(currentPhase)}` : ''}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[var(--bg-soft)] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 to-sky-500 transition-all duration-700 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Mini stage pills */}
        {stages.length > 0 && (
          <div className="mt-3 flex gap-1 overflow-x-auto pb-1 scrollbar-thin">
            {stages.map((stage) => {
              const isDone = stage.number < current
              const isActive = stage.number === current
              return (
                <div
                  key={stage.number}
                  className={`flex-shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-medium border transition-colors
                    ${isDone
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : isActive
                        ? 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                        : 'bg-[var(--bg-soft)] text-[var(--muted)] border-[var(--border)]'
                    }`}
                  title={`${stage.number}. ${stage.name}`}
                >
                  {isDone && <CheckCircle2 className="w-3 h-3 inline mr-0.5" />}
                  {isActive && <Loader2 className="w-3 h-3 inline mr-0.5 animate-spin" />}
                  {stage.number}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Phase Timeline (compact)                                           */
/* ------------------------------------------------------------------ */
function PhaseTimeline({
  stages, runStatus,
}: {
  stages: StageInfo[]
  runStatus: RunStatus
}) {
  const current = runStatus.current_stage ?? 0
  const phases = useMemo(() => {
    const map = new Map<string, StageInfo[]>()
    stages.forEach((s) => {
      const list = map.get(s.phase) || []
      list.push(s)
      map.set(s.phase, list)
    })
    return Array.from(map.entries()).sort((a, b) => a[1][0].number - b[1][0].number)
  }, [stages])

  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[var(--muted)]" />
          管线阶段
        </h2>
        <span className="text-xs text-[var(--muted)]">{stages.length} 个阶段 · {phases.length} 个阶段组</span>
      </div>
      <div className="space-y-3">
        {phases.map(([phase, phaseStages]) => {
          const phaseDone = phaseStages.every((s) => s.number < current)
          const phaseActive = phaseStages.some((s) => s.number === current)
          return (
            <div key={phase}>
              <div className="flex items-center gap-2 mb-1.5">
                <div className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold
                  ${phaseDone
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : phaseActive
                      ? 'bg-sky-500/15 text-sky-400'
                      : 'bg-[var(--bg-soft)] text-[var(--muted)]'
                  }`}
                >
                  {phaseDone ? <CheckCircle2 className="w-3 h-3" /> : phase}
                </div>
                <span className="text-xs font-semibold text-[var(--text)]">{getPhaseLabel(phase)}</span>
                <span className="text-[11px] text-[var(--muted)]">({phaseStages.length} 阶段)</span>
              </div>
              <div className="flex flex-wrap gap-1 pl-7">
                {phaseStages.map((stage) => {
                  const isDone = stage.number < current
                  const isActive = stage.number === current
                  return (
                    <div
                      key={stage.number}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-all
                        ${isDone
                          ? 'bg-emerald-500/8 text-emerald-400 border-emerald-500/15'
                          : isActive
                            ? 'bg-sky-500/10 text-sky-400 border-sky-500/30 shadow-[0_0_8px_rgba(56,189,248,0.1)]'
                            : 'bg-[var(--bg-soft)] text-[var(--muted)] border-[var(--border)]'
                        }`}
                      title={`${stage.number}. ${stage.name}`}
                    >
                      <span className="opacity-60 mr-0.5">{stage.number}.</span>
                      {stage.name.replace(/_/g, ' ')}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Run Card                                                           */
/* ------------------------------------------------------------------ */
function RunCard({
  run, onNavigate, onResume,
}: {
  run: ResearchRun
  onNavigate: (runId: string) => void
  onResume: (runId: string) => void
}) {
  const progress = run.total_stages > 0 ? (run.current_stage / run.total_stages) * 100 : 0

  return (
    <div
      onClick={() => onNavigate(run.run_id)}
      className={`group relative flex flex-col p-4 rounded-2xl border bg-[var(--bg-elev)] transition-all duration-200 cursor-pointer
        ${statusRingColor(run.status)}
        hover:shadow-themed hover:-translate-y-0.5
      `}
    >
      {/* Top row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`relative flex h-2 w-2 rounded-full shrink-0 ${statusDotColor(run.status)}`}>
            {run.status === 'running' && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-60" />
            )}
          </span>
          <span className="text-[11px] font-mono text-[var(--muted)] shrink-0">{run.run_id.slice(-12)}</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-md border font-semibold tracking-wide ${statusBadgeClass(run.status)}`}>
            {statusLabel(run.status)}
          </span>
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {['failed', 'cancelled'].includes(run.status) && (
            <button
              onClick={() => onResume(run.run_id)}
              title="恢复"
              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-sky-400 hover:bg-sky-500/10 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Topic */}
      <div className="mt-2.5 text-sm font-semibold text-[var(--text)] truncate leading-snug">
        {run.topic}
      </div>

      {/* Progress bar for non-completed runs */}
      {run.status !== 'completed' && (
        <div className="mt-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] text-[var(--muted)]">阶段 {run.current_stage}/{run.total_stages}</span>
          </div>
          <div className="h-1.5 rounded-full bg-[var(--bg-soft)] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Meta footer */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--muted)]">
        <span className="inline-flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {formatTime(run.created_at)}
        </span>
        {run.started_at && (
          <span className="inline-flex items-center gap-1">
            <Activity className="w-3 h-3" />
            {elapsedSince(run.started_at)}
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <BarChart3 className="w-3 h-3" />
          {run.current_stage}/{run.total_stages}
        </span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Sort Control                                                       */
/* ------------------------------------------------------------------ */
function SortControl({
  field, direction, onChange,
}: {
  field: SortField
  direction: SortDirection
  onChange: (field: SortField, dir: SortDirection) => void
}) {
  return (
    <div className="flex items-center gap-1.5">
      <Filter className="w-3.5 h-3.5 text-[var(--muted)]" />
      <span className="text-xs text-[var(--muted)] mr-1">排序</span>
      {SORT_OPTIONS.map((opt) => {
        const active = field === opt.key
        return (
          <button
            key={opt.key}
            onClick={() => {
              if (active) {
                onChange(opt.key, direction === 'asc' ? 'desc' : 'asc')
              } else {
                onChange(opt.key, 'desc')
              }
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors border
              ${active
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/20'
                : 'bg-transparent text-[var(--muted)] border-transparent hover:border-[var(--border)] hover:text-[var(--text)]'
              }`}
          >
            {opt.label}
            {active && (
              direction === 'desc'
                ? <ArrowDown className="w-3 h-3" />
                : <ArrowUp className="w-3 h-3" />
            )}
            {!active && <ArrowUpDown className="w-3 h-3 opacity-40" />}
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Live Events Panel                                                  */
/* ------------------------------------------------------------------ */
function LiveEventsPanel({ events }: { events: string[] }) {
  if (events.length === 0) return null
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-semibold flex items-center gap-2">
          <Activity className="w-4 h-4 text-[var(--muted)]" />
          实时事件
        </h2>
        <span className="text-[11px] text-[var(--muted)]">{events.length} 条</span>
      </div>
      <div className="max-h-40 overflow-y-auto space-y-1 scrollbar-thin">
        {events.map((e, i) => {
          const isError = e.startsWith('Error:')
          const isComplete = e.includes('completed') || e.includes('COMPLETE')
          const isStart = e.includes('started') || e.includes('STARTED')
          return (
            <div
              key={i}
              className={`text-xs font-mono px-2 py-1 rounded ${
                isError ? 'text-rose-400 bg-rose-500/5'
                  : isComplete ? 'text-emerald-400 bg-emerald-500/5'
                    : isStart ? 'text-sky-400 bg-sky-500/5'
                      : 'text-[var(--muted)]'
              }`}
            >
              {e}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Start Modal                                                        */
/* ------------------------------------------------------------------ */
function StartModal({
  open, topic, onTopicChange, onStart, onClose, loading,
}: {
  open: boolean
  topic: string
  onTopicChange: (v: string) => void
  onStart: () => void
  onClose: () => void
  loading: boolean
}) {
  if (!open) return null
  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="panel p-6 w-full max-w-lg mx-4 animate-[fadeIn_0.2s_ease-out]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] flex items-center justify-center">
            <FlaskConical className="w-5 h-5 text-[var(--primary)]" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[var(--text)]">启动新研究</h2>
            <p className="text-xs text-[var(--muted)]">管线将执行 23 个阶段，从选题到论文生成</p>
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-[var(--muted)] mb-1.5 block">研究主题</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => onTopicChange(e.target.value)}
              placeholder="输入研究主题（例如：面向时间序列预测的注意力机制）"
              className="input-base"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && onStart()}
            />
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[var(--muted)]">
            <Search className="w-3 h-3" />
            <span>系统将自动检索文献、提取知识、综合发现并生成论文</span>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-4">
          <button onClick={onClose} className="btn-secondary">取消</button>
          <button
            onClick={onStart}
            disabled={!topic.trim() || loading}
            className="btn-primary"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            启动管线
          </button>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */
export default function PipelinePage() {
  const navigate = useNavigate()

  const [stages, setStages] = useState<StageInfo[]>([])
  const [runStatus, setRunStatus] = useState<RunStatus>({ status: 'idle' })
  const [runs, setRuns] = useState<ResearchRun[]>([])
  const [totalRuns, setTotalRuns] = useState(0)
  const [topic, setTopic] = useState('')
  const [loading, setLoading] = useState(false)
  const [wsConnected, setWsConnected] = useState(false)
  const [liveEvents, setLiveEvents] = useState<string[]>([])
  const [pageError, setPageError] = useState<string | null>(null)

  // Filter & sort
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [sortField, setSortField] = useState<SortField>('created_at')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [page, setPage] = useState(1)

  // Modals
  const [showStart, setShowStart] = useState(false)

  const fetchData = useCallback(async () => {
    setPageError(null)
    try {
      const [stagesData, statusData, runsData] = await Promise.all([
        pipelineApi.stages(),
        pipelineApi.status(),
        runsApi.list({
          limit: String(PAGE_SIZE),
          offset: String((page - 1) * PAGE_SIZE),
          sort_by: sortField,
          sort_order: sortDir,
          ...(filter !== 'all' ? { status: filter } : {}),
        }),
      ])
      setStages(stagesData.stages)
      setRunStatus(statusData as RunStatus)
      setRuns((runsData.runs as ResearchRun[]) || [])
      setTotalRuns(runsData.total || 0)
    } catch (err) {
      setPageError((err as Error).message || '加载失败')
    }
  }, [page, filter, sortField, sortDir])

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 3000)
    return () => clearInterval(interval)
  }, [fetchData])

  useEffect(() => {
    wsClient.connect()
    const unsub = wsClient.on('*', (event) => {
      if (event.type === 'connected') setWsConnected(true)
      if (event.type.startsWith('pipeline_') || event.type.startsWith('stage_')) {
        setLiveEvents((prev) => [`${event.type}: ${JSON.stringify(event.payload)}`, ...prev].slice(0, 50))
        fetchData()
      }
    })
    return () => {
      unsub()
      wsClient.disconnect()
    }
  }, [fetchData])

  const handleStart = async () => {
    if (!topic.trim()) return
    setLoading(true)
    try {
      await pipelineApi.start({ topic, auto_approve: true })
      setTopic('')
      setShowStart(false)
      await fetchData()
    } catch (e) {
      setLiveEvents((prev) => [`Error: ${(e as Error).message}`, ...prev])
    }
    setLoading(false)
  }

  const handleStop = async () => {
    try {
      await pipelineApi.stop()
      await fetchData()
    } catch (e) {
      setLiveEvents((prev) => [`Error: ${(e as Error).message}`, ...prev])
    }
  }

  const handleResume = async (runId: string) => {
    try {
      await request<{ run_id: string; status: string }>(`/pipeline/resume/${runId}`, {
        method: 'POST',
        body: JSON.stringify({ auto_approve: true }),
      })
      await fetchData()
    } catch (e) {
      setLiveEvents((prev) => [`Error: ${(e as Error).message}`, ...prev])
    }
  }

  const handleFilterChange = (f: StatusFilter) => {
    setFilter(f)
    setPage(1)
  }

  const handleSort = (field: SortField, dir: SortDirection) => {
    setSortField(field)
    setSortDir(dir)
    setPage(1)
  }

  // Stats
  const stats = useMemo(() => {
    const all = runs
    return {
      total: totalRuns,
      running: all.filter((r) => r.status === 'running').length,
      completed: all.filter((r) => r.status === 'completed').length,
      failed: all.filter((r) => r.status === 'failed').length,
    }
  }, [runs, totalRuns])

  const totalPages = Math.ceil(totalRuns / PAGE_SIZE)
  const isRunning = runStatus.status === 'running'

  return (
    <div className="page-shell max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="page-title">研究管线</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            {isRunning
              ? `运行中：${runStatus.topic || '无主题'} · 第 ${runStatus.current_stage}/${runStatus.total_stages || 23} 阶段`
              : totalRuns > 0
                ? `${totalRuns} 次运行 · 自主学术研究管线`
                : '自主学术研究管线 — 23 阶段全流程论文生成'
            }
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs panel-soft ${wsConnected ? 'text-emerald-400' : 'text-slate-400'}`}>
            <div className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-emerald-400' : 'bg-slate-400'}`} />
            {wsConnected ? '实时已连接' : '未连接'}
          </div>
          {isRunning ? (
            <button onClick={handleStop} className="btn-danger text-xs">
              <Square className="w-3.5 h-3.5" />终止
            </button>
          ) : (
            <button onClick={() => setShowStart(true)} className="btn-primary text-xs">
              <Play className="w-3.5 h-3.5" />启动研究
            </button>
          )}
          <button onClick={fetchData} className="btn-secondary text-xs px-2.5">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Stat Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { key: 'total' as const, label: '总运行', icon: FlaskConical, accent: 'text-[var(--text)]' },
          { key: 'running' as const, label: '运行中', icon: Activity, accent: 'text-sky-400' },
          { key: 'completed' as const, label: '已完成', icon: Zap, accent: 'text-emerald-400' },
          { key: 'failed' as const, label: '失败', icon: AlertTriangle, accent: 'text-rose-400' },
        ].map((stat) => (
          <StatCard
            key={stat.key}
            label={stat.label}
            value={stats[stat.key]}
            active={filter === stat.key}
            onClick={() => handleFilterChange(stat.key === 'total' ? 'all' : stat.key)}
            icon={stat.icon}
            accent={stat.accent}
          />
        ))}
      </div>

      {/* Running Hero */}
      {isRunning && (
        <RunningHero
          runStatus={runStatus}
          stages={stages}
          onStop={handleStop}
          onViewDetail={() => runStatus.run_id && navigate(`/experiments/${runStatus.run_id}`)}
        />
      )}

      {/* Phase Timeline */}
      <PhaseTimeline stages={stages} runStatus={runStatus} />

      {/* Live Events */}
      <LiveEventsPanel events={liveEvents} />

      {/* Runs Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[var(--muted)]" />
          <h2 className="text-sm font-semibold">历史运行</h2>
          <span className="text-xs text-[var(--muted)] tabular-nums">{totalRuns} 次</span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {FILTER_TABS.map((tab) => {
            const count = tab.key === 'all'
              ? totalRuns
              : runs.filter((r) => r.status === tab.key).length
            const active = filter === tab.key
            return (
              <button
                key={tab.key}
                onClick={() => handleFilterChange(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all border
                  ${active
                    ? 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/25'
                    : 'bg-transparent text-[var(--muted)] border-transparent hover:border-[var(--border)] hover:text-[var(--text)]'
                  }`}
              >
                <tab.icon className="w-3.5 h-3.5" />
                {tab.label}
                <span className={`tabular-nums ${active ? 'opacity-80' : 'opacity-50'}`}>
                  {count}
                </span>
              </button>
            )
          })}
          <div className="w-px h-5 bg-[var(--border)] mx-1" />
          <SortControl field={sortField} direction={sortDir} onChange={handleSort} />
        </div>
      </div>

      {pageError && (
        <div className="panel p-3 text-sm text-rose-400">
          {pageError}
        </div>
      )}

      {/* Runs Grid */}
      {runs.length === 0 ? (
        <div className="panel p-10 text-center">
          <div className="text-4xl mb-3 opacity-20">🧪</div>
          <p className="text-sm text-[var(--muted)]">
            {filter === 'all' ? '暂无运行记录，启动管线后结果将显示在此处' : '该状态下暂无运行记录'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {runs.map((run) => (
            <RunCard
              key={run.run_id}
              run={run}
              onNavigate={(runId) => navigate(`/experiments/${runId}`)}
              onResume={handleResume}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-[var(--muted)]">
            第 {(page - 1) * PAGE_SIZE + 1}-{Math.min(page * PAGE_SIZE, totalRuns)} 条，共 {totalRuns} 条
          </span>
          <div className="flex items-center gap-1">
            <button
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
              className="btn-secondary text-xs px-2 py-1 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => {
                if (totalPages <= 7) return true
                if (p === 1 || p === totalPages) return true
                if (Math.abs(p - page) <= 1) return true
                return false
              })
              .map((p, idx, arr) => {
                const showEllipsis = idx > 0 && arr[idx - 1] !== p - 1
                return (
                  <span key={`${p}-${idx}`} className="flex items-center">
                    {showEllipsis && <span className="text-xs text-[var(--muted)] px-1">…</span>}
                    <button
                      onClick={() => setPage(p)}
                      className={`text-xs w-8 h-8 rounded-lg font-medium transition-colors ${
                        p === page
                          ? 'bg-[var(--primary)] text-white'
                          : 'btn-secondary'
                      }`}
                    >
                      {p}
                    </button>
                  </span>
                )
              })}
            <button
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
              className="btn-secondary text-xs px-2 py-1 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Start Modal */}
      <StartModal
        open={showStart}
        topic={topic}
        onTopicChange={setTopic}
        onStart={handleStart}
        onClose={() => setShowStart(false)}
        loading={loading}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Inline request helper for resume                                   */
/* ------------------------------------------------------------------ */
async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `/api/v1${path}`
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  })
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: res.statusText }))
    throw new Error(error.message || error.detail || `HTTP ${res.status}`)
  }
  return res.json()
}
