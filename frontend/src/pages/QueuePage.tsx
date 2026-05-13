import { useState, useEffect, useCallback } from 'react'
import { queueApi, daemonApi } from '@/api/client'
import type { QueueItem, QueueCounts } from '@/types'
import QueueToolbar from '@/components/queue/QueueToolbar'
import QueueTable from '@/components/queue/QueueTable'
import QueuePagination from '@/components/queue/QueuePagination'
import type { StatusFilter } from '@/components/queue/QueueToolbar'
import type { SortField, SortDirection } from '@/components/queue/QueueTable'

const PAGE_SIZE = 20

export default function QueuePage() {
  const [items, setItems] = useState<QueueItem[]>([])
  const [counts, setCounts] = useState<QueueCounts | null>(null)
  const [total, setTotal] = useState(0)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sortField, setSortField] = useState<SortField>('created_at')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [currentPage, setCurrentPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [daemonRunning, setDaemonRunning] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ command: '', name: '', working_dir: '.', priority: '0', conda_env: '' })
  const [logItem, setLogItem] = useState<number | null>(null)
  const [logLines, setLogLines] = useState<string[]>([])
  const [addError, setAddError] = useState('')

  const fetchItems = useCallback(async () => {
    setError(null)
    try {
      const params: Record<string, string> = {
        limit: String(PAGE_SIZE),
        offset: String((currentPage - 1) * PAGE_SIZE),
        sort_by: sortField,
        sort_order: sortDir,
      }
      if (statusFilter !== 'all') {
        params.status = statusFilter
      }
      const data = await queueApi.list(params)
      setItems(data.items as QueueItem[])
      setTotal(data.total)
    } catch (err) {
      setError((err as Error).message || '加载失败')
    } finally {
      setLoading(false)
    }
  }, [currentPage, statusFilter, sortField, sortDir])

  const fetchCounts = useCallback(async () => {
    try {
      const c = await queueApi.counts()
      setCounts(c)
    } catch { /* non-critical */ }
  }, [])

  useEffect(() => {
    setLoading(true)
    fetchItems()
    fetchCounts()
    const interval = setInterval(() => {
      fetchItems()
      fetchCounts()
    }, 3000)
    return () => clearInterval(interval)
  }, [fetchItems, fetchCounts])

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
    } catch (e) {
      setAddError((e as Error).message || '添加失败，请重试')
    }
  }

  const handleCancel = async (id: number) => {
    await queueApi.cancel(id, true)
    fetchItems()
    fetchCounts()
  }

  const handleRetry = async (id: number) => {
    await queueApi.retry(id)
    fetchItems()
    fetchCounts()
  }

  const handleDelete = async (id: number) => {
    await queueApi.delete(id)
    if (logItem === id) setLogItem(null)
    fetchItems()
    fetchCounts()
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

  const handleFilterChange = (f: StatusFilter) => {
    setStatusFilter(f)
    setCurrentPage(1)
  }

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDir('desc')
    }
  }

  return (
    <div className="page-shell">
      <QueueToolbar
        activeFilter={statusFilter}
        onFilterChange={handleFilterChange}
        counts={counts}
        daemonRunning={daemonRunning}
        onDaemonToggle={handleDaemonToggle}
        onAddClick={() => { setShowAdd(true); setAddError('') }}
        totalItems={total}
      />

      {error && (
        <div className="panel p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      <QueueTable
        items={items}
        sortField={sortField}
        sortDir={sortDir}
        onSort={handleSort}
        logItem={logItem}
        logLines={logLines}
        onToggleLog={handleViewLog}
        onCancel={handleCancel}
        onRetry={handleRetry}
        onDelete={handleDelete}
        loading={loading}
      />

      <QueuePagination
        currentPage={currentPage}
        totalPages={Math.ceil(total / PAGE_SIZE)}
        totalItems={total}
        pageSize={PAGE_SIZE}
        onPageChange={setCurrentPage}
      />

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
    </div>
  )
}
