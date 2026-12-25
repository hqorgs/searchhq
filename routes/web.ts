import { route } from '@stacksjs/router'

/**
 * Root-mounted web routes (prefix: '' via `app/Routes.ts`).
 *
 * Serves SearchHQ's hosted `@searchhq/elements` Web Components CDN with full
 * CORS (`Access-Control-Allow-Origin: *`), `Cross-Origin-Resource-Policy: cross-origin`,
 * and immutable 1-year caching on content-hashed revisions so any external
 * website can load `<script type="module" src="https://searchhq.org/searchhq-elements.js">`.
 */
route.get('/searchhq-elements.js', 'Actions/HostedElementsAction')
route.options('/searchhq-elements.js', 'Actions/HostedElementsAction')
route.get('/elements/manifest.json', 'Actions/HostedElementsAction')
route.options('/elements/manifest.json', 'Actions/HostedElementsAction')
route.get('/elements/{revision}/{file}', 'Actions/HostedElementsAction')
route.options('/elements/{revision}/{file}', 'Actions/HostedElementsAction')

route.get('/changelog.xml', 'Actions/ChangelogFeedAction')
route.get('/status.xml', 'Actions/IncidentFeedAction')
route.get('/.well-known/security.txt', 'Actions/SecurityTxtAction')
