/**
 * On a lab page only the step column (the "pane") scrolls, never the window, so the usual
 * reading keys have to scroll the pane: Page Down / Page Up, Space (Shift+Space goes up),
 * Home / End and the Up / Down arrows. Used by the website's lab page and the extension preview.
 * (The downloaded StepLab HTML has its own copy in src/lib/export/labRuntime.ts.)
 *
 * Leaves the key alone while typing, inside slides, and for Space on a focused button or link
 * (Space presses it, as usual). Returns true when it scrolled.
 */
export function scrollPaneForKey(pane: HTMLElement | null, e: KeyboardEvent): boolean {
  if (!pane || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return false
  const t = e.target as HTMLElement
  if (t.closest?.('input,textarea,select,[contenteditable],[data-deck]')) return false
  if (e.key === ' ' && t.closest?.('button,a,summary')) return false
  const page = pane.clientHeight * 0.9
  const by: Record<string, number> = { PageDown: page, PageUp: -page, ' ': e.shiftKey ? -page : page, ArrowDown: 48, ArrowUp: -48 }
  if (e.key === 'Home') pane.scrollTop = 0
  else if (e.key === 'End') pane.scrollTop = pane.scrollHeight
  else if (e.key in by) pane.scrollBy({ top: by[e.key] })
  else return false
  e.preventDefault()
  return true
}

/**
 * After Back / Next is clicked, move focus to the pane, so Space and Page Down read the new step
 * instead of pressing the button again.
 */
export function focusPaneAfterPager(pane: HTMLElement | null) {
  const focused = document.activeElement as HTMLElement | null
  if (pane && focused?.closest('.pager')) pane.focus({ preventScroll: true })
}
