# Routes

Each file is registered in `app/Routes.ts`.

- `api.ts`: the dashboard's API, under `/api`. Each route names the permission it needs (`teamCan`) and, where it is a plan feature, the plan (`plan:`).
- `hq.ts`: what `buddy hq:connect` and other HQ apps call.
- `web.ts`: the hosted search widget, for any origin.

`tests/feature/route-access.test.ts` lists every route in `api.ts` with who may call it. Add a new route there too, or the test fails.
