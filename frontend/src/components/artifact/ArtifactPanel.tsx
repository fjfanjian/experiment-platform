import { useState, useEffect, useRef, useCallback } from 'react'
import { RefreshCw, FolderOpen, AlertCircle, ChevronRight } from 'lucide-react'
import { runsApi } from '@/api/client'
import ArtifactTree from './ArtifactTree'
import ArtifactViewer from './ArtifactViewer'
import type { ArtifactNode, ArtifactContent } from './types'

interface ArtifactPanelProps {
  runId: string
}

export default function ArtifactPanel({ runId }: ArtifactPanelProps) {
  const [tree, setTree] = useState<ArtifactNode | null>(null)
  const [treeLoading, setTreeLoading] = useState(true)
  const [treeError, setTreeError] = useState<string | null>(null)

  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set())

  const [fileContent, setFileContent] = useState<ArtifactContent | null>(null)
  const [fileLoading, setFileLoading] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)

  const contentCache = useRef<Map<string, ArtifactContent>>(new Map())
  const abortRef = useRef<AbortController | null>(null)

  const loadTree = useCallback(async () => {
    setTreeLoading(true)
    setTreeError(null)
    try {
      const data = await runsApi.artifacts(runId)
      const root = data.tree as ArtifactNode
      setTree(root)

      const expanded = new Set<string>()
      expanded.add(root.path)
      const deliverables = root.children?.find(
        (c) => c.name === 'deliverables' && c.type === 'directory'
      )
      if (deliverables) expanded.add(deliverables.path)
      setExpandedPaths(expanded)
    } catch (e) {
      setTreeError((e as Error).message)
    }
    setTreeLoading(false)
  }, [runId])

  useEffect(() => {
    loadTree()
  }, [loadTree])

  const loadFile = useCallback(async (path: string) => {
    const cached = contentCache.current.get(path)
    if (cached) {
      setFileContent(cached)
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setFileLoading(true)
    setFileError(null)
    setFileContent(null)

    try {
      const data = await runsApi.artifact(runId, path)
      if (!controller.signal.aborted) {
        setFileContent(data)
        contentCache.current.set(path, data)
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        setFileError((e as Error).message)
      }
    }
    if (!controller.signal.aborted) {
      setFileLoading(false)
    }
  }, [runId])

  const handleSelect = useCallback((path: string) => {
    setSelectedPath(path)
    loadFile(path)
  }, [loadFile])

  const handleToggle = useCallback((path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev)
      if (next.has(path)) {
        next.delete(path)
      } else {
        next.add(path)
      }
      return next
    })
  }, [])

  const handleClose = useCallback(() => {
    setSelectedPath(null)
    setFileContent(null)
    setFileError(null)
  }, [])

  const handleRetry = useCallback(() => {
    if (selectedPath) {
      contentCache.current.delete(selectedPath)
      loadFile(selectedPath)
    }
  }, [selectedPath, loadFile])

  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <FolderOpen className="w-4 h-4 muted-text" />
          <h2 className="text-sm font-semibold">产物文件</h2>
        </div>
        <button
          onClick={loadTree}
          disabled={treeLoading}
          className="p-1.5 rounded hover:bg-[var(--bg-soft)] transition-colors disabled:opacity-50"
          title="刷新"
        >
          <RefreshCw className={`w-3.5 h-3.5 muted-text ${treeLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {treeLoading && (
        <div className="flex items-center justify-center py-12 muted-text">
          <RefreshCw className="w-5 h-5 animate-spin mr-2" />
          <span className="text-sm">加载产物树...</span>
        </div>
      )}

      {treeError && !treeLoading && (
        <div className="flex flex-col items-center justify-center py-12 gap-3">
          <AlertCircle className="w-10 h-10 text-[var(--danger)]" />
          <p className="text-sm text-[var(--danger)]">{treeError}</p>
          <button onClick={loadTree} className="btn-secondary !text-xs !py-1.5 !px-3">
            重试
          </button>
        </div>
      )}

      {!treeLoading && !treeError && tree && (
        <div className="flex flex-col lg:flex-row gap-0 border border-[var(--border)] rounded-xl overflow-hidden">
          {/* Left panel: file tree */}
          <div className="lg:w-72 xl:w-80 flex-shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--border)] bg-[var(--bg-soft)] max-h-80 lg:max-h-[65vh] overflow-y-auto p-2">
            <ArtifactTree
              tree={tree}
              selectedPath={selectedPath}
              expandedPaths={expandedPaths}
              onSelect={handleSelect}
              onToggle={handleToggle}
            />
            {tree.children && tree.children.length === 0 && (
              <div className="text-center py-8 muted-text text-sm">
                该运行暂无产物文件
              </div>
            )}
          </div>

          {/* Right panel: file viewer */}
          <div className="flex-1 min-h-[320px] lg:max-h-[65vh] flex flex-col">
            <ArtifactViewer
              runId={runId}
              selectedPath={selectedPath}
              fileContent={fileContent}
              fileLoading={fileLoading}
              fileError={fileError}
              onRetry={handleRetry}
              onClose={handleClose}
            />
          </div>
        </div>
      )}

      {/* Mobile-only hint for responsive layout */}
      <div className="lg:hidden mt-2 text-xs muted-text flex items-center gap-1">
        <ChevronRight className="w-3 h-3" />
        在宽屏设备上查看可获得更好的分栏体验
      </div>
    </div>
  )
}
