import type { FileType } from './types'

const CODE_EXTENSIONS = new Set([
  '.py', '.ts', '.tsx', '.js', '.jsx', '.yaml', '.yml', '.toml',
  '.sh', '.bash', '.css', '.html', '.xml', '.tex', '.bib', '.sty', '.cls',
  '.R', '.sql', '.cfg', '.ini', '.dockerfile', '.gitignore', '.env',
])

const IMAGE_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.bmp', '.ico',
])

const TEXT_EXTENSIONS = new Set([
  '.txt', '.log', '.csv', '.tsv',
])

const MARKDOWN_EXTENSIONS = new Set(['.md', '.mdx'])

export const EXTENSION_LANGUAGE_MAP: Record<string, string> = {
  '.py': 'python', '.ts': 'typescript', '.tsx': 'tsx', '.js': 'javascript',
  '.jsx': 'jsx', '.yaml': 'yaml', '.yml': 'yaml', '.json': 'json',
  '.sh': 'bash', '.bash': 'bash', '.css': 'css', '.html': 'xml',
  '.xml': 'xml', '.toml': 'toml', '.sql': 'sql', '.R': 'r',
  '.tex': 'latex', '.bib': 'bibtex', '.cfg': 'ini', '.ini': 'ini',
  '.md': 'markdown', '.mdx': 'markdown', '.sty': 'latex', '.cls': 'latex',
}

export function detectFileType(fileName: string, mimeType: string): FileType {
  const ext = fileName.toLowerCase().slice(fileName.lastIndexOf('.'))

  if (mimeType === 'text/markdown' || MARKDOWN_EXTENSIONS.has(ext)) return 'markdown'
  if (mimeType.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)) return 'image'
  if (mimeType === 'application/json' || ext === '.json') return 'json'
  if (CODE_EXTENSIONS.has(ext) || (mimeType.startsWith('text/') && ext !== '')) return 'code'
  if (mimeType === 'text/plain' || TEXT_EXTENSIONS.has(ext)) return 'text'

  return 'binary'
}

export function isBinaryContent(content: string): boolean {
  if (!content || content.length === 0) return false
  const sample = content.length > 1000 ? content.slice(0, 1000) : content
  let nonPrintable = 0
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i)
    if (code === 0 || (code < 32 && code !== 9 && code !== 10 && code !== 13)) {
      nonPrintable++
    }
  }
  return nonPrintable / sample.length > 0.05
}

export function formatSize(bytes?: number): string {
  if (bytes === undefined || bytes === null) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
