import { useState, useEffect, useCallback } from 'react'
import { Play, Square, RefreshCw, ChevronRight, CheckCircle2, XCircle, Circle, Loader2 } from 'lucide-react'
import { pipelineApi, runsApi } from '@/api/client'
import { wsClient } from '@/api/ws'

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
  stages_done?: number
  stages_failed?: number
}

export default function PipelinePage() {
  const [stages, setStages] = useState<StageInfo[]>([])
  const [runStatus, setRunStatus] = useState<RunStatus>({ status: 'idle' })
  const [runs, setRuns] = useState<unknown[]>([])
  const [topic, setTopic] = useState('')
  const [loading, setLoading] = useState(false)
  const [wsConnected, setWsConnected] = useState(false)
  const [liveEvents, setLiveEvents] = useState<string[]>([])

  const fetchData = useCallback(async () => {
    try {
      const [stagesData, statusData, runsData] = await Promise.all([
        pipelineApi.stages(),
        pipelineApi.status(),
        runsApi.list(),
      ])
      setStages(stagesData.stages)
      setRunStatus(statusData as RunStatus)
      setRuns(runsData.runs)
    } catch {
      // API may not be fully available yet
    }
  }, [])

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

  const getStageIcon = (stageNum: number) => {
    if (!runStatus.current_stage) return <Circle className="w-4 h-4 muted-text" />
    if (stageNum < runStatus.current_stage) return <CheckCircle2 className="w-4 h-4 text-green-500" />
    if (stageNum === runStatus.current_stage && runStatus.status === 'running')
      return <Loader2 className="w-4 h-4 text-blue-400 animate-spin" />
    if (stageNum === runStatus.current_stage && runStatus.status === 'failed')
      return <XCircle className="w-4 h-4 text-red-500" />
    return <Circle className="w-4 h-4 muted-text" />
  }

  const phases = [...new Set(stages.map((s) => s.phase))].sort()

  return (
    <div className="page-shell">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">研究管线</h1>
          <p className="muted-text text-sm mt-1">
            {runStatus.status === 'running'
              ? `运行中：第 ${runStatus.current_stage}/23 阶段 - ${runStatus.current_stage_name}`
              : runStatus.status === 'idle' ? '就绪' : runStatus.status}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-full panel-soft">
            <div className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-green-500' : 'bg-gray-400'}`} />
            <span className="text-xs muted-text">{wsConnected ? '已连接' : '未连接'}</span>
          </div>
        </div>
      </div>

      {/* Start Form */}
      <div className="panel p-4">
        <div className="flex items-center gap-3">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="输入研究主题（例如：面向时间序列预测的注意力机制）"
            className="input-base flex-1"
            disabled={runStatus.status === 'running'}
          />
          {runStatus.status === 'running' ? (
            <button
              onClick={handleStop}
              className="btn-danger"
            >
              <Square className="w-4 h-4" /> 停止
            </button>
          ) : (
            <button
              onClick={handleStart}
              disabled={!topic.trim() || loading}
              className="btn-primary"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              启动管线
            </button>
          )}
          <button
            onClick={fetchData}
            className="btn-secondary"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Stage Timeline */}
      <div className="panel p-4">
        <h2 className="text-sm font-semibold mb-4">管线阶段（23 阶段，8 个阶段组）</h2>
        <div className="space-y-4">
          {phases.map((phase) => {
            const phaseStages = stages.filter((s) => s.phase === phase)
            return (
              <div key={phase}>
                <div className="text-xs muted-text font-medium mb-2">
                  阶段组 {phase}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-1.5">
                  {phaseStages.map((stage) => (
                    <div
                      key={stage.number}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded text-xs panel-soft ${
                        runStatus.current_stage === stage.number ? 'ring-1 ring-blue-400/50' : ''
                      }`}
                      title={`${stage.number}. ${stage.name}`}
                    >
                      {getStageIcon(stage.number)}
                      <span className="truncate muted-text">{stage.number}. {stage.name.replace(/_/g, ' ')}</span>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Live Events */}
      {liveEvents.length > 0 && (
        <div className="panel p-4">
          <h2 className="text-sm font-semibold mb-2">实时事件</h2>
          <div className="max-h-40 overflow-y-auto space-y-1">
            {liveEvents.map((e, i) => (
              <div key={i} className="text-xs muted-text font-mono">{e}</div>
            ))}
          </div>
        </div>
      )}

      {/* Historical Runs */}
      <div className="panel p-4">
        <h2 className="text-sm font-semibold mb-3">历史运行</h2>
        {runs.length === 0 ? (
          <p className="text-sm muted-text">暂无运行记录，启动管线后结果将显示在此处</p>
        ) : (
          <div className="space-y-2">
            {(runs as Record<string, unknown>[]).map((run, i) => (
              <a
                key={i}
                href={`/experiments/${run.run_id}`}
                className="flex items-center justify-between p-3 panel-soft panel-hover"
              >
                <div>
                  <div className="text-sm font-medium">{(run.topic as string)?.slice(0, 80)}</div>
                  <div className="text-xs muted-text mt-1">{run.run_id as string}</div>
                </div>
                <ChevronRight className="w-4 h-4 muted-text" />
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
