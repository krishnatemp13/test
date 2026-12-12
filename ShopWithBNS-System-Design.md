# ShopWithBNS System Design

**Version 1.0 · December 2026 · Covers the Next.js storefront, Vite ERP and NestJS + Express backend**

## Summary

ShopWithBNS is one backend with one database and two front doors. The **storefront** (Next.js) is where customers browse, search, sign in, see their price and order. The **ERP** (React + Vite) is where the shop team manages products, stock, orders, customers and wholesale approvals. The **backend** (NestJS + Express, PostgreSQL) holds every rule, every price and every permission. Razorpay handles online payment. Delivery is done manually by the shop, and the ERP tracks each order through simple status steps. GST and data migration are out of scope for this version.

The one feature that needs careful design is **wholesale pricing**. Any signed-in customer can apply for wholesale access. The admin approves or rejects the request in the ERP. Only approved customers ever receive wholesale prices from the server, so the prices never reach the browser of anyone else.

Everything here is deliberately simple. There are 4 user types, 2 status tracks per order, 1 price rule and 1 permission check.

---

## 1. The whole system at a glance

```text
                         ┌──────────────────────────────────────┐
                         │              PEOPLE                  │
                         │                                      │
   Guest ──┐             │  Customer ──┐       Wholesale ──┐    │       Admin
           │             │             │       Customer    │    │         │
           ▼             └─────────────┼───────────────────┼────┘         ▼
  ┌─────────────────────────────────────────────────────┐        ┌──────────────────┐
  │          STOREFRONT  (Next.js)                      │        │   ERP (Vite)     │
  │          shopwithbns.com                            │        │ admin.shopwithbns│
  │                                                     │        │      .com        │
  │  Home · Categories · Product · Search · Cart ·      │        │ Orders · Products│
  │  Checkout · Account · Orders · Wishlist ·           │        │ Stock · Customers│
  │  Wholesale application                              │        │ Wholesale · Site │
  └──────────────────────────┬──────────────────────────┘        └────────┬─────────┘
                             │  HTTPS (JSON)                              │ HTTPS (JSON)
                             ▼                                            ▼
  ┌─────────────────────────────────────────────────────────────────────────────────┐
  │                 BACKEND API  (NestJS + Express, TypeScript)                     │
  │                 api.shopwithbns.com                                             │
  │                                                                                 │
  │  Auth · Customers · Wholesale · Catalogue · Pricing · Inventory · Search ·      │
  │  Cart · Checkout · Payments · Orders · Delivery · Notifications · Content ·     │
  │  Settings · Audit                                                               │
  └───────┬──────────────┬──────────────┬──────────────┬──────────────┬─────────────┘
          │              │              │              │              │
          ▼              ▼              ▼              ▼              ▼
   ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌──────────────────┐
   │ PostgreSQL │ │   Redis    │ │ Meilisearch│ │ Image      │ │ External         │
   │ (all data) │ │ cache,     │ │ (typo-     │ │ storage +  │ │ Razorpay         │
   │            │ │ sessions,  │ │ tolerant   │ │ CDN        │ │ Google sign-in   │
   │            │ │ job queue  │ │ search)    │ │            │ │ Email sender     │
   └────────────┘ └────────────┘ └────────────┘ └────────────┘ └──────────────────┘
```

**Rule that holds everything together:** the frontends display things and the backend decides things. Prices, totals, stock, permissions and order status changes are only ever calculated or changed by the backend.

---

## 2. Scope of this version

| In scope                                                                        | Out of scope (later)                               |
| ------------------------------------------------------------------------------- | -------------------------------------------------- |
| Storefront: browse, search, product pages, cart, checkout, account              | GST invoices, HSN codes, tax split                 |
| Customer sign-in with Google or email OTP, WhatsApp number on profile           | Courier/aggregator integration (Shiprocket etc.)   |
| Wholesale access: apply, approve, view wholesale price, order at wholesale      | Data migration from WooCommerce                    |
| Razorpay online payment, optional Cash on Delivery switch                       | Automated WhatsApp Business API messages           |
| Manual delivery tracked through order status steps                              | Multiple staff roles with granular permissions     |
| ERP: products, variants, stock, orders, customers, wholesale, content, settings | Loyalty points, reviews moderation, returns portal |
| Email notifications, one-click WhatsApp messages from ERP                       | Mobile apps                                        |
| Store pickup at Nathdwara as a delivery option                                  | Multi-warehouse stock                              |
| Audit log of every admin action                                                 | Visual design (separate handbook)                  |

## 2.1 Fixed catalogue hierarchy

The catalogue follows one fixed structure:

```text
Parent Category
└── Category
    └── Product
        └── Product Variant
```

A product variant is part of a product and is not a separate catalogue level.

Example:

```text
Shringar                         Parent Category
└── Poshak                       Category
    └── Laddu Gopal Velvet Poshak Product
        ├── Size 1               Product Variant
        ├── Size 2               Product Variant
        └── Size 3               Product Variant
```

### Structural rules

1. A **parent category** is the top-level catalogue department.
2. A **category** must belong to exactly one parent category.
3. A category cannot contain another category.
4. A product must be assigned to at least one category before it can be published.
5. Products cannot be linked directly to parent categories.
6. A product may appear in multiple categories through the `ProductCategory` relationship.
7. Each linked category still belongs to exactly one parent category.
8. Product variants contain purchasable options such as size, colour or material. They do not create another catalogue level.
9. The backend enforces these rules. The ERP interface must not be the only protection.
10. Parent categories and categories with historical products or orders are archived rather than hard-deleted.

### Storefront navigation

The browsing flow is:

```text
Home
→ Parent Category
→ Category
→ Product
```

The breadcrumb is:

```text
Home / Parent Category / Category / Product
```

Recommended URL patterns:

```text
/c/[parent-category-slug]
/c/[parent-category-slug]/[category-slug]
/p/[product-slug]
```

Example:

```text
/c/shringar
/c/shringar/poshak
/p/laddu-gopal-velvet-poshak
```

### Search behaviour

Each product search record includes:

- Product name
- Product description and tags
- Parent category name
- Category name
- Product SKU
- Variant SKUs
- Variant option values
- Product attributes
- Stock status
- Retail price

Wholesale prices, wholesale MOQs, cost prices and internal fields are never added to the public search index.

---

## 3. User types

There are four human user types and two system actors. Every request the backend receives belongs to exactly one of them.

```text
   ┌───────────┐  signs in   ┌────────────┐  admin approves  ┌──────────────────────┐
   │   GUEST   │ ──────────▶ │  CUSTOMER  │ ───────────────▶ │  WHOLESALE CUSTOMER  │
   │ (no login)│             │ (retail)   │ ◀─────────────── │ (customer + approved │
   └───────────┘             └────────────┘  admin revokes   │  wholesale access)   │
                                                             └──────────────────────┘

   ┌───────────┐   separate login, separate site, never mixed with customers
   │   ADMIN   │   (ERP user: owner or trusted staff)
   └───────────┘

   System actors:  RAZORPAY (sends payment webhooks)   ·   JOBS (background tasks)
```

### 3.1 Guest

Anyone visiting the store without signing in.

| Can do                                          | Cannot do                                 |
| ----------------------------------------------- | ----------------------------------------- |
| Browse home, categories and products            | See wholesale prices or know their values |
| Search with typo tolerance                      | Place an order                            |
| See retail price and stock status               | Save a wishlist across devices            |
| Add items to a cart (saved on that device)      | Apply for wholesale                       |
| Read policy pages, contact the shop on WhatsApp | View any order                            |
| Start a video-call request                      |                                           |

When a guest goes to checkout they are asked to sign in. Their cart moves into their account automatically.

### 3.2 Customer (retail)

A signed-in person with a profile. This is the default once someone signs in.

