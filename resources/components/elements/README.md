# `@searchhq/elements`

Framework-agnostic SearchHQ Web Components built with Stacks and STX:

- `<searchhq-search>`: Top-layer `<dialog>` `⌘K` command palette & instant search modal (immune to sticky header `backdrop-filter` clipping).
- `<searchhq-search-box>`: Inline instant search widget with live latency pill and suggestion chips.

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

## Protocols Supported

Set `protocol` to `native` (default), `typesense`, `meilisearch`, or `auto`. Stemming is a setting of the collection, so searches stem whenever the index does.

## Events

Listen for `searchhq:select`, `searchhq:results`, `searchhq:open`, `searchhq:close`, or `searchhq:error` (all `bubbles: true, composed: true`).

## Theming

Set `theme="auto" | "light" | "dark"` or override CSS custom properties (`--shq-accent`, `--shq-panel`, `--shq-surface`, `--shq-fg`, `--shq-radius`).
