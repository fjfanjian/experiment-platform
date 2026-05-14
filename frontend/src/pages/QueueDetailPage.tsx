import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { queueApi } from '@/api/client'
import type { QueueItem } from '@/types'
import {
  ArrowLeft,
  RotateCcw,
  Trash2,
  Square,
  Terminal,
  Clock,
  Zap,
  Folder,
  Hash,
  User,
  Copy,
  Check,
  Loader2,
  Activity,
} from 'lucide-react'

/* ------------------------------------------------------------------ */
/*  Status helpers                                                     */
/* ------------------------------------------------------------------ */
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

function statusColorClass(s: string) {
  switch (s) {
    case 'pending': return 'text-amber-400 border-amber-500/30 bg-amber-500/10'
    case 'running': return 'text-sky-400 border-sky-500/30 bg-sky-500/10'
    case 'completed': return 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
    case 'failed': return 'text-rose-400 border-rose-500/30 bg-rose-500/10'
    case 'cancelled': return 'text-slate-400 border-slate-500/30 bg-slate-500/10'
    case 'interrupted': return 'text-orange-400 border-orange-500/30 bg-orange-500/10'
    default: return 'text-slate-400 border-slate-500/30 bg-slate-500/10'
  }
}

function statusGlowClass(s: string) {
  switch (s) {
    case 'running': return 'shadow-[0_0_20px_rgba(56,189,248,0.12)]'
    case 'failed': return 'shadow-[0_0_20px_rgba(244,63,94,0.10)]'
    case 'completed': return 'shadow-[0_0_20px_rgba(52,211,153,0.10)]'
    default: return ''
  }
}

