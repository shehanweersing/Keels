# LowMart
www.findme.ninja

PriceWise LK is a supermarket price comparison platform for Sri Lankan consumers. It collects publicly listed shelf prices, pack sizes, and availability from major Sri Lankan supermarket websites and presents side-by-side comparisons in LKR (`Rs.`) so shoppers can check prices before visiting a store.

PriceWise LK is a price-intelligence tool, not a grocery delivery or e-commerce service.

---

## Features

- **Cross-Store Price Comparison:** Compares identical products (matched by barcode or brand, variant, quantity, and unit) across supported supermarkets and highlights the lowest available price.
- **Category & Keyword Search:** Browse 12 standardized grocery categories (`Fruits`, `Vegetables`, `Meat`, `Seafood`, `Dairy & Eggs`, `Bakery`, `Frozen Food`, `Snacks & Confectionery`, `Grocery`, `Beverages`, `Household`, `Personal Care`) with filtering by supermarket, category, multi-store availability, and price sort order.
- **Today's Offers & Price Drops:** Lists confirmed store discounts (where `original_price > price`) and historical price reductions calculated from recorded price observations.
- **Product Details & Price History:** Displays product specifications, per-store prices, external store links, and observed price history.
- **Shopping List:** Client-side (`localStorage`) shopping list that calculates estimated store-by-store basket totals across supermarkets.
- **Collector Audit Log:** Public status page showing each supermarket integration's status and recent collector run counts.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite 5, Tailwind CSS 3, Lucide React, `@supabase/supabase-js`
- **Collector & Matching Service:** .NET 10 (`PriceWise.Collector`), `HtmlAgilityPack`, `Microsoft.Extensions.Http`, `Microsoft.Extensions.Logging.Console`
- **Database & Security:** Supabase (PostgreSQL) with Row Level Security (RLS)
- **CI/CD & Hosting:** GitHub Actions (scheduled price collection and Cloudflare Pages deployment)

---

## Architecture

1. **Collector (`src/collector/PriceWise.Collector`):** A .NET 10 console application runs supermarket-specific adapters against public storefront endpoints, normalizes categories and units, and runs `ProductMatcher` to link identical items across stores.
2. **Database (`database/migrations`):** Normalized listings, store-specific listings, historical `price_observations`, `product_matches`, and `collector_runs` are stored in Supabase PostgreSQL. The collector authenticates with `SUPABASE_SERVICE_ROLE_KEY` for writes.
3. **Frontend (`src/frontend`):** A static React SPA reads public catalog data directly from Supabase using `VITE_SUPABASE_ANON_KEY`, enforced by read-only RLS policies (`FOR SELECT TO anon, authenticated`).

---

## Supported Supermarkets

- **Cargills Food City** (`cargills`) — Public JSON search catalog
- **Arpico Supercentre** (`arpico`) — Public OpenCart search catalog
- **Keells Super** (`keells`) — Public guest-browsing JSON API
- **Glomark** (`glomark`) — Public department JSON endpoint (`/ajax_products_by_department`)
- **SPAR Supermarket** (`spar`) — Public Shopify catalog (`/products.json`)

Supermarket names are used strictly for price comparison. PriceWise LK has no affiliation, partnership, or endorsement from any listed retailer.

---

## Data Collection and Synchronization

Each supermarket adapter implements `ISupermarketCollector` and applies rate-limiting delays and bounded retries. Collected items are validated (`DataValidator`) and categorized (`CategoryNormalizer`) into the 12 standard categories before matching:

1. **Tier 1:** Exact barcode / GTIN match.
2. **Tier 2:** Brand, normalized quantity, unit (`g`, `kg`, `ml`, `l`, `pcs`, `packs`, `m`, `cm`), and title token similarity.

Uncertain matches are kept separate rather than merging different pack sizes or variants. Each run records start/finish timestamps, checked/updated counts, and any errors in `collector_runs`.

---

## Project Structure

