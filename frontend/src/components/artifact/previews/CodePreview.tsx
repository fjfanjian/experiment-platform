import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { EXTENSION_LANGUAGE_MAP } from '../utils'

interface CodePreviewProps {
  content: string
  fileName?: string
}

export default function CodePreview({ content, fileName }: CodePreviewProps) {
  const ext = fileName
    ? fileName.toLowerCase().slice(fileName.lastIndexOf('.'))
    : ''
  const language = EXTENSION_LANGUAGE_MAP[ext] || 'text'

  const truncated = content.length > 500_000
  const displayContent = truncated ? content.slice(0, 500_000) : content

  return (
    <div>
      {truncated && (
        <div className="mb-3 px-3 py-2 rounded panel-soft text-xs text-yellow-500">
          文件过大，仅显示前 500KB。完整文件请通过下载获取。
        </div>
      )}
      <SyntaxHighlighter
        style={oneDark}
        language={language}
        PreTag="div"
        showLineNumbers={content.split('\n').length > 5}
        customStyle={{
          margin: 0,
          borderRadius: '0.5rem',
          fontSize: '0.8125rem',
          maxHeight: '60vh',
        }}
      >
        {displayContent}
      </SyntaxHighlighter>
    </div>
  )
}
