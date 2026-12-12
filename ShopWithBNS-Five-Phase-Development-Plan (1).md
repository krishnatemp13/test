# ShopWithBNS Five-Phase Development Plan

**Version 2.0 · December 2026**  
**Repository:** `https://github.com/Kj2966/shopBNS.git`  
**Development order:** Foundation → ERP Catalogue → ERP Operations → Storefront Backend → Storefront Frontend

## Summary

ShopWithBNS will be developed from an empty repository in five controlled phases. Phase 1 creates the complete technical foundation for the storefront, ERP and shared backend. Phases 2 and 3 then complete the ERP before customer-facing commerce development begins. Phase 4 completes all storefront-facing backend capabilities, including customer accounts, wholesale pricing, cart, Razorpay, orders and manual delivery. Phase 5 builds the complete Next.js storefront, integrates it with the finished backend and prepares the system for launch.

The ERP and storefront do not have separate backends. They use one modular NestJS backend and one PostgreSQL database. During the ERP-first phases, admin-facing backend modules and ERP screens are completed first. Storefront-specific endpoints and customer-facing workflows are added only after the ERP can fully manage the required data and operations.

Every phase ends with automated unit, integration, database, browser, security and concurrency tests. Code cannot move to the next phase until its exit gate passes. Public browsing will not be restricted by low application-wide rate limits. Security limits will be applied to sensitive actions such as login, OTP requests and checkout, while normal concurrent customers remain unaffected.

---

# 1. Final five-phase sequence

| Phase       | Name                                    | Main outcome                                                                                             |
| ----------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Phase 1** | Complete system foundation              | Storefront, ERP, API, database, Redis, search, shared contracts, testing and CI are established          |
| **Phase 2** | ERP catalogue and business masters      | Admin can manage the entire catalogue, inventory, customers, wholesale rules, content and settings       |
| **Phase 3** | ERP orders and complete operations      | Admin can operate orders, payments, delivery, refunds, communications, reports and daily workflows       |
| **Phase 4** | Complete storefront backend             | All customer-facing APIs, authentication, pricing, cart, checkout, Razorpay and order flows are complete |
| **Phase 5** | Complete storefront frontend and launch | The Next.js customer experience is built, integrated, hardened and prepared for production               |

## 1.1 Dependency model

```text
PHASE 1
Complete foundation for every application
        │
        ▼
PHASE 2
ERP catalogue, inventory, customers, wholesale,
content and settings
        │
        ▼
PHASE 3
ERP orders, payments, manual delivery,
communications and reports
        │
        ▼
ERP COMPLETE
Admin can operate the complete business
using test and simulated order data
        │
        ▼
PHASE 4
Storefront-facing backend, customer auth,
cart, checkout, Razorpay and customer orders
        │
        ▼
PHASE 5
Storefront frontend, full integration,
hardening, staging and launch
```

## 1.2 Important architectural clarification

Completing the ERP first does **not** mean creating a temporary or separate ERP backend.

The sequence is:

1. Build the shared NestJS backend foundation.
2. Build admin-facing modules and ERP screens.
3. Complete ERP order operations using seeded and simulated orders.
4. Add customer-facing endpoints to the same backend.
5. Connect the Next.js storefront to those endpoints.

This avoids duplicating:

- Product rules
- Pricing calculations
- Inventory rules
- Wholesale permissions
- Order state transitions
- Razorpay records
- Customer data
- Audit history

---

# 2. Fixed technical decisions

| Area                       | Selected technology or rule                                            |
| -------------------------- | ---------------------------------------------------------------------- |
| Programming language       | TypeScript in strict mode                                              |
| Monorepo                   | pnpm workspaces and Turborepo                                          |
| Storefront                 | Next.js App Router, React and TypeScript                               |
| ERP                        | React, Vite and TypeScript                                             |
| Backend                    | NestJS with the Express adapter                                        |
| Validation                 | Zod with `nestjs-zod`                                                  |
| Shared contracts           | `packages/types`                                                       |
| Database                   | PostgreSQL                                                             |
| ORM                        | Prisma                                                                 |
| Sessions, cache and queues | Redis                                                                  |
| Background jobs            | BullMQ                                                                 |
| Search                     | Meilisearch                                                            |
| Payment provider           | Razorpay                                                               |
| UI foundation              | Tailwind CSS, shadcn/ui and Radix UI                                   |
| Customer authentication    | Google sign-in and email OTP                                           |
| Admin authentication       | Password, TOTP 2FA and server-side sessions                            |
| Catalogue hierarchy        | Parent Category → Category → Product → Variant                         |
| Wholesale                  | Admin-controlled customer permission and variant-level wholesale price |
| Delivery                   | Manually handled and manually updated in ERP                           |
| Tax                        | No GST or tax calculation anywhere                                     |
| Migration                  | Deferred until after the core product is stable                        |
| Public pricing             | Browser never submits or decides prices                                |
| Order calculations         | Backend is the only authority                                          |
| Visual styling             | Governed separately by the ShopWithBNS Design Handbook                 |

---

# 3. Development and Git workflow

## 3.1 Branch structure

```text
main
└── develop
    ├── feat/p1-foundation
    ├── feat/p1-api-core
    ├── feat/p2-catalogue
    ├── feat/p2-inventory
    ├── feat/p3-orders
    ├── feat/p4-customer-auth
    ├── feat/p4-checkout
    ├── feat/p5-storefront
    └── fix/...
```

Development work is merged into `develop`. The `main` branch receives only completed, tested phases.

## 3.2 Development cycle for every feature

```text
Create feature branch
        ↓
Generate or update files
        ↓
Run lint and type checks
        ↓
Run unit and integration tests
        ↓
Run relevant browser tests
        ↓
Review Git diff
        ↓
Push and open pull request
        ↓
CI runs the complete required suite
        ↓
Merge into develop
```

## 3.3 Phase release process

At the end of each phase:

