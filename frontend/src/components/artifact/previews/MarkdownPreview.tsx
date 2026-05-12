import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'

interface MarkdownPreviewProps {
  content: string
}

export default function MarkdownPreview({ content }: MarkdownPreviewProps) {
  return (
    <div className="prose prose-sm max-w-none dark:prose-invert
      prose-headings:text-[var(--text)] prose-p:text-[var(--text)] prose-strong:text-[var(--text)]
      prose-code:text-[var(--primary)] prose-code:bg-[var(--bg-soft)] prose-code:px-1 prose-code:py-0.5 prose-code:rounded
      prose-pre:bg-[var(--bg-soft)] prose-pre:border prose-pre:border-[var(--border)]
      prose-a:text-[var(--primary)] prose-a:no-underline hover:prose-a:underline
      prose-table:border-[var(--border)] prose-th:border-[var(--border)] prose-td:border-[var(--border)]
      prose-th:bg-[var(--bg-soft)] prose-th:px-3 prose-th:py-2 prose-td:px-3 prose-td:py-2
      prose-blockquote:border-l-[var(--primary)] prose-blockquote:text-[var(--muted)]
      prose-li:text-[var(--text)]"
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '')
            const codeStr = String(children).replace(/\n$/, '')
            if (match) {
              return (
                <SyntaxHighlighter
                  style={oneDark}
                  language={match[1]}
                  PreTag="div"
                  customStyle={{ margin: 0, borderRadius: '0.5rem', fontSize: '0.8125rem' }}
                >
                  {codeStr}
                </SyntaxHighlighter>
              )
            }
            return <code className={className} {...props}>{children}</code>
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