```text
.
├── .github/
│   └── workflows/
│       ├── collect-prices.yml      # Scheduled 15-minute collector run
│       └── deploy-frontend.yml     # Build and deploy frontend to Cloudflare Pages
├── database/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql
│   │   ├── 002_row_level_security.sql
│   │   └── 003_cleanup_orphan_products.sql
│   └── seed_initial_metadata.sql
├── docs/                           # Architecture and audit notes
├── src/
│   ├── collector/
│   │   ├── PriceWise.sln
│   │   ├── PriceWise.Collector/    # .NET 10 collector, matching, normalization, Supabase storage
│   │   └── PriceWise.Collector.Tests/
│   └── frontend/
│       ├── public/                 # Self-hosted fonts and optimized WebP assets
│       └── src/
│           ├── components/         # Navbar, Footer, ProductCard, EmptyState, StatusBadge
│           ├── hooks/              # useShoppingList (localStorage)
│           ├── lib/                # Supabase client, queries, formatters
│           └── pages/              # Home, Search, Comparison, Offers, PriceDrops, ShoppingList, Details, Status
├── .env.example
└── README.md
```

---

## Getting Started

### Prerequisites

- Node.js 20+ and npm
- .NET 10 SDK (required for building and running the collector and unit tests)
- A Supabase project with the SQL migrations in `database/migrations/` applied

### Environment Variables

Copy `.env.example` to `.env` in the repository root and fill in your Supabase credentials:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key-here

COLLECTOR_STORAGE_MODE=supabase
COLLECTOR_REQUEST_DELAY_MS=2000
COLLECTOR_HTTP_TIMEOUT_SECONDS=20
COLLECTOR_MAX_RETRIES=3
LOG_LEVEL=Information
```

Never expose `SUPABASE_SERVICE_ROLE_KEY` to `VITE_*` variables or frontend code.

### Frontend Local Development

```bash
cd src/frontend
npm install
npm run dev
```

Production build check:

```bash
cd src/frontend
npm run build
```

### Collector & Unit Tests

Run the collector test suite from the repository root:

```bash
dotnet test src/collector/PriceWise.sln
```

Run the collector manually for all supermarkets or a single adapter:

```bash
dotnet run --project src/collector/PriceWise.Collector -- --supermarket all --terms "milk,tea,rice,dhal,sugar,biscuit"
```

Set `COLLECTOR_STORAGE_MODE=local` in `.env` if you want to test collection without writing to Supabase.

---

## Automated Workflows

- **Price Collection (`.github/workflows/collect-prices.yml`):** Runs on a 15-minute cron schedule (`7,22,37,52 * * * *`) and supports manual `workflow_dispatch` with `supermarket` and `search_terms` inputs. It runs `dotnet test`, executes the collector against Supabase, and uploads snapshot/log artifacts.
- **Frontend Deployment (`.github/workflows/deploy-frontend.yml`):** Runs on pushes and pull requests to `master`/`main` (plus `workflow_dispatch`). It validates that `VITE_SUPABASE_ANON_KEY` is not a secret key, runs `npm ci && npm run build` in `src/frontend`, and deploys `src/frontend/dist` to Cloudflare Pages (`pricewise-lk`).

---

## Current Limitations

- **Retailer Rate Limits:** Public storefronts (notably SPAR's Shopify endpoint) can return HTTP 429 rate-limit responses, which temporarily places that integration into `maintenance` status until a subsequent scheduled run succeeds.
- **Conservative Cross-Store Matching:** Many products exist in only one supermarket's catalog or lack shared barcodes, so only verified identical matches appear in side-by-side comparisons.
- **Client-Side Hash Navigation:** In-app views sync with `window.history` using hash state (`#compare`, `#search`, `#details`), so direct deep-linking to individual product URLs is not implemented.
- **.NET 10 Requirement:** Building or testing `src/collector` locally requires the .NET 10 SDK; earlier SDKs (such as .NET 8) will fail with `NETSDK1045`.

---

## Disclaimer

Prices, discounts, and stock availability are collected periodically from public supermarket websites and may change without notice. Always verify the final price and availability directly with the supermarket before purchasing.