```powershell
git switch develop
git pull --ff-only

git switch main
git pull --ff-only
git merge --no-ff develop

git tag phase-1-complete
git push origin main
git push origin phase-1-complete
```

The phase number changes for later phases.

## 3.4 Definition of done for every task

A task is complete only when:

1. TypeScript strict mode passes.
2. No unnecessary `any` types exist.
3. All input is validated with strict Zod schemas.
4. Responses contain only explicitly selected fields.
5. Admin changes are audited.
6. Database constraints protect critical rules.
7. Unit tests cover all important branches.
8. Integration tests cover success and failure cases.
9. UI workflows have browser tests where applicable.
10. Security and ownership tests pass.
11. Documentation and environment examples are updated.
12. No secret exists in code, logs, bundles or Git history.
13. CI passes before merge.

---

# 4. Testing strategy used in all phases

## 4.1 Test layers

| Test layer          | Primary tools                              | Purpose                                              |
| ------------------- | ------------------------------------------ | ---------------------------------------------------- |
| Static checks       | TypeScript, ESLint and Prettier            | Detect type, quality and formatting problems         |
| Contract tests      | Vitest and Zod                             | Prove shared request and response schemas            |
| Unit tests          | Vitest                                     | Test isolated functions and business rules           |
| API integration     | Vitest and Supertest                       | Test the real NestJS application                     |
| Database tests      | PostgreSQL and Prisma                      | Test transactions, constraints and concurrency       |
| Component tests     | Vitest and React Testing Library           | Test forms and reusable UI behaviour                 |
| Browser end-to-end  | Playwright                                 | Test complete ERP and storefront workflows           |
| Security tests      | Custom adversarial suite                   | Test ownership, tampering and credential exposure    |
| Concurrency tests   | Parallel integration scripts               | Test duplicate actions and racing requests           |
| Load tests          | k6                                         | Test simultaneous users and performance              |
| Performance tests   | Lighthouse CI                              | Test storefront performance budgets                  |
| Accessibility tests | axe with Playwright                        | Test keyboard, labels and contrast-related behaviour |
| Secret scanning     | Gitleaks                                   | Block committed credentials                          |
| Dependency checks   | pnpm audit and automated dependency review | Detect vulnerable dependencies                       |

## 4.2 Coverage requirements

| Area                                                  | Minimum branch coverage |
| ----------------------------------------------------- | ----------------------: |
| Pricing                                               |                     95% |
| Inventory                                             |                     95% |
| Checkout                                              |                     95% |
| Payments and webhooks                                 |                     95% |
| Order transitions                                     |                     95% |
| Wholesale permissions                                 |                     95% |
| Authentication                                        |                     90% |
| Shared contracts                                      |                    100% |
| Other backend modules                                 |                     80% |
| ERP and storefront components with business behaviour |                     80% |

Coverage numbers are not enough by themselves. Every critical race, ownership and payment case must have a named test.

## 4.3 Rate-limit philosophy

Public pages must support many users at once. There will be no low global limit on browsing.

| Area                          | Policy                                                             |
| ----------------------------- | ------------------------------------------------------------------ |
| Product and category browsing | No normal application limit; CDN and caching handle traffic        |
| Search                        | Generous per-IP protection against automated scraping              |
| Customer login                | Limited per account and IP                                         |
| OTP requests                  | Strictly limited per email and IP                                  |
| Admin login                   | Strictly limited per account and IP                                |
| Cart actions                  | Generous per-cart limit                                            |
| Checkout                      | Limited per customer to prevent order spam                         |
| Razorpay webhooks             | No application limit; signature verification provides protection   |
| ERP actions                   | High per-session limit that blocks runaway scripts, not normal use |

Rate limits will be stored in Redis and applied to individual identities or actions. One abusive user will not block other customers.

---

# 5. Phase 1: Complete system foundation

## 5.1 Objective

Create the complete technical foundation for the ERP, storefront and shared backend before developing business features.

At the end of Phase 1:

- All applications exist.
- Every application builds.
- Local infrastructure runs through Docker.
- PostgreSQL, Redis and Meilisearch are connected.
- Shared contracts and UI foundations exist.
- Authentication foundations are available.
- CI automatically verifies the repository.
- The system can be deployed to staging.

## 5.2 Complete folder structure

```text
shopBNS/
├── apps/
│   ├── store/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   ├── components/
│   │   │   ├── features/
│   │   │   ├── lib/
│   │   │   ├── providers/
│   │   │   ├── hooks/
│   │   │   └── styles/
│   │   ├── public/
│   │   ├── tests/
│   │   └── package.json
│   │
│   ├── erp/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   ├── routes/
│   │   │   ├── layouts/
│   │   │   ├── components/
│   │   │   ├── features/
│   │   │   ├── lib/
│   │   │   ├── hooks/
│   │   │   ├── providers/
│   │   │   └── styles/
│   │   ├── tests/
│   │   └── package.json
│   │
│   └── api/
│       ├── src/
│       │   ├── core/
│       │   ├── auth/
│       │   ├── admins/
│       │   ├── customers/
│       │   ├── wholesale/
│       │   ├── catalogue/
│       │   ├── pricing/
│       │   ├── inventory/
│       │   ├── search/
│       │   ├── carts/
│       │   ├── checkout/
│       │   ├── payments/
│       │   ├── orders/
│       │   ├── delivery/
│       │   ├── notifications/
│       │   ├── content/
│       │   ├── settings/
│       │   ├── audit/
│       │   ├── jobs/
│       │   ├── health/
│       │   ├── main.ts
│       │   └── worker.ts
│       ├── test/
│       │   ├── integration/
│       │   ├── adversarial/
│       │   ├── concurrency/
│       │   ├── factories/
│       │   └── fakes/
│       └── package.json
│
├── packages/
│   ├── ui/
│   │   ├── src/
│   │   │   ├── primitives/
│   │   │   ├── forms/
│   │   │   ├── commerce/
│   │   │   ├── feedback/
│   │   │   └── index.ts
│   │   └── package.json
│   │
│   ├── types/
│   │   ├── src/
│   │   │   ├── common/
│   │   │   ├── auth/
│   │   │   ├── catalogue/
│   │   │   ├── customers/
│   │   │   ├── wholesale/
│   │   │   ├── inventory/
│   │   │   ├── orders/
│   │   │   ├── payments/
│   │   │   └── index.ts
│   │   └── package.json
│   │
│   ├── database/
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   ├── src/
│   │   └── package.json
│   │
│   └── config/
│       ├── eslint/
│       ├── typescript/
│       ├── tailwind/
│       └── package.json
│
├── infrastructure/
│   ├── docker-compose.yml
│   ├── docker-compose.test.yml
│   ├── docker/
│   └── README.md
│
├── e2e/
│   ├── erp/
│   ├── store/
│   └── fixtures/
│
├── load/
│   └── k6/
│
├── scripts/
│   ├── apply/
│   ├── database/
│   ├── search/
│   └── ci/
│
├── docs/
│   ├── architecture/
│   ├── adr/
│   ├── api/
│   ├── testing/
│   └── runbooks/
│
├── .github/
│   ├── workflows/
│   └── pull_request_template.md
├── .env.example
├── .gitignore
├── .editorconfig
├── .nvmrc
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
├── README.md
└── CONTRIBUTING.md
```