| Can do                                                 | Cannot do                           |
| ------------------------------------------------------ | ----------------------------------- |
| Everything a guest can                                 | See wholesale prices                |
| Place orders and pay with Razorpay (or COD if enabled) | See other customers' data           |
| Save addresses, a WhatsApp number and a wishlist       | Change price, stock or order status |
| View order history and live order status               |                                     |
| Cancel an order before it is packed                    |                                     |
| Apply for wholesale access                             |                                     |
| Message the shop on WhatsApp about a specific order    |                                     |

**Profile fields:** name, email (from Google or OTP, verified), WhatsApp number (required at first checkout or wholesale application), saved addresses, communication preference.

### 3.3 Wholesale customer

A customer whose wholesale access has been **approved by the admin**. Same account and sign-in; the difference is one status on their profile.

| Can do                                                               | Cannot do                                                                                  |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Everything a customer can                                            | See wholesale prices of products the admin has not enabled for wholesale                   |
| See the wholesale price next to the retail price on enabled products | Get wholesale price below the minimum quantity                                             |
| Order at wholesale price when quantity meets the minimum (MOQ)       | Keep wholesale access after it is revoked                                                  |
| See a "Wholesale" filter and a wholesale order history               | Share their prices with guests through the site (prices are tied to the signed-in session) |

### 3.4 Admin (ERP user)

The shop owner or trusted staff. Signs in to the ERP only, on a separate subdomain, with email + password + a one-time code (2FA). For version 1 all admins have the same full access. The database stores a `role` field (`OWNER`, `STAFF`) so limited staff access can be added later without redesign.

| Can do                                                                                    |
| ----------------------------------------------------------------------------------------- |
| Create and edit categories, products, variants, prices, wholesale prices and MOQs         |
| Upload product images and videos                                                          |
| Adjust stock with a reason                                                                |
| See and manage all orders: confirm, pack, dispatch, deliver, cancel, refund               |
| See customers, their orders and their WhatsApp numbers; message them in one click         |
| Approve, reject, revoke or directly grant wholesale access                                |
| Manage homepage banners, featured collections, menus and policy pages                     |
| Change settings: business profile, delivery charges, COD on/off, wholesale program on/off |
| View the audit log                                                                        |

### 3.5 System actors

| Actor               | What it does                                                                             | How it is trusted                                        |
| ------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| **Razorpay**        | Sends payment events (captured, failed, refunded) to the webhook endpoint                | Signature verified with the webhook secret on every call |
| **Background jobs** | Sends emails, releases expired stock holds, syncs search index, reconciles unpaid orders | Runs inside the backend, no public access                |

### 3.6 Permission matrix

| Action                            | Guest             | Customer    | Wholesale            | Admin    |
| --------------------------------- | ----------------- | ----------- | -------------------- | -------- |
| Browse and search                 | ✓                 | ✓           | ✓                    | (in ERP) |
| See retail price                  | ✓                 | ✓           | ✓                    | ✓        |
| See wholesale price               | ✗                 | ✗           | ✓ (enabled products) | ✓        |
| Cart                              | ✓ (device)        | ✓ (account) | ✓ (account)          | ✗        |
| Checkout and pay                  | ✗ (sign in first) | ✓           | ✓                    | ✗        |
| Order at wholesale price          | ✗                 | ✗           | ✓ (qty ≥ MOQ)        | ✗        |
| View own orders                   | ✗                 | ✓           | ✓                    | n/a      |
| View all orders                   | ✗                 | ✗           | ✗                    | ✓        |
| Cancel own order (before packing) | ✗                 | ✓           | ✓                    | ✓ (any)  |
| Apply for wholesale               | ✗                 | ✓           | n/a                  | ✗        |
| Approve wholesale                 | ✗                 | ✗           | ✗                    | ✓        |
| Edit products, prices, stock      | ✗                 | ✗           | ✗                    | ✓        |
| Change order status               | ✗                 | ✗           | ✗                    | ✓        |
| Change site settings              | ✗                 | ✗           | ✗                    | ✓        |

---

## 4. Sign-in and profile system

### 4.1 Recommendation: build sign-in into the backend with Google + email OTP

| Option                                          | Pros                                                          | Cons                                                                                                             | Verdict                                          |
| ----------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| **Google sign-in + email OTP, built in NestJS** | Free, data stays in your database, one tap on Android, simple | You maintain the code (about 2 to 3 days of work)                                                                | **Recommended**                                  |
| Auth0                                           | Managed, many login types                                     | Monthly cost grows with users, another vendor, customer data lives outside, harder to link with wholesale status | Use only if the client wants no auth code at all |
| Phone OTP (SMS/WhatsApp)                        | Matches Indian habits                                         | Per-message cost, DLT registration for SMS, more moving parts                                                    | Phase 2 if needed                                |

Google sign-in gives a verified email address immediately. Email OTP covers people without a Google account. The WhatsApp number is collected on the profile and is not used to log in, which keeps the system simple and free to run.

### 4.2 Sign-in flow

```text
 Customer                    Storefront                 Backend                     Google / Email
    │                            │                         │                              │
    │ taps "Continue with Google"│                         │                              │
    │──────────────────────────▶ │  redirect               │                              │
    │                            │───────────────────────────────────────────────────────▶│
    │                            │                         │       returns verified email │
    │                            │                         │◀─────────────────────────────│
    │                            │                         │ find or create Customer      │
    │                            │                         │ create session (Redis)       │
    │                            │   httpOnly cookie       │ merge device cart → account  │
    │                            │◀────────────────────────│                              │
    │                            │                         │                              │
    │  if WhatsApp number missing: show "Complete profile" (name + WhatsApp)              │
    │◀───────────────────────────│                         │                              │
    │ enters +91 number          │────────────────────────▶│ validate, save               │
    │                            │                         │                              │

 Email OTP path: enter email → backend sends 6-digit code (valid 10 min, 5 tries)
                 → customer enters code → same "find or create + session" steps
```

### 4.3 Sign-in rules

| Rule                        | Value                                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Session storage             | Server-side session in Redis, referenced by an httpOnly, Secure, SameSite=Lax cookie                                                |
| Session length              | 30 days for customers (renewed on use), 12 hours for admins                                                                         |
| OTP                         | 6 digits, 10-minute expiry, max 5 attempts, max 3 OTP emails per 15 minutes per email                                               |
| Admin login                 | Separate endpoint and cookie name, email + password (argon2 hashed) + TOTP 2FA                                                      |
| Customer and admin accounts | Separate tables. A customer can never become an admin through the storefront                                                        |
| WhatsApp number             | Stored in E.164 format (+919252061525), validated as a 10-digit Indian mobile, required before first order or wholesale application |
| Sign out                    | Deletes the session from Redis immediately                                                                                          |
| Account deletion            | Customer can request deletion; admin confirms; personal fields are anonymised while order records are kept                          |

---

## 5. Wholesale access system

### 5.1 How it works in one picture

```text
  ┌────────────────────────────────────────────────────────────────────────────┐
  │  THREE SWITCHES DECIDE IF A WHOLESALE PRICE IS SHOWN. ALL THREE MUST BE ON. │
  └────────────────────────────────────────────────────────────────────────────┘

   SWITCH 1                    SWITCH 2                        SWITCH 3
   Program (global)            Customer                        Product variant
   ┌────────────────┐          ┌──────────────────────┐        ┌───────────────────────┐
   │ Settings:      │          │ wholesaleStatus =    │        │ wholesalePrice is set │
   │ wholesale      │   AND    │ APPROVED             │  AND   │ and variant is        │
   │ program = ON   │          │ (set by admin)       │        │ wholesale-enabled     │
   └────────────────┘          └──────────────────────┘        └───────────────────────┘
            │                            │                                │
            └────────────────────────────┼────────────────────────────────┘
                                         ▼
                        Backend includes wholesale price
                        in THIS customer's response only
```

The client controls all three switches from the ERP. Turning off the program hides every wholesale price on the site instantly without touching any customer or product.

### 5.2 Wholesale status lifecycle

