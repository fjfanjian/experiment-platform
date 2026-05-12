interface TextPreviewProps {
  content: string
}

export default function TextPreview({ content }: TextPreviewProps) {
  const truncated = content.length > 500_000
  const displayContent = truncated ? content.slice(0, 500_000) : content

  return (
    <div>
      {truncated && (
        <div className="mb-3 px-3 py-2 rounded panel-soft text-xs text-yellow-500">
          文件过大，仅显示前 500KB。完整文件请通过下载获取。
        </div>
      )}
      <pre className="text-xs font-mono panel-soft p-3 rounded whitespace-pre-wrap break-all max-h-[60vh] overflow-y-auto">
        {displayContent}
      </pre>
    </div>
  )
}
