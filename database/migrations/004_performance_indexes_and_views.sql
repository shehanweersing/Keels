-- PriceWise LK: Performance Indexes & Read-Only Query Functions
-- Migration: 004_performance_indexes_and_views.sql
-- Non-destructive: adds indexes and SECURITY INVOKER read-only functions only.

-- 1. Composite index for fast latest-N price observations per store_product
CREATE INDEX IF NOT EXISTS idx_price_observations_sp_observed_desc
    ON price_observations (store_product_id, observed_at DESC);

-- 2. Partial index for confirmed store discounts (OffersPage)
CREATE INDEX IF NOT EXISTS idx_price_observations_discounts
    ON price_observations (observed_at DESC, store_product_id)
    WHERE original_price IS NOT NULL AND original_price > price;

-- 3. Composite index for store_products freshness + supermarket filtering
CREATE INDEX IF NOT EXISTS idx_store_products_observed_supermarket
    ON store_products (last_observed_at DESC, supermarket_id, product_id);

-- 4. Server-side Verified Price Drops RPC (calculates latest vs previous observation in SQL)
CREATE OR REPLACE FUNCTION get_verified_price_drops(p_limit INT DEFAULT 60)
RETURNS TABLE (
    store_product_id UUID,
    supermarket_id UUID,
    supermarket_name VARCHAR,
    supermarket_slug VARCHAR,
    product_id UUID,
    canonical_name VARCHAR,
    brand VARCHAR,
    barcode VARCHAR,
    quantity NUMERIC,
    unit VARCHAR,
    category VARCHAR,
    source_product_id VARCHAR,
    source_product_name VARCHAR,
    product_url TEXT,
    image_url TEXT,
    availability_status VARCHAR,
    current_price NUMERIC,
    original_price NUMERIC,
    current_observed_at TIMESTAMPTZ,
    previous_price NUMERIC,
    previous_observed_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
    WITH ranked AS (
        SELECT
            po.store_product_id,
            po.price,
            po.original_price,
            po.observed_at,
            ROW_NUMBER() OVER (PARTITION BY po.store_product_id ORDER BY po.observed_at DESC) AS rn
        FROM price_observations po
        WHERE po.price > 0
    ),
    pairs AS (
        SELECT
            cur.store_product_id,
            cur.price AS current_price,
            cur.original_price,
            cur.observed_at AS current_observed_at,
            prev.price AS previous_price,
            prev.observed_at AS previous_observed_at
        FROM ranked cur
        JOIN ranked prev
          ON cur.store_product_id = prev.store_product_id
         AND cur.rn = 1
         AND prev.rn = 2
        WHERE prev.price > cur.price
    )
    SELECT
        sp.id AS store_product_id,
        sm.id AS supermarket_id,
        sm.name AS supermarket_name,
        sm.slug AS supermarket_slug,
        p.id AS product_id,
        p.canonical_name,
        p.brand,
        p.barcode,
        p.quantity,
        p.unit,
        p.category,
        sp.source_product_id,
        sp.source_product_name,
        sp.product_url,
        sp.image_url,
        sp.availability_status,
        pairs.current_price,
        pairs.original_price,
        pairs.current_observed_at,
        pairs.previous_price,
        pairs.previous_observed_at
    FROM pairs
    JOIN store_products sp ON sp.id = pairs.store_product_id
    JOIN products p ON p.id = sp.product_id
    JOIN supermarkets sm ON sm.id = sp.supermarket_id
    ORDER BY ((pairs.previous_price - pairs.current_price) / pairs.previous_price) DESC
    LIMIT GREATEST(1, LEAST(p_limit, 200));
$$;
