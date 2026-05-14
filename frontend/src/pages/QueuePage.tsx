import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { queueApi, daemonApi } from '@/api/client'
import type { QueueItem, QueueCounts } from '@/types'
import {
  Play, Square, Plus, Loader2, ArrowUpDown, ArrowUp, ArrowDown,
  Clock, Hash, Folder, Zap, Trash2, RotateCcw,
  Filter, ChevronLeft, ChevronRight, Activity, ListFilter,
  ArrowRight, Hourglass, Layers,
} from 'lucide-react'

/* ------------------------------------------------------------------ */
/*  Constants & helpers                                                */
/* ------------------------------------------------------------------ */
const PAGE_SIZE = 12

type StatusFilter = 'all' | 'pending' | 'running' | 'completed' | 'failed'
type SortField = 'created_at' | 'priority' | 'status' | 'id' | 'queue_order'
type SortDirection = 'asc' | 'desc'

const FILTER_TABS: { key: StatusFilter; label: string; countKey: keyof QueueCounts | null; icon: typeof Activity }[] = [
  { key: 'all', label: '全部', countKey: null, icon: ListFilter },
  { key: 'pending', label: '排队中', countKey: 'pending', icon: Clock },
  { key: 'running', label: '运行中', countKey: 'running', icon: Activity },
  { key: 'completed', label: '已完成', countKey: 'completed', icon: Zap },
  { key: 'failed', label: '失败', countKey: 'failed', icon: Trash2 },
]

const SORT_OPTIONS: { key: SortField; label: string }[] = [
  { key: 'created_at', label: '创建时间' },
  { key: 'priority', label: '优先级' },
  { key: 'status', label: '状态' },
  { key: 'id', label: '编号' },
  { key: 'queue_order', label: '队列顺序' },
]

function statusLabel(s: string) {
  const map: Record<string, string> = {
    pending: '排队中',
    running: '运行中',
    completed: '已完成',
    failed: '失败',
    cancelled: '已取消',
    interrupted: '已中断',
  }
  return map[s] || s
}

function statusDotColor(s: string) {
  switch (s) {
    case 'pending': return 'bg-amber-400'
    case 'running': return 'bg-sky-400'
    case 'completed': return 'bg-emerald-400'
    case 'failed': return 'bg-rose-400'
    case 'cancelled': return 'bg-slate-400'
    case 'interrupted': return 'bg-orange-400'
    default: return 'bg-slate-400'
  }
}

function statusRingColor(s: string) {
  switch (s) {
    case 'pending': return 'border-amber-500/30 hover:border-amber-500/60'
    case 'running': return 'border-sky-500/40 hover:border-sky-400'
    case 'completed': return 'border-emerald-500/30 hover:border-emerald-500/60'
    case 'failed': return 'border-rose-500/30 hover:border-rose-500/60'
    case 'cancelled': return 'border-slate-500/20 hover:border-slate-500/40'
    case 'interrupted': return 'border-orange-500/30 hover:border-orange-500/60'
    default: return 'border-[var(--border)]'
  }
}