## 5.3 Deliverables

### Repository and tooling

- pnpm workspace
- Turborepo task pipelines
- Strict shared TypeScript configuration
- ESLint and Prettier
- Commit and pre-push hooks
- Conventional commit rules
- Windows-compatible setup instructions
- Shared environment validation
- GitHub Actions CI

### Local infrastructure

Docker Compose services:

- PostgreSQL
- Redis
- Meilisearch
- Optional local S3-compatible object storage for development
- Separate test containers and volumes

### Backend foundation

- NestJS with Express
- Environment validation
- Structured JSON logs
- Request IDs
- Global Zod validation
- Standard error responses
- Security headers
- CORS allowlist
- Cookie handling
- Graceful shutdown
- API versioning
- Swagger documentation in non-production
- Health and readiness endpoints
- BullMQ worker process
- Redis-backed rate-limit framework

### Database foundation

- Prisma package
- Migration commands
- Seed commands
- Test database reset
- Base entities:
  - Admin user
  - Admin session metadata
  - Settings
  - Audit log
- Database naming and indexing conventions

### ERP foundation

- Login route
- Protected application layout
- Sidebar and route registration
- API client
- Session-expiry handling
- Global error boundary
- Toast notifications
- Form and data-table foundations
- Loading, empty and error states

### Storefront foundation

- Next.js App Router
- Root layout
- Typed API clients
- Error and not-found pages
- Metadata foundation
- Cache-tag conventions
- Empty page shells only, not full storefront features

### Shared packages

- Zod primitives and response envelopes
- Pagination schemas
- API error schemas
- Shared UI primitives
- Design tokens from the approved handbook
- Shared utility functions

## 5.4 Required Phase 1 tests

### Foundation tests

- All workspaces build independently.
- Turborepo builds packages before dependent apps.
- Missing environment variables stop startup with a readable message.
- Invalid database URL stops startup.
- Health endpoint returns 200.
- Readiness returns 503 when PostgreSQL, Redis or Meilisearch is unavailable.
- Every response contains a request ID.
- Production errors do not expose stack traces.
- Unknown request fields are rejected.
- Request bodies over the configured maximum are rejected.

### Security tests

- CORS allows only configured storefront and ERP origins.
- Logs redact passwords, cookies, OTPs, tokens and secrets.
- Production frontend bundles contain no server secrets.
- `.env` files cannot be committed.
- Gitleaks detects a planted fake Razorpay live key.
- Containers run as non-root.
- Security headers exist.
- Swagger is disabled in production.
- Dependency audit has no unresolved high or critical issues.

### Infrastructure tests

- API reconnects after a temporary PostgreSQL restart.
- API reports Redis failure without corrupting permanent data.
- BullMQ worker processes a test job.
- Search service responds to a test index query.
- Docker health checks work.
- Database migrations run on an empty database.
- Database reset and seed are deterministic.

### ERP foundation browser tests

- Unauthenticated user is redirected to login.
- Invalid login shows a safe generic error.
- Successful login reaches the ERP layout.
- Logout invalidates the session.
- Browser back navigation does not reveal protected data after logout.
- Session expiry redirects to login.
- Double-clicking login submits one request.
- ERP works at 360 px, 768 px and desktop widths.

### Phase 1 load tests

- 200 parallel health requests succeed.
- 100 parallel public settings requests succeed.
- Different admin users can log in concurrently without sharing sessions.
- Normal public traffic does not receive application-wide 429 responses.

## 5.5 Phase 1 exit gate

Phase 1 is complete when:

- Fresh clone setup works on Windows.
- `pnpm install`, Docker startup, migration, seed, tests and builds all pass.
- Storefront, ERP, API and worker start together.
- CI is green.
- Staging deployment foundation is available.
- Git tag `phase-1-complete` is created.

---

# 6. Phase 2: ERP catalogue and business masters

## 6.1 Objective

Build all data-management capabilities required to prepare and control the business before orders are processed.

At the end of Phase 2, an admin can completely configure:

- Parent categories
- Categories
- Products
- Variants
- Product media
- Retail and wholesale prices
- Inventory
- Customers
- Wholesale permissions
- Business settings
- Search synonyms
- Store content

The customer storefront will still not be complete.

## 6.2 ERP modules built in this phase

### Parent-category management

Admin can:

- Create a parent category.
- Edit name, slug, description and image.
- Publish, unpublish or archive it.
- Control menu order.
- Mark whether it appears in navigation.
- View associated categories.
- Reorder parent categories.

Rules:

- Slug must be unique.
- Parent category cannot contain products directly.
- Parent category cannot be deleted while categories exist.
- Historical entities are archived, not hard-deleted.

### Category management

Admin can:

