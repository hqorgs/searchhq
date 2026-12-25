# `@searchhq/elements`

Framework-agnostic SearchHQ Web Components built with Stacks and STX:

- `<searchhq-search>`: a button and keyboard shortcut that open a search dialog.
- `<searchhq-search-box>`: a search field with results below it, for the page itself.

Works in plain HTML, Stacks/STX, React, Vue, Svelte, Astro, Shopify, or WordPress with zero framework dependencies.

## CDN Usage (2 lines)

```html
<script type="module" src="https://searchhq.org/searchhq-elements.js"></script>

<searchhq-search
  endpoint="https://pool.searchhq.org"
  collection="docs"
  protocol="native"
  api-key="searchhq_pk_your_search_only_key"
  shortcut="k"
  theme="auto"
></searchhq-search>
```

The address above always serves the newest version. To load one exact version, use its `/elements/<revision>/bundle.js` address with the `integrity` hash from [manifest.json](https://searchhq.org/elements/manifest.json); published versions stay available.

```html
<script type="module"
  src="https://searchhq.org/elements/<revision>/bundle.js"
  integrity="sha384-..."
  crossorigin="anonymous"></script>
```

## Attributes

| Attribute | On | Meaning |
|---|---|---|
| `endpoint` | both | The host to search, or a full search address |
| `collection` | both | What to search |
| `api-key` | both | A search-only key, or a scoped key with the Typesense protocol |
| `protocol` | both | `native`, `typesense`, `meilisearch`, or `auto` to tell from the endpoint |
| `title-field` | both | The field shown as a result's title. Without it, `title`, `name` or `heading` |
| `subtitle-field` | both | The field shown below the title. Without it, `subtitle`, `description`, `excerpt` or `body` |
| `url-field` | both | The field with the address a result leads to. Without it, `url`, `href`, `path` or `permalink` |
| `category-field` | both | The field shown as a label. Without it, `category`, `type`, `section` or `group` |
| `query-by` | both | Comma-separated fields to search, for the Typesense protocol. Without it, the title field and the `subtitle-field` you name. The collection must have each of them |
| `typos` | both | How many typos a word may have, 0 to 2; 1 unless you say otherwise. With Meilisearch this is a setting of the index (`typoTolerance`), so it has no effect here |
| `filter` | both | Applied to every search, written the way the protocol writes filters |
| `facets` | both | Comma-separated fields visitors can narrow the results by |
| `limit` | both | How many results to show, 6 unless you say otherwise and 100 at most |
| `results-href` | both | Your own search page, which gets the words in `?q=`. "See all results" leads there, and so does Enter in the box while no result is listed |
| `analytics` | both | Count what visitors search for and open, for your Analytics page |
| `items` | both | Your own entries to list beside the results, as JSON |
| `suggestions` | both | Comma-separated searches to offer |
| `labels` | both | The widget's own words in another language, as JSON |
| `placeholder` | both | The text in the empty search field |
| `theme` | both | `auto`, `light` or `dark` |
| `show-timing` | both | Show how long the engine took |
| `hide-branding` | both | Leave out "Powered by SearchHQ" |
| `label` | box | The search field's accessible name |
| `aria-label` | palette | The accessible name of the button and the dialog |
| `shortcut` | palette | A letter for Command or Ctrl, `/`, or `none` |
| `button-label` | palette | The text on the button |
| `hide-trigger` | palette | No button: open it with the shortcut or its `open()` method |
| `fallback-href` | palette | Where results without an address lead |
| `no-history` | palette | Do not keep recent searches in the visitor's browser |

Several values of one facet show results with any of them. Each field a visitor narrows by takes one more search, which counts its other values.

`labels` takes any of the names in `LABELS` (`widget.ts`), where `%s` stands for the query, the field or the number: `labels='{"noResults":"Keine Treffer für %s","seeAll":"Alle Ergebnisse"}'`.

Stemming is a setting of the collection, so searches stem whenever the index does.

Matches are marked in the results. With the Typesense and Meilisearch protocols the engine says what matched, so a corrected typo or a stemmed word is marked too. The native protocol does not say, so only the letters typed are marked.

When a search fails, visitors see that it is not working, and the browser's console says why and what to check.

## Analytics

With `analytics` on the element, the widget tells `https://searchhq.org` each search whose results stood for two seconds or led to a result being opened: the words, how many results there were and which one was opened. Your Analytics page shows them. It sends nothing about the visitor, sets no cookie, and needs a search-only key. A page with a content security policy must allow `https://searchhq.org` in `connect-src`.

## Events

`searchhq:select` (cancel it to handle the choice yourself), `searchhq:results`, `searchhq:error`, and on the palette `searchhq:open` and `searchhq:close`. They all bubble and cross the shadow DOM.

## Theming

Set `theme` to `auto`, `light` or `dark`, or override the CSS custom properties `--shq-accent`, `--shq-panel`, `--shq-surface`, `--shq-fg` and `--shq-radius`.
