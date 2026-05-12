import { X, Copy, Download, Loader2, AlertCircle, FileText } from 'lucide-react'
import { detectFileType, isBinaryContent } from './utils'
import MarkdownPreview from './previews/MarkdownPreview'
import CodePreview from './previews/CodePreview'
import ImagePreview from './previews/ImagePreview'
import TextPreview from './previews/TextPreview'
import BinaryPlaceholder from './previews/BinaryPlaceholder'
import type { ArtifactContent } from './types'

interface ArtifactViewerProps {
  runId: string
  selectedPath: string | null
  fileContent: ArtifactContent | null
  fileLoading: boolean
  fileError: string | null
  onRetry: () => void
  onClose: () => void
}

export default function ArtifactViewer({
  runId, selectedPath, fileContent, fileLoading, fileError, onRetry, onClose,
}: ArtifactViewerProps) {
  if (!selectedPath) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 muted-text py-12">
        <FileText className="w-12 h-12" />
        <p className="text-sm">选择一个文件以预览</p>
      </div>
    )
  }

  if (fileLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 muted-text py-12">
        <Loader2 className="w-8 h-8 animate-spin" />
        <p className="text-sm">加载中...</p>
      </div>
    )
  }

  if (fileError) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 py-12">
        <AlertCircle className="w-10 h-10 text-[var(--danger)]" />
        <p className="text-sm text-[var(--danger)]">{fileError}</p>
        <button onClick={onRetry} className="btn-secondary !text-xs !py-1.5 !px-3">
          重试
        </button>
      </div>
    )
  }

  if (!fileContent) return null

  const fileName = selectedPath.split('/').pop() || selectedPath
  const fileType = detectFileType(fileName, fileContent.mime_type)
  const effectiveType = fileType !== 'binary' && isBinaryContent(fileContent.content)
    ? 'binary'
    : fileType

  const downloadUrl = `/api/v1/runs/${runId}/artifacts/${selectedPath}`

  const handleCopy = () => {
    navigator.clipboard.writeText(selectedPath).catch(() => {})
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border)] flex-shrink-0">
        <span className="text-sm font-medium truncate flex-1 min-w-0 mr-2" title={fileName}>
          {fileName}
        </span>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button onClick={handleCopy} className="p-1.5 rounded hover:bg-[var(--bg-soft)] transition-colors" title="复制路径">
            <Copy className="w-3.5 h-3.5 muted-text" />
          </button>
          <a
            href={downloadUrl}
            download={fileName}
            className="p-1.5 rounded hover:bg-[var(--bg-soft)] transition-colors"
            title="下载"
          >
            <Download className="w-3.5 h-3.5 muted-text" />
          </a>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-[var(--bg-soft)] transition-colors" title="关闭">
            <X className="w-3.5 h-3.5 muted-text" />
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-auto p-3">
        {effectiveType === 'markdown' && <MarkdownPreview content={fileContent.content} />}
        {effectiveType === 'code' && <CodePreview content={fileContent.content} fileName={fileName} />}
        {effectiveType === 'json' && <CodePreview content={fileContent.content} fileName=".json" />}
        {effectiveType === 'image' && <ImagePreview content={fileContent.content} mimeType={fileContent.mime_type} />}
        {effectiveType === 'text' && <TextPreview content={fileContent.content} />}
        {effectiveType === 'binary' && (
          <BinaryPlaceholder
            runId={runId}
            path={selectedPath}
            fileName={fileName}
            mimeType={fileContent.mime_type}
          />
        )}
      </div>
    </div>
  )
}
