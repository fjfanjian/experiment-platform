import { useState, useEffect, useCallback } from 'react'
import {
  Activity, Server, RefreshCw, ExternalLink, CheckCircle, XCircle, Clock,
  ListOrdered, FlaskConical, Plug
} from 'lucide-react'
import { servicesApi, type ServiceHealth } from '@/api/client'

// ── helpers ──────────────────────────────────────────────────────────────────

function StatusBadge({ reachable, status }: { reachable: boolean; status: string }) {
  if (!reachable) {
    return (
      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-red-500/10 text-red-400">
        <XCircle className="w-3 h-3" />
        不可达
      </span>
    )
  }
  if (status === 'ok') {
    return (
      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-green-500/10 text-green-400">
        <CheckCircle className="w-3 h-3" />
        正常
      </span>
    )
  }
  return (
    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-yellow-500/10 text-yellow-400">
      <Activity className="w-3 h-3" />
      {status}
    </span>
  )
}

function ServiceTypeIcon({ type }: { type: string }) {
  switch (type) {
    case 'queue':    return <ListOrdered className="w-5 h-5 text-blue-400" />
    case 'pipeline': return <FlaskConical className="w-5 h-5 text-purple-400" />
    default:         return <Plug className="w-5 h-5 muted-text" />
  }
}

// ── queue detail ──────────────────────────────────────────────────────────────

function ExperimentQueueDetail({ svc }: { svc: ServiceHealth }) {
  const counts = svc.counts as Record<string, number> | undefined
  const runningItem = svc.running_item as Record<string, unknown> | null | undefined

  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center gap-2 text-xs">
        <div className={`w-2 h-2 rounded-full ${svc.engine_running ? 'bg-green-500' : 'bg-gray-400'}`} />
        <span className="muted-text">队列引擎：</span>
        <span className={svc.engine_running ? 'text-green-400' : 'muted-text'}>
          {svc.engine_running ? '运行中' : '已停止'}
        </span>
      </div>
      {counts && (
        <div className="grid grid-cols-4 gap-2">
          {(['pending', 'running', 'completed', 'failed'] as const).map((s) => (
            <div key={s} className="panel-soft rounded px-2 py-1 text-center">
              <div className="text-sm font-semibold">{counts[s] ?? 0}</div>
              <div className="text-[10px] muted-text">{s}</div>
            </div>
          ))}
        </div>
      )}
      {runningItem && (
        <div className="bg-blue-500/5 border border-blue-500/20 rounded p-2 text-xs space-y-0.5">
          <div className="text-blue-400 font-medium">当前运行</div>
          <div className="truncate">
            {(runningItem.name as string) || (runningItem.command as string) || '—'}
          </div>
        </div>
      )}
    </div>
  )
}

// ── ARC detail ────────────────────────────────────────────────────────────────

function AutoResearchClawDetail({ svc }: { svc: ServiceHealth }) {
  const pipeline = svc.pipeline as Record<string, unknown> | null | undefined
  const projects = svc.projects as { runs?: unknown[] } | null | undefined

  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center gap-2 text-xs">
        <span className="muted-text">活跃连接：</span>
        <span>{svc.active_connections ?? 0}</span>
      </div>
      {pipeline && (
        <div className="bg-purple-500/5 border border-purple-500/20 rounded p-2 text-xs space-y-0.5">
          <div className="text-purple-400 font-medium">管线状态</div>
          <div>
            {(pipeline.status as string) || '无活跃运行'}
          </div>
          {pipeline.current_stage != null && (
            <div className="muted-text">
              阶段 {pipeline.current_stage as number}
              {pipeline.current_stage_name ? `：${pipeline.current_stage_name as string}` : ''}
            </div>
          )}
        </div>
      )}
      {projects && Array.isArray(projects.runs) && projects.runs.length > 0 && (
        <div className="text-xs muted-text">
          历史运行：{projects.runs.length} 条
        </div>
      )}
    </div>
  )
}

// ── service card ──────────────────────────────────────────────────────────────