```text
                   customer applies
     ┌──────┐   (business name, city,     ┌───────────┐
     │ NONE │ ──── WhatsApp, note) ─────▶ │ REQUESTED │
     └──────┘                             └─────┬─────┘
        ▲                                       │
        │                       ┌───────────────┼────────────────┐
        │                  admin approves                 admin rejects
        │                       │                                │
        │                       ▼                                ▼
        │                 ┌──────────┐                     ┌──────────┐
        │                 │ APPROVED │                     │ REJECTED │
        │                 └────┬─────┘                     └────┬─────┘
        │                      │ admin revokes                  │ can re-apply
        │                      ▼                                │ after 30 days
        │                 ┌──────────┐                          │
        └──────────────── │ REVOKED  │ ◀────────────────────────┘
          (re-apply only  └──────────┘
           if admin allows)

   Admin can also GRANT directly: NONE ──▶ APPROVED (for known regular buyers)
```

Every status change records who changed it, when and why in the audit log, and the customer gets an email.

### 5.3 Wholesale application form (storefront)

| Field                        | Required | Notes                                                                    |
| ---------------------------- | -------- | ------------------------------------------------------------------------ |
| Full name                    | Yes      | Prefilled from profile                                                   |
| Email                        | Yes      | Prefilled, read-only (verified)                                          |
| WhatsApp number              | Yes      | Prefilled if present                                                     |
| Business or shop name        | Yes      | Free text, max 120 chars                                                 |
| City and state               | Yes      |                                                                          |
| Type of buyer                | Yes      | Retail shop / Temple or trust / Event or bulk gifting / Reseller / Other |
| Categories interested in     | Yes      | Multi-select of the 4 top categories                                     |
| Expected monthly order value | No       | Ranges: under ₹10,000 / ₹10,000 to ₹50,000 / above ₹50,000               |
| GST number                   | No       | Optional, stored only for reference                                      |
| Note to the shop             | No       | Max 500 chars                                                            |

After submitting, the customer sees "Your request is under review. We usually reply within 1 working day on WhatsApp." The admin gets an email and a badge count in the ERP.

### 5.4 Admin review screen (ERP)

```text
 ┌─ Wholesale requests ──────────────────────────────────────── 3 pending ─┐
 │ Name          Business          City        Applied     Orders  Action   │
 │ Ramesh Jain   Jain Pooja Bhandar Udaipur    2 days ago  4      [Review]  │
 │ ...                                                                      │
 └──────────────────────────────────────────────────────────────────────────┘
 ┌─ Review: Ramesh Jain ────────────────────────────────────────────────────┐
 │ Email ✓ verified · WhatsApp +91 98xxxxxx21  [Message on WhatsApp]        │
 │ Business: Jain Pooja Bhandar, Udaipur · Retail shop · Shringar, Idols    │
 │ Past retail orders: 4 · Total spent ₹6,840                               │
 │ Note: "I run a pooja store near Jagdish temple…"                         │
 │                                                                          │
 │ [Approve]   [Reject + reason]   Internal note: ______________            │
 └──────────────────────────────────────────────────────────────────────────┘
```

### 5.5 Wholesale pricing rules

| Rule                            | Behaviour                                                                                                                                                                     |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where the price lives           | On each **variant**: `retailPrice`, `wholesalePrice` (optional), `wholesaleMinQty` (MOQ, default 1)                                                                           |
| Product without wholesale price | Wholesale customer sees the retail price only, like everyone else                                                                                                             |
| Quantity below MOQ              | Line is charged at retail price. Cart shows "Add 4 more to get the wholesale price of ₹180 each"                                                                              |
| Quantity at or above MOQ        | Line is charged at wholesale price                                                                                                                                            |
| Mixed cart                      | Allowed. Each line is priced on its own                                                                                                                                       |
| Price shown on product page     | "₹299 retail · ₹180 wholesale (min 6)"                                                                                                                                        |
| Coupons                         | Do not apply to wholesale-priced lines (keeps margins safe)                                                                                                                   |
| Price check moment              | Recalculated by the backend at add-to-cart, at cart view, and again at payment creation. If access was revoked in between, lines fall back to retail and the customer is told |
| Order record                    | Each order line stores `priceType: RETAIL or WHOLESALE` and the exact unit price paid                                                                                         |

### 5.6 How wholesale prices stay private and the site stays fast

Product pages are rendered on the server and cached so they load fast for everyone. A cached page cannot contain a private price. So the price is split into two requests:

```text
  Product page request
        │
        ▼
  ┌────────────────────────────────────┐
  │ Cached public page (same for all)  │  ← retail price, images, stock status
  └────────────────────────────────────┘
        │  after page loads, ONLY if the visitor is signed in
        ▼
  GET /v1/me/prices?variantIds=…   (no cache, needs session cookie)
        │
        ▼
  ┌────────────────────────────────────┐
  │ Backend checks the 3 switches      │
  │  all ON  → { wholesalePrice, moq } │
  │  any OFF → {}  (empty, no hint)    │
  └────────────────────────────────────┘
```

Wholesale prices are never in public API responses, never in the search index, never in page HTML and never in the sitemap. A guest inspecting network traffic sees nothing.

---

## 6. Storefront

### 6.1 Page map

```text
shopwithbns.com
├── /                                      Home
├── /c/[parent-category]                   Parent-category landing page
├── /c/[parent-category]/[category]        Category product listing
├── /p/[product-slug]                      Product page
├── /search?q=                             Search results
├── /cart                                  Cart
├── /checkout                              Address → delivery method → payment
├── /order/[orderNumber]/success           Order placed page
├── /login                                 Google / email OTP
├── /account                               Profile, WhatsApp number and addresses
│   ├── /account/orders                    Order list
│   ├── /account/orders/[number]           Order detail and status
│   ├── /account/wishlist                  Wishlist
│   └── /account/wholesale                 Wholesale application and status
├── /video-call                            Video-shopping request
├── /pages/[slug]                          Information and policy pages
├── /sitemap.xml
└── /robots.txt
```

### Parent-category page

A parent-category page provides:

- Parent-category name, image and description
- All active categories belonging to that parent category
- Featured products selected from its categories
- Optional promotional content
- Breadcrumb: `Home / Parent Category`

### Category page

A category page provides:

- Parent-category and category context
- Product listing
- Category-specific filters
- Sorting
- Pagination
- Breadcrumb: `Home / Parent Category / Category`
- Canonical URL using both category levels

### Product page

A product page provides:

- Product information
- Product variants
- Retail price
- Private wholesale price when permitted
- Stock status
- Media
- Parent-category and category breadcrumbs
- Related products from the same category

If a product belongs to multiple categories, the backend stores a primary category for canonical breadcrumbs and related-product selection. Other category assignments are used for discovery and merchandising.

### 6.2 What each page needs from the backend

| Page                    | Rendering                     | Data                                             | Cache                                |
| ----------------------- | ----------------------------- | ------------------------------------------------ | ------------------------------------ |
| Home                    | Server, refreshed every 5 min | Banners, featured categories, collections        | Yes, purged when admin edits content |
| Category                | Server, refreshed every 5 min | Category, filters, first 24 products             | Yes                                  |
| Product                 | Server, refreshed every 5 min | Product, variants, retail prices, stock status   | Yes, purged when product changes     |
| Personal prices         | Browser, after load           | Wholesale price for signed-in wholesale customer | Never                                |
| Search                  | Browser                       | Results from search endpoint                     | Short (60 s) for identical queries   |
| Cart, checkout, account | Browser                       | Customer's own data                              | Never                                |

### 6.3 Customer journey

```text
 DISCOVER          CHOOSE              DECIDE              PAY               RECEIVE
 ─────────         ─────────           ─────────           ─────────         ─────────
 WhatsApp link,    Category page,      Cart shows final    Razorpay opens    Email + status
 Google, YouTube,  filters (size,      total incl.         (UPI/card/net-    page: Confirmed
 Instagram         deity, material),   delivery charge     banking) or COD   → Packed →
     │             product page,           │                   │             Out for delivery
     ▼             size guide              ▼                   ▼             → Delivered
 Lands on product      │              Sign in (Google,     Order placed          │
 or category           ▼              10 sec) + WhatsApp   page + email          ▼
                   Add to cart        number                                Help button →
                                                                            WhatsApp chat
                                                                            with order no.
 Feels: curious    Feels: careful     Feels: "is this      Feels: anxious    Feels: reassured
                   (right size?)      the real total?"     (did it work?)    by every update
 Design answer:    Design answer:     Design answer:       Design answer:    Design answer:
 fast cached page  size chart on      no surprise fees,    instant success   status email +
                   every Shringar     delivery shown in    page, email in    WhatsApp at each
                   product            cart                 under 1 minute    step
```