- Create a category inside one parent category.
- Edit its metadata and media.
- Move it to another parent category with validation.
- Configure filters available for its products.
- Publish, unpublish, reorder or archive it.
- View products assigned to it.

Rules:

- Category must belong to exactly one parent category.
- Categories cannot contain categories.
- Category cannot be hard-deleted while products are assigned.
- Slug uniqueness is enforced within the parent.

### Product management

Admin can:

- Create and edit products.
- Assign one or more categories.
- Select one primary category.
- Add descriptions, tags and attributes.
- Add SEO metadata.
- Upload and reorder media.
- Add product variants.
- Preview publication readiness.
- Duplicate a product.
- Publish, unpublish or archive it.

Publishing requires:

- Product name
- Unique slug
- At least one category
- Exactly one primary category
- At least one active variant
- At least one image
- Valid retail prices
- Valid SKUs

### Variant management

Each variant includes:

- Unique SKU
- Option values
- Retail price
- Optional comparison price
- Optional wholesale price
- Wholesale minimum quantity
- Stock threshold
- Weight
- Active or archived state

Rules:

- Retail price must be greater than zero.
- Wholesale price cannot exceed retail price.
- Wholesale MOQ must be at least one.
- Variant creation automatically creates an inventory record.
- Archived variants cannot be sold.

### Inventory management

Admin can:

- View on-hand stock.
- View held stock.
- View available stock.
- Increase or decrease stock.
- Provide a required reason.
- View full stock history.
- View low-stock and sold-out lists.
- Import stock changes through a validated CSV preview.

Every adjustment writes:

- Variant
- Previous quantity
- Change
- Final quantity
- Reason
- Admin
- Time
- Optional note

### Customer management

The ERP customer master is built before storefront registration.

Admin can:

- View seeded or manually created test customers.
- Search by name, email and WhatsApp number.
- View customer profiles.
- Add internal notes.
- Block or unblock customers.
- View wholesale status.
- Grant or revoke wholesale permission.
- Review wholesale history.

Customer-facing account creation is added in Phase 4.

### Wholesale management

Admin can:

- Enable or disable the wholesale program.
- Set wholesale price and MOQ per variant.
- Grant access directly.
- Approve, reject or revoke requests represented by seeded test data.
- View products missing wholesale prices.
- View wholesale customer history.

The central pricing function is introduced here:

```text
priceFor(variant, quantity, customer)
```

This same function will later be used by the storefront.

### Content management

Admin can manage:

- Homepage banner records
- Announcement bar
- Featured categories
- Featured products
- Menus
- Informational pages
- Policy pages
- Contact information
- Business address
- Phone and WhatsApp details
- Shop hours

No full storefront rendering is required yet. A preview API and ERP preview panel are sufficient.

### Search management

Admin can:

- View search index status.
- Edit synonym groups.
- Reindex all products.
- View indexing failures.
- Test a search query from ERP.

## 6.3 Deliverables

- Complete Prisma catalogue schema
- Parent-category CRUD API and ERP
- Category CRUD API and ERP
- Product and variant CRUD API and ERP
- Media upload pipeline
- Inventory and stock movements
- Search indexing jobs
- Customer master
- Wholesale management
- Settings management
- Content management
- Complete audit history
- ERP dashboard navigation for all Phase 2 modules
- Seed data for at least 5,000 products during performance tests

## 6.4 Required Phase 2 tests

### Catalogue hierarchy tests

- Category without parent is rejected.
- Product linked directly to parent category is rejected.
- Category nesting beyond one category level is impossible.
- Product without a category cannot publish.
- Product with two primary categories is rejected.
- Product with no primary category cannot publish.
- Parent with categories cannot be deleted.
- Category with products cannot be deleted.
- Duplicate slugs are rejected according to the defined scope.
- Slug changes create redirect records.
- Archived records disappear from active ERP filters but remain in history.

### Product tests

- Product without image cannot publish.
- Product without variant cannot publish.
- Duplicate SKU is rejected.
- Zero or negative retail price is rejected.
- Wholesale price above retail is rejected.
- MOQ zero, negative or decimal is rejected.
- Product duplication creates new identifiers and draft status.
- Updating a product with a stale version returns a conflict.
- Two admins editing the same product cannot silently overwrite each other.

### Inventory tests

- Negative stock is rejected.
- Decimal stock is rejected.
- Stock adjustment without reason is rejected.
- Adjustment and movement record occur in one transaction.
- Forced movement-record failure rolls back the stock change.
- Fifty simultaneous stock deductions cannot make stock negative.
- CSV dry run changes nothing.
- Invalid CSV rows identify exact errors.
- Applying a valid CSV writes all movement records.
- Applying a partially invalid CSV is blocked unless the policy explicitly supports partial application.

### Response-security tests

- Public preview responses omit exact inventory internals.
- Cost fields do not exist.
- Wholesale prices do not appear in public search documents.
- Internal notes never appear in storefront-ready response schemas.
- Admin endpoints require an admin session.
- Customer session cookies cannot access admin endpoints.

### Search tests

- Product name search works.
- Parent-category search works.
- Category search works.
- SKU search ranks exact matches first.
- Variant values are searchable.
- Common misspellings return the correct product.
- Synonyms such as `ladoo`, `laddu` and `laddoo` work.
- Draft and archived products are absent.
- Updating a product updates the index.
- Archiving a product removes it.
- Reindexing twice produces the same result.

### ERP browser tests

A browser test completes this entire workflow:

```text
Create parent category
→ create category
→ create product
→ add variants
→ upload images
→ set retail and wholesale price
→ add stock
→ publish
→ search for product in ERP
→ inspect audit history
```

Additional browser tests:

- Publish-validation panel lists all missing requirements.
- Double-clicking Save sends one request.
- Unsaved changes warning appears.
- File upload rejects invalid files.
- Drag-and-drop media order persists.
- Inventory adjustment requires confirmation.
- Wholesale grant and revoke update immediately.
- Content records can be created and previewed.
- All forms are keyboard accessible.
- No serious axe accessibility violations.

