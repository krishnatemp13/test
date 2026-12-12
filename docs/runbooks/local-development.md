# Local development

Use Node.js 24 LTS and the pnpm version in the root `package.json`. Install from the checked-in lockfile without dependency lifecycle scripts:

```powershell
pnpm install --frozen-lockfile --ignore-scripts
```

## Phase 1 verification

Run verification against **disposable test services**, never the native Windows development services or a shared database. The dedicated targets are PostgreSQL `127.0.0.1:15432` (database and user `shopbns_test`) and Redis `127.0.0.1:16379`. The migration script and Jest refuse other targets and never source the development `.env` for integration tests.

With Docker Compose v2, run from the workspace root:

```powershell
docker compose -f infrastructure/compose.test.yml up -d --wait
```

```powershell
$env:TEST_DATABASE_URL = 'postgresql://shopbns_test:shopbns_test_local@127.0.0.1:15432/shopbns_test?schema=public'
```

```powershell
$env:TEST_REDIS_URL = 'redis://127.0.0.1:16379'
```

```powershell
pnpm phase1:verify
```

This runs the test-target guard checks, generates Prisma Client, checks formatting, lint, and types, applies the existing migrations to the test database, runs the test suites, and builds the apps. GitHub Actions uses equivalent dedicated service containers. If Docker is unavailable, use separately provisioned disposable local instances on the same test ports and set the URLs explicitly. Do not repoint existing services to those ports. For checks that do not need any services, run `pnpm test:targets`.

When done, stop only the disposable Compose project:

```powershell
docker compose -f infrastructure/compose.test.yml down
```

## Daily development

The development PostgreSQL and Memurai services are separate from the verification stack. Use the API and database environment examples to configure the development connection, checking which PostgreSQL instance owns the port first. Never copy the test connection settings into the development `.env`.

```powershell
pnpm dev
```

`db:migrate`, `db:seed`, and `db:studio` are development commands, not verification steps. The verification flow uses `test:db:prepare`, which only applies existing migrations to the guarded test target.

### Sign in locally without an authenticator

For local testing only, set `DEV_PASSWORD_ONLY_LOGIN=true` in `apps/api/.env` and restart the API with the environment file loaded:

```powershell
pnpm --filter '@shopbns/api' exec nest start --watch --env-file .env
```

An active admin who has not enrolled in two-factor authentication can then go straight to the ERP after entering their password. Enrolled admins still need a code. The API binds to `127.0.0.1` and requires loopback PostgreSQL, Redis, and browser origins when this option is active. Production and test configurations reject it. Removing the option or setting it to `false` and restarting restores mandatory enrollment and stops accepting password-only sessions. No database migration or seed is needed.

## Phase 2 catalogue and search

After installing the locked workspace packages, generate Prisma Client. On a confirmed **local development** database, apply the checked-in migrations before opening the ERP. This adds the Phase 2 tables and default settings, content and synonym records; it does not change existing administrator credentials.

```powershell
pnpm db:generate
```

```powershell
pnpm db:deploy
```

For development uploads, the API writes generated files outside the repository by default. Set an absolute `MEDIA_STORAGE_DIR` if using a different storage directory. For production use `MEDIA_STORAGE_DRIVER=s3`, a private bucket and an HTTPS `MEDIA_PUBLIC_BASE_URL` for its CDN; put S3 credentials only in the server's credential provider. See [API environment settings](../../apps/api/.env.example).

For local search, generate your own Meilisearch key (minimum 16 characters), then give Docker and the local API the same value. The Compose service binds to `127.0.0.1:7700`; never expose this service or its write key to the ERP client.

```powershell
$env:MEILI_MASTER_KEY = [guid]::NewGuid().ToString('N')
```

```powershell
docker compose -f infrastructure/compose.search.yml up -d
```

Set `MEILI_HOST=http://127.0.0.1:7700` and `MEILI_MASTER_KEY` in the API environment, restart it, and use **Search → Reindex** in the ERP. If Docker is unavailable, a separately provisioned local Meilisearch instance also works. Leaving both variables empty disables search without preventing catalogue or inventory edits.

### Combined Phase 1–2 verification

Start the dedicated PostgreSQL and Redis targets and set the guarded test URLs as in [Phase 1 verification](#phase-1-verification). Do not use the development services. Then run:

```powershell
pnpm phase2:verify
```

The verification command runs schema generation, formatting, lint, strict types, migrations, the automated suites and builds. For a deterministic disposable dataset (60 products, 180 variants, sample wholesale request):

```powershell
pnpm test:db:seed:phase2
```

To seed 5,000 products and 15,000 variants instead:

```powershell
pnpm test:db:seed:phase2 --load
```

After indexing the load fixture, the [k6 scenario](../../load/k6/phase2-erp.js) checks listing latency and Meilisearch processing time. It requires a disposable loopback API in `K6_ERP_URL` and an environment-provided JSON array `K6_ERP_COOKIES_JSON` with one test administrator session cookie per virtual user. It defaults to 100 sessions (`K6_ERP_VUS` can lower this for a smoke run). Do not log or commit the cookies.

```powershell
k6 run load/k6/phase2-erp.js
```

The seed inserts synthetic image metadata rather than image files. Test the actual image upload separately. For acceptance, use the ERP to create and publish a product, upload and reorder images, adjust stock, confirm the audit trail, find it through Meilisearch, and check that archived products disappear from search. Run the same journey at 360 px, 768 px and desktop widths, including keyboard navigation and an accessibility scan. With the larger fixture, measure the Phase 2 listing and search budgets, then check indexing recovery and repeat reindexing. The default isolated suites use fakes for Meilisearch; a passing suite alone does not verify the live indexing path or its performance.
