# ShopWithBNS

ShopWithBNS monorepo: Next.js storefront, React ERP, and a shared NestJS API.

See the [local development runbook](docs/runbooks/local-development.md) for setup and combined Phase 1–2 verification. The [Phase 2 implementation notes](docs/architecture/phase-2.md) map the ERP workflows to the development plan and distinguish implementation checks from release acceptance.

Start the app shells after configuring the development services:

```powershell
pnpm dev
```

| App        | URL                                   |
| ---------- | ------------------------------------- |
| Storefront | http://localhost:3000                 |
| ERP        | http://localhost:5173                 |
| API        | http://localhost:4000/v1/health       |
| API docs   | http://localhost:4000/docs (dev only) |

Default seeded owner:

- Email: `owner@shopbns.local`
- Password: `ChangeMe!Dev123`

On first login you must enrol TOTP. After that every login needs password + code.
