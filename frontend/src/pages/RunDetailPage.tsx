import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { ArrowLeft, FileText } from 'lucide-react'
import { runsApi } from '@/api/client'
import ArtifactPanel from '@/components/artifact/ArtifactPanel'

export default function RunDetailPage() {
  const { runId } = useParams<{ runId: string }>()
  const [run, setRun] = useState<Record<string, unknown> | null>(null)
  const [logs, setLogs] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!runId) return
    async function load() {
      try {
        const [runData, logsData] = await Promise.all([
          runsApi.get(runId!),
          runsApi.logs(runId!, 100),
        ])
        setRun(runData)
        setLogs(logsData.lines)
      } catch {
        // Handle error
      }
      setLoading(false)
    }
    load()
  }, [runId])

  if (loading) return <div className="page-shell muted-text">加载中...</div>
  if (!run) return <div className="page-shell muted-text">未找到运行记录</div>

  const stages = run.stages as Record<string, unknown>[] | undefined

  return (
    <div className="page-shell">
      <div className="flex items-center gap-4">
        <button onClick={() => window.history.back()} className="btn-secondary !px-2.5 !py-2">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-bold tracking-tight">{run.topic as string}</h1>
          <p className="text-sm muted-text font-mono">{run.run_id as string}</p>
        </div>
        <span className={`px-2 py-0.5 rounded text-xs font-medium ${
          run.status === 'completed' ? 'bg-green-500/20 text-green-400' :
          run.status === 'failed' ? 'bg-red-500/20 text-red-400' :
          run.status === 'running' ? 'bg-blue-500/20 text-blue-400' :
          'panel-soft muted-text'
        }`}>
          {run.status as string}
        </span>
      </div>

      {/* Stage Progress */}
      {stages && stages.length > 0 && (
        <div className="panel p-4">
          <h2 className="text-sm font-semibold mb-3">阶段进度（{run.current_stage as number}/{run.total_stages as number}）</h2>
          <div className="space-y-1">
            {stages.map((s, i) => (
              <div key={i} className="flex items-center justify-between px-3 py-1.5 rounded panel-soft text-xs">
                <span>{s.stage_number as number}. {s.stage_name as string}</span>
                <span className={`${
                  s.status === 'completed' ? 'text-green-500' :
                  s.status === 'failed' ? 'text-red-500' :
                  s.status === 'running' ? 'text-blue-400' : 'muted-text'
                }`}>{s.status as string}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Logs */}
      {logs.length > 0 && (
        <div className="panel p-4">
          <div className="flex items-center gap-2 mb-3">
            <FileText className="w-4 h-4 muted-text" />
            <h2 className="text-sm font-semibold">日志输出</h2>
          </div>
          <pre className="text-xs muted-text max-h-64 overflow-y-auto font-mono panel-soft p-3 rounded">
            {logs.join('\n')}
          </pre>
        </div>
      )}

      {/* Artifacts */}
      <ArtifactPanel runId={runId!} />
    </div>
  )
}
