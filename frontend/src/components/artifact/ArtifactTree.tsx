import {
  ChevronRight, ChevronDown, Folder, FolderOpen,
  FileText, FileCode, FileJson, File as FileIcon, Image,
} from 'lucide-react'
import type { ArtifactNode } from './types'
import { formatSize } from './utils'

interface ArtifactTreeProps {
  tree: ArtifactNode
  selectedPath: string | null
  expandedPaths: Set<string>
  onSelect: (path: string) => void
  onToggle: (path: string) => void
  level?: number
}

function getIcon(node: ArtifactNode, isExpanded: boolean) {
  if (node.type === 'directory') {
    return isExpanded
      ? <FolderOpen className="w-4 h-4 flex-shrink-0 text-yellow-500" />
      : <Folder className="w-4 h-4 flex-shrink-0 text-yellow-500" />
  }

  const ext = node.name.toLowerCase().slice(node.name.lastIndexOf('.'))
  if (['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'].includes(ext)) {
    return <Image className="w-4 h-4 flex-shrink-0 text-purple-400" />
  }
  if (ext === '.json') return <FileJson className="w-4 h-4 flex-shrink-0 text-orange-400" />
  if (['.py', '.ts', '.tsx', '.js', '.jsx', '.yaml', '.yml', '.sh', '.css', '.html', '.xml', '.toml', '.sql', '.R', '.tex', '.bib'].includes(ext)) {
    return <FileCode className="w-4 h-4 flex-shrink-0 text-blue-400" />
  }
  if (['.txt', '.log', '.csv', '.md'].includes(ext)) {
    return <FileText className="w-4 h-4 flex-shrink-0 text-green-400" />
  }
  return <FileIcon className="w-4 h-4 flex-shrink-0 muted-text" />
}

export default function ArtifactTree({
  tree, selectedPath, expandedPaths, onSelect, onToggle, level = 0,
}: ArtifactTreeProps) {
  return <ArtifactTreeNode
    node={tree}
    selectedPath={selectedPath}
    expandedPaths={expandedPaths}
    onSelect={onSelect}
    onToggle={onToggle}
    level={level}
  />
}

function ArtifactTreeNode({
  node, selectedPath, expandedPaths, onSelect, onToggle, level,
}: {
  node: ArtifactNode
  selectedPath: string | null
  expandedPaths: Set<string>
  onSelect: (path: string) => void
  onToggle: (path: string) => void
  level: number
}) {
  const isDir = node.type === 'directory'
  const isExpanded = expandedPaths.has(node.path)
  const isSelected = node.type === 'file' && selectedPath === node.path
  const indent = Math.min(level, 10) * 16

  const sorted = isDir && node.children
    ? [...node.children].sort((a, b) => {
        if (a.type !== b.type) return a.type === 'directory' ? -1 : 1
        return a.name.localeCompare(b.name)
      })
    : null

  return (
    <div>
      <div
        className={`flex items-center gap-1 py-1 px-1.5 rounded cursor-pointer text-sm transition-colors truncate
          ${isSelected ? 'bg-[var(--primary-soft)] text-[var(--primary)]' : 'hover:bg-[var(--bg-soft)]'}`}
        style={{ paddingLeft: indent + 6 }}
        onClick={() => isDir ? onToggle(node.path) : onSelect(node.path)}
        title={node.name}
      >
        {isDir && (
          isExpanded
            ? <ChevronDown className="w-3.5 h-3.5 flex-shrink-0 muted-text" />
            : <ChevronRight className="w-3.5 h-3.5 flex-shrink-0 muted-text" />
        )}
        {getIcon(node, isExpanded)}
        <span className="truncate flex-1 min-w-0">{node.name}</span>
        {node.type === 'file' && node.size !== undefined && (
          <span className="text-[11px] muted-text flex-shrink-0 ml-1">{formatSize(node.size)}</span>
        )}
      </div>
      {isDir && isExpanded && sorted && (
        <div>
          {sorted.map((child) => (
            <ArtifactTreeNode
              key={child.path}
              node={child}
              selectedPath={selectedPath}
              expandedPaths={expandedPaths}
              onSelect={onSelect}
              onToggle={onToggle}
              level={level + 1}
            />
          ))}
        </div>
      )}
    </div>
  )
}