### Phase 2 load tests

With 5,000 products and 15,000 variants:

- Product list API p95 under 200 ms.
- ERP product search p95 under 200 ms.
- Inventory list p95 under 200 ms.
- Search p95 under 50 ms server time.
- No list endpoint performs N+1 queries.
- Product list uses no more than three database queries per page.
- One hundred admins or simulated sessions can read different ERP lists concurrently without global throttling.

## 6.5 Phase 2 exit gate

Phase 2 is complete when an admin can prepare the entire catalogue and all business masters without database access or developer help.

Git tag: `phase-2-complete`

---

# 7. Phase 3: ERP orders and complete operations

## 7.1 Objective

Complete the full ERP before building the customer-facing backend and storefront.

This phase adds all operational modules:

- Orders
- Payment records
- Razorpay reconciliation controls
- Manual delivery
- Cancellations
- Refunds
- Customer communication
- Packing slips
- Reports
- Dashboard
- Audit and operational monitoring

Because the storefront backend is not complete yet, this phase uses deterministic test-order generators and a Razorpay simulator to prove every operational workflow.

## 7.2 Order simulation strategy

A test-order generator will create realistic orders through domain services, not through direct database inserts.

It can generate:

- Paid retail order
- Paid wholesale order
- Pending Razorpay order
- Failed payment
- COD order
- Confirmed order
- Packed order
- Out-for-delivery order
- Pickup order
- Delivered order
- Cancelled order
- Partially refunded order
- Order requiring attention

This ensures the ERP is completed against realistic states before the storefront exists.

## 7.3 ERP order modules

### Order queue

Tabs:

- New
- Confirmed
- Packed
- Out for delivery
- Ready for pickup
- Delivered
- Cancelled
- Needs attention
- All

Filters:

- Date range
- Payment status
- Fulfilment status
- Retail or wholesale
- Razorpay or COD
- Delivery method
- Customer
- Order amount

Search:

- Order number
- Customer name
- Email
- WhatsApp number
- Razorpay order ID
- Razorpay payment ID
- Product SKU

### Order detail

Shows:

- Order number
- Customer snapshot
- Address snapshot
- Customer note
- Items and variants
- Quantity
- Retail or wholesale price type
- Totals
- Payment status
- Razorpay identifiers
- Manual-delivery method
- Tracking information
- Status timeline
- Internal notes
- Audit history
- Available next actions

### Order statuses

Payment:

```text
PENDING
→ PAID
→ PARTIALLY_REFUNDED
→ REFUNDED

PENDING
→ FAILED

COD_PENDING
→ PAID
```

Fulfilment:

```text
PLACED
→ CONFIRMED
→ PACKED
→ OUT_FOR_DELIVERY
→ DELIVERED
```

Pickup:

```text
PLACED
→ CONFIRMED
→ PACKED
→ READY_FOR_PICKUP
→ DELIVERED
```

Cancellation is allowed only according to the approved state rules.

### Manual delivery

Admin can:

- Select own delivery, hand delivery, external courier or store pickup.
- Enter expected dispatch date.
- Enter courier name.
- Enter optional tracking URL.
- Mark out for delivery.
- Mark ready for pickup.
- Mark delivered.
- Add internal delivery notes.

No courier API is used.

### Refunds

Admin can:

- Create a full refund.
- Create a partial refund.
- Select quantities or amount.
- Provide a reason.
- Choose whether stock should be returned.
- View refund status.
- Retry failed provider operations safely.

Refunds use a provider adapter. Phase 3 primarily uses the Razorpay simulator, with test-mode Razorpay integration introduced and verified before Phase 4.

### Customer interaction

Admin can:

- Open WhatsApp chat with a prefilled order message.
- Send an email through the notification queue.
- View email delivery status.
- Add internal notes.
- View previous customer interactions.
- Use status-specific message templates.

### Packing and reports

- Printable A5 and A4 packing slips
- Order QR code
- Customer notes
- SKU and variant details
- Daily sales report
- Retail versus wholesale report
- Product sales report
- Low-stock report
- Customer spend report
- CSV export with formula-injection protection

## 7.4 Deliverables

- Complete order schema
- Payment and refund records
- Order-event timeline
- Order state machine
- Admin order API
- Full ERP order screens
- Manual-delivery operations
- Packing slips
- Notifications
- WhatsApp links
- Refund operations
- Dashboard
- Reports
- Test-order generator
- Razorpay simulator
- Payment reconciliation screen
- System-status screen

## 7.5 Required Phase 3 tests

### State-machine tests

Every allowed transition must pass.

Every invalid transition must fail, including:

- PLACED directly to DELIVERED
- DELIVERED back to PACKED
- CANCELLED back to CONFIRMED
- READY_FOR_PICKUP on a home-delivery order
- OUT_FOR_DELIVERY on a pickup order
- Refund before payment
- COD cash received twice
- Cancellation after delivery

### Order integrity tests

- Order item snapshots do not change when products are edited.
- Address snapshots do not change when customer addresses are edited.
- Price snapshots remain unchanged after price updates.
- Deleted or archived products remain visible in historical orders.
- Order totals equal line totals plus delivery and approved fees.
- Money calculations use integer paise only.
- Duplicate order numbers are rejected.
- Duplicate Razorpay payment IDs are rejected.

### ERP action tests

- Action buttons show only valid next actions.
- Confirm requires valid current state.
- Packing updates the timeline.
- Dispatch requires a delivery method.
- Customer-visible messages are separated from internal notes.
- Stale admin updates return a conflict.
- Bulk actions report per-order failures.
- CSV export escapes spreadsheet formulas.
- Packing slip contains correct SKU, quantity and customer note.

### Refund tests

- Full refund cannot exceed captured payment.
- Partial refund cannot exceed remaining refundable amount.
- The same quantity cannot be refunded twice.
- Failed refund does not change the order to refunded.
- Successful refund writes payment, order event and audit records.
- Optional stock return happens once.
- Two simultaneous refund attempts cannot double-refund.

