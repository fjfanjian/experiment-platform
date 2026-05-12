import { useState, useEffect } from 'react'
import { Activity, FlaskConical, ListOrdered, Server, Plug, CheckCircle, XCircle } from 'lucide-react'
import { dashboardApi, daemonApi, servicesApi, type ServiceHealth } from '@/api/client'
import { Link } from 'react-router-dom'

type DashboardStats = {
  queue: { pending: number; running: number; completed: number; failed: number; cancelled: number }
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [daemonRunning, setDaemonRunning] = useState(false)
  const [services, setServices] = useState<ServiceHealth[]>([])

  useEffect(() => {
    async function load() {
      try {
        const [statsData, dStatus, svcData] = await Promise.all([
          dashboardApi.stats() as Promise<DashboardStats>,
          daemonApi.status().catch(() => ({ running: false })),
          servicesApi.list().catch(() => ({ services: [], total: 0 })),
        ])
        setStats(statsData)
        setDaemonRunning(dStatus?.running ?? false)
        setServices(svcData.services)
      } catch {
        // Dashboard may not be fully ready yet
      }
    }
    load()
    const interval = setInterval(load, 15000)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="page-shell">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="muted-text text-sm mt-1">统一实验平台概览</p>
        </div>
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs panel-soft ${
            daemonRunning ? 'text-green-500' : 'muted-text'
          }`}>
            <div className={`w-1.5 h-1.5 rounded-full ${daemonRunning ? 'bg-green-500' : 'bg-gray-400'}`} />
            队列引擎 {daemonRunning ? '运行中' : '已停止'}
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { label: '待处理', key: 'pending' as const, icon: ListOrdered, color: 'text-yellow-400', bg: 'bg-yellow-500/10' },
          { label: '运行中', key: 'running' as const, icon: Activity, color: 'text-blue-400', bg: 'bg-blue-500/10' },
          { label: '已完成', key: 'completed' as const, icon: FlaskConical, color: 'text-green-400', bg: 'bg-green-500/10' },
          { label: '失败', key: 'failed' as const, icon: Server, color: 'text-red-400', bg: 'bg-red-500/10' },
        ].map((stat) => (
          <div key={stat.key} className="panel panel-hover p-4">
            <div className={`w-8 h-8 rounded-lg ${stat.bg} flex items-center justify-center mb-2`}>
              <stat.icon className={`w-4 h-4 ${stat.color}`} />
            </div>
            <div className="text-2xl font-bold">{stats?.queue?.[stat.key] ?? '--'}</div>
            <div className="text-xs muted-text">{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Quick Links */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Link to="/queue" className="panel panel-hover p-4 block">
          <div className="flex items-center gap-2 mb-2">
            <ListOrdered className="w-4 h-4 text-blue-400" />
            <h3 className="font-semibold text-sm">队列管理</h3>
          </div>
          <p className="text-xs muted-text">管理实验队列、查看日志、控制执行引擎</p>
        </Link>
        <Link to="/pipeline" className="panel panel-hover p-4 block">
          <div className="flex items-center gap-2 mb-2">
            <FlaskConical className="w-4 h-4 text-purple-400" />
            <h3 className="font-semibold text-sm">研究管线</h3>
          </div>
          <p className="text-xs muted-text">启动自主研究管线，监控 23 阶段执行</p>
        </Link>
        <Link to="/experiments" className="panel panel-hover p-4 block">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4 text-green-400" />
            <h3 className="font-semibold text-sm">全部实验</h3>
          </div>
          <p className="text-xs muted-text">浏览队列和管线的所有实验</p>
        </Link>
        <Link to="/resources" className="panel panel-hover p-4 block">
          <div className="flex items-center gap-2 mb-2">
            <Server className="w-4 h-4 text-orange-400" />
            <h3 className="font-semibold text-sm">计算资源</h3>
          </div>
          <p className="text-xs muted-text">查看 GPU、tmux 会话、沙箱和计算资源</p>
        </Link>
      </div>

      {/* Integrated services summary */}
      {services.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <Plug className="w-4 h-4 muted-text" />
              集成服务
            </h2>
            <Link to="/services" className="text-xs muted-text hover:text-[var(--text)]">查看全部 →</Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {services.map((svc) => (
              <div key={svc.name} className="panel p-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium">{svc.display_name}</span>
                  {svc.reachable ? (
                    <CheckCircle className="w-3.5 h-3.5 text-green-400" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-red-400" />
                  )}
                </div>
                <p className="text-[11px] muted-text line-clamp-1">{svc.description}</p>
                {svc.service_type === 'queue' && svc.reachable && svc.counts && (
                  <div className="flex gap-2 mt-1.5 text-[10px]">
                    <span className="text-yellow-400">待处理 {(svc.counts as Record<string,number>).pending ?? 0}</span>
                    <span className="text-blue-400">运行中 {(svc.counts as Record<string,number>).running ?? 0}</span>
                    <span className="text-green-400">完成 {(svc.counts as Record<string,number>).completed ?? 0}</span>
                  </div>
                )}
                {!svc.reachable && (
                  <p className="text-[10px] text-red-400 mt-1">服务不可达</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
