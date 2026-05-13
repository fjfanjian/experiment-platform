import { useState, useEffect } from 'react'
import { runsApi, queueApi } from '@/api/client'
import { FlaskConical, ListOrdered, ExternalLink } from 'lucide-react'

type ExperimentItem = Record<string, unknown>

export default function ExperimentsPage() {
  const [runs, setRuns] = useState<ExperimentItem[]>([])
  const [queueItems, setQueueItems] = useState<ExperimentItem[]>([])
  const [filter, setFilter] = useState('all')

  useEffect(() => {
    async function load() {
      try {
        const [runsData, queueData] = await Promise.all([
          runsApi.list({ limit: '100' }),
          queueApi.list({ limit: '100' }),
        ])
        setRuns((runsData.runs || []) as unknown as ExperimentItem[])
        setQueueItems((queueData.items || []) as unknown as ExperimentItem[])
      } catch { /* ignore */ }
    }
    load()
  }, [])

  const pipelineExps = runs.map((r: ExperimentItem) => ({ ...r, source_type: 'pipeline' })) as ExperimentItem[]
  const queueExps = queueItems.map((q: ExperimentItem) => ({ ...q, source_type: 'queue' })) as ExperimentItem[]
  const allExperiments = [...pipelineExps, ...queueExps].sort((a, b) => {
    const aDate = String(a.created_at || '')
    const bDate = String(b.created_at || '')
    return bDate.localeCompare(aDate)
  })

  const filtered = filter === 'all'
    ? allExperiments
    : allExperiments.filter((e) => e.source_type === filter || e.status === filter)

  const statusColor = (s: string) => {
    switch (s) {
      case 'pending': return 'bg-yellow-500/20 text-yellow-400'
      case 'running': return 'bg-blue-500/20 text-blue-400'
      case 'completed': return 'bg-green-500/20 text-green-400'
      case 'failed': return 'bg-red-500/20 text-red-400'
      default: return 'panel-soft muted-text'
    }
  }

  return (
    <div className="page-shell">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">全部实验</h1>
          <p className="muted-text text-sm mt-1">共 {allExperiments.length} 个实验</p>
        </div>
        <div className="flex gap-2 flex-wrap justify-end">
          {Object.entries({ all: '全部', queue: '队列', pipeline: '管线', running: '运行中', completed: '已完成' }).map(([key, label]) => (
            <button key={key} onClick={() => setFilter(key)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                filter === key ? 'btn-primary' : 'btn-secondary'
              }`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="panel table-wrap">
        <table className="w-full">
          <thead>
            <tr className="text-left" style={{ borderBottom: '1px solid var(--border)' }}>
              <th className="px-4 py-2 text-xs font-medium table-head">类型</th>
              <th className="px-4 py-2 text-xs font-medium table-head">ID / 名称</th>
              <th className="px-4 py-2 text-xs font-medium table-head">状态</th>
              <th className="px-4 py-2 text-xs font-medium table-head">创建时间</th>
              <th className="px-4 py-2 text-xs font-medium table-head"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((exp, i) => (
              <tr key={i} className="table-row" style={{ borderBottom: '1px solid var(--border)' }}>
                <td className="px-4 py-2">
                  <div className="flex items-center gap-1.5">
                    {exp.source_type === 'pipeline' ? (
                      <FlaskConical className="w-3.5 h-3.5 text-purple-400" />
                    ) : (
                      <ListOrdered className="w-3.5 h-3.5 text-blue-400" />
                    )}
                    <span className="text-xs muted-text">{String(exp.source_type)}</span>
                  </div>
                </td>
                <td className="px-4 py-2">
                  <div className="text-sm truncate max-w-md">
                    {String(exp.source_type === 'pipeline' ? (exp.topic || '') : (exp.command || '')).slice(0, 80)}
                  </div>
                  <div className="text-xs muted-text font-mono">
                    {exp.source_type === 'pipeline' ? String(exp.run_id || '') : `#${exp.id}`}
                  </div>
                </td>
                <td className="px-4 py-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${statusColor(String(exp.status || ''))}`}>
                    {String(exp.status)}
                  </span>
                </td>
                <td className="px-4 py-2 text-xs muted-text">
                  {exp.created_at ? new Date(String(exp.created_at)).toLocaleString() : '-'}
                </td>
                <td className="px-4 py-2">
                  {exp.source_type === 'pipeline' ? (
                    <a href={`/experiments/${String(exp.run_id)}`} className="text-blue-400 hover:text-blue-300">
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <a href="/queue" className="text-blue-400 hover:text-blue-300">
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-sm muted-text">暂无实验</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