/* ------------------------------------------------------------------ */
/*  Timeline component                                                 */
/* ------------------------------------------------------------------ */
function Timeline({ item }: { item: QueueItem }) {
  const steps = [
    { label: '创建', time: item.created_at, icon: Zap },
    { label: '启动', time: item.started_at, icon: Activity },
    { label: '结束', time: item.completed_at, icon: Check },
  ]

  const format = (t: string | null) => {
    if (!t) return null
    const d = new Date(t)
    return d.toLocaleString('zh-CN', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
    })
  }

  return (
    <div className="relative flex items-start gap-4 mt-2">
      <div className="absolute left-[15px] top-6 bottom-2 w-px bg-[var(--border)]" />
      {steps.map((step, idx) => {
        const timeStr = format(step.time)
        const Icon = step.icon
        const active = !!step.time
        return (
          <div key={idx} className="relative flex-1 flex flex-col items-center text-center">
            <div
              className={`z-10 w-8 h-8 rounded-full flex items-center justify-center border ${
                active
                  ? statusColorClass(item.status).split(' ').slice(1).join(' ') + ' ' + statusColorClass(item.status).split(' ')[0]
                  : 'border-[var(--border)] bg-[var(--bg-soft)] text-[var(--muted)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </div>
            <div className="mt-2">
              <div className={`text-xs font-semibold ${active ? 'text-[var(--text)]' : 'text-[var(--muted)]'}`}>
                {step.label}
              </div>
              <div className="text-[11px] text-[var(--muted)] mt-0.5 tabular-nums">
                {timeStr || '—'}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Terminal Log                                                       */
/* ------------------------------------------------------------------ */
function TerminalLog({ itemId, status }: { itemId: number; status: string }) {
  const [lines, setLines] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [autoScroll, setAutoScroll] = useState(true)
  const scrollRef = useRef<HTMLDivElement>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval>>()

  const fetchLog = useCallback(async () => {
    try {
      const data = await queueApi.log(itemId, 300)
      setLines(data.lines)
    } catch {
      setLines(['无法加载日志'])
    } finally {
      setLoading(false)
    }
  }, [itemId])

  useEffect(() => {
    fetchLog()
    if (status === 'running') {
      intervalRef.current = setInterval(fetchLog, 3000)
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [fetchLog, status])

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      const el = scrollRef.current
      el.scrollTop = el.scrollHeight
    }
  }, [lines, autoScroll])

  return (
    <div className="flex flex-col h-[520px]">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-semibold text-[var(--text)]">运行日志</span>
          {status === 'running' && (
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
              </span>
              实时
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-[11px] text-[var(--muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="accent-emerald-500"
            />
            自动滚动
          </label>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 rounded-xl border border-emerald-500/20 bg-[#050b14] p-4 overflow-auto font-mono text-[13px] leading-relaxed relative"
      >
        {loading ? (
          <div className="flex items-center gap-2 text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            加载日志…
          </div>
        ) : lines.length === 0 ? (
          <div className="text-slate-600">暂无日志输出</div>
        ) : (
          <div className="space-y-0.5">
            {lines.map((line, i) => (
              <div key={i} className="flex gap-3 group">
                <span className="select-none text-slate-700 w-10 text-right shrink-0 tabular-nums text-[12px] pt-px">
                  {i + 1}
                </span>
                <span className="text-slate-300 break-all whitespace-pre-wrap">
                  {line || ' '}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */
export default function QueueDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [item, setItem] = useState<QueueItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!id) return
    const fetchItem = async () => {
      try {
        const data = await queueApi.get(Number(id))
        setItem(data.item as QueueItem)
      } catch (err) {
        setError((err as Error).message || '加载失败')
      } finally {
        setLoading(false)
      }
    }
    fetchItem()
    const interval = setInterval(fetchItem, 4000)
    return () => clearInterval(interval)
  }, [id])

  const handleCopy = async (text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  const handleCancel = async () => {
    if (!item) return
    await queueApi.cancel(item.id, true)
    const data = await queueApi.get(item.id)
    setItem(data.item as QueueItem)
  }

  const handleRetry = async () => {
    if (!item) return
    await queueApi.retry(item.id)
    navigate('/queue')
  }

  const handleDelete = async () => {
    if (!item) return
    await queueApi.delete(item.id)
    navigate('/queue')
  }

  if (loading) {
    return (
      <div className="page-shell flex items-center justify-center h-[60vh]">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--muted)]" />
      </div>
    )
  }

  if (error || !item) {
    return (
      <div className="page-shell">
        <Link to="/queue" className="inline-flex items-center gap-1 text-sm text-[var(--muted)] hover:text-[var(--text)] transition-colors mb-4">
          <ArrowLeft className="w-4 h-4" />
          返回队列
        </Link>
        <div className="panel p-8 text-center text-red-400">{error || '任务不存在'}</div>
      </div>
    )
  }

  return (
    <div className="page-shell max-w-6xl mx-auto">
      {/* Back link */}
      <Link to="/queue" className="inline-flex items-center gap-1.5 text-sm text-[var(--muted)] hover:text-[var(--text)] transition-colors mb-4">
        <ArrowLeft className="w-4 h-4" />
        返回队列
      </Link>

      {/* Header Card */}
      <div className={`panel p-6 ${statusGlowClass(item.status)} transition-shadow duration-500`}>
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold tracking-wide ${statusColorClass(item.status)}`}>
                {item.status === 'running' && (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-current" />
                  </span>
                )}
                {statusLabel(item.status)}
              </span>
              <span className="text-xs text-[var(--muted)] font-mono">#{item.id}</span>
            </div>

            <h1 className="mt-3 text-xl font-bold text-[var(--text)] break-all leading-snug">
              {item.name || item.command}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--muted)]">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {new Date(item.created_at).toLocaleString('zh-CN')}
              </span>
              <span className="inline-flex items-center gap-1">
                <Folder className="w-3.5 h-3.5" />
                {item.working_dir || '.'}
              </span>
              {item.conda_env && (
                <span className="inline-flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5" />
                  {item.conda_env}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <User className="w-3.5 h-3.5" />
                {item.created_by}
              </span>
              <span className="inline-flex items-center gap-1">
                <Hash className="w-3.5 h-3.5" />
                优先级 {item.priority}
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {item.status === 'running' && (
              <button onClick={handleCancel} className="btn-danger text-xs">
                <Square className="w-3.5 h-3.5" />
                终止
              </button>
            )}
            {['failed', 'cancelled', 'completed', 'interrupted'].includes(item.status) && (
              <button onClick={handleRetry} className="btn-primary text-xs">
                <RotateCcw className="w-3.5 h-3.5" />
                重试
              </button>
            )}
            <button onClick={handleDelete} className="btn-secondary text-xs hover:text-red-400">
              <Trash2 className="w-3.5 h-3.5" />
              删除
            </button>
          </div>
        </div>

        {/* Timeline */}
        <div className="mt-6 pt-6 border-t border-[var(--border)]">
          <Timeline item={item} />
        </div>
      </div>

      {/* Command Block */}
      <div className="panel p-5 mt-5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-[var(--text)]">执行命令</span>
          <button
            onClick={() => handleCopy(item.command)}
            className="inline-flex items-center gap-1 text-xs text-[var(--muted)] hover:text-[var(--text)] transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已复制' : '复制'}
          </button>
        </div>
        <div className="rounded-xl bg-[#050b14] border border-slate-800 p-4 font-mono text-[13px] text-slate-300 overflow-x-auto whitespace-pre-wrap break-all">
          {item.command}
        </div>
      </div>

      {/* Logs */}
      <div className="panel p-5 mt-5">
        <TerminalLog itemId={item.id} status={item.status} />
      </div>
    </div>
  )
}
