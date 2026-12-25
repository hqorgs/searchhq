import type { SearchWidget } from './widget'

/**
 * The palette's dialog. Its shadow DOM is rebuilt on every change, so a new
 * <dialog> has to be shown again, with the caret where it was, each time.
 */
export interface SearchPalette extends SearchWidget {
  opened: boolean
  shortcut: string
  readonly updateComplete: Promise<void>
  open: () => void
  runSearch: (text: string) => void
}

interface ModalState {
  caret: number
  /** The filter chip that has the focus: the redraw its choice causes must not take it away. */
  chip?: string
  watched?: boolean
  /** What had the focus before the palette opened. */
  opener?: HTMLElement
  unlock?: () => void
}

const modals = new WeakMap<SearchPalette, ModalState>()

function stateOf(palette: SearchPalette): ModalState {
  let state = modals.get(palette)
  if (!state) {
    state = { caret: 0 }
    modals.set(palette, state)
  }
  return state
}

const find = <T extends Element>(palette: SearchPalette, selector: string) => palette.shadowRoot?.querySelector<T>(selector) ?? null

export function rememberCaret(palette: SearchPalette, at: number): void {
  stateOf(palette).caret = at
}

/** Call before `opened` changes to true. */
export function enterModal(palette: SearchPalette): void {
  const state = stateOf(palette)
  const focused = document.activeElement
  state.caret = 0
  state.chip = undefined
  if (!state.watched) {
    state.watched = true
    palette.shadowRoot?.addEventListener('focusin', (event) => {
      state.chip = (event.target as Element).getAttribute('data-key') ?? undefined
    })
  }
  state.opener = focused instanceof HTMLElement && focused !== document.body && focused !== palette ? focused : undefined
  state.unlock ??= lockScroll(palette)
}

/** Call when `opened` has changed to false, or the palette leaves the page. */
export function leaveModal(palette: SearchPalette): void {
  const state = stateOf(palette)
  state.unlock?.()
  state.unlock = undefined
  palette.updateComplete.then(() => {
    if (palette.isConnected)
      (state.opener?.isConnected ? state.opener : find<HTMLElement>(palette, '.shq-trigger'))?.focus()
    state.opener = undefined
  })
}

/** After each render: show the dialog that is now in the shadow DOM. */
export function syncModal(palette: SearchPalette): void {
  const dialog = find<HTMLDialogElement>(palette, '#shq-dialog')
  if (!dialog || !palette.opened)
    return
  const state = stateOf(palette)
  // Showing the new dialog focuses its first control, so read this before.
  const chip = state.chip ? find<HTMLElement>(palette, `[data-key="${CSS.escape(state.chip)}"]`) : null
  if (!dialog.open)
    dialog.showModal()
  if (chip) {
    chip.focus()
  }
  else {
    const input = find<HTMLInputElement>(palette, '#shq-input')
    input?.focus()
    input?.setSelectionRange(state.caret, state.caret)
  }
  find(palette, '.shq-item-active')?.scrollIntoView({ block: 'nearest' })
}

/** Stop the page behind from scrolling, without its content shifting where the scrollbar was. */
function lockScroll(palette: SearchPalette): () => void {
  const { documentElement: root, body } = document
  const before = { root: root.style.overflow, body: body.style.overflow, padding: body.style.paddingRight }
  const scrollbar = Math.max(0, globalThis.innerWidth - root.clientWidth)
  const padding = Number.parseFloat(getComputedStyle(body).paddingRight) || 0
  root.style.overflow = 'hidden'
  body.style.overflow = 'hidden'
  if (scrollbar)
    body.style.paddingRight = `${padding + scrollbar}px`

  const block = (event: Event) => {
    const list = find<HTMLElement>(palette, '.shq-body')
    if (list && event.composedPath().includes(list) && list.scrollHeight > list.clientHeight) {
      if (!(event instanceof WheelEvent))
        return
      const past = event.deltaY < 0 ? list.scrollTop <= 0 : list.scrollTop + list.clientHeight >= list.scrollHeight - 1
      if (!past)
        return
    }
    event.preventDefault()
  }
  globalThis.addEventListener('wheel', block, { passive: false })
  globalThis.addEventListener('touchmove', block, { passive: false })
  palette.setAttribute('data-open', 'true')

  return () => {
    globalThis.removeEventListener('wheel', block)
    globalThis.removeEventListener('touchmove', block)
    root.style.overflow = before.root
    body.style.overflow = before.body
    body.style.paddingRight = before.padding
    palette.removeAttribute('data-open')
  }
}

/** The key that opens the palette: `/`, or a letter pressed with Command or Control. Empty when there is none. */
export function shortcutKey(palette: SearchPalette): string {
  const key = String(palette.shortcut ?? '').trim().toLowerCase()
  return key === 'none' ? '' : key
}

export function shortcutLabel(palette: SearchPalette): string {
  const key = shortcutKey(palette)
  if (!key || key === '/')
    return key
  return /mac|iphone|ipad/i.test(navigator.platform) ? `⌘${key.toUpperCase()}` : `Ctrl ${key.toUpperCase()}`
}

/** Whether this key press is the palette's shortcut. A `/` typed into a field, the palette's own included, is text. */
export function isShortcut(palette: SearchPalette, event: KeyboardEvent): boolean {
  const key = shortcutKey(palette)
  if (!key)
    return false
  if (key !== '/')
    return (event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === key
  const field = event.composedPath()[0]
  const typing = field instanceof HTMLElement && (field.isContentEditable || field.matches('input, textarea, select'))
  return !typing && event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey
}
