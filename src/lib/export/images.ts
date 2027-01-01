// Packs a lab's images into its downloaded StepLab HTML as data URIs, so it works offline.

async function toDataUrl(src: string): Promise<string | null> {
  try {
    const url = new URL(src, document.baseURI)
    if (url.protocol === 'data:') return null
    const res = await fetch(url.toString(), { mode: url.origin === location.origin ? 'same-origin' : 'cors' }).catch(() => fetch(url.toString()))
    if (!res.ok) return null
    const blob = await res.blob()
    if (blob.size > 5_000_000) return null
    return await new Promise((ok, bad) => {
      const r = new FileReader()
      r.onload = () => ok(String(r.result))
      r.onerror = bad
      r.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

/** Copies images into the HTML as data URIs so the downloaded file works offline. */
export async function inlineImages(html: string): Promise<string> {
  const doc = new DOMParser().parseFromString(`<div id="r">${html}</div>`, 'text/html')
  const imgs = Array.from(doc.querySelectorAll('img[src]'))
  const cache = new Map<string, Promise<string | null>>()
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src')!
      // remember the original path so the lab can be reopened with its images
      if (!src.startsWith('data:') && !img.hasAttribute('data-src')) img.setAttribute('data-src', src)
      if (!cache.has(src)) cache.set(src, toDataUrl(src))
      const data = await cache.get(src)
      if (data) img.setAttribute('src', data)
    }),
  )
  return doc.getElementById('r')!.innerHTML
}