### 6.4 Search

| Item                       | Design                                                                                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Engine                     | Meilisearch (one small service, built-in typo tolerance)                                                                                                                                    |
| What is indexed            | Product name, category path, SKU, variant values (size, colour, material), tags, deity, short description, retail price, in-stock flag                                                      |
| What is never indexed      | Wholesale price, cost, internal notes, unpublished products                                                                                                                                 |
| Typos                      | "ladu gopal poshk" finds "Laddu Gopal Poshak"                                                                                                                                               |
| Synonyms (editable in ERP) | laddu/ladoo/laddoo · kanha/kanhaiya/krishna · poshak/vastra/dress · murti/idol/statue/moorti · mukut/crown · singhasan/sinhasan/throne · ashtadhatu/ashtdhatu · jhula/swing · bansuri/flute |
| Smart filters              | "size 3" sets the size filter; "under 499" sets a price filter                                                                                                                              |
| Autocomplete               | After 2 characters, debounced 150 ms, shows 5 products + 3 categories + "Did you mean"                                                                                                      |
| No results                 | Shows "Did you mean …", popular categories, and a "Ask us on WhatsApp" button                                                                                                               |
| Sync                       | When admin saves a product, a background job updates the index within seconds                                                                                                               |
| Target speed               | Under 50 ms on the server                                                                                                                                                                   |

### 6.5 Cart rules

| Rule              | Value                                                                                                     |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| Guest cart        | Stored on the server, referenced by a cart cookie, kept 30 days                                           |
| Signed-in cart    | Linked to the customer; guest cart merges on sign-in (quantities added, capped by stock)                  |
| Quantity          | Whole numbers only, minimum 1, maximum = available stock and at most 50 per line (wholesale: 500)         |
| Price             | Always recalculated by the backend. The browser sends only `variantId` and `quantity`                     |
| Unavailable items | Marked "No longer available" and excluded from total; customer removes them                               |
| Price changes     | If a price changed since it was added, the cart shows "Price updated" on that line                        |
| Double clicks     | Button disabled while waiting, and the backend treats repeated identical requests within 2 seconds as one |

### 6.6 Checkout flow

```text
 ┌──────────┐   ┌────────────┐   ┌──────────────────┐   ┌───────────────┐   ┌──────────────┐
 │  CART    │──▶│ SIGN IN    │──▶│ ADDRESS          │──▶│ DELIVERY      │──▶│ PAYMENT      │
 │ review   │   │ (if guest) │   │ pick saved or    │   │ Home delivery │   │ Razorpay     │
 │          │   │ + WhatsApp │   │ add new, pincode │   │ ₹X or FREE    │   │ or COD (if   │
 │          │   │            │   │ checked          │   │ Store pickup  │   │ enabled)     │
 └──────────┘   └────────────┘   └──────────────────┘   │ (Nathdwara)   │   └──────┬───────┘
                                                        └───────────────┘          │
                                                                                   ▼
                                                                         ┌──────────────────┐
                                                                         │ ORDER PLACED     │
                                                                         │ success page +   │
                                                                         │ email            │
                                                                         └──────────────────┘
```

### 6.7 Delivery charges (manual delivery)

Delivery is done by the shop. The system only needs to calculate the charge and track status.

| Setting (editable in ERP) | Example default                                                                        |
| ------------------------- | -------------------------------------------------------------------------------------- |
| Home delivery flat charge | ₹80                                                                                    |
| Free delivery above       | ₹999 order value                                                                       |
| Store pickup (Nathdwara)  | Free, ready-for-pickup message sent                                                    |
| Serviceable pincodes      | All India by default; admin can block pincodes                                         |
| COD                       | Off by default; when on: max order ₹3,000, extra ₹40 COD fee, not for wholesale orders |
| Wholesale delivery        | Same rules; admin can mark "delivery charge to be confirmed" off by default            |

(The amounts above are placeholders for the client to confirm.)

---

## 7. Orders

### 7.1 Two status tracks

Each order has a **payment status** and a **fulfilment status**. Keeping them separate makes every situation easy to read, for example "Paid + Packed" or "COD pending + Out for delivery".

```text
 PAYMENT STATUS
 ┌─────────┐  Razorpay captured   ┌──────┐  admin refunds   ┌──────────┐
 │ PENDING │ ───────────────────▶ │ PAID │ ───────────────▶ │ REFUNDED │
 └────┬────┘                      └──────┘   (full/partial)  └──────────┘
      │ failed / 30 min expiry
      ▼
 ┌────────┐            COD orders:  COD_PENDING ──(admin marks cash received)──▶ PAID
 │ FAILED │
 └────────┘

 FULFILMENT STATUS
 ┌────────┐ admin  ┌───────────┐ admin ┌────────┐ admin  ┌──────────────────┐ admin ┌───────────┐
 │ PLACED │──────▶ │ CONFIRMED │─────▶ │ PACKED │──────▶ │ OUT FOR DELIVERY │─────▶ │ DELIVERED │
 └───┬────┘        └─────┬─────┘       └───┬────┘        │ (or READY FOR    │       └───────────┘
     │                   │                 │             │  PICKUP)         │
     │ customer or admin │ admin only      │ admin only  └──────────────────┘
     ▼                   ▼                 ▼
 ┌───────────┐  ◀────────┴─────────────────┘
 │ CANCELLED │   (stock returned, refund started if paid)
 └───────────┘
```

| Fulfilment step  | Who moves it                                                  | What admin enters                                                            | Customer gets                     |
| ---------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------- |
| PLACED           | System, when payment captured or COD chosen                   | none                                                                         | Order placed email                |
| CONFIRMED        | Admin                                                         | Optional expected dispatch date                                              | "Order confirmed" email           |
| PACKED           | Admin                                                         | Optional package photo                                                       | none (keeps messages few)         |
| OUT FOR DELIVERY | Admin                                                         | Delivery method: own delivery / courier name + tracking link / hand delivery | Email with tracking link if given |
| READY FOR PICKUP | Admin (pickup orders)                                         | Pickup timing note                                                           | Email with shop address and hours |
| DELIVERED        | Admin                                                         | Optional delivery note                                                       | "Delivered" email + feedback link |
| CANCELLED        | Customer (before PACKED) or admin (any time before DELIVERED) | Reason                                                                       | Cancellation email, refund info   |

Status changes only go forward along the arrows. The backend rejects any other move, for example DELIVERED back to PACKED.

### 7.2 Order placement and payment (with Razorpay)

```text
 Customer          Storefront              Backend                         Razorpay
    │                  │                       │                               │
    │ "Pay ₹1,240"     │                       │                               │
    │─────────────────▶│ POST /checkout        │                               │
    │                  │ (cartId, addressId,   │                               │
    │                  │  deliveryMethod,      │                               │
    │                  │  idempotencyKey)      │                               │
    │                  │──────────────────────▶│ 1 re-price cart, check stock  │
    │                  │                       │ 2 hold stock 30 min           │
    │                  │                       │ 3 create Order (PENDING)      │
    │                  │                       │ 4 create Razorpay order ─────▶│
    │                  │                       │◀──────────── razorpayOrderId ─│
    │                  │◀── orderNumber, rzpId │                               │
    │◀── Razorpay popup│                       │                               │
    │ pays via UPI ────────────────────────────────────────────────────────────▶│
    │                  │◀── paymentId, signature (from popup)                  │
    │                  │ POST /payments/verify │                               │
    │                  │──────────────────────▶│ 5 verify signature            │
    │                  │                       │ 6 mark PAID, PLACED           │
    │                  │                       │ 7 turn stock hold into sale   │
    │                  │◀── success            │ 8 queue emails                │
    │◀── success page  │                       │                               │
    │                  │                       │◀── webhook payment.captured ──│
    │                  │                       │ 9 verify webhook signature;   │
    │                  │                       │   already PAID → ignore       │
    │                  │                       │   (idempotent)                │
```

