import { useEffect, useRef } from 'react'
import './UploadDialog.css'

interface Props {
  /** Download, with or without the "Draw to explain" whiteboard button. */
  onDownload: (whiteboard: boolean) => void
  onClose: () => void
}

/**
 * Asked on every Download HTML (computers only): add a "Draw to explain" button to the
 * downloaded StepLab HTML? It opens the StepLab Whiteboard (Excalidraw) in a new tab.
 */
export function DownloadDialog({ onDownload, onClose }: Props) {
  const dialog = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    dialog.current?.querySelector<HTMLElement>('.btn-red')?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab' && dialog.current) {
        const f = [...dialog.current.querySelectorAll<HTMLElement>('button:not([disabled])')]
        const i = f.indexOf(document.activeElement as HTMLElement)
        if (e.shiftKey && i <= 0) (e.preventDefault(), f[f.length - 1].focus())
        else if (!e.shiftKey && i === f.length - 1) (e.preventDefault(), f[0].focus())
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      prev?.focus()
    }
  }, [onClose])

  return (
    <div className="up-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="up-dialog dl-dialog" role="dialog" aria-modal="true" aria-labelledby="dl-title" ref={dialog}>
        <div className="up-head">
          <h2 id="dl-title">Add a whiteboard to your workshop?</h2>
          <button className="up-x" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <p>
          Adds a <strong>Draw to explain</strong> button under the steps of your downloaded StepLab HTML. It opens the
          StepLab Whiteboard in a new tab, so you can sketch ideas live while you teach.
        </p>
        <p className="up-status">Powered by Excalidraw. Needs internet. Shows on computers only, not on phones.</p>
        <div className="up-foot">
          <div className="up-actions">
            <button className="btn btn-ghost-dark" onClick={() => onDownload(false)}>
              Download without it
            </button>
            <button className="btn btn-red" onClick={() => onDownload(true)}>
              Add whiteboard button
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