### Communication tests

- Every email template renders.
- Customer HTML is escaped.
- Email failures retry three times.
- The same event does not send the same email twice.
- WhatsApp URL uses the correct number and encoded message.
- Internal notes never appear in customer messages.

### Concurrency tests

- Two admins transition the same order simultaneously: one succeeds and one gets a stale-write error.
- Admin and simulated customer cancel simultaneously: one cancellation occurs.
- Payment completion and cancellation racing do not corrupt stock.
- Two refunds racing cannot exceed the paid amount.
- Reconciliation jobs running on two workers use a lock and process once.
- Fifty concurrent order reads do not lock order updates.

### Complete ERP browser simulation

Playwright will run a simulated business day:

```text
Admin logs in
→ creates catalogue data
→ adjusts stock
→ generates 20 test orders
→ confirms valid orders
→ prints packing slips
→ marks orders packed
→ dispatches home-delivery orders
→ marks pickup orders ready
→ records COD payment
→ cancels one order
→ refunds one order
→ sends WhatsApp messages
→ marks orders delivered
→ exports a report
→ verifies dashboard totals
```

Expected final conditions:

- Dashboard counts match order records.
- Stock movements match completed and cancelled orders.
- Refund totals match payments.
- Every order has a coherent timeline.
- No invalid state exists.
- Every admin mutation has an audit entry.

## 7.6 Phase 3 exit gate

The ERP is considered complete when the client can operate a full simulated business day without developer intervention.

The result at this point is:

```text
Complete ERP frontend
+
Complete admin-facing backend
+
Complete operations and order domain
+
No complete customer storefront yet
```

Git tag: `phase-3-erp-complete`

---

# 8. Phase 4: Complete storefront backend

## 8.1 Objective

Complete every API and background process required by the customer-facing storefront, using the catalogue, pricing, inventory and order domains already proven through the ERP.

## 8.2 Customer authentication

Implement:

- Google sign-in
- Email OTP
- Customer sessions in Redis
- httpOnly secure cookies
- Profile completion
- Required WhatsApp number before checkout or wholesale application
- Saved addresses
- Wishlist
- Account deletion request
- Blocked-account handling

Customer and admin sessions remain completely separate.

## 8.3 Public catalogue APIs

Implement:

- Navigation menu
- Parent-category pages
- Category listings
- Product details
- Related products
- Search and suggestions
- Public settings
- Public content
- Sitemap data
- Redirect resolution

Public responses exclude:

- Wholesale price
- Wholesale MOQ
- Exact stock counts unless intentionally shown
- Internal notes
- Admin fields
- Razorpay secrets
- Supplier or cost data

## 8.4 Private wholesale pricing

Wholesale prices are returned only through signed-in private requests.

Eligibility requires:

```text
Wholesale program enabled
AND customer status APPROVED
AND variant has wholesale price
AND quantity meets MOQ
```

The backend uses the same `priceFor()` function already tested in the ERP phases.

## 8.5 Cart

Implement:

- Guest cart
- Customer cart
- Guest-to-customer merge
- Quantity validation
- Stock rechecking
- Price recalculation
- Wholesale MOQ hints
- Unavailable-item handling
- Price-change warnings
- Duplicate-action protection

The browser submits only:

- Variant ID
- Quantity

It never submits:

- Unit price
- Wholesale price
- Discount
- Line total
- Order total

## 8.6 Checkout and Razorpay

Checkout sequence:

```text
Validate customer profile
→ validate address
→ recalculate cart
→ apply delivery rule
→ verify stock
→ create atomic stock holds
→ create pending ShopWithBNS order
→ create Razorpay order
→ return safe checkout data
→ customer pays
→ verify signature
→ webhook independently confirms
→ consume stock hold
→ mark order paid and placed
→ queue notifications
```

Protections:

- Idempotency keys
- Unique Razorpay IDs
- Raw webhook body
- HMAC signature verification
- Duplicate webhook protection
- Payment reconciliation
- Expiring stock holds
- Retry payment
- Amount verification
- No secrets in frontend responses

## 8.7 Customer orders

Implement:

- Order history
- Order detail
- Customer-visible timeline
- Cancellation before the approved cut-off
- Payment retry
- WhatsApp help link
- Tracking display
- Pickup instructions
- Back-in-stock notifications

## 8.8 Required Phase 4 tests

### Authentication tests

- OTP expires after configured time.
- OTP locks after maximum failed attempts.
- OTP cannot be reused.
- Google token with wrong audience is rejected.
- Google token with unverified email is rejected.
- Login rotates the session ID.
- Logout invalidates the current session.
- Blocked customer sessions are destroyed.
- Customer session cannot access ERP.
- Admin session cannot become a customer session.

### Ownership tests

- Customer cannot access another customer’s profile.
- Customer cannot access another customer’s address.
- Customer cannot access another customer’s cart.
- Customer cannot access another customer’s order.
- Guessing order numbers always returns not found for unowned orders.
- IDs submitted in request bodies do not override session ownership.

### Wholesale privacy tests

- Guest receives no wholesale values.
- Retail customer receives no wholesale values.
- Requested customer receives no wholesale values.
- Rejected customer receives no wholesale values.
- Revoked customer receives no wholesale values.
- Approved customer receives only eligible variant prices.
- Turning off the program removes private prices immediately.
- Public HTML, API responses, search indexes and sitemaps contain no wholesale values.
- Public product endpoint ignores customer session and remains public-only.
- Private price responses use `Cache-Control: private, no-store`.

### Cart tests

- Negative quantity rejected.
- Zero rejected.
- Decimal rejected.
- Excess quantity capped or rejected according to rule.
- Archived variant cannot be added.
- Sold-out variant cannot be added.
- Price changes are shown on next cart read.
- Access revocation reprices wholesale lines as retail.
- Guest cart merges once.
- Repeated identical request does not duplicate quantity.
- Cart maximum line count is enforced.

### Checkout and payment tests