**Why both step 5 and step 9:** if the customer closes the browser after paying, step 5 never happens, but the webhook still arrives and completes the order. Whichever arrives first wins; the second is ignored safely.

**Safety rules:**

| Risk                             | Protection                                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------------- |
| Double click on Pay              | Idempotency key: same key returns the same order, never a second one                           |
| Same webhook sent twice          | Unique constraint on Razorpay payment ID; duplicate events are logged and skipped              |
| Fake success from browser        | Signature verified with the secret on the server; amount checked against the order             |
| Price tampering                  | Browser never sends prices; server recalculates                                                |
| Two people buying the last piece | Stock hold uses a single conditional database update; only one succeeds                        |
| Paid but no confirmation         | Job every 10 minutes asks Razorpay about orders stuck in PENDING for over 15 minutes           |
| Abandoned payment                | Stock hold released after 30 minutes; order marked FAILED                                      |
| Razorpay keys                    | Key secret and webhook secret only on the backend server, never in either frontend or the repo |

### 7.3 Stock model

```text
  onHand  = physical pieces in the shop
  held    = pieces reserved by checkouts in progress (expire in 30 min)
  available = onHand − held          ← what the storefront shows and sells

  Add to cart        → no change (cart does not reserve)
  Checkout started   → held + qty         (only if available ≥ qty)
  Payment success    → onHand − qty, held − qty
  Payment failed/exp → held − qty
  Order cancelled    → onHand + qty  (if it had been deducted)
  Admin adjustment   → onHand ± qty with reason (received, damaged, counted, other)
```

Every change writes a row to `StockMovement` with who, when, why and the order number, so stock can always be explained. The database enforces `onHand ≥ 0` and `held ≥ 0`.

Stock status shown to customers: **In stock**, **Only N left** (when available is 5 or fewer, configurable), **Sold out** (with "Notify me" by email).

### 7.4 Order numbers

Human-friendly and sequential: `BNS-2026-000123`. Customers quote this on WhatsApp; the ERP search finds orders by it, by phone number or by email.

---

## 8. Customer communication

Convenient communication is mostly about telling people what is happening before they ask.

### 8.1 Channels

| Channel                           | Version 1                                                                                                                                                 | Later                                               |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| **Email** (automatic)             | Sent by background jobs through a transactional email service                                                                                             | Same                                                |
| **WhatsApp** (one-click from ERP) | Admin clicks "Message on WhatsApp" next to any order or customer; it opens WhatsApp with the number and a prefilled message. Free, no API approval needed | WhatsApp Business API for automatic status messages |
| **WhatsApp** (customer to shop)   | "Need help?" button on every order page opens a chat with the shop prefilled with the order number                                                        | Same                                                |
| **Order page**                    | Live status timeline on `/account/orders/[number]`                                                                                                        | Same                                                |

### 8.2 Message map

| Event                                   | Email to customer      | WhatsApp template (one click in ERP)                                  | Admin notified          |
| --------------------------------------- | ---------------------- | --------------------------------------------------------------------- | ----------------------- |
| Order placed (paid)                     | ✓ Order summary        | "Namaste {name}, we received your order {no}. We'll confirm shortly." | ✓ Email + ERP badge     |
| Order placed (COD)                      | ✓                      | Confirmation call/message recommended                                 | ✓                       |
| Payment failed                          | ✓ "Retry payment" link | optional                                                              | ✗                       |
| Confirmed                               | ✓                      | ✓                                                                     | ✗                       |
| Out for delivery                        | ✓ with tracking if any | ✓                                                                     | ✗                       |
| Ready for pickup                        | ✓ with address, hours  | ✓                                                                     | ✗                       |
| Delivered                               | ✓ + feedback link      | ✓ thank-you                                                           | ✗                       |
| Cancelled                               | ✓ + refund info        | ✓                                                                     | ✓ if customer cancelled |
| Refund processed                        | ✓                      | ✓                                                                     | ✗                       |
| Wholesale applied                       | ✓ "Under review"       | ✗                                                                     | ✓                       |
| Wholesale approved / rejected / revoked | ✓                      | ✓ approved message                                                    | ✗                       |
| Back in stock (Notify me)               | ✓                      | ✗                                                                     | ✗                       |
| Video call requested                    | ✓ received             | ✓ admin schedules                                                     | ✓                       |

All WhatsApp templates are editable in ERP Settings.

### 8.3 Notes and history

Each order and customer has:

- **Timeline:** every status change, payment event and message sent, with time and who did it.
- **Internal notes:** admin-only notes ("prefers evening delivery", "regular temple buyer"). Never sent to the storefront.
- **Customer note:** an optional note the customer adds at checkout ("Size 2 for Laddu Gopal, gift wrap please").

### 8.4 Video-call shopping

The customer fills a short form (name, WhatsApp, preferred time, what they want to see). It creates a `VideoCallRequest` in the ERP with statuses NEW → SCHEDULED → DONE / MISSED. The admin clicks to WhatsApp-video the customer. Simple, and it keeps the feature the current site already has.

---

## 9. ERP

### 9.1 ERP map

```text
 admin.shopwithbns.com   (login: email + password + 2FA code)
 ┌──────────────┬───────────────────────────────────────────────────────────────┐
 │ SIDEBAR      │  WORK AREA                                                    │
 │              │                                                               │
 │ Dashboard    │  Today: 7 new orders · 3 to pack · 2 out for delivery ·       │
 │ Orders    ●7 │  2 wholesale requests · 4 low-stock variants                  │
 │ Products     │                                                               │
 │ Categories   │                                                               │
 │ Stock     ●4 │                                                               │
 │ Customers    │                                                               │
 │ Wholesale ●2 │                                                               │
 │ Video calls  │                                                               │
 │ Content      │                                                               │
 │ Search terms │                                                               │
 │ Settings     │                                                               │
 │ Audit log    │                                                               │
 └──────────────┴───────────────────────────────────────────────────────────────┘
```

### 9.2 Every ERP module and its tasks

**Dashboard**

- Counts needing action: new orders, to confirm, to pack, out for delivery, wholesale requests, video-call requests, low stock.
- Today's and this month's sales (paid orders), order count, average order value, retail vs wholesale split.
- Each count is a link to the filtered list.

**Orders**

- List with tabs: New · Confirmed · Packed · Out for delivery · Delivered · Cancelled · All. Filters: date, payment status, retail/wholesale, delivery method, COD.
- Search by order number, customer name, phone, email.
- Order detail: items with variant, qty, unit price, price type; totals; address; customer note; payment info (Razorpay payment ID, method); timeline; internal notes.
- Action buttons show only the next allowed steps (for example a PLACED order shows "Confirm" and "Cancel").
- Bulk actions: confirm or mark packed for many orders at once.
- Print packing slip (A5/A4: items, sizes, customer note, address, order number as a QR code).
- Mark COD cash received.
- Refund: full or partial, through Razorpay, with reason; stock return optional per line.
- "Message on WhatsApp" with the right template for the current status.
- Export orders as CSV for a date range.

**Products**

- List with search, filters (category, published, wholesale-enabled, stock status) and thumbnails.
- Create and edit: name, slug (auto, editable), category and subcategories, description, attributes (deity, material, purpose, occasion), tags, images (drag to reorder, first is main), YouTube video link, SEO title and description, published / draft / archived.
- Variants table: option values (size, colour), SKU, retail price, compare-at price (MRP), wholesale price, wholesale MOQ, stock on hand, low-stock threshold, weight.
- Quick-edit prices and stock inline in the variants table.
- Duplicate product (for similar poshak designs).
- Size guide attachment for Shringar products.
- Preview on storefront before publishing.

