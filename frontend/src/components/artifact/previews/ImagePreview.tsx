interface ImagePreviewProps {
  content: string
  mimeType: string
}

export default function ImagePreview({ content, mimeType }: ImagePreviewProps) {
  if (mimeType === 'image/svg+xml') {
    const cleaned = content.replace(/<script[\s\S]*?<\/script>/gi, '')
    return (
      <div
        className="flex justify-center p-4"
        dangerouslySetInnerHTML={{ __html: cleaned }}
      />
    )
  }

  const dataUri = `data:${mimeType};base64,${content}`

  return (
    <div className="flex justify-center p-4">
      <img
        src={dataUri}
        alt="preview"
        className="max-w-full max-h-[60vh] object-contain rounded-lg"
      />
    </div>
  )
}