- Checkout without idempotency key is rejected.
- Same key and same request returns the same order.
- Same key and different request is rejected.
- Browser-supplied prices are rejected as unknown fields.
- Invalid address ownership is rejected.
- Incomplete customer profile is rejected.
- Invalid signature is rejected.
- Wrong payment amount is rejected.
- Duplicate webhook is processed once.
- Webhook before browser verification completes the order.
- Browser verification before webhook completes the order.
- Closed browser after payment still results in a confirmed order.
- Failed payment releases stock.
- Expired payment releases stock.
- Reconciliation fixes a paid but locally pending order.
- COD follows separate rules and does not create a Razorpay order.

### Critical concurrency tests

- One unit, 50 simultaneous checkouts: exactly one succeeds.
- Ten units, 100 simultaneous checkouts: exactly ten succeed.
- Ten simultaneous Pay clicks with one key: one order.
- Ten simultaneous checkouts from the same cart with different keys: one order.
- Webhook and verify at the same time: one completion.
- Expiry job and payment completion at the same time: one valid final state.
- Cancellation and payment completion racing: no negative stock and no duplicate refund.
- Two reconciliation workers: one processes each order.

### Phase 4 load tests

- 500 concurrent browsing users are unaffected by checkout limits.
- 100 concurrent checkout flows complete without deadlocks.
- Catalogue API p95 remains under 200 ms.
- Search p95 remains under 50 ms server time.
- Checkout p95 remains under 800 ms under the defined staging load.
- No database connection-pool exhaustion.
- No duplicate orders, payments or stock movements.

## 8.9 Phase 4 exit gate

Phase 4 is complete when every customer action can be performed through API tests without a storefront interface.

A complete scripted flow must pass:

```text
Create customer
→ complete profile
→ receive wholesale approval
→ browse catalogue API
→ search
→ add to cart
→ satisfy MOQ
→ quote checkout
→ create payment
→ simulate Razorpay capture
→ verify order
→ view customer order
→ cancel another eligible order
→ confirm ERP reflects every action
```

Git tag: `phase-4-storefront-backend-complete`

---

# 9. Phase 5: Complete storefront frontend and launch

## 9.1 Objective

Build the complete Next.js customer experience on top of the finished and tested backend, then complete integration, performance, accessibility, security and launch preparation.

## 9.2 Storefront pages

```text
/
├── /c/[parent-category]
├── /c/[parent-category]/[category]
├── /p/[product-slug]
├── /search
├── /cart
├── /checkout
├── /login
├── /account
│   ├── /profile
│   ├── /addresses
│   ├── /wishlist
│   ├── /wholesale
│   └── /orders/[order-number]
├── /order/[order-number]/success
├── /video-call
├── /pages/[slug]
├── /sitemap.xml
└── /robots.txt
```

## 9.3 Customer experience

### Navigation

- Parent categories in main navigation
- Categories in mega-menu
- Search box
- Account
- Wishlist
- Cart
- Mobile navigation
- Business contact details from one settings source

### Parent-category page

- Parent information
- Category cards
- Featured products
- Optional configured content

### Category page

- Product listing
- Filters
- Sorting
- Pagination
- URL-persisted state
- Breadcrumb
- Empty state

### Product page

- Product gallery
- Variant selector
- Retail price
- Private wholesale price for eligible customers
- MOQ explanation
- Stock status
- Quantity selector
- Add to cart
- Size guide
- Product details
- Category breadcrumb
- Related products
- WhatsApp support link

### Customer account

- Sign in with Google
- Sign in with email OTP
- Complete profile
- Manage WhatsApp number
- Manage addresses
- Wishlist
- Wholesale application and status
- Order history
- Order timeline
- Cancel eligible orders
- Payment retry

### Checkout

- Sign-in enforcement
- Profile completion
- Address selection
- Delivery method
- Payment method
- Final server-calculated summary
- Razorpay Checkout
- Clear failure and retry states
- Success page

## 9.4 SEO and metadata

- Server-rendered parent, category and product pages
- Canonical URLs
- Unique titles and descriptions
- Product JSON-LD
- Breadcrumb JSON-LD
- Organization and LocalBusiness data
- Sitemap index
- Open Graph metadata
- Redirect handling
- No account or checkout pages indexed

Migration mapping remains a launch activity and does not block core storefront development.

## 9.5 Required Phase 5 tests

### Full browser journeys

#### Retail journey

```text
Open category
→ filter products
→ open product
→ choose variant
→ add to cart
→ sign in
→ complete WhatsApp profile
→ add address
→ checkout
→ pay
→ reach success page
→ view order history
```

#### Wholesale journey

```text
Sign in
→ apply for wholesale
→ admin approves in ERP
→ refresh product page
→ view private wholesale price
→ add MOQ quantity
→ verify wholesale cart price
→ checkout
→ verify wholesale order in ERP
```

#### Manual-delivery journey

```text
Place order
→ admin confirms
→ admin packs
→ admin enters manual delivery information
→ customer sees status
→ admin marks delivered
→ customer sees delivered timeline
```

#### Failure journey

```text
Add last unit to cart
→ another customer buys it
→ first customer checks out
→ clear sold-out message
→ invalid line removed
→ cart remains usable
```

### UI action tests

- Double-click Add to Cart sends one mutation.
- Double-click Pay creates one checkout request.
- Quantity cannot become zero or negative.
- Loading buttons remain stable in width.
- Failed requests restore enabled state.
- Browser back button restores category filters.
- Search autocomplete cancels stale requests.
- Keyboard arrows and Enter operate search suggestions.
- Modal and drawer focus is trapped correctly.
- Forms show field-specific errors.
- No action silently fails.

### Security tests

- Wholesale price is absent for ordinary customers.
- Internal order notes are absent from DOM and network.
- Razorpay key secret is absent from all frontend bundles.
- Stored and reflected user text is escaped.
- External links use safe attributes.
- Account pages cannot be cached publicly.
- Authenticated pages redirect correctly after logout.
- CSRF and origin protections work on state changes.
- No credentials appear in browser storage.