function statusBadgeClass(s: string) {
  switch (s) {
    case 'pending': return 'bg-amber-500/10 text-amber-400 border-amber-500/20'
    case 'running': return 'bg-sky-500/10 text-sky-400 border-sky-500/20'
    case 'completed': return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
    case 'failed': return 'bg-rose-500/10 text-rose-400 border-rose-500/20'
    case 'cancelled': return 'bg-slate-500/10 text-slate-400 border-slate-500/20'
    case 'interrupted': return 'bg-orange-500/10 text-orange-400 border-orange-500/20'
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

/* ------------------------------------------------------------------ */
/*  Overview Stat Card                                                 */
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
/*  Next Up Card                                                       */
/* ------------------------------------------------------------------ */
function NextUpCard({ item, onNavigate }: { item: QueueItem; onNavigate: (id: number) => void }) {
  return (
    <div
      onClick={() => onNavigate(item.id)}
      className="relative flex flex-col justify-center p-5 rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-500/[0.07] to-transparent cursor-pointer hover:border-amber-500/40 transition-all duration-200 hover:-translate-y-0.5"
      style={{ boxShadow: '0 0 24px rgba(245,158,11,0.06), inset 0 0 0 1px rgba(245,158,11,0.04)' }}
    >
      <div className="flex items-center gap-2 mb-3">
        <Hourglass className="w-4 h-4 text-amber-400" />
        <span className="text-xs font-bold text-amber-400 tracking-wider uppercase">下一个实验</span>
        <span className="text-[11px] text-[var(--muted)] font-mono">#{item.id}</span>
      </div>
      <div className="text-sm font-semibold text-[var(--text)] truncate leading-snug">
        {item.name || item.command}
      </div>
      <div className="mt-2 flex items-center gap-3 text-[11px] text-[var(--muted)]">
        <span className="inline-flex items-center gap-1">
          <Hash className="w-3 h-3" />优先级 {item.priority}
        </span>
        <span className="inline-flex items-center gap-1">
          <Folder className="w-3 h-3" />{item.working_dir || '.'}
        </span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Arrow Bridge (animated)                                            */
/* ------------------------------------------------------------------ */
function ArrowBridge() {
  return (
    <div className="flex flex-col items-center justify-center px-1 shrink-0 self-stretch">
      <div className="relative flex items-center">
        {/* Flowing dots */}
        <div className="flex items-center gap-1">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-amber-400/60"
              style={{
                animation: `arrowFlow 1.2s ease-in-out ${i * 0.25}s infinite`,
              }}
            />
          ))}
        </div>
        <ArrowRight
          className="w-5 h-5 text-amber-400/80 ml-1"
          style={{ animation: 'arrowPulse 1.5s ease-in-out infinite' }}
        />
      </div>
      <span className="text-[10px] text-amber-400/60 mt-1.5 font-medium tracking-wide">即将执行</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Running Hero Card                                                  */
/* ------------------------------------------------------------------ */
function RunningHero({ item, onCancel, onNavigate }: { item: QueueItem; onCancel: (id: number) => void; onNavigate: (id: number) => void }) {
  return (
    <div
      onClick={() => onNavigate(item.id)}
      className="relative overflow-hidden rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/5 to-transparent p-5 cursor-pointer hover:border-sky-400 transition-all duration-200"
      style={{ boxShadow: '0 0 30px rgba(56,189,248,0.08), inset 0 0 0 1px rgba(56,189,248,0.06)' }}
    >
      {/* Animated scanline */}
      <div className="absolute inset-0 pointer-events-none opacity-20"
        style={{
          background: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(56,189,248,0.03) 2px, rgba(56,189,248,0.03) 4px)',
        }}
      />

      <div className="relative flex flex-col lg:flex-row lg:items-center gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-sky-500" />
            </span>
            <span className="text-xs font-bold text-sky-400 tracking-wider uppercase">当前运行</span>
            <span className="text-[11px] text-[var(--muted)] font-mono">#{item.id}</span>
          </div>
          <div className="text-sm font-semibold text-[var(--text)] truncate">
            {item.name || item.command}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--muted)]">
            <span className="inline-flex items-center gap-1">
              <Folder className="w-3 h-3" />{item.working_dir || '.'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />已运行 {elapsedSince(item.started_at)}
            </span>
            {item.conda_env && (
              <span className="inline-flex items-center gap-1">
                <Zap className="w-3 h-3" />{item.conda_env}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => onCancel(item.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 transition-colors"
          >
            <Square className="w-3.5 h-3.5" />终止
          </button>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Pending Zone (常驻排队区域)                                         */
/* ------------------------------------------------------------------ */
function PendingZone({ items, onNavigate }: { items: QueueItem[]; onNavigate: (id: number) => void }) {
  if (items.length === 0) return null

  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        <Layers className="w-4 h-4 text-amber-400" />
        <span className="text-sm font-bold text-[var(--text)]">排队中</span>
        <span className="text-xs text-[var(--muted)] tabular-nums">{items.length} 个任务</span>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin">
        {items.map((item, idx) => (
          <div
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className="group flex-shrink-0 w-56 p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg-elev)] cursor-pointer hover:border-amber-500/30 hover:bg-[var(--bg-elev)] transition-all duration-200"
            style={{ animationDelay: `${idx * 60}ms` }}
          >
            <div className="flex items-center gap-2 mb-2">
              <span className="text-[11px] font-mono text-[var(--muted)]">#{item.id}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-md border font-semibold tracking-wide bg-amber-500/10 text-amber-400 border-amber-500/20">
                {statusLabel(item.status)}
              </span>
              <span className="text-[10px] text-[var(--muted)] ml-auto">#{idx + 1}</span>
            </div>
            <div className="text-xs font-medium text-[var(--text)] truncate leading-snug">
              {item.name || item.command}
            </div>
            <div className="mt-2 flex items-center gap-3 text-[11px] text-[var(--muted)]">
              <span className="inline-flex items-center gap-1">
                <Hash className="w-3 h-3" />{item.priority}
              </span>
              <span className="inline-flex items-center gap-1 truncate">
                <Folder className="w-3 h-3" />{item.working_dir || '.'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Queue Item Card                                                    */
/* ------------------------------------------------------------------ */
function QueueItemCard({
  item,
  onCancel,
  onRetry,
  onDelete,
  onNavigate,
}: {
  item: QueueItem
  onCancel: (id: number) => void
  onRetry: (id: number) => void
  onDelete: (id: number) => void
  onNavigate: (id: number) => void
}) {
  return (
    <div
      onClick={() => onNavigate(item.id)}
      className={`group relative flex flex-col p-4 rounded-2xl border bg-[var(--bg-elev)] transition-all duration-200 cursor-pointer
        ${statusRingColor(item.status)}
        hover:shadow-themed hover:-translate-y-0.5
      `}
    >
      {/* Top row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`relative flex h-2 w-2 rounded-full shrink-0 ${statusDotColor(item.status)}`}>
            {item.status === 'running' && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-60" />
            )}
          </span>
          <span className="text-xs font-mono text-[var(--muted)] shrink-0">#{item.id}</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-md border font-semibold tracking-wide ${statusBadgeClass(item.status)}`}>
            {statusLabel(item.status)}
          </span>
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          {item.status === 'running' && (
            <button
              onClick={() => onCancel(item.id)}
              title="终止"
              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          )}
          {['failed', 'cancelled', 'completed', 'interrupted'].includes(item.status) && (
            <button
              onClick={() => onRetry(item.id)}
              title="重试"
              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-sky-400 hover:bg-sky-500/10 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => onDelete(item.id)}
            title="删除"
            className="p-1.5 rounded-lg text-[var(--muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Command */}
      <div className="mt-2.5 text-sm font-medium text-[var(--text)] truncate leading-snug">
        {item.name || item.command}
      </div>
      {item.name && (
        <div className="mt-1 text-xs text-[var(--muted)] truncate font-mono opacity-70">
          {item.command}
        </div>
      )}

      {/* Meta footer */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--muted)]">
        <span className="inline-flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {formatTime(item.created_at)}
        </span>
        {item.started_at && (
          <span className="inline-flex items-center gap-1">
            <Activity className="w-3 h-3" />
            {formatTime(item.started_at)}
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <Hash className="w-3 h-3" />
          优先级 {item.priority}
        </span>
        {item.conda_env && (
          <span className="inline-flex items-center gap-1">
            <Zap className="w-3 h-3" />
            {item.conda_env}
          </span>
        )}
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
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */
export default function QueuePage() {
  const navigate = useNavigate()

  const [items, setItems] = useState<QueueItem[]>([])
  const [counts, setCounts] = useState<QueueCounts | null>(null)
  const [total, setTotal] = useState(0)
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [sortField, setSortField] = useState<SortField>('created_at')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [daemonRunning, setDaemonRunning] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ command: '', name: '', working_dir: '.', priority: '0', conda_env: '' })
  const [addError, setAddError] = useState('')

  // Dedicated running items for hero banner (independent of pagination)
  const [runningItems, setRunningItems] = useState<QueueItem[]>([])
  // Dedicated pending items for persistent pending zone and next-up
  const [pendingItems, setPendingItems] = useState<QueueItem[]>([])

  const fetchItems = useCallback(async () => {
    setError(null)
    try {
      const params: Record<string, string> = {
        limit: String(PAGE_SIZE),
        offset: String((page - 1) * PAGE_SIZE),
        sort_by: sortField,
        sort_order: sortDir,
      }
      if (filter !== 'all') {
        params.status = filter
      }
      const data = await queueApi.list(params)
      setItems(data.items as QueueItem[])
      setTotal(data.total)
    } catch (err) {
      setError((err as Error).message || '加载失败')
    } finally {
      setLoading(false)
    }
  }, [page, filter, sortField, sortDir])

  const fetchCounts = useCallback(async () => {
    try {
      const c = await queueApi.counts()
      setCounts(c)
    } catch { /* non-critical */ }
  }, [])

  const fetchRunning = useCallback(async () => {
    try {
      const data = await queueApi.list({ status: 'running', limit: '50', sort_by: 'created_at', sort_order: 'desc' })
      setRunningItems(data.items as QueueItem[])
    } catch { /* non-critical */ }
  }, [])

  const fetchPending = useCallback(async () => {
    try {
      const data = await queueApi.list({ status: 'pending', limit: '50', sort_by: 'queue_order', sort_order: 'asc' })
      setPendingItems(data.items as QueueItem[])
    } catch { /* non-critical */ }
  }, [])

  useEffect(() => {
    setLoading(true)
    fetchItems()
    fetchCounts()
    fetchRunning()
    fetchPending()
    const interval = setInterval(() => {
      fetchItems()
      fetchCounts()
      fetchRunning()
      fetchPending()
    }, 3000)
    return () => clearInterval(interval)
  }, [fetchItems, fetchCounts, fetchRunning, fetchPending])

  useEffect(() => {
    async function checkDaemon() {
      try {
        const status = await daemonApi.status()
        setDaemonRunning(status.running)
      } catch { /* ignore */ }
    }
    checkDaemon()
    const interval = setInterval(checkDaemon, 5000)
    return () => clearInterval(interval)
  }, [])

  const handleAdd = async () => {
    if (!form.command.trim()) return
    setAddError('')
    try {
      await queueApi.add({
        command: form.command,
        name: form.name,
        working_dir: form.working_dir,
        priority: parseInt(form.priority) || 0,
        conda_env: form.conda_env,
      })
      setForm({ command: '', name: '', working_dir: '.', priority: '0', conda_env: '' })
      setShowAdd(false)
      fetchItems()
      fetchCounts()
      fetchPending()
    } catch (e) {
      setAddError((e as Error).message || '添加失败，请重试')
    }
  }

  const handleCancel = async (id: number) => {
    await queueApi.cancel(id, true)
    fetchItems()
    fetchCounts()
    fetchRunning()
    fetchPending()
  }

  const handleRetry = async (id: number) => {
    await queueApi.retry(id)
    fetchItems()
    fetchCounts()
    fetchPending()
  }

  const handleDelete = async (id: number) => {
    await queueApi.delete(id)
    fetchItems()
    fetchCounts()
    fetchPending()
  }

  const handleDaemonToggle = async () => {
    if (daemonRunning) {
      await daemonApi.stop()
    } else {
      await daemonApi.start()
    }
    setDaemonRunning(!daemonRunning)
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

  const totalPages = Math.ceil(total / PAGE_SIZE)

  // Determine next-up item: first pending item that is not already shown in running
  const nextUpItem = pendingItems.length > 0 ? pendingItems[0] : null

  return (
    <div className="page-shell max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="page-title">实验队列</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            {total} 个队列项 · 引擎 {daemonRunning ? '运行中' : '已停止'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleDaemonToggle}
            className={`btn-secondary text-xs ${daemonRunning ? 'text-rose-400' : 'text-emerald-400'}`}
          >
            {daemonRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {daemonRunning ? '停止引擎' : '启动引擎'}
          </button>
          <button onClick={() => { setShowAdd(true); setAddError('') }} className="btn-primary text-xs">
            <Plus className="w-3.5 h-3.5" />
            添加实验
          </button>
        </div>
      </div>

      {/* Stat Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {FILTER_TABS.slice(1).map((tab) => {
          const count = tab.countKey ? (counts?.[tab.countKey] ?? 0) : total
          const accents: Record<string, string> = {
            pending: 'text-amber-400',
            running: 'text-sky-400',
            completed: 'text-emerald-400',
            failed: 'text-rose-400',
          }
          return (
            <StatCard
              key={tab.key}
              label={tab.label}
              value={count}
              active={filter === tab.key}
              onClick={() => handleFilterChange(tab.key)}
              icon={tab.icon}
              accent={accents[tab.key] || 'text-[var(--text)]'}
            />
          )
        })}
      </div>

      {/* Persistent Pending Zone (only in 'all' mode) */}
      {filter === 'all' && (
        <PendingZone items={pendingItems} onNavigate={(id) => navigate(`/queue/${id}`)} />
      )}

      {/* Next Up → Running Hero (only in 'all' mode) */}
      {filter === 'all' && (nextUpItem || runningItems.length > 0) && (
        <div className="flex flex-col lg:flex-row gap-0 mb-6 items-stretch">
          {nextUpItem && (
            <div className="lg:w-[280px] shrink-0">
              <NextUpCard item={nextUpItem} onNavigate={(id) => navigate(`/queue/${id}`)} />
            </div>
          )}
          {nextUpItem && runningItems.length > 0 && (
            <div className="flex items-center justify-center px-2 py-2 lg:py-0">
              <ArrowBridge />
            </div>
          )}
          {runningItems.map((item) => (
            <div key={item.id} className="flex-1 min-w-0">
              <RunningHero
                item={item}
                onCancel={handleCancel}
                onNavigate={(id) => navigate(`/queue/${id}`)}
              />
            </div>
          ))}
        </div>
      )}

      {/* Filter tabs row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {FILTER_TABS.map((tab) => {
            const count = tab.countKey ? (counts?.[tab.countKey] ?? 0) : total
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
        </div>
        <SortControl field={sortField} direction={sortDir} onChange={handleSort} />
      </div>

      {error && (
        <div className="panel p-3 text-sm text-rose-400">
          {error}
        </div>
      )}

      {/* Cards Grid */}
      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--muted)]" />
        </div>
      ) : items.length === 0 ? (
        <div className="panel p-10 text-center">
          <div className="text-4xl mb-3 opacity-20">🧪</div>
          <p className="text-sm text-[var(--muted)]">队列暂空，添加一个实验开始吧</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((item) => (
            <QueueItemCard
              key={item.id}
              item={item}
              onCancel={handleCancel}
              onRetry={handleRetry}
              onDelete={handleDelete}
              onNavigate={(id) => navigate(`/queue/${id}`)}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-[var(--muted)]">
            第 {(page - 1) * PAGE_SIZE + 1}-{Math.min(page * PAGE_SIZE, total)} 条，共 {total} 条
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

      {/* Add Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50"
          onClick={() => setShowAdd(false)}
        >
          <div
            className="panel p-6 w-full max-w-md mx-4 animate-[fadeIn_0.2s_ease-out]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold mb-4 text-[var(--text)]">添加实验</h2>
            <div className="space-y-3">
              <input
                placeholder="命令（必填）"
                value={form.command}
                onChange={(e) => setForm({ ...form, command: e.target.value })}
                className="input-base"
              />
              <input
                placeholder="名称（可选）"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-base"
              />
              <input
                placeholder="工作目录"
                value={form.working_dir}
                onChange={(e) => setForm({ ...form, working_dir: e.target.value })}
                className="input-base"
              />
              <div className="flex gap-3">
                <input
                  placeholder="优先级"
                  type="number"
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="input-base"
                />
                <input
                  placeholder="Conda 环境"
                  value={form.conda_env}
                  onChange={(e) => setForm({ ...form, conda_env: e.target.value })}
                  className="input-base"
                />
              </div>
              {addError && <p className="text-xs text-rose-400">{addError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowAdd(false)} className="btn-secondary">取消</button>
                <button onClick={handleAdd} className="btn-primary">添加</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
