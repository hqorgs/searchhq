export type CopyState = 'idle' | 'copied' | 'failed'

/**
 * Copies text and tells the button how it went. A browser may refuse (no
 * permission, or a page that is not on https), and the visitor must know that
 * what they paste next is something older.
 */
export async function copyText(text: string, show: (state: CopyState) => void): Promise<void> {
  let result: CopyState = 'copied'
  try {
    await navigator.clipboard.writeText(text)
  }
  catch {
    result = 'failed'
  }
  show(result)
  setTimeout(() => show('idle'), result === 'copied' ? 1800 : 4000)
}

export function copyLabel(state: CopyState, idle = 'Copy'): string {
  return { idle, copied: 'Copied', failed: 'Copy failed: select the text instead' }[state]
}