### Accessibility tests

On every important page:

- Keyboard navigation works.
- Focus indicator is visible.
- Form fields have labels.
- Errors are announced.
- Dialogs have names and descriptions.
- Images have meaningful alt text.
- Touch targets meet minimum size.
- Headings follow logical order.
- Axe reports no serious or critical violations.

### Responsive tests

Required viewports:

- 360 × 800
- 390 × 844
- 768 × 1024
- 1280 × 800
- 1440 × 900

Every viewport must have:

- No accidental horizontal scrolling
- Usable navigation
- Visible checkout CTA
- Stable product images
- Readable forms
- Accessible search
- Functional cart

### Performance tests

Targets:

| Metric                        |                               Target |
| ----------------------------- | -----------------------------------: |
| Mobile LCP                    |                    Under 2.5 seconds |
| CLS                           |                            Under 0.1 |
| INP                           |                         Under 200 ms |
| Storefront JS per normal page | Under 150 KB gzipped where practical |
| Search server time            |                          Under 50 ms |
| Listing API p95               |                         Under 200 ms |
| Checkout API p95              |     Under 800 ms under expected load |

Tests include:

- Lighthouse CI
- Production build bundle analysis
- Image-dimension verification
- Font-loading verification
- Cache-hit checks
- Slow-network browser runs
- Low-end mobile CPU simulation

### Broken-link and SEO tests

- Crawl all generated pages.
- Zero internal 404s.
- Redirect targets return 200.
- No redirect chains.
- Canonicals point to valid pages.
- Sitemap contains published pages only.
- Draft and archived items are absent.
- Product metadata is unique.
- Structured data validates.
- Placeholder and lorem ipsum content is blocked before launch.

### Resilience tests

- Redis outage gives a controlled login/cart error while public cached catalogue remains available.
- Meilisearch outage shows category-browse fallback.
- Razorpay outage prevents new payment attempts safely and releases holds later.
- One API instance can be terminated without losing sessions.
- Database restart does not produce partial orders.
- Search index can be rebuilt from PostgreSQL.
- Previous deployment can be restored.

## 9.6 Launch deliverables

- Production environment
- Live domains and TLS
- Razorpay live configuration
- Webhook configuration
- Database backups
- Restore runbook
- Error monitoring
- Uptime monitoring
- Queue monitoring
- Search-index freshness monitoring
- Payment reconciliation monitoring
- Client ERP guide
- Storefront smoke-test checklist
- Rollback instructions
- First 72-hour monitoring plan

## 9.7 Phase 5 exit gate

The product is ready for launch when:

1. All Phase 1 to Phase 5 regression tests pass.
2. Full retail and wholesale journeys pass.
3. Real Razorpay test-mode payment passes.
4. Payment closure and webhook recovery pass.
5. Load targets pass.
6. No high or critical security issue remains.
7. Backup restoration has been tested.
8. Client completes ERP acceptance.
9. Storefront passes mobile acceptance.
10. Production smoke test passes.

Git tag: `v1.0.0`

---

# 10. Revised milestone table

| Milestone                               | End state                                                                                          |
| --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **M1: Foundation complete**             | All apps, infrastructure, CI and shared packages work                                              |
| **M2: ERP masters complete**            | Catalogue, products, stock, customers, wholesale, settings and content are manageable              |
| **M3: ERP complete**                    | Orders, payments, manual delivery, refunds, communications and reports operate with simulated data |
| **M4: Storefront backend complete**     | Every customer workflow works through tested APIs                                                  |
| **M5: Storefront and product complete** | Full Next.js customer experience is integrated and launch-ready                                    |

---

# 11. First development increments

Phase 1 should be implemented through these branches:

| Increment | Branch                       | Scope                                                                      |
| --------- | ---------------------------- | -------------------------------------------------------------------------- |
| 1         | `feat/p1-foundation`         | pnpm, Turborepo, folder structure, app scaffolds and shared configurations |
| 2         | `feat/p1-infrastructure`     | Docker Compose, PostgreSQL, Redis, Meilisearch and environment files       |
| 3         | `feat/p1-database-contracts` | Prisma, migrations, seeds, shared Zod primitives and contracts             |
| 4         | `feat/p1-api-core`           | NestJS bootstrap, validation, logging, errors, security and health         |
| 5         | `feat/p1-erp-shell`          | ERP routing, login shell, protected layout and shared UI                   |
| 6         | `feat/p1-store-shell`        | Next.js shell, API clients, errors, metadata and cache conventions         |
| 7         | `feat/p1-ci`                 | GitHub Actions, secret scanning, tests, builds and documentation           |

Phase 2 should begin only after all seven Phase 1 increments are merged and the phase exit gate passes.

---

# 12. Recommended starting task

The first implementation task is:

> Create the complete ShopWithBNS monorepo foundation from scratch, including the approved folder structure, pnpm workspaces, Turborepo, Next.js storefront scaffold, React + Vite ERP scaffold, NestJS + Express API scaffold, shared packages, strict TypeScript, linting, formatting, base tests and Windows setup documentation.

The first branch should be:

```text
feat/p1-foundation
```

The first acceptance commands will be:

```powershell
corepack enable
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

After this passes, the next increment will add Docker-based PostgreSQL, Redis and Meilisearch without changing the established repository structure.

---

# 13. Next steps

1. Create or switch to the `develop` branch.
2. Create `feat/p1-foundation` from `develop`.
3. Confirm Node.js LTS, pnpm and Docker Desktop are installed on Windows.
4. Generate the complete Phase 1 foundation files.
5. Run lint, type checking, unit tests and production builds.
6. Fix every local or CI failure before merging.
7. Merge the foundation into `develop`.
8. Continue through the remaining six Phase 1 increments.
9. Begin ERP catalogue work only after Phase 1 is tagged complete.
10. Do not begin full storefront development until the ERP is complete and tagged `phase-3-erp-complete`.
