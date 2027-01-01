import type { Copyright, Lab } from './parser'
import { linkedinText } from './parser'
import { wireDecks } from './deck'
import { STEPLAB_URL } from '../config'
import { sandboxButtonHtml } from './sandbox'
import { colabButtonHtml } from './colab'
import { inlineImages } from './export/images'
import { LAB_CSS } from './export/labStyles'
import { labRuntime } from './export/labRuntime'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const copyrightHtml = (c: Copyright, where: string) =>
  `<p class="copyright copyright-${where}"><span>${esc(c.text)}</span>${
    c.linkedin
      ? `<a href="${esc(c.linkedin)}" target="_blank" rel="noopener noreferrer">${esc(linkedinText(c.linkedin))}</a>`
      : ''
  }</p>`

/**
 * Builds one self-contained HTML file for a lab: no server, no dependencies.
 * `sanitize` is the same sanitizer the app uses.
 */
export interface ExportOptions {
  /** Adds the "Draw to explain" button (opens the StepLab Whiteboard). The author is asked on every download. */
  whiteboard?: boolean
}

/** Where the "Draw to explain" button goes: the StepLab Whiteboard, one board per lab. */
export const whiteboardUrl = (title: string) => `${STEPLAB_URL}whiteboard?for=${encodeURIComponent(title)}`

const whiteboardHtml = (title: string) =>
  `<div class="draw-box"><a class="draw" id="draw" href="${esc(whiteboardUrl(title))}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/></svg>Draw to explain</a><small>Powered by Excalidraw</small></div>`

export async function exportLabHtml(
  lab: Lab,
  sanitize: (html: string) => string,
  source?: string,
  options: ExportOptions = {},
): Promise<string> {
  const bodies = await Promise.all(lab.steps.map((s) => inlineImages(sanitize(s.html))))
  const c = lab.copyright
  const top = c && c.position !== 'bottom' ? copyrightHtml(c, 'top') : ''
  const bottom = c && c.position !== 'top' ? copyrightHtml(c, 'bottom') : ''
  const steps = lab.steps
    .map(
      (s, i) => `<section class="step" data-step="${i + 1}" data-title="${esc(s.title)}" data-badge="${esc(s.badge)}" data-label="${esc(s.label)}" data-min="${s.duration}"${i ? ' hidden' : ''}>
${top}<p class="kicker">${esc(s.label)} of ${esc(lab.steps[lab.steps.length - 1].badge)}${s.duration ? ` · ${s.duration} min` : ''}</p>
<h2>${esc(s.title)}</h2>
<div class="prose">${bodies[i]}</div>
${bottom}</section>`,
    )
    .join('\n')

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0b0d0f">
<meta name="generator" content="StepLab">
<title>${esc(lab.title)}</title>
<script>try{var t=localStorage.getItem('steplab:theme');if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t}catch(e){}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@700;800&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>${LAB_CSS}</style>
</head>
<body>
<header class="top"><a class="brand" href="${esc(STEPLAB_URL)}" target="_blank" rel="noopener noreferrer" aria-label="StepLab"><svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="20" width="10" height="9" rx="2" fill="currentColor" opacity=".35"/><rect x="11" y="12" width="10" height="17" rx="2" fill="currentColor" opacity=".65"/><rect x="19" y="3" width="10" height="26" rx="2" fill="#e8251a"/></svg><span>StepLab</span></a><h1>${esc(lab.title)}</h1><span id="left"></span>${sandboxButtonHtml(lab.sandbox)}${colabButtonHtml(lab.colab)}<button id="theme" type="button" aria-label="Switch theme"></button></header>
<div class="wrap">
<nav class="rail"><ol id="rail"></ol>${options.whiteboard ? whiteboardHtml(lab.title) : ''}</nav>
<div class="col" id="col" tabindex="-1"><div class="meter"><i id="bar"></i></div>
<main class="page">${steps}${lab.author && !c ? `<p class="by">Written by ${esc(lab.author)}</p>` : ''}</main>
</div>
</div>
<footer class="nav"><a class="made" href="${esc(STEPLAB_URL)}" target="_blank" rel="noopener noreferrer"><span class="made-by">Made with</span><svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="20" width="10" height="9" rx="2" fill="currentColor" opacity=".35"/><rect x="11" y="12" width="10" height="17" rx="2" fill="currentColor" opacity=".65"/><rect x="19" y="3" width="10" height="26" rx="2" fill="#e8251a"/></svg><span class="made-name">StepLab</span></a><div class="pager"><button id="prev">← Back</button><button id="next" class="next">Next →</button></div><span class="nav-free" aria-hidden="true"></span></footer>
<div class="scrim" id="done" role="dialog" aria-modal="true" aria-labelledby="dt"><div class="card">
<svg viewBox="0 0 88 88" width="88" height="88" aria-hidden="true"><circle cx="44" cy="44" r="42" fill="#e8251a"/><path d="M28 45l11 11 21-24" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>
<h2 id="dt">Congratulations!</h2><p>You've finished <strong>${esc(lab.title)}</strong>.</p>
<p class="mute">${lab.steps.length} steps${lab.totalMinutes ? ` · about ${lab.totalMinutes} minutes` : ''}</p>
<div class="acts"><button id="again">Start over</button><button id="close" class="next">Close</button></div></div></div>
<canvas id="fx"></canvas>
${source != null ? `<script type="application/json" id="steplab-source">${JSON.stringify(source).replace(/</g, '\\u003c')}</script>` : ''}
<script>(${wireDecks.toString()})(document);</script>
<script>(${labRuntime.toString()})();</script>
</body>
</html>`
}
