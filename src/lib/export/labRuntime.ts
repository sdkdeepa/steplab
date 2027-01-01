/**
 * The script inside every downloaded StepLab HTML file.
 *
 * It is written into the file as `(labRuntime)()`, so it must stand on its own:
 * no imports and nothing from outside this function. The website (Vite) and the
 * extension (esbuild) both bundle it, so both make the same downloaded file.
 */
export function labRuntime(): void {
  const $ = (id: string) => document.getElementById(id) as HTMLElement
  const steps = Array.from(document.querySelectorAll<HTMLElement>('.step'))
  const last = steps.length - 1
  const doneDialog = $('done')
  // On computers the step column scrolls by itself (two columns, like Google's codelabs); on phones the page does.
  const col = $('col')
  const columnScrolls = () => getComputedStyle(col).overflowY === 'auto'
  let current = 0
  let arrivedAt = 0 // when the learner last changed step

  // ---- Theme (light / dark) ----
  const SUN =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>'
  const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/></svg>'
  const themeButton = $('theme')
  function paintTheme() {
    const dark = document.documentElement.dataset.theme === 'dark'
    themeButton.innerHTML = dark ? SUN : MOON
    themeButton.classList.toggle('is-dark', dark)
    themeButton.setAttribute('aria-label', 'Switch to ' + (dark ? 'light' : 'dark') + ' theme')
  }
  themeButton.onclick = () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    try {
      localStorage.setItem('steplab:theme', theme)
    } catch {
      /* storage blocked: the theme still changes for this visit */
    }
    paintTheme()
  }
  paintTheme()

  // ---- Step list (rail), progress and pager ----
  const rail = $('rail')
  rail.innerHTML = steps
    .map(
      (s, i) =>
        '<li><button data-i="' + i + '"><span class="n">' + s.dataset.badge + '</span><span class="t">' +
        (s.dataset.title || '').replace(/</g, '&lt;') + '</span></button></li>',
    )
    .join('')

  function show(i: number) {
    current = Math.max(0, Math.min(i, last))
    steps.forEach((s, j) => (s.hidden = j !== current))
    Array.from(rail.querySelectorAll('button')).forEach((b, j) => {
      b.className = j === current ? 'on' : j < current ? 'ok' : ''
      b.firstChild!.textContent = j < current ? '✓' : steps[j].dataset.badge || ''
    })
    const minutesLeft = steps.slice(current).reduce((sum, s) => sum + Number(s.dataset.min), 0)
    $('left').textContent =
      steps[current].dataset.label + ' of ' + steps[last].dataset.badge + (minutesLeft ? ' · ' + minutesLeft + ' min left' : '')
    $('bar').style.width = ((current + 1) / steps.length) * 100 + '%'
    ;($('prev') as HTMLButtonElement).disabled = current === 0
    const onLast = current === last
    $('next').textContent = onLast ? 'Finish ✓' : 'Next →'
    $('next').classList.toggle('fin', onLast)
    history.replaceState(null, '', '#step-' + (current + 1))
    // Back to the top of the new step: only the step column moves on computers, the header and steps stay put.
    if (columnScrolls()) col.scrollTop = 0
    else scrollTo(0, 0)
    // After clicking Back / Next, Space and Page Down should read the new step, not press the button again.
    const focused = document.activeElement
    if (focused && (focused.id === 'next' || focused.id === 'prev') && columnScrolls()) col.focus({ preventScroll: true })
    // Phones: bring the current step's title into view in the row of steps.
    const on = rail.querySelector<HTMLElement>('button.on')
    if (on && rail.scrollWidth > rail.clientWidth) {
      const a = on.getBoundingClientRect()
      const r = rail.getBoundingClientRect()
      rail.scrollLeft += a.left - r.left - (r.width - a.width) / 2
    }
    arrivedAt = Date.now()
  }

  rail.onclick = (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (b) show(Number(b.dataset.i))
  }
  $('prev').onclick = () => show(current - 1)
  $('next').onclick = () => (current === last ? finish() : show(current + 1))

  // ---- Congratulations ----
  // Pops up by itself when the learner scrolls to the end of the last step.
  // Arriving on the last step (Next, the step list, a link) never opens it on its own:
  // it needs a scroll there. Once per visit. Finish ✓ always opens it.
  const FINISHED = 'steplab:finished:' + document.title
  const ARRIVAL_GRACE_MS = 800 // ignore the jump to the top that comes with changing steps
  let finished = false
  try {
    finished = sessionStorage.getItem(FINISHED) === '1'
  } catch {
    /* storage blocked: it can show again on this visit */
  }
  const isOpen = () => doneDialog.classList.contains('show')

  function endOfLastStepInView() {
    const nav = document.querySelector('.nav')
    let visibleBottom = nav ? nav.getBoundingClientRect().top : innerHeight
    if (columnScrolls()) visibleBottom = Math.min(visibleBottom, col.getBoundingClientRect().bottom)
    return steps[last].getBoundingClientRect().bottom <= visibleBottom + 2
  }
  function onScrollAtEnd() {
    if (finished || current !== last || isOpen()) return
    if (Date.now() - arrivedAt < ARRIVAL_GRACE_MS) return
    if (endOfLastStepInView()) finish()
  }
  // A short last step cannot scroll, so a scroll attempt (wheel, swipe, keys) counts too.
  addEventListener('scroll', onScrollAtEnd, { passive: true })
  col.addEventListener('scroll', onScrollAtEnd, { passive: true })
  addEventListener('wheel', (e) => e.deltaY > 0 && onScrollAtEnd(), { passive: true })
  addEventListener('touchmove', onScrollAtEnd, { passive: true })
  const SCROLL_KEYS = ['ArrowDown', 'PageDown', 'End', ' ']

  function finish() {
    finished = true
    try {
      sessionStorage.setItem(FINISHED, '1')
    } catch {
      /* storage blocked */
    }
    doneDialog.classList.add('show')
    $('close').focus()
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) confetti()
  }
  function confetti() {
    const canvas = $('fx') as HTMLCanvasElement
    const ctx = canvas.getContext('2d')!
    const W = (canvas.width = innerWidth)
    const H = (canvas.height = innerHeight)
    const colors = ['#e8251a', '#0b0d0f', '#d5dbe0', '#ffb000', '#fff']
    const bits = Array.from({ length: 180 }, () => ({
      x: W / 2,
      y: H * 0.4,
      vx: (Math.random() - 0.5) * 16,
      vy: -Math.random() * 15 - 4,
      r: Math.random() * 7 + 4,
      a: Math.random() * 6,
      c: colors[(Math.random() * 5) | 0],
    }))
    let frame = 0
    ;(function draw() {
      ctx.clearRect(0, 0, W, H)
      for (const p of bits) {
        p.vy += 0.35
        p.x += p.vx
        p.y += p.vy
        p.a += 0.1
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.a)
        ctx.fillStyle = p.c
        ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2)
        ctx.restore()
      }
      if (++frame < 200) requestAnimationFrame(draw)
      else ctx.clearRect(0, 0, W, H)
    })()
  }
  $('close').onclick = () => doneDialog.classList.remove('show')
  $('again').onclick = () => {
    doneDialog.classList.remove('show')
    show(0)
  }

  // ---- Keyboard ----
  document.addEventListener('keydown', (e) => {
    if (isOpen()) {
      if (e.key === 'Escape') $('close').click()
      return
    }
    const target = e.target as HTMLElement
    if (target.closest && target.closest('[data-deck]')) return
    if (e.key === 'ArrowRight') $('next').click()
    if (e.key === 'ArrowLeft' && current > 0) show(current - 1)
    // Computers: reading keys scroll the step column (the page itself doesn't scroll).
    // (not while typing, and Space still presses a focused button or link, as usual)
    const typing = target.closest && target.closest('input,textarea,select,[contenteditable]')
    const spaceOnControl = e.key === ' ' && target.closest && target.closest('button,a')
    if (columnScrolls() && !typing && !spaceOnControl && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const page = col.clientHeight * 0.9
      const by: Record<string, number> = { ArrowDown: 40, ArrowUp: -40, PageDown: page, PageUp: -page, ' ': e.shiftKey ? -page : page }
      if (e.key in by) (e.preventDefault(), col.scrollBy({ top: by[e.key] }))
      if (e.key === 'Home') (e.preventDefault(), (col.scrollTop = 0))
      if (e.key === 'End') (e.preventDefault(), (col.scrollTop = col.scrollHeight))
    }
    if (SCROLL_KEYS.includes(e.key)) onScrollAtEnd()
  })

  // ---- Copy buttons on code blocks ----
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('.copy')
    if (!b) return
    const code = b.closest('.code')!.querySelector('pre')!.innerText
    navigator.clipboard.writeText(code).then(() => {
      b.textContent = 'Copied'
      setTimeout(() => (b.textContent = 'Copy'), 1500)
    })
  })

  // ---- Swipe left / right between steps (phones) ----
  const page = document.querySelector('.page')!
  let start: [number, number] | null = null
  page.addEventListener(
    'touchstart',
    (e) => {
      const t = e as TouchEvent
      start = (t.target as HTMLElement).closest('.code,.deck,.embed') ? null : [t.touches[0].clientX, t.touches[0].clientY]
    },
    { passive: true },
  )
  page.addEventListener('touchend', (e) => {
    if (!start || isOpen()) return
    const t = (e as TouchEvent).changedTouches[0]
    const dx = t.clientX - start[0]
    const dy = t.clientY - start[1]
    start = null
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return
    if (dx < 0) $('next').click()
    else if (current > 0) show(current - 1)
  })

  // ---- Links to a step (#step-3) ----
  const stepFromHash = () => {
    const m = location.hash.match(/^#step-(\d+)$/)
    return m ? Number(m[1]) - 1 : null
  }
  addEventListener('hashchange', () => {
    const n = stepFromHash()
    if (n !== null && n !== current) show(n)
  })
  show(stepFromHash() ?? 0)

  // ---- Lift the pager when something covers the Next button ----
  const lift = () => {
    const r = $('next').getBoundingClientRect()
    const el = document.elementFromPoint(r.right - 6, r.bottom - 6)
    document.body.classList.toggle('nav-lift', !!el && !el.closest('.nav'))
  }
  ;[1000, 3000, 6000].forEach((t) => setTimeout(lift, t))
  addEventListener('resize', () => {
    document.body.classList.remove('nav-lift')
    lift()
  })
}
