import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { VitePWA } from 'vite-plugin-pwa'
import { STEPLAB_URL } from './src/config.ts'

// Fills %STEPLAB_URL% in index.html (share-preview tags) from src/config.ts,
// so a fork changes its site address in one place.
function siteUrl(): Plugin {
  const url = STEPLAB_URL.endsWith('/') ? STEPLAB_URL : `${STEPLAB_URL}/`
  return { name: 'steplab-site-url', transformIndexHtml: (html) => html.replaceAll('%STEPLAB_URL%', url) }
}

// The Whiteboard (Excalidraw) draws with its own handwriting fonts. Hosting them with StepLab
// (at excalidraw/fonts/) means nothing is fetched from an outside CDN and it works offline.
// The Chinese/Japanese/Korean font (Xiaolai, 13 MB) is left out: only text in those
// languages falls back to Excalidraw's CDN.
const EXCALIDRAW_FONTS = 'node_modules/@excalidraw/excalidraw/dist/prod/fonts'
function excalidrawFonts(): Plugin {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = join(dir, name)
      if (name === 'Xiaolai') return []
      return statSync(full).isDirectory() ? files(full) : [full]
    })
  const all = () => files(EXCALIDRAW_FONTS).map((full) => ({ full, rel: relative(EXCALIDRAW_FONTS, full).split('\\').join('/') }))
  return {
    name: 'steplab-excalidraw-fonts',
    // npm run dev / preview: serve them from node_modules
    configureServer(server) {
      server.middlewares.use('/excalidraw/fonts/', (req, res, next) => {
        const hit = all().find((f) => f.rel === decodeURIComponent((req.url || '').split('?')[0].replace(/^\//, '')))
        if (!hit) return next()
        res.setHeader('Content-Type', 'font/woff2')
        res.end(readFileSync(hit.full))
      })
    },
    // npm run build: copy them into dist/excalidraw/fonts/
    generateBundle() {
      for (const f of all()) this.emitFile({ type: 'asset', fileName: `excalidraw/fonts/${f.rel}`, source: readFileSync(f.full) })
    },
  }
}

// What the desktop app stores up front: StepLab and the Whiteboard, with everything they load
// right away. Excalidraw's extras (like "Mermaid to Excalidraw", ~5 MB) are stored the first
// time someone uses them instead (runtimeCaching below), so installing stays small.
const precacheJs = new Set<string>()
function precacheList(): Plugin {
  return {
    name: 'steplab-precache-list',
    generateBundle(_options, bundle) {
      precacheJs.clear()
      const visit = (file: string) => {
        const chunk = bundle[file]
        if (precacheJs.has(file) || !chunk || chunk.type !== 'chunk') return
        precacheJs.add(file)
        chunk.imports.forEach(visit)
      }
      for (const [file, chunk] of Object.entries(bundle)) {
        if (chunk.type !== 'chunk') continue
        if (chunk.isEntry) visit(file)
        // The Whiteboard, plus the small pieces it loads as soon as it opens: its English text
        // and its file open / save helpers.
        if (chunk.name === 'WhiteboardCanvas') {
          visit(file)
          chunk.dynamicImports.filter((f) => /\/(en-|file-open-|directory-open-|file-save-|roundRect-)[^/]*\.js$/.test('/' + f)).forEach(visit)
        }
      }
    },
  }
}

// The desktop app (PWA): a service worker that caches StepLab itself so it works offline.
// src/lib/pwa.ts turns it on for desktop browsers only, and offers "Reload" for new versions.
//
// MAINTAINER SAFETY SWITCH: if a release ever leaves people stuck on a broken version, build
// and deploy with STEPLAB_PWA=off. That publishes a service worker that removes itself and
// every StepLab cache from everyone's browser on their next visit. Turn it back on later by
// deploying without the setting. (Users can also open StepLab with ?reset.)
function pwa(): Plugin[] {
  return VitePWA({
    selfDestroying: process.env.STEPLAB_PWA === 'off',
    registerType: 'prompt',
    injectRegister: false, // src/lib/pwa.ts registers it, on desktop only
    manifest: false, // public/manifest.webmanifest, linked by src/lib/pwa.ts on desktop only
    workbox: {
      // The app itself, plus the Latin fonts (~190 KB) so it looks right offline from the start,
      // and the Whiteboard's fonts (~500 KB) so it draws offline too.
      // Other language subsets of the fonts are cached the first time they're used (below).
      globPatterns: ['**/*.{html,js,css,svg,png,md,webmanifest}', 'assets/*-latin-[0-9]*-normal-*.woff2', 'excalidraw/fonts/**/*.woff2'],
      globIgnores: ['og-image.png', '404.html'],
      navigateFallback: 'index.html', // /format, /sample, /sample-template, /whiteboard work offline
      cleanupOutdatedCaches: true, // a new version removes the old version's cache
      maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      manifestTransforms: [async (entries) => ({ manifest: entries.filter((e) => !e.url.endsWith('.js') || precacheJs.has(e.url)), warnings: [] })],
      runtimeCaching: [
        {
          // Excalidraw's extras, stored the first time they're used (see precacheList)
          urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/assets\/[^/]+\.js$/.test(url.pathname),
          handler: 'CacheFirst',
          options: { cacheName: 'steplab-extras', expiration: { maxEntries: 200 } },
        },
        {
          urlPattern: ({ url, sameOrigin }) => sameOrigin && /\.woff2?$/.test(url.pathname),
          handler: 'CacheFirst',
          options: { cacheName: 'steplab-fonts', expiration: { maxEntries: 40 } },
        },
      ],
    },
  })
}

// The one-file build has no service worker: src/lib/pwa.ts skips it, and this stands in for the module.
function noPwa(): Plugin {
  const id = 'virtual:pwa-register'
  return {
    name: 'steplab-no-pwa',
    resolveId: (source) => (source === id ? '\0' + id : null),
    load: (key) => (key === '\0' + id ? 'export const registerSW = () => async () => {}' : null),
  }
}

// The one-file build leaves the Whiteboard out (Excalidraw would make that one file ~10 MB):
// its Whiteboard page links to the StepLab website instead.
function noWhiteboard(): Plugin {
  const id = '\0steplab-no-whiteboard'
  return {
    name: 'steplab-no-whiteboard',
    enforce: 'pre',
    resolveId: (source) => (source === './WhiteboardCanvas' ? id : null),
    load: (key) =>
      key === id
        ? `import { jsx } from 'react/jsx-runtime'
import { STEPLAB_URL } from '/src/config.ts'
export default function NoWhiteboard() {
  return jsx('p', { className: 'wb-notice', role: 'status', children: ['The whiteboard is not part of this one-file StepLab. Open it at ', jsx('a', { href: STEPLAB_URL + 'whiteboard', children: STEPLAB_URL + 'whiteboard' }), '.'] })
}`
        : null,
  }
}

// `npm run build` -> normal static site in dist/ (deploy to GitHub Pages, Netlify, etc.)
// `npm run build:single` -> one self-contained dist/index.html
export default defineConfig(({ mode }) => ({
  base: './',
  // Read by src/lib/pwa.ts: with the safety switch on, the app removes the service worker instead of registering it.
  define: { 'import.meta.env.STEPLAB_PWA_OFF': JSON.stringify(process.env.STEPLAB_PWA === 'off') },
  plugins: [react(), siteUrl(), ...(mode === 'single' ? [viteSingleFile(), noPwa(), noWhiteboard()] : [excalidrawFonts(), precacheList(), ...pwa()])],
  // e2e/ holds the Playwright tests (npm run test:e2e), not Vitest ones.
  test: { environment: 'node', exclude: [...configDefaults.exclude, 'e2e/**'] },
}))