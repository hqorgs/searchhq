/**
 * Tells the newest of several overlapping loads from the older ones:
 * `const current = turn()` before a request, `if (!current()) return` after it.
 */
export function newestOnly(): () => () => boolean {
  let latest = 0
  return () => {
    const mine = ++latest
    return () => mine === latest
  }
}