**Categories**

- Tree editor (drag to reorder and nest, maximum 3 levels).
- Name, slug, image, description, SEO fields, show in menu yes/no.
- Attribute filters per category (for example, Shringar shows Size; Idols show Deity, Material, Size).

**Stock**

- Low-stock list and sold-out list.
- Adjust stock with reason: received, damaged, counted, returned, other.
- Movement history per variant.
- Bulk stock update by CSV (SKU, onHand).

**Customers**

- List with search by name, email, phone; filters: wholesale status, has orders, joined date.
- Profile: contact details, WhatsApp button, addresses, orders, total spent, wholesale status and history, internal notes.
- Grant or revoke wholesale directly.
- Block customer (cannot place orders; reason required).

**Wholesale**

- Program switch (on/off) and public "Apply for wholesale" link switch.
- Requests queue: approve, reject with reason, add internal note.
- Approved list with last order date and total wholesale spend; revoke.
- Report: products without wholesale price (to fill in).

**Video calls**

- Requests list, status update, WhatsApp button.

**Content**

- Homepage: hero banners (image, mobile image, title, link, start and end date), featured categories, featured collections (pick products or a rule such as "tag = festive").
- Announcement bar text and link.
- Menu builder for the mega-menu.
- Pages: About, Contact, Shipping, Returns, Privacy, Terms (rich text editor).

**Search terms**

- Synonym groups editor.
- Top searches and searches with no results (last 30 days) so the team knows what to stock or rename.

**Settings**

- Business profile (one source of truth): shop name, address, phone, WhatsApp number, email, hours, map link. Used by the header, footer, contact page, emails and pickup messages.
- Delivery: flat charge, free-above amount, store pickup on/off, blocked pincodes.
- Payments: COD on/off, COD limit and fee. Razorpay shows as "Connected" (keys are server environment variables, never editable or visible in the ERP).
- Notifications: email templates and WhatsApp templates.
- Admin users: add or remove admins, reset 2FA (owner only).

**Audit log**

- Who changed what and when: prices, stock, order status, wholesale decisions, settings, content. Filter by user, entity and date. Read-only, never deletable.

### 9.3 Admin's daily workflow

```text
 MORNING                         DURING THE DAY                       EVENING
 ───────                         ──────────────                       ───────
 Open Dashboard                  New order email arrives              Mark delivered orders
   │                               │                                  as DELIVERED
   ▼                               ▼                                    │
 Orders → New tab               Confirm → WhatsApp customer             ▼
   │ Confirm each                  │                                  Check low-stock list,
   │ (WhatsApp if needed)          ▼                                  adjust stock for new
   ▼                            Wholesale request → review →          arrivals
 Print packing slips              approve / reject                       │
   │                               │                                     ▼
   ▼                               ▼                                  Review "no results"
 Pack → mark PACKED              Video call request → schedule          searches weekly
   │
   ▼
 Hand over / dispatch →
 mark OUT FOR DELIVERY
 (enter courier + link)
```

---

## 10. Backend design

### 10.1 Modules

```text
 apps/api/src/
 ├── core/            config + env validation, logging, request IDs, errors, rate limits,
 │                    security headers, CORS, health check
 ├── auth/            customer sign-in (Google, email OTP), admin sign-in + 2FA, sessions,
 │                    guards: @Public, @Customer, @Admin
 ├── customers/       profile, WhatsApp, addresses, wishlist, account deletion
 ├── wholesale/       applications, status changes, "can see wholesale" check
 ├── catalogue/       categories, products, variants, attributes, media, slugs
 ├── pricing/         ONE function: priceFor(variant, qty, customer) → { unitPrice, priceType }
 ├── inventory/       stock levels, holds, movements, low-stock
 ├── search/          index sync, query, synonyms, search analytics
 ├── cart/            guest and customer carts, merge, re-pricing
 ├── checkout/        validate, hold stock, create order, start payment
 ├── payments/        Razorpay order creation, signature verify, webhooks, refunds,
 │                    reconciliation job
 ├── orders/          status machine, timeline, notes, cancellation, packing slip
 ├── delivery/        delivery charge rules, methods, pincode blocks
 ├── notifications/   email sending, templates, WhatsApp link builder
 ├── content/         banners, menus, pages, homepage sections
 ├── video-calls/     requests and statuses
 ├── settings/        business profile and store settings
 └── audit/           audit log writer (called by every admin action)
```

**The single most important function** is `pricing.priceFor()`. The cart, the checkout, the `/me/prices` endpoint and the order creation all call it, so retail and wholesale rules can never disagree between screens.

```text
 priceFor(variant, qty, customer):
   if settings.wholesaleProgram == ON
      and customer?.wholesaleStatus == APPROVED
      and variant.wholesalePrice is set
      and qty >= variant.wholesaleMinQty
   then  return { unitPrice: variant.wholesalePrice, priceType: WHOLESALE }
   else  return { unitPrice: variant.retailPrice,    priceType: RETAIL }
```

### 10.2 Data model

```text
┌────────────────────┐ 1       n ┌────────────────────┐
│   ParentCategory   │──────────▶│      Category      │
│                    │           │                    │
│ id                 │           │ id                 │
│ name               │           │ parentCategoryId   │
│ slug               │           │ name               │
│ status             │           │ slug               │
│ menuOrder          │           │ status             │
└────────────────────┘           └─────────┬──────────┘
                                          │
                                          │ 1
                                          │
                                          │ n
                                ┌─────────▼──────────┐
                                │  ProductCategory   │
                                │                    │
                                │ productId          │
                                │ categoryId         │
                                │ isPrimary          │
                                └─────────┬──────────┘
                                          │ n
                                          │
                                          │ 1
                                ┌─────────▼──────────┐
                                │      Product       │
                                │                    │
                                │ id                 │
                                │ name               │
                                │ slug               │
                                │ description        │
                                │ status             │
                                └─────────┬──────────┘
                                          │ 1
                   ┌──────────────────────┼──────────────────────┐
                   │ n                    │ n                    │ n
          ┌────────▼─────────┐   ┌────────▼─────────┐   ┌────────▼─────────┐
          │ ProductVariant   │   │  ProductMedia    │   │ProductAttribute  │
          │                  │   │                  │   │                  │
          │ SKU              │   │ URL              │   │ key              │
          │ option values    │   │ displayOrder     │   │ value            │
          │ retailPrice      │   └──────────────────┘   └──────────────────┘
          │ wholesalePrice   │
          │ wholesaleMinQty  │
          └────────┬─────────┘
                   │ 1
                   │
                   │ 1
          ┌────────▼─────────┐ 1       n ┌──────────────────┐
          │    Inventory     │──────────▶│  StockMovement   │
          │                  │           │                  │
          │ onHand           │           │ quantity         │
          │ held             │           │ reason           │
          │ lowStockLevel    │           │ orderId          │
          └──────────────────┘           │ changedBy        │
                                         └──────────────────┘


┌────────────────────┐ 1       n ┌────────────────────────┐
│      Customer      │──────────▶│ WholesaleApplication   │
│                    │           │                        │
│ email              │           │ businessName           │
│ WhatsApp number    │           │ buyerType              │
│ wholesaleStatus    │           │ status                 │
└─────────┬──────────┘           │ reviewedBy             │
          │                      └────────────────────────┘
          │ 1
          │
          │ n
┌─────────▼──────────┐
│       Order        │
│                    │
│ orderNumber        │
│ paymentStatus      │
│ fulfilmentStatus   │
│ totals             │
│ deliverySnapshot   │
│ addressSnapshot    │
└─────────┬──────────┘
          │ 1
          ├───────────────────────┬──────────────────────┐
          │ n                     │ n                    │ n
┌─────────▼──────────┐  ┌─────────▼──────────┐ ┌────────▼─────────┐
│     OrderItem      │  │      Payment       │ │    OrderEvent    │
│                    │  │                    │ │                  │
│ product snapshot   │  │ Razorpay order ID  │ │ status           │
│ category snapshot  │  │ Razorpay payment ID│ │ customer-visible │
│ variant snapshot   │  │ status             │ │ note             │
│ quantity           │  └────────────────────┘ │ changedBy        │
│ unitPrice          │                         └──────────────────┘
│ priceType          │
└────────────────────┘
```

