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
| `collection`, `api-key` | both | What to search, and a search-only key |
| `protocol` | both | `native`, `typesense`, `meilisearch`, or `auto` to tell from the endpoint |
| `title-field`, `subtitle-field`, `url-field`, `category-field` | both | Which document fields a result shows and links to |
| `query-by` | both | Fields to search, for the Typesense protocol |
| `items` | both | Your own entries to list beside the results, as JSON |
| `suggestions` | both | Comma-separated searches to offer |
| `placeholder`, `theme`, `hide-branding` | both | Appearance |
| `label` | box | The search field's accessible name |
| `shortcut` | palette | A letter for Command or Ctrl, `/`, or `none` |
| `button-label`, `hide-trigger`, `fallback-href` | palette | The button, and where results without an address lead |
| `no-history` | palette | Do not keep recent searches in the visitor's browser |

Stemming is a setting of the collection, so searches stem whenever the index does.

## Events

`searchhq:select` (cancel it to handle the choice yourself), `searchhq:results`, `searchhq:error`, and on the palette `searchhq:open` and `searchhq:close`. They all bubble and cross the shadow DOM.

## Theming

Set `theme` to `auto`, `light` or `dark`, or override the CSS custom properties `--shq-accent`, `--shq-panel`, `--shq-surface`, `--shq-fg` and `--shq-radius`.
