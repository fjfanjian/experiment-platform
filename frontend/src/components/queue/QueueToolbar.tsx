import { Play, Square } from 'lucide-react'
import type { QueueCounts } from '@/types'

export type StatusFilter = 'all' | 'pending' | 'running' | 'completed' | 'failed'

interface QueueToolbarProps {
  activeFilter: StatusFilter
  onFilterChange: (f: StatusFilter) => void
  counts: QueueCounts | null
  daemonRunning: boolean
  onDaemonToggle: () => void
  onAddClick: () => void
  totalItems: number
}

const tabs: { key: StatusFilter; label: string; countKey: keyof QueueCounts | null }[] = [
  { key: 'all', label: '全部', countKey: null },
  { key: 'pending', label: '待处理', countKey: 'pending' },
  { key: 'running', label: '运行中', countKey: 'running' },
  { key: 'completed', label: '已完成', countKey: 'completed' },
  { key: 'failed', label: '失败', countKey: 'failed' },
]

export default function QueueToolbar({
  activeFilter,
  onFilterChange,
  counts,
  daemonRunning,
  onDaemonToggle,
  onAddClick,
  totalItems,
}: QueueToolbarProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">实验队列</h1>
          <p className="muted-text text-sm mt-1">{totalItems} 个队列项</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onDaemonToggle}
            className={`btn-secondary text-xs ${
              daemonRunning ? 'text-red-400' : 'text-green-500'
            }`}
          >
            {daemonRunning ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {daemonRunning ? '停止' : '启动'}引擎
          </button>
          <button onClick={onAddClick} className="btn-primary text-xs">
            + 添加实验
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        {tabs.map(({ key, label, countKey }) => {
          const count = countKey ? (counts?.[countKey] ?? 0) : totalItems
          const active = activeFilter === key
          return (
            <button
              key={key}
              onClick={() => onFilterChange(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-[var(--primary)] text-white'
                  : 'btn-secondary'
              }`}
            >
              {label}
              <span className={`tabular-nums ${active ? 'opacity-80' : 'muted-text'}`}>
                {count}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
