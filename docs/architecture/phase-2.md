# Phase 2: ERP catalogue and business masters

## Scope decisions

[Version 2 of the development plan](../../ShopWithBNS-Five-Phase-Development-Plan%20%281%29.md#6-phase-2-erp-catalogue-and-business-masters) governs phase order; the [system design](../../ShopWithBNS-System-Design.md) governs domain and permission rules, and the [design handbook](../../ShopWithBNS-Design-Handbook.md) governs UI tokens. The older plan assigned public storefront catalogue pages to Phase 2. They remain out of scope here: Phase 2 supplies admin preview only. There is no new storefront sign-in, checkout, GST, payment, order or courier work. The system map and the newer written hierarchy agree that there is no recursive subcategory level.

## ERP workflows

| Workspace          | What staff can do                                                                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Catalogue          | Manage parent categories, categories and filter attributes; assign one primary category; edit products and variants; upload or reuse images; reorder media; check blockers; publish, unpublish, archive or duplicate products. |
| Inventory          | Read on-hand, reserved and available units; filter low/sold-out stock; adjust with a reason; inspect movements; preview and apply an all-or-nothing `sku,onHand` import.                                                       |
| Customers          | Add and find customer records; add internal notes; block or unblock accounts. No storefront registration yet.                                                                                                                  |
| Wholesale          | Review seeded application records, grant or revoke access, inspect history, and find active variants missing a wholesale price. Global switches are in Settings.                                                               |
| Store content      | Prepare banners, announcement, featured categories/products, menus and information/policy pages; preview published, scheduled and visible items in the ERP.                                                                    |
| Search             | Edit synonym groups; inspect status/failures; request a reindex; test a query.                                                                                                                                                 |
| Settings and audit | Establish one source for contact details, hours, pickup, delivery and COD configuration; review who changed records and when.                                                                                                  |

## Integrity and boundaries

- NestJS and PostgreSQL remain shared. ERP routes require a full administrator session, not a TOTP enrollment session. Admin responses are private and non-cacheable.
- Catalogue mutations and their audit entries commit together. Product and variant edits carry versions independent of inventory adjustments. PostgreSQL enforces scoped slugs, global SKUs, partial uniqueness for primary links, positive integer paise, valid stock balances, and publication prerequisites across related rows. Archived records are retained.
- Slug redirects point to resource IDs, not other redirects. Category moves change the category URL; the canonical `/p/:slug` path is independent of category moves. Public redirect resolution is a later-phase endpoint.
- Stock changes commit with a stock movement, audit entry and search outbox change. CSV previews make no writes; stale or invalid previews cannot apply.
- `priceFor` is the single pure wholesale/retail calculation. The retail preview and search documents are built from allowlists and omit wholesale prices, MOQ, internal notes and exact stock counts.
- Images are verified by content and re-encoded as WebP, with smaller widths where applicable. Development can use local private storage; production storage requires S3-compatible object storage and a CDN base. The pipeline compensates for known write failures; long-term orphan sweeping is not implemented.
- Search indexing uses a PostgreSQL outbox, BullMQ and Meilisearch. Search can be disabled locally without taking down the admin login. Do not expose Meilisearch or its write key to the browser.

## Release gate

`pnpm phase2:verify` covers the repository's combined static checks, migrations on disposable PostgreSQL, API and ERP test suites, and builds. The guarded fixture in [the runbook](../runbooks/local-development.md#phase-2-catalogue-and-search) can seed 5,000 products and 15,000 variants for measurement. Neither this document nor a passing focused test suite constitutes sign-off: confirm the complete ERP journey in a browser, axe/keyboard and responsive checks, live Meilisearch indexing and recovery, performance budgets, and administrator acceptance before tagging the phase.
