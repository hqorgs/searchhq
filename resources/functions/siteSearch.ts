import type { SearchPalette } from '../components/elements/modal'
import type { SearchWidget } from '../components/elements/widget'

const BUNDLE = '/searchhq-elements.js'

/** Defines the search widgets. They are some 70 KB, so a page loads them when they are wanted. */
export function loadElements(): Promise<unknown> {
  return import(BUNDLE)
}

let items: Promise<string> | undefined

function siteItems(): Promise<string> {
  items ??= fetch('/api/site-search', { headers: { Accept: 'application/json' } })
    .then(async (response) => {
      if (!response.ok)
        throw new Error(`Site search answered ${response.status}`)
      return JSON.stringify((await response.json() as { data: unknown }).data)
    })
    .catch(() => {
      // The palette still searches the demo documents; the next opening asks again.
      items = undefined
      return '[]'
    })
  return items
}

/** Gives the palette the site's pages, now if it is already open. */
export async function fillSiteSearch(palette: SearchPalette): Promise<void> {
  palette.items = await siteItems()
  if (palette.opened)
    palette.runSearch(palette.query)
}

export async function openSiteSearch(palette: SearchPalette): Promise<void> {
  await Promise.all([loadElements(), siteItems()])
  await fillSiteSearch(palette)
  palette.open()
}

/** Gives a box in the page the items of its `data-category`. */
export async function fillSearchBox(box: SearchWidget): Promise<void> {
  const [listed] = await Promise.all([siteItems(), loadElements()])
  const items = JSON.parse(listed) as Array<{ category: string }>
  box.items = JSON.stringify(items.filter(item => item.category === box.dataset.category))
}
