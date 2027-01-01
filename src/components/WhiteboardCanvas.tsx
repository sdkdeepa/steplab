import { useEffect, useRef, useState } from 'react'
import { Excalidraw, loadFromBlob, serializeAsJSON } from '@excalidraw/excalidraw'
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types'
import '@excalidraw/excalidraw/index.css'
import { downloadFile, store } from '../lib/storage'

/**
 * The Excalidraw canvas inside the StepLab Whiteboard. Loaded only when someone opens
 * /whiteboard (see Whiteboard.tsx), because it is much bigger than the rest of StepLab.
 * Everything stays in this browser: autosaved as you draw, and downloadable as a .excalidraw file.
 */
interface Props {
  storageKey: string
  fileName: string
  /** Gives the page its Open / Download actions once the canvas is ready. */
  onReady: (actions: { download: () => void; open: (file: File) => Promise<void> }) => void
}

type Scene = { elements?: readonly unknown[]; appState?: Record<string, unknown>; files?: Record<string, unknown> }

const readSaved = (key: string): Scene | null => {
  try {
    const raw = store.get(key)
    return raw ? (JSON.parse(raw) as Scene) : null
  } catch {
    return null
  }
}

const currentTheme = (): 'light' | 'dark' => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

export default function WhiteboardCanvas({ storageKey, fileName, onReady }: Props) {
  const api = useRef<ExcalidrawImperativeAPI | null>(null)
  const saveTimer = useRef<number | undefined>(undefined)
  const [theme, setTheme] = useState(currentTheme)
  const [initial] = useState(() => readSaved(storageKey))

  // Follow StepLab's light / dark switch.
  useEffect(() => {
    const watch = new MutationObserver(() => setTheme(currentTheme()))
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => watch.disconnect()
  }, [])

  const sceneJson = () => {
    const a = api.current!
    return serializeAsJSON(a.getSceneElements(), a.getAppState(), a.getFiles(), 'local')
  }

  // Keep the drawing in this browser as you draw (a moment after you stop).
  const onChange = () => {
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      if (api.current) store.set(storageKey, sceneJson())
    }, 300)
  }
  useEffect(() => () => window.clearTimeout(saveTimer.current), [])

  const ready = (a: ExcalidrawImperativeAPI) => {
    api.current = a
    onReady({
      download: () => downloadFile(fileName, sceneJson(), 'application/json'),
      open: async (file) => {
        const scene = await loadFromBlob(file, null, null)
        a.updateScene({ elements: scene.elements, appState: { ...scene.appState } })
        if (scene.files) a.addFiles(Object.values(scene.files))
        a.scrollToContent(undefined, { fitToContent: true })
        store.set(storageKey, sceneJson())
      },
    })
  }

  return (
    <Excalidraw
      excalidrawAPI={ready}
      initialData={initial ? { elements: initial.elements as never, appState: { ...(initial.appState ?? {}), collaborators: undefined } as never, files: initial.files as never, scrollToContent: true } : null}
      onChange={onChange}
      theme={theme}
      UIOptions={{ canvasActions: { toggleTheme: false } }}
    />
  )
}