### Catalogue relationships

| Relationship               | Rule                                                       |
| -------------------------- | ---------------------------------------------------------- |
| Parent category → category | One parent category has many categories                    |
| Category → parent category | Every category belongs to exactly one parent category      |
| Category → product         | Many-to-many through `ProductCategory`                     |
| Product → primary category | Exactly one assigned category is marked `isPrimary = true` |
| Product → variant          | One product has one or more purchasable variants           |
| Variant → inventory        | Every active variant has exactly one inventory record      |

### Catalogue database constraints

- `ParentCategory.slug` is unique.
- `Category` has a unique composite constraint on `(parentCategoryId, slug)`.
- `Product.slug` is globally unique.
- `ProductCategory` has a unique composite constraint on `(productId, categoryId)`.
- A product can have only one `ProductCategory` row with `isPrimary = true`.
- A category cannot reference itself because categories do not contain categories.
- A product cannot be published unless it has at least one active category and one active variant.
- A category cannot be moved to another parent category without validating its canonical URLs and redirect requirements.
- Archived parent categories and categories remain available to historical order and audit records.
- Category deletion is blocked when products are still assigned.
- Parent-category deletion is blocked while categories remain assigned.

### General data rules

| Rule                                                                | Reason                                                |
| ------------------------------------------------------------------- | ----------------------------------------------------- |
| Money is stored as integer paise                                    | Prevents floating-point rounding errors               |
| Order items store product, category, variant and price snapshots    | Historical orders never change after catalogue edits  |
| Order addresses are snapshots                                       | Editing a saved address cannot change an old order    |
| `onHand ≥ 0`, `held ≥ 0`, `quantity ≥ 1`                            | Invalid inventory values are rejected by the database |
| Wholesale price must not exceed retail price                        | Prevents common data-entry mistakes                   |
| SKU, product slug, order number and Razorpay IDs are unique         | Prevents duplicate identities and payment processing  |
| Foreign keys and common list filters are indexed                    | Prevents slow scans and N+1-style work                |
| Products with order history are archived instead of deleted         | Preserves complete order history                      |
| Admin changes and audit entries are written in the same transaction | Prevents untracked operational changes                |

### 10.3 API surface

All routes start with `/v1`. Each route has its own request and response schema (Zod), so responses contain only what that audience needs.

| Group    | Who                 | Examples                                                                                                                                                                                                                                                       |
| -------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public   | Anyone              | `GET /catalogue/menu` · `GET /categories/:slug/products` · `GET /products/:slug` · `GET /search?q=` · `GET /search/suggest?q=` · `GET /content/home` · `GET /pages/:slug` · `GET /settings/public` · `POST /video-calls` · `POST /stock-notify`                |
| Cart     | Guest or customer   | `GET /cart` · `POST /cart/items` · `PATCH /cart/items/:id` · `DELETE /cart/items/:id`                                                                                                                                                                          |
| Auth     | Anyone              | `GET /auth/google` · `POST /auth/otp/request` · `POST /auth/otp/verify` · `POST /auth/logout` · `GET /auth/me`                                                                                                                                                 |
| Customer | Signed-in customer  | `PATCH /me` · `GET/POST/PATCH/DELETE /me/addresses` · `GET /me/orders` · `GET /me/orders/:number` · `POST /me/orders/:number/cancel` · `GET/POST/DELETE /me/wishlist` · `GET /me/prices?variantIds=` · `POST /me/wholesale/apply` · `GET /me/wholesale`        |
| Checkout | Signed-in customer  | `POST /checkout/quote` (delivery + totals) · `POST /checkout` · `POST /payments/verify` · `POST /payments/:orderNumber/retry`                                                                                                                                  |
| Webhooks | Razorpay only       | `POST /webhooks/razorpay` (raw body, signature checked)                                                                                                                                                                                                        |
| Admin    | Admin session + 2FA | `/admin/dashboard` · `/admin/orders…` · `/admin/products…` · `/admin/categories…` · `/admin/inventory…` · `/admin/customers…` · `/admin/wholesale…` · `/admin/content…` · `/admin/search/synonyms` · `/admin/settings` · `/admin/audit` · `/admin/video-calls` |

**Response shaping examples:**

| Endpoint                | Includes                                                                   | Never includes                                          |
| ----------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------- |
| Public product          | name, slug, images, variants (sku, options, retailPrice, mrp, stockStatus) | wholesalePrice, MOQ, exact onHand, cost, internal notes |
| `/me/prices` (approved) | variantId, wholesalePrice, wholesaleMinQty                                 | anything else                                           |
| `/me/orders/:number`    | items, totals, status timeline (customer-visible events), address          | internal notes, admin names, Razorpay raw payload       |
| Admin product           | everything including stock numbers and wholesale fields                    | nothing secret (keys never stored in DB)                |

**Standard error format:**

```json
{
  "code": "INSUFFICIENT_STOCK",
  "message": "Only 2 pieces are available.",
  "field": "quantity",
  "requestId": "req_8f2a91"
}
```

### 10.4 Security checklist

| Area          | Rule                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Secrets       | Only in server environment variables; `.env` files git-ignored; secret scanning in CI blocks any push containing keys     |
| Separate keys | Different Razorpay test keys for local/staging, live keys only in production                                              |
| Admin site    | Separate subdomain, separate session cookie, 2FA required, login rate-limited (5 tries per 15 min), optional IP allowlist |
| CORS          | API accepts the storefront and ERP domains only                                                                           |
| Rate limits   | OTP request 3 per 15 min · login 5 per 15 min · search 60 per min · checkout 10 per min · per IP and per account          |
| Input         | Every request body, query and param validated by schema; unknown fields rejected                                          |
| Ownership     | Every `/me/*` query filters by the session's customer ID; a customer can never read another's order by guessing a number  |
| Headers       | helmet (HSTS, CSP, no-sniff, frame-deny)                                                                                  |
| Uploads       | Images only, max 5 MB, type checked, re-encoded, stored outside the API server                                            |
| Logs          | No passwords, OTPs, full card data or tokens in logs; request IDs on every line                                           |
| Backups       | Daily database backup, 30-day retention, restore tested monthly                                                           |

### 10.5 Background jobs

| Job                    | Trigger                             | What it does                                                        |
| ---------------------- | ----------------------------------- | ------------------------------------------------------------------- |
| Send email             | Order, wholesale and account events | Renders template, sends, retries 3 times                            |
| Release stock holds    | Every minute                        | Frees holds older than 30 minutes, marks those orders FAILED        |
| Payment reconciliation | Every 10 minutes                    | Checks Razorpay for orders PENDING over 15 minutes and fixes status |
| Search sync            | Product, variant, category saved    | Updates the search index                                            |
| Cache purge            | Product, category, content saved    | Refreshes affected storefront pages                                 |
| Back-in-stock          | Stock goes from 0 to above 0        | Emails customers who asked to be notified                           |
| Cart cleanup           | Daily                               | Deletes guest carts older than 30 days                              |

### 10.6 Infrastructure

```text
   Customers ──▶ CDN ──▶ Next.js storefront ──┐
                                              ├──▶ API (NestJS, 2 instances behind a load balancer)
   Admins ─────▶ CDN ──▶ ERP static files ────┘        │
                                                       ├──▶ PostgreSQL (managed, daily backups)
                                                       ├──▶ Redis (sessions, cache, job queue)
                                                       ├──▶ Meilisearch
                                                       └──▶ Image storage + image CDN

   Environments:  local  →  staging (test Razorpay keys, copy of data)  →  production
   Every push:    type check · lint · tests · secret scan · build · link check
```

### 10.7 Speed targets

