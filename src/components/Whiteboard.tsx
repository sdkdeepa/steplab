import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Logo } from './Logo'
import { NavLinks, type NavActions } from './NavLinks'
import { ThemeToggle } from './ThemeToggle'
import { isDesktop } from '../lib/pwa'
import { appRoot } from '../lib/routes'
import { slugify } from '../lib/parser'
import './Whiteboard.css'

/**
 * The StepLab Whiteboard, at /whiteboard (computers only).
 *
 * It is Excalidraw (MIT), built into StepLab: no sign-in, no StepLab server, and no outside
 * service. The drawing is kept in this browser as you draw and can be downloaded as a
 * .excalidraw file. Its fonts are hosted with StepLab (vite.config.ts), so it also works
 * offline in the desktop app.
 *
 * /whiteboard?for=Lab+title keeps a separate board per lab (the "Draw to explain" button
 * in downloaded StepLab HTML adds it).
 */
declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string | string[]
  }
}

// Loaded only here: Excalidraw is much bigger than the rest of StepLab.
const WhiteboardCanvas = lazy(() => {
  window.EXCALIDRAW_ASSET_PATH = location.origin + appRoot() + 'excalidraw/'
  return import('./WhiteboardCanvas')
})

export const boardName = () => (new URLSearchParams(location.search).get('for') || '').trim().slice(0, 120)
const boardKey = (name: string) => 'steplab:whiteboard:' + (name || 'default')

type Actions = { download: () => void; open: (file: File) => Promise<void> }

export function Whiteboard({ nav }: { nav: NavActions }) {
  const name = boardName()
  const desktop = isDesktop()
  const [actions, setActions] = useState<Actions | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    document.title = (name ? `Whiteboard · ${name}` : 'Whiteboard') + ' · StepLab'
  }, [name])

  return (
    <div className="home whiteboard-page">
      <header className="home-nav">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); nav.onHome() }}>
          <Logo /> StepLab
        </a>
        <div className="home-nav-right">
          <NavLinks {...nav} variant="home" />
          <ThemeToggle />
        </div>
      </header>

      <div className="wb-bar">
        <h1>{name ? `Whiteboard · ${name}` : 'Whiteboard'}</h1>
        <a className="wb-credit" href="https://excalidraw.com" target="_blank" rel="noopener noreferrer">
          Powered by Excalidraw
        </a>
        {desktop && (
          <div className="wb-actions">
            <button className="btn btn-ghost-dark" onClick={() => fileInput.current?.click()} disabled={!actions}>
              Open .excalidraw
            </button>
            <button className="btn btn-red" onClick={() => actions?.download()} disabled={!actions}>
              Download .excalidraw
            </button>
          </div>
        )}
      </div>

      {!desktop ? (
        <p className="wb-notice" role="status">
          The whiteboard works on a computer. Open StepLab on a laptop or desktop to draw.
        </p>
      ) : (
        <>
          <p className="wb-note">Saved in this browser as you draw. Download it to keep a copy or share it.</p>
          <div className="wb-canvas" aria-label="Whiteboard">
            <Suspense fallback={<p className="wb-loading">Opening the whiteboard…</p>}>
              <WhiteboardCanvas key={name} storageKey={boardKey(name)} fileName={`${slugify(name || 'whiteboard')}.excalidraw`} onReady={setActions} />
            </Suspense>
          </div>
        </>
      )}
      <input
        ref={fileInput}
        type="file"
        accept=".excalidraw,application/json"
        hidden
        aria-label="Open a .excalidraw file"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file && actions) void actions.open(file)
          e.target.value = ''
        }}
      />
    </div>
  )
}
