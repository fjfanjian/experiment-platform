import { Fragment } from 'react'
import { Square, RotateCcw, Trash2, Loader2, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react'
import type { QueueItem } from '@/types'

export type SortField = 'created_at' | 'priority' | 'status' | 'id' | 'queue_order'
export type SortDirection = 'asc' | 'desc'

interface QueueTableProps {
  items: QueueItem[]
  sortField: SortField
  sortDir: SortDirection
  onSort: (field: SortField) => void
  logItem: number | null
  logLines: string[]
  onToggleLog: (id: number) => void
  onCancel: (id: number) => void
  onRetry: (id: number) => void
  onDelete: (id: number) => void
  loading: boolean
}

const columns: { key: SortField | null; label: string }[] = [
  { key: 'id', label: '编号' },
  { key: null, label: '名称/命令' },
  { key: 'status', label: '状态' },
  { key: 'priority', label: '优先级' },
  { key: 'created_at', label: '创建时间' },
  { key: null, label: '操作' },
]

function statusColor(s: string) {
  switch (s) {
    case 'pending': return 'bg-yellow-500/20 text-yellow-400'
    case 'running': return 'bg-blue-500/20 text-blue-400'
    case 'completed': return 'bg-green-500/20 text-green-400'
    case 'failed': return 'bg-red-500/20 text-red-400'
    case 'cancelled': return 'panel-soft muted-text'
    default: return 'panel-soft muted-text'
  }
}

function statusLabel(s: string) {
  switch (s) {
    case 'pending': return '待处理'
    case 'running': return '运行中'
    case 'completed': return '已完成'
    case 'failed': return '失败'
    case 'cancelled': return '已取消'
    case 'interrupted': return '已中断'
    default: return s
  }
}

function SortIcon({ field, sortField, sortDir }: { field: SortField; sortField: SortField; sortDir: SortDirection }) {
  if (field !== sortField) {
    return <ArrowUpDown className="w-3 h-3 muted-text opacity-40" />
  }
  return sortDir === 'desc'
    ? <ArrowDown className="w-3 h-3 text-[var(--primary)]" />
    : <ArrowUp className="w-3 h-3 text-[var(--primary)]" />
}

export default function QueueTable({
  items,
  sortField,
  sortDir,
  onSort,
  logItem,
  logLines,
  onToggleLog,
  onCancel,
  onRetry,
  onDelete,
  loading,
}: QueueTableProps) {
  return (
    <div className="panel table-wrap">
      <table className="w-full">
        <thead>
          <tr style={{ borderBottom: '1px solid var(--border)' }}>
            {columns.map(({ key, label }) => (
              <th
                key={label}
                className={`px-4 py-2 text-xs font-medium table-head ${key ? 'cursor-pointer select-none hover:text-[var(--text)] transition-colors' : ''}`}
                onClick={() => key && onSort(key)}
              >
                <span className="inline-flex items-center gap-1">
                  {label}
                  {key && <SortIcon field={key} sortField={sortField} sortDir={sortDir} />}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={6} className="px-4 py-12 text-center">
                <Loader2 className="w-5 h-5 animate-spin mx-auto muted-text" />
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-8 text-center text-sm muted-text">
                队列暂空，添加一个实验开始吧
              </td>
            </tr>
          ) : (
            items.map((item) => (
              <Fragment key={item.id}>
                <tr className="table-row" style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="px-4 py-2 text-xs muted-text font-mono">{item.id}</td>
                  <td className="px-4 py-2">
                    <div className="text-sm truncate max-w-xs">{item.command.slice(0, 80)}</div>
                  </td>
                  <td className="px-4 py-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${statusColor(item.status)}`}>
                      {statusLabel(item.status)}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-xs muted-text">{item.priority}</td>
                  <td className="px-4 py-2 text-xs muted-text">
                    {new Date(item.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-1">
                      {item.status === 'running' && (
                        <button onClick={() => onCancel(item.id)} title="取消"
                          className="p-1 rounded muted-text hover:text-red-400 panel-soft">
                          <Square className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {['failed', 'cancelled', 'completed'].includes(item.status) && (
                        <button onClick={() => onRetry(item.id)} title="重试"
                          className="p-1 rounded muted-text hover:text-blue-400 panel-soft">
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button onClick={() => onToggleLog(item.id)} title="日志"
                        className="p-1 rounded muted-text hover:text-[var(--text)] panel-soft text-xs">
                        日志
                      </button>
                      <button onClick={() => onDelete(item.id)} title="删除"
                        className="p-1 rounded muted-text hover:text-red-400 panel-soft">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
                {logItem === item.id && (
                  <tr key={`${item.id}-log`}>
                    <td colSpan={6} className="px-4 py-2">
                      <pre className="text-xs muted-text max-h-32 overflow-y-auto font-mono panel-soft p-2 rounded">
                        {logLines.join('\n') || '暂无输出'}
                      </pre>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