| Measure                                    | Target                                                                       |
| ------------------------------------------ | ---------------------------------------------------------------------------- |
| Product and category page, mobile 4G (LCP) | Under 2.5 s                                                                  |
| Layout shift (CLS)                         | Under 0.1                                                                    |
| Public API responses (p95)                 | Under 200 ms                                                                 |
| Search responses                           | Under 50 ms on the server                                                    |
| Storefront JavaScript per page             | Under 150 KB gzipped                                                         |
| List endpoints                             | Paginated, max 100 items, no N+1 queries (each list is 1 to 3 queries total) |

---

## 11. Build task list

Tasks are grouped in implementation order. Each phase must end with a working, testable result.

### Phase A: Foundation

| ID  | Task                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------- |
| A1  | Create the monorepo: `apps/storefront`, `apps/erp`, `apps/api`, `packages/contracts`, `packages/ui`, `packages/config`    |
| A2  | Configure strict TypeScript, linting, formatting and commit checks                                                        |
| A3  | Configure CI for type checking, linting, tests, secret scanning and builds                                                |
| A4  | Build API configuration validation, request IDs, logging, errors, security headers, CORS, rate limiting and health checks |
| A5  | Configure PostgreSQL and the ORM migration workflow                                                                       |
| A6  | Configure Redis and BullMQ                                                                                                |
| A7  | Deploy empty storefront, ERP and API applications to staging                                                              |

### Phase B: Admin access and catalogue foundation

| ID  | Task                                                                                |
| --- | ----------------------------------------------------------------------------------- |
| B1  | Create admin accounts, secure password authentication, 2FA and server-side sessions |
| B2  | Build the audit-log module and connect it to every admin write                      |
| B3  | Build the ERP login and application shell                                           |
| B4  | Build Parent Category management: create, edit, order, publish and archive          |
| B5  | Build Category management with one required `parentCategoryId`                      |
| B6  | Enforce exactly two catalogue grouping levels: Parent Category → Category           |
| B7  | Build Product management with required category assignment and one primary category |
| B8  | Build product variants, retail price, wholesale price, MOQ and SKU management       |
| B9  | Build product media upload, ordering and validation                                 |
| B10 | Build inventory records, movements and stock adjustments                            |
| B11 | Build catalogue settings and publishing validation                                  |

### Phase C: Storefront catalogue

| ID  | Task                                                                             |
| --- | -------------------------------------------------------------------------------- |
| C1  | Build public parent-category, category and product response contracts            |
| C2  | Build the main navigation from active parent categories and categories           |
| C3  | Build parent-category landing pages                                              |
| C4  | Build category product-listing pages                                             |
| C5  | Build product pages with canonical primary-category breadcrumbs                  |
| C6  | Build category-aware filters, sorting and pagination                             |
| C7  | Index parent category, category, product and variant fields in the search engine |
| C8  | Build autocomplete and full search results                                       |
| C9  | Build sitemap entries and canonical URLs for all catalogue levels                |
| C10 | Purge affected caches when catalogue data changes                                |

### Phase D: Customers and wholesale

| ID  | Task                                                                 |
| --- | -------------------------------------------------------------------- |
| D1  | Build Google and email-OTP customer authentication                   |
| D2  | Build customer profile completion with the required WhatsApp number  |
| D3  | Build profile, addresses and wishlist                                |
| D4  | Implement and test the central `priceFor()` pricing function         |
| D5  | Build the private wholesale-price endpoint                           |
| D6  | Display wholesale prices only for approved customers                 |
| D7  | Build the wholesale application form and customer status page        |
| D8  | Build ERP wholesale approval, rejection, revocation and direct grant |
| D9  | Build wholesale notification emails and audit events                 |

### Phase E: Cart, checkout and payments

| ID  | Task                                                                     |
| --- | ------------------------------------------------------------------------ |
| E1  | Build guest and signed-in carts                                          |
| E2  | Merge the guest cart into the customer account after sign-in             |
| E3  | Recalculate prices and quantities on every cart operation                |
| E4  | Build manual-delivery pricing and checkout quotation                     |
| E5  | Create idempotent checkout and atomic stock holds                        |
| E6  | Create pending orders containing catalogue and price snapshots           |
| E7  | Integrate Razorpay order creation and Checkout                           |
| E8  | Verify payment signatures on the server                                  |
| E9  | Build signed Razorpay webhook processing with duplicate-event protection |
| E10 | Build payment reconciliation and expired stock-hold jobs                 |
| E11 | Build the order-success page and transactional emails                    |

### Phase F: Orders and customer interaction

| ID  | Task                                                             |
| --- | ---------------------------------------------------------------- |
| F1  | Build and test payment and fulfilment state machines             |
| F2  | Build the ERP order queue, filters and search                    |
| F3  | Build order details, timeline, internal notes and customer notes |
| F4  | Build packing slips                                              |
| F5  | Build manual-delivery status management                          |
| F6  | Build cancellations and stock restoration                        |
| F7  | Build Razorpay refunds                                           |
| F8  | Build one-click WhatsApp customer messages                       |
| F9  | Build customer order history and status timelines                |
| F10 | Build video-shopping requests                                    |
| F11 | Build back-in-stock notifications                                |

### Phase G: Hardening

| ID  | Task                                                                                   |
| --- | -------------------------------------------------------------------------------------- |
| G1  | Test Parent Category → Category → Product validation at API and database boundaries    |
| G2  | Test that products cannot publish without a category and primary category              |
| G3  | Test canonical breadcrumbs for products assigned to multiple categories                |
| G4  | Test negative quantities, duplicate clicks, duplicate checkouts and duplicate webhooks |
| G5  | Test that wholesale prices never appear to guests or ordinary customers                |
| G6  | Test customer ownership protection on every account and order endpoint                 |
| G7  | Load-test catalogue listings and search with at least 5,000 products                   |
| G8  | Run mobile performance, accessibility, security and broken-link checks                 |
| G9  | Test database restoration and operational rollback                                     |
| G10 | Complete the client ERP walkthrough and acceptance testing                             |

---

## 12. Decisions for the client to confirm

| #   | Question                                       | Suggested default                                                                                                                        |
| --- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Must customers sign in before checkout?        | Yes (Google is one tap; every order gets a WhatsApp number and order history). It costs a little conversion compared with guest checkout |
| 2   | Delivery charge and free-delivery threshold    | ₹80, free above ₹999                                                                                                                     |
| 3   | Offer COD? Limit and fee?                      | Off at launch; if on, max ₹3,000 and ₹40 fee, never for wholesale                                                                        |
| 4   | Should retail customers know wholesale exists? | Yes, a small "Buying in bulk? Apply for wholesale" link on product pages, without showing any price                                      |
| 5   | Default wholesale MOQ                          | Set per variant; default 1 if left blank                                                                                                 |
| 6   | Can wholesale customers use coupons?           | No, not on wholesale-priced lines                                                                                                        |
| 7   | Store pickup at Nathdwara                      | Yes                                                                                                                                      |
| 8   | Cancellation window for customers              | Until the order is marked PACKED                                                                                                         |
| 9   | How many admins at launch                      | 1 owner + up to 2 staff, all full access                                                                                                 |

---

## 13. Next steps

1. Approve the fixed catalogue rule: **Parent Category → Category → Product**.
2. Collect at least 20 representative real products and classify each into a parent category and category.
3. Produce the initial parent-category and category list before database implementation.
4. Decide whether a product can appear in multiple categories. The recommended default is yes, with one required primary category.
5. Convert the updated data model into the ORM schema.
6. Add database constraints for parent-category, category and product relationships.
7. Write shared Zod contracts for parent-category, category and product API responses.
8. Start the catalogue vertical slice:
   - Admin creates a parent category.
   - Admin creates a category inside it.
   - Admin creates a product and assigns the category.
   - Admin creates variants, retail price, optional wholesale price and stock.
   - The storefront displays the complete breadcrumb and product.
   - Search finds the product using its parent category, category, name, SKU and variant values.
9. Test the slice as a guest, customer, approved wholesale customer and admin.
10. Continue with cart, checkout, Razorpay and order operations only after the catalogue slice passes its contract, permission and performance tests.
