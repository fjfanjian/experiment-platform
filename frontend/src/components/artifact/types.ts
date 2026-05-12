export interface ArtifactNode {
  name: string
  path: string
  type: 'directory' | 'file'
  children?: ArtifactNode[]
  size?: number
  mtime?: number
}

export interface ArtifactContent {
  path: string
  mime_type: string
  content: string
  encoding?: string
}

export type FileType = 'markdown' | 'code' | 'image' | 'json' | 'text' | 'binary'

export interface ArtifactTreeProps {
  tree: ArtifactNode
  selectedPath: string | null
  expandedPaths: Set<string>
  onSelect: (path: string) => void
  onToggle: (path: string) => void
  level?: number
}

export interface ArtifactViewerProps {
  runId: string
  selectedPath: string | null
  fileContent: ArtifactContent | null
  fileLoading: boolean
  fileError: string | null
  onRetry: () => void
  onClose: () => void
}
