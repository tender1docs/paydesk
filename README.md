# WorkDesk

Payables & receivables for the HE Group accounts team — the live replacement for the Excel
"Monthly Payment Schedule" workbook. It tracks fixed monthly pay-outs and rent receipts across the
group's firms, yearly payments (insurance, property & vehicle tax), and the accounts team's monthly
follow-up tasks, and answers the daily questions: what's due and overdue, which cheques/transfers to
prepare today, how much each bank account must hold, and what was actually paid or received.

It is a **standalone myHE app** served at `workdesk.myhe.in`: its own database and containers,
logging in through **myHE SSO** (the TenderDocs / FinancialDocs pattern). myHE already registers it
(`workdesk`, roles Admin / Uploader / Approver / Viewer).

## Stack

- **Backend** — .NET 8 Clean Architecture (`Workdesk-Backend/src/Workdesk.{Domain,Application,Infrastructure,Api}`),
  MediatR + EF Core 8 + PostgreSQL 16, Serilog, JWT. The schedule, register and settings are stored as
  `jsonb` documents (`workdesk_items`, `workdesk_logs`, `workdesk_settings`) — **all money logic runs in
  the browser**, exactly as the original workbook app did, so the API is a thin per-org document store.
- **Frontend** — React 18 + Vite + TypeScript + Tailwind (`Workdesk-Frontend/frontend`), monochrome
  graphite theme matching the myHE identity. The six views (Dashboard · Calendar · Fund planner · Daily
  register · Schedule master · Holidays & settings) are the original app's logic lifted **verbatim** and
  mounted inside the myHE chrome — every label, category question and dropdown value is unchanged.
- **Deploy** — `deploy/` (docker-compose + runbooks), behind the shared myHE Caddy edge.

## The data

`Workdesk-Backend/src/Workdesk.Infrastructure/Persistence/workdesk-seed.json` is a one-time export of
the Excel workbook (124 records: 100 active, 21 "Needs review", 2 closed). On first run the seeder
creates the HE Group org and loads those rows; after that the data is live and editable in the app. The
seed never touches an org that already has schedule entries.

## Local development

```bash
# 1. Postgres (Docker)
docker run -d --name workdesk-pg -e POSTGRES_DB=workdesk -e POSTGRES_USER=workdesk \
  -e POSTGRES_PASSWORD=workdesk -p 5432:5432 postgres:16-alpine

# 2. API (migrations + seed run on startup)  -> http://localhost:5080, Swagger at /swagger
cd Workdesk-Backend && dotnet run --project src/Workdesk.Api

# 3. Frontend  -> http://localhost:5173 (proxies /api to the API)
cd Workdesk-Frontend/frontend && npm install && npm run dev
```

Signing in needs myHE running locally (the frontend sends you to it; it returns to `/sso/callback`).
Dev SSO config is in `appsettings.Development.json` (myHE API on `:5080`, client secret
`workdesk-dev-secret-change-me`, matching the myHE seeder default).

## Production deploy (GoDaddy VPS, behind the shared myHE Caddy)

```bash
cd deploy
cp .env.server.example .env            # fill POSTGRES_PASSWORD, JWT_SECRET, MYHE_CLIENT_SECRET
docker network create myhe-edge || true   # already created by the myHE compose
docker compose -f docker-compose.server.yml build   # wait for it to finish
docker compose -f docker-compose.server.yml up -d
```

Then two myHE-side steps (once):

1. **Client secret** — in **myHE → Admin → Apps → WorkDesk**, click **New secret**, and put the value
   in this app's `.env` as `MYHE_CLIENT_SECRET`. It must equal myHE's `WORKDESK_CLIENT_SECRET`.
2. **Caddy route** — add a block to the **myHE** `deploy/Caddyfile` so the shared edge serves the
   subdomain, then `docker compose up -d --force-recreate caddy` on the myHE side:

   ```
   workdesk.myhe.in {
       encode gzip zstd
       @api path /api/* /swagger /swagger/* /health
       handle @api { reverse_proxy workdesk-api:8080 }
       handle { reverse_proxy workdesk-frontend:80 }
   }
   ```

Grant users in **myHE → Admin → Grants** (or approve their requests). Only granted users get an SSO
code; writes are allowed for Admin/Uploader, Viewer/Approver are read-only. Verify:
`curl -sI https://workdesk.myhe.in` (200) and `https://workdesk.myhe.in/health` (200).

## SSO flow

User clicks **WorkDesk** on the myHE dashboard → myHE mints a one-time code → browser lands at
`workdesk.myhe.in/sso/callback?code=…` → the SPA posts it to `/api/auth/sso` → the API exchanges it
server-to-server (with the client secret), verifies the RS256 assertion against myHE's JWKS
(audience `workdesk`, single-use `jti`), finds-or-creates the user by email, and issues WorkDesk's own
JWT. myHE is the source of truth for the user's role.
