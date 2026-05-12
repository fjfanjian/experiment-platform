import { useState, useEffect, useCallback } from 'react'
import { Fragment } from 'react'
import { Play, Square, Trash2, RotateCcw, GripVertical } from 'lucide-react'
import { queueApi, daemonApi } from '@/api/client'

export default function QueuePage() {
  const [items, setItems] = useState<Record<string, unknown>[]>([])
  const [daemonRunning, setDaemonRunning] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ command: '', name: '', working_dir: '.', priority: '0', conda_env: '' })
  const [logItem, setLogItem] = useState<number | null>(null)
  const [logLines, setLogLines] = useState<string[]>([])
  const [addError, setAddError] = useState('')

  const fetchItems = useCallback(async () => {
    try {
      const data = await queueApi.list({ limit: '100' })
      setItems(data.items as Record<string, unknown>[])
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    fetchItems()
    const interval = setInterval(fetchItems, 3000)
    return () => clearInterval(interval)
  }, [fetchItems])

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
    } catch (e) {
      setAddError((e as Error).message || '添加失败，请重试')
    }
  }

  const handleCancel = async (id: number) => {
    await queueApi.cancel(id, true)
    fetchItems()
  }

  const handleRetry = async (id: number) => {
    await queueApi.retry(id)
    fetchItems()
  }

  const handleDelete = async (id: number) => {
    await queueApi.delete(id)
    fetchItems()
  }

  const handleDaemonToggle = async () => {
    if (daemonRunning) {
      await daemonApi.stop()
    } else {
      await daemonApi.start()
    }
    setDaemonRunning(!daemonRunning)
  }

  const handleViewLog = async (id: number) => {
    if (logItem === id) {
      setLogItem(null)
      return
    }
    setLogItem(id)
    try {
      const data = await queueApi.log(id, 100)
      setLogLines(data.lines)
    } catch {
      setLogLines(['No log available'])
    }
  }

  const statusColor = (s: string) => {
    switch (s) {
      case 'pending': return 'bg-yellow-500/20 text-yellow-400'
      case 'running': return 'bg-blue-500/20 text-blue-400'
      case 'completed': return 'bg-green-500/20 text-green-400'
      case 'failed': return 'bg-red-500/20 text-red-400'
      case 'cancelled': return 'panel-soft muted-text'
      default: return 'panel-soft muted-text'
    }
  }

  return (
    <div className="page-shell">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">实验队列</h1>
          <p className="muted-text text-sm mt-1">{items.length} 个队列项</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleDaemonToggle}
            className={`btn-secondary text-xs ${
              daemonRunning ? 'text-red-400' : 'text-green-500'
            }`}
          >
            {daemonRunning ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {daemonRunning ? '停止' : '启动'}引擎
          </button>
          <button
            onClick={() => { setShowAdd(true); setAddError('') }}
            className="btn-primary text-xs"
          >
            + 添加实验
          </button>
        </div>
      </div>

      {/* Add Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowAdd(false)}>
          <div className="panel p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-4">添加实验</h2>
            <div className="space-y-3">
              <input placeholder="命令（必填）" value={form.command}
                onChange={(e) => setForm({ ...form, command: e.target.value })}
                className="input-base" />
              <input placeholder="名称" value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-base" />
              <input placeholder="工作目录" value={form.working_dir}
                onChange={(e) => setForm({ ...form, working_dir: e.target.value })}
                className="input-base" />
              <div className="flex gap-3">
                <input placeholder="优先级" type="number" value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="input-base" />
                <input placeholder="Conda 环境" value={form.conda_env}
                  onChange={(e) => setForm({ ...form, conda_env: e.target.value })}
                  className="input-base" />
              </div>
              {addError && <p className="text-xs text-red-400">{addError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setShowAdd(false)} className="btn-secondary">取消</button>
                <button onClick={handleAdd} className="btn-primary">添加</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Queue Table */}
      <div className="panel table-wrap">
        <table className="w-full">
          <thead>
            <tr className="text-left" style={{ borderBottom: '1px solid var(--border)' }}>
              <th className="px-4 py-2 text-xs font-medium table-head w-8"></th>
              <th className="px-4 py-2 text-xs font-medium table-head">编号</th>
              <th className="px-4 py-2 text-xs font-medium table-head">名称/命令</th>
              <th className="px-4 py-2 text-xs font-medium table-head">状态</th>
              <th className="px-4 py-2 text-xs font-medium table-head">优先级</th>
              <th className="px-4 py-2 text-xs font-medium table-head">创建时间</th>
              <th className="px-4 py-2 text-xs font-medium table-head">操作</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <Fragment key={item.id as number}>
                <tr className="table-row" style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="px-4 py-2"><GripVertical className="w-3 h-3 muted-text cursor-grab" /></td>
                  <td className="px-4 py-2 text-xs muted-text font-mono">{item.id as number}</td>
                  <td className="px-4 py-2">
                    <div className="text-sm truncate max-w-xs">{(item.command as string)?.slice(0, 80)}</div>
                  </td>
                  <td className="px-4 py-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${statusColor(item.status as string)}`}>
                      {item.status as string}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-xs muted-text">{item.priority as number}</td>
                  <td className="px-4 py-2 text-xs muted-text">
                    {item.created_at ? new Date(item.created_at as string).toLocaleString() : '-'}
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-1">
                      {(item.status as string) === 'running' && (
                        <button onClick={() => handleCancel(item.id as number)} title="取消"
                          className="p-1 rounded muted-text hover:text-red-400 panel-soft">
                          <Square className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {['failed', 'cancelled', 'completed'].includes(item.status as string) && (
                        <button onClick={() => handleRetry(item.id as number)} title="重试"
                          className="p-1 rounded muted-text hover:text-blue-400 panel-soft">
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button onClick={() => handleViewLog(item.id as number)} title="日志"
                        className="p-1 rounded muted-text hover:text-[var(--text)] panel-soft text-xs">
                        日志
                      </button>
                      <button onClick={() => handleDelete(item.id as number)} title="删除"
                        className="p-1 rounded muted-text hover:text-red-400 panel-soft">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
                {logItem === item.id && (
                  <tr>
                    <td colSpan={7} className="px-4 py-2">
                      <pre className="text-xs muted-text max-h-32 overflow-y-auto font-mono panel-soft p-2 rounded">
                        {logLines.join('\n') || '暂无输出'}
                      </pre>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm muted-text">
                  队列暂空，添加一个实验开始吧
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
