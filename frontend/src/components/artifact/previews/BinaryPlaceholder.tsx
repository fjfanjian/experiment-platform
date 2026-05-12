import { File, Download } from 'lucide-react'
import { formatSize } from '../utils'

interface BinaryPlaceholderProps {
  runId: string
  path: string
  fileName?: string
  size?: number
  mimeType?: string
}

export default function BinaryPlaceholder({ runId, path: filePath, fileName, size, mimeType }: BinaryPlaceholderProps) {
  const downloadUrl = `/api/v1/runs/${runId}/artifacts/${filePath}`

  return (
    <div className="flex flex-col items-center justify-center py-12 gap-3 muted-text">
      <File className="w-12 h-12" />
      <p className="text-sm font-medium text-[var(--text)]">{fileName || filePath.split('/').pop()}</p>
      {mimeType && <p className="text-xs">{mimeType}</p>}
      {size !== undefined && <p className="text-xs">{formatSize(size)}</p>}
      <p className="text-xs mt-2">此文件类型不支持在线预览</p>
      <a
        href={downloadUrl}
        download={fileName}
        className="btn-secondary mt-2 !text-xs !py-1.5 !px-3 inline-flex items-center gap-1.5"
      >
        <Download className="w-3.5 h-3.5" />
        下载文件
      </a>
    </div>
  )
}
