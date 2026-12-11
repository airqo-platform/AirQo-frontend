/**
 * A selection kept across pages (keyed by id) with each selected item replaced by
 * the copy a refreshed page holds, so checks made on the selection, such as whether
 * a device already waits for another firmware, see what the table now shows.
 * Items not on the page keep the copy they had. Returns `selected` itself when
 * nothing changed, so it can go straight into a state setter.
 */
export function refreshSelection<T>(
  selected: Map<string, T>,
  rows: readonly T[],
  idOf: (row: T) => string
): Map<string, T> {
  let next: Map<string, T> | null = null
  for (const row of rows) {
    const id = idOf(row)
    const current = selected.get(id)
    if (current !== undefined && current !== row) {
      next ??= new Map(selected)
      next.set(id, row)
    }
  }
  return next ?? selected
}
