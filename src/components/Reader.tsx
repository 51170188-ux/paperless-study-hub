import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import { useHub } from '../hooks/useHub'
import type { Attachment } from '../types'
import { Icon } from './UI'

export async function fileType(file: File): Promise<Attachment['mimeType'] | null> {
  if (!file.size) return null
  if (file.type === 'application/pdf' || (!file.type && /\.pdf$/i.test(file.name))) {
    const header = await file.slice(0, 1024).text()
    if (!header.includes('%PDF-')) return null
    const { loadPDF } = await import('../utils/pdf')
    const task = loadPDF(await file.arrayBuffer())
    try {
      await task.promise
      return 'application/pdf'
    } catch {
      return null
    } finally {
      await task.destroy()
    }
  }
  if (!/^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(file.type)) return null
  try {
    const bitmap = await createImageBitmap(file)
    bitmap.close()
    return file.type as Attachment['mimeType']
  } catch {
    return null
  }
}

export function Reader({ file }: { file: Attachment }) {
  const { l } = useHub()
  const [pdf, setPdf] = useState<PDFDocumentProxy>()
  const [src, setSrc] = useState('')
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(100)
  const [error, setError] = useState(false)
  const [width, setWidth] = useState(0)
  const viewport = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry?.contentRect.width ?? 0)))
    observer.observe(viewport.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (file.mimeType !== 'application/pdf') {
      const url = URL.createObjectURL(file.blob)
      setSrc(url)
      return () => URL.revokeObjectURL(url)
    }
    let alive = true
    let task: ReturnType<typeof import('../utils/pdf').loadPDF> | undefined
    async function open() {
      const [{ loadPDF }, bytes] = await Promise.all([import('../utils/pdf'), file.blob.arrayBuffer()])
      if (!alive) return
      task = loadPDF(bytes)
      const document = await task.promise
      if (alive) setPdf(document)
    }
    void open().catch(() => {
      if (alive) setError(true)
    })
    return () => {
      alive = false
      void task?.destroy()
    }
  }, [file.blob, file.mimeType])
  useEffect(() => {
    const node = canvas.current
    if (!pdf || !node || width <= 0) return
    let active = true
    let render: RenderTask | undefined
    setError(false)
    viewport.current?.scrollTo(0, 0)
    void pdf
      .getPage(page)
      .then(async (sheet) => {
        if (!active) return
        const scale = (((width - 16) / sheet.getViewport({ scale: 1 }).width) * zoom) / 100
        const size = sheet.getViewport({ scale })
        const ratio = Math.min(window.devicePixelRatio || 1, 2, 4096 / Math.max(size.width, size.height))
        const view = sheet.getViewport({ scale: scale * ratio })
        node.width = Math.ceil(view.width)
        node.height = Math.ceil(view.height)
        node.style.width = size.width + 'px'
        node.style.height = size.height + 'px'
        render = sheet.render({ canvas: node, viewport: view })
        await render.promise
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
      render?.cancel()
    }
  }, [pdf, width, page, zoom])
  return (
    <section className="reader">
      <div className="row readerTools wrap">
        {pdf && (
          <div className="row tight">
            <Icon label={l('previousPage')} disabled={page === 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft />
            </Icon>
            {page} / {pdf.numPages}
            <Icon label={l('nextPage')} disabled={page === pdf.numPages} onClick={() => setPage(page + 1)}>
              <ChevronRight />
            </Icon>
          </div>
        )}
        <div className="row tight">
          <Icon label={l('zoomOut')} disabled={zoom === 50} onClick={() => setZoom(zoom - 25)}>
            <Minus />
          </Icon>
          <button className="plain" title={l('fitWidth')} onClick={() => setZoom(100)}>
            {zoom}%
          </button>
          <Icon label={l('zoomIn')} disabled={zoom === 300} onClick={() => setZoom(zoom + 25)}>
            <Plus />
          </Icon>
        </div>
      </div>
      <div ref={viewport} className="viewport">
        {error && <p className="warning">{l('unableToRenderThisFile')}</p>}
        {file.mimeType === 'application/pdf' ? (
          <canvas aria-label={file.name} ref={canvas} />
        ) : (
          src && (
            <img alt={file.name} src={src} onError={() => setError(true)} style={{ width: zoom + '%' }} />
          )
        )}
      </div>
    </section>
  )
}