function ServiceCard({ svc, onRefresh }: { svc: ServiceHealth; onRefresh: (name: string) => void }) {
  const [expanded, setExpanded] = useState(false)
  const [detail, setDetail] = useState<ServiceHealth | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  async function loadDetail() {
    setLoadingDetail(true)
    try {
      const d = await servicesApi.get(svc.name)
      setDetail(d)
    } catch {
      // keep previous
    } finally {
      setLoadingDetail(false)
    }
  }

  function toggleExpanded() {
    if (!expanded && !detail) loadDetail()
    setExpanded((v) => !v)
  }

  const displaySvc = detail ?? svc

  return (
    <div className={`panel rounded-xl transition-colors ${
      svc.reachable ? 'panel-hover' : 'border-red-900/40'
    }`}>
      <div className="flex items-start gap-4 p-4">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
          svc.service_type === 'queue' ? 'bg-blue-500/10' :
          svc.service_type === 'pipeline' ? 'bg-purple-500/10' : 'panel-soft'
        }`}>
          <ServiceTypeIcon type={svc.service_type} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-sm">{svc.display_name}</h3>
            <StatusBadge reachable={svc.reachable} status={svc.status} />
          </div>
          <p className="text-xs muted-text mt-0.5 line-clamp-2">{svc.description}</p>
          <div className="flex items-center gap-3 mt-1.5">
            <span className="text-[10px] muted-text font-mono truncate">{svc.url}</span>
            <a
              href={svc.url}
              target="_blank"
              rel="noreferrer"
              className="muted-text hover:text-[var(--text)] flex-shrink-0"
              title="在新标签页打开"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {svc.service_type === 'queue' && svc.reachable && (
            <ExperimentQueueDetail svc={displaySvc} />
          )}
          {svc.service_type === 'pipeline' && svc.reachable && expanded && (
            <AutoResearchClawDetail svc={displaySvc} />
          )}

          {svc.error && (
            <div className="mt-2 text-[11px] text-red-400 bg-red-500/5 rounded px-2 py-1 font-mono truncate">
              {svc.error}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          {svc.service_type === 'pipeline' && svc.reachable && (
            <button
              onClick={toggleExpanded}
              className="text-xs muted-text hover:text-[var(--text)] px-2 py-1 rounded"
            >
              {expanded ? '收起' : '详情'}
            </button>
          )}
          <button
            onClick={() => {
              onRefresh(svc.name)
              if (expanded) loadDetail()
            }}
            disabled={loadingDetail}
            className="p-1.5 rounded panel-soft muted-text hover:text-[var(--text)] transition-colors"
            title="刷新"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDetail ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>
    </div>
  )
}

// ── page ──────────────────────────────────────────────────────────────────────

export default function ServicesPage() {
  const [services, setServices] = useState<ServiceHealth[]>([])
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  const fetchAll = useCallback(async () => {
    try {
      const data = await servicesApi.list()
      setServices(data.services)
      setLastUpdated(new Date())
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [])

  const refreshOne = useCallback(
    async (name: string) => {
      try {
        const data = await servicesApi.list()
        setServices(data.services)
        setLastUpdated(new Date())
        void name  // parameter kept for future single-refresh support
      } catch {
        // ignore
      }
    },
    []
  )

  useEffect(() => {
    fetchAll()
    const interval = setInterval(fetchAll, 15_000)
    return () => clearInterval(interval)
  }, [fetchAll])

  const reachable = services.filter((s) => s.reachable).length
  const total = services.length

  return (
    <div className="page-shell">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">集成服务</h1>
          <p className="muted-text text-sm mt-1">管理和监控所有已注册的外部服务</p>
        </div>
        <div className="flex items-center gap-3">
          {lastUpdated && (
            <span className="text-xs muted-text">
              <Clock className="w-3 h-3 inline mr-1" />
              {lastUpdated.toLocaleTimeString()}
            </span>
          )}
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs panel-soft">
            <Server className="w-3.5 h-3.5 muted-text" />
            <span className={reachable === total && total > 0 ? 'text-green-400' : 'text-yellow-400'}>
              {reachable}/{total} 在线
            </span>
          </div>
          <button
            onClick={fetchAll}
            disabled={loading}
            className="btn-secondary text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-16 muted-text">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2" />
          正在获取服务状态…
        </div>
      ) : total === 0 ? (
        <div className="text-center py-16 muted-text">
          <Plug className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">尚未注册任何外部服务</p>
          <p className="text-xs mt-1">
            通过环境变量 <code className="text-[var(--text)]">EXP_EXPQ_URL</code> 和{' '}
            <code className="text-[var(--text)]">EXP_ARC_URL</code> 配置服务地址
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {services.map((svc) => (
            <ServiceCard key={svc.name} svc={svc} onRefresh={refreshOne} />
          ))}
        </div>
      )}

      <div className="panel p-4 text-xs muted-text space-y-1">
        <p className="font-medium">如何添加新服务</p>
        <ol className="list-decimal list-inside space-y-0.5 ml-1">
          <li>在 <code className="text-[var(--text)]">backend/app/services/external_services.py</code> 中继承 <code className="text-[var(--text)]">ExternalService</code></li>
          <li>在 <code className="text-[var(--text)]">setup_services()</code> 中调用 <code className="text-[var(--text)]">registry.register()</code></li>
          <li>重启后端即可在此页自动显示</li>
        </ol>
      </div>
    </div>
  )
}
