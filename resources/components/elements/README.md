# `@searchhq/elements`

Framework-agnostic SearchHQ Web Components built with Stacks and STX:

- `<searchhq-search>`: Top-layer `<dialog>` `⌘K` command palette & instant search modal (immune to sticky header `backdrop-filter` clipping).
- `<searchhq-search-box>`: Inline instant search widget with live latency pill, Porter2 stemming toggle, and suggestion chips.

Works in plain HTML, Stacks/STX, React, Vue, Svelte, Astro, Shopify, or WordPress with zero framework dependencies.

## CDN Usage (2 lines)

```html
<script type="module" src="https://searchhq.org/searchhq-elements.js"></script>

<searchhq-search
  endpoint="https://pool.searchhq.org"
  collection="docs"
  protocol="native"
  api-key="shq_pub_your_scoped_key"
  shortcut="k"
  theme="auto"
></searchhq-search>
```

## Package Manager Usage

```bash
bun add @searchhq/elements
# or
pantry install @searchhq/elements
```

```ts
import '@searchhq/elements'
```

## Protocols Supported

Set `protocol` to `native` (default), `typesense`, `meilisearch`, or `auto`.

## Events

Listen for `searchhq:select`, `searchhq:results`, `searchhq:open`, `searchhq:close`, or `searchhq:error` (all `bubbles: true, composed: true`).

## Theming

Set `theme="auto" | "light" | "dark"` or override CSS custom properties (`--shq-accent`, `--shq-panel`, `--shq-surface`, `--shq-fg`, `--shq-radius`).
