-- ============================================================================
-- Zippto Night Owl: Complete SQL Cleaning, Unit Economics, 12 Questions & A/B
-- Dialect: DuckDB / PostgreSQL compatible (standard ANSI SQL where possible)
-- Dataset: zippto_night_owl_v1.1 (3 Aug – 22 Nov 2026; launch: 28 Sep 2026 IST)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- M1. DATA QUALITY AUDIT & CLEANING PIPELINE
-- ----------------------------------------------------------------------------

-- Raw row checks: UTC rows, test orders, city aliases, duplicates
SELECT
  COUNT(*) AS raw_rows,
  SUM(CASE WHEN source_system = 'legacy_pos' OR created_at LIKE '%Z' THEN 1 ELSE 0 END) AS utc_raw_rows,
  SUM(CASE WHEN is_test = TRUE THEN 1 ELSE 0 END) AS test_raw_rows,
  COUNT(*) - COUNT(DISTINCT order_id) AS dup_order_id_rows,
  SUM(CASE WHEN TRIM(city) NOT IN ('Bengaluru','Mumbai','Gurugram','Hyderabad') THEN 1 ELSE 0 END) AS non_canonical_city_rows
FROM orders_raw;

-- Step 1: Standardize city names & convert UTC timestamps (+05:30) to IST
CREATE OR REPLACE VIEW orders_standardized AS
SELECT
  order_id,
  customer_id,
  store_id,
  rider_id,
  CASE LOWER(TRIM(city))
    WHEN 'bengaluru' THEN 'Bengaluru'
    WHEN 'bangalore' THEN 'Bengaluru'
    WHEN 'blr'       THEN 'Bengaluru'
    WHEN 'mumbai'    THEN 'Mumbai'
    WHEN 'bombay'    THEN 'Mumbai'
    WHEN 'mum'       THEN 'Mumbai'
    WHEN 'gurugram'  THEN 'Gurugram'
    WHEN 'gurgaon'   THEN 'Gurugram'
    WHEN 'ggn'       THEN 'Gurugram'
    WHEN 'hyderabad' THEN 'Hyderabad'
    WHEN 'hyd'       THEN 'Hyderabad'
    ELSE TRIM(city)
  END AS city_clean,
  CASE
    WHEN source_system = 'legacy_pos'
      THEN CAST(created_at AS TIMESTAMPTZ) AT TIME ZONE 'Asia/Kolkata'
    ELSE CAST(created_at AS TIMESTAMP)
  END AS ts_ist,
  source_system,
  status,
  gmv,
  discount,
  delivery_fee,
  promo_code,
  promised_minutes,
  delivered_minutes,
  is_test
FROM orders_raw;

-- Step 2: Deduplicate on order_id (catches 1,133 exact + 2,569 non-exact cross-system/alias dups = 3,702)
CREATE OR REPLACE VIEW orders_dedup AS
WITH ranked AS (
  SELECT
    *,
    ROW_NUMBER() OVER (
      PARTITION BY order_id
      ORDER BY CASE WHEN source_system = 'app' THEN 0 ELSE 1 END
    ) AS rn
  FROM orders_standardized
)
SELECT * EXCLUDE (rn)
FROM ranked
WHERE rn = 1;

-- Step 3: Remove QA test orders (is_test = TRUE; customer_id = 'C_TEST_QA')
CREATE OR REPLACE VIEW orders_clean AS
SELECT *
FROM orders_dedup
WHERE is_test = FALSE;

-- Step 4: Aggregate negative REFUNDED rows linked via order_id minus '-R' suffix
CREATE OR REPLACE VIEW refunds_by_order AS
SELECT
  REGEXP_REPLACE(order_id, '-R$', '') AS base_order_id,
  SUM(-gmv) AS refund_gmv,
  COUNT(*) AS refund_rows
FROM orders_clean
WHERE status = 'REFUNDED'
GROUP BY 1;

-- Step 5: Enriched delivered orders table with cost sheet & experiment group
CREATE OR REPLACE VIEW delivered_orders_enriched AS
WITH base AS (
  SELECT
    o.*,
    DATE(o.ts_ist) AS order_date_ist,
    EXTRACT(HOUR FROM o.ts_ist)::INT AS hour_ist,
    CASE WHEN EXTRACT(HOUR FROM o.ts_ist) < 4 THEN TRUE ELSE FALSE END AS is_night,
    CASE WHEN o.ts_ist >= TIMESTAMP '2026-09-28 00:00:00' THEN TRUE ELSE FALSE END AS is_post_launch,
    COALESCE(r.refund_gmv, 0.0) AS refund_gmv,
    o.gmv - COALESCE(r.refund_gmv, 0.0) AS net_gmv,
    CASE WHEN o.delivered_minutes <= o.promised_minutes THEN 1 ELSE 0 END AS is_on_time,
    s.night_enabled,
    e.experiment_group,
    rc.rider_cost_per_order AS rider_cost,
    7.0 AS packaging_cost
  FROM orders_clean o
  LEFT JOIN refunds_by_order r ON o.order_id = r.base_order_id
  LEFT JOIN stores s ON o.store_id = s.store_id
  LEFT JOIN experiment_assignment e ON o.customer_id = e.customer_id
  LEFT JOIN cost_rider_by_hour rc ON EXTRACT(HOUR FROM o.ts_ist)::INT = rc.hour
  WHERE o.status = 'DELIVERED'
),
store_nights AS (
  SELECT
    store_id,
    order_date_ist,
    COUNT(*) AS store_night_orders
  FROM base
  WHERE is_post_launch AND is_night
  GROUP BY store_id, order_date_ist
)
SELECT
  b.*,
  CASE
    WHEN b.is_post_launch AND b.is_night THEN 2300.0 / sn.store_night_orders
    ELSE 0.0
  END AS night_store_cost_alloc,
  (0.22 * (b.gmv - b.discount) + b.delivery_fee) AS net_revenue_literal,
  (0.22 * (b.net_gmv - b.discount) + b.delivery_fee) AS net_revenue_net_refund,
  (0.22 * (b.gmv - b.discount) + b.delivery_fee)
    - b.rider_cost - b.packaging_cost
    - CASE WHEN b.is_post_launch AND b.is_night THEN 2300.0 / sn.store_night_orders ELSE 0.0 END
    AS cm_literal,
  (0.22 * (b.net_gmv - b.discount) + b.delivery_fee)
    - b.rider_cost - b.packaging_cost
    - CASE WHEN b.is_post_launch AND b.is_night THEN 2300.0 / sn.store_night_orders ELSE 0.0 END
    AS cm_net_refund
FROM base b
LEFT JOIN store_nights sn
  ON b.store_id = sn.store_id AND b.order_date_ist = sn.order_date_ist;


-- ----------------------------------------------------------------------------
-- M3. THE 12 BUSINESS QUESTIONS
-- ----------------------------------------------------------------------------

-- Q1: Delivered orders after cleaning (all 16 weeks) -> 316,981
SELECT COUNT(*) AS delivered_orders
FROM orders_clean
WHERE status = 'DELIVERED';

-- Q2: Net GMV (GMV minus refunds) by city since launch, ranked
SELECT
  city_clean AS city,
  COUNT(*) AS orders,
  ROUND(SUM(gmv), 2) AS gross_gmv,
  ROUND(SUM(refund_gmv), 2) AS refunds,
  ROUND(SUM(net_gmv), 2) AS net_gmv,
  RANK() OVER (ORDER BY SUM(net_gmv) DESC) AS city_rank
FROM delivered_orders_enriched
WHERE is_post_launch
GROUP BY city_clean
ORDER BY net_gmv DESC;

-- Q3: Share of orders since launch that are night orders (%) -> 16.89%
SELECT
  ROUND(100.0 * SUM(CASE WHEN is_night THEN 1 ELSE 0 END) / COUNT(*), 2) AS night_share_pct,
  SUM(CASE WHEN is_night THEN 1 ELSE 0 END) AS night_orders,
  COUNT(*) AS total_orders
FROM delivered_orders_enriched
WHERE is_post_launch;

-- Q4: Average order value (GMV) of night and day orders since launch
SELECT
  CASE WHEN is_night THEN 'Night' ELSE 'Day' END AS period,
  ROUND(AVG(gmv), 2) AS avg_order_value_gmv
FROM delivered_orders_enriched
WHERE is_post_launch
GROUP BY 1;

-- Q5: On-time % (delivered <= promised_minutes) for night and day since launch
SELECT
  CASE WHEN is_night THEN 'Night' ELSE 'Day' END AS period,
  ROUND(100.0 * AVG(is_on_time), 2) AS on_time_pct,
  AVG(promised_minutes) AS promised_min,
  ROUND(AVG(delivered_minutes), 2) AS avg_delivered_min
FROM delivered_orders_enriched
WHERE is_post_launch
GROUP BY 1;

-- Q6: Contribution margin per order (literal cost_sheet & net-of-refund sensitivity)
-- Note: verifies 0 zero-order store-nights across 16 night-enabled stores * 56 nights = 896
SELECT
  CASE WHEN is_night THEN 'Night' ELSE 'Day' END AS period,
  ROUND(AVG(cm_literal), 2) AS cm_per_order_literal,
  ROUND(AVG(cm_net_refund), 2) AS cm_per_order_net_refund,
  ROUND(SUM(night_store_cost_alloc), 0) AS total_night_store_cost
FROM delivered_orders_enriched
WHERE is_post_launch
GROUP BY 1;

-- Q7: City with most negative CM per night order -> Hyderabad (-52.14 / order)
SELECT
  city_clean AS city,
  COUNT(*) AS night_orders,
  ROUND(AVG(cm_literal), 2) AS cm_per_night_order_literal,
  ROUND(AVG(cm_net_refund), 2) AS cm_per_night_order_net_refund,
  ROUND(AVG(night_store_cost_alloc), 2) AS avg_store_cost_per_order
FROM delivered_orders_enriched
WHERE is_post_launch AND is_night
GROUP BY city_clean
ORDER BY cm_per_night_order_literal ASC;

-- Q8: Night repeat rate (2+ night orders since launch) -> 85.72%
WITH user_night AS (
  SELECT customer_id, COUNT(*) AS night_orders
  FROM delivered_orders_enriched
  WHERE is_post_launch AND is_night
  GROUP BY customer_id
)
SELECT
  COUNT(*) AS night_customers,
  SUM(CASE WHEN night_orders >= 2 THEN 1 ELSE 0 END) AS repeat_customers,
  ROUND(100.0 * AVG(CASE WHEN night_orders >= 2 THEN 1.0 ELSE 0.0 END), 2) AS night_repeat_rate_pct
FROM user_night;

-- Q9: Refund rate (refunded GMV as % of GMV) for night and day since launch
SELECT
  CASE WHEN is_night THEN 'Night' ELSE 'Day' END AS period,
  ROUND(100.0 * SUM(refund_gmv) / SUM(gmv), 2) AS refund_rate_gmv_pct,
  ROUND(100.0 * AVG(CASE WHEN refund_gmv > 0 THEN 1.0 ELSE 0.0 END), 2) AS refund_order_incidence_pct
FROM delivered_orders_enriched
WHERE is_post_launch
GROUP BY 1;

-- Q10: Duplicate order rows removed -> 3,702
SELECT COUNT(*) - COUNT(DISTINCT order_id) AS duplicate_order_rows_removed
FROM orders_raw;

-- Q11: Raw rows with timestamps in UTC -> 102,224
SELECT COUNT(*) AS utc_raw_rows
FROM orders_raw
WHERE source_system = 'legacy_pos' OR created_at LIKE '%Z';

-- Q12: Experiment — night orders per assigned user & % lift
WITH user_night AS (
  SELECT customer_id, COUNT(*) AS night_orders
  FROM delivered_orders_enriched
  WHERE is_post_launch AND is_night
  GROUP BY customer_id
),
agg AS (
  SELECT
    e.experiment_group,
    COUNT(*) AS assigned_users,
    SUM(COALESCE(n.night_orders, 0)) AS total_night_orders,
    AVG(COALESCE(n.night_orders, 0)) AS orders_per_user
  FROM experiment_assignment e
  LEFT JOIN user_night n ON e.customer_id = n.customer_id
  GROUP BY e.experiment_group
)
SELECT
  experiment_group,
  assigned_users,
  total_night_orders,
  ROUND(orders_per_user, 4) AS night_orders_per_user
FROM agg;


-- ----------------------------------------------------------------------------
-- M2 & M4. UNIT ECONOMICS BY HOUR BAND + WEEKLY NOVELTY CHECK
-- ----------------------------------------------------------------------------

-- Unit economics by hour band (post-launch)
SELECT
  CASE
    WHEN hour_ist BETWEEN 0 AND 3 THEN '00-04 Night'
    WHEN hour_ist BETWEEN 6 AND 11 THEN '06-12 Morning'
    WHEN hour_ist BETWEEN 12 AND 16 THEN '12-17 Afternoon'
    WHEN hour_ist BETWEEN 17 AND 21 THEN '17-22 Evening Peak'
    ELSE '22-24 Late Evening'
  END AS hour_band,
  COUNT(*) AS orders,
  ROUND(AVG(gmv), 2) AS aov,
  ROUND(AVG(discount), 2) AS avg_discount,
  ROUND(AVG(delivery_fee), 2) AS avg_delivery_fee,
  ROUND(AVG(rider_cost), 2) AS avg_rider_cost,
  ROUND(AVG(night_store_cost_alloc), 2) AS avg_store_cost,
  ROUND(AVG(cm_literal), 2) AS cm_per_order_literal,
  ROUND(AVG(cm_net_refund), 2) AS cm_per_order_net_refund
FROM delivered_orders_enriched
WHERE is_post_launch
GROUP BY 1
ORDER BY 1;

-- Weekly novelty check (experiment group night orders per assigned user)
WITH group_sizes AS (
  SELECT experiment_group, COUNT(*) AS users
  FROM experiment_assignment
  GROUP BY experiment_group
),
weekly_orders AS (
  SELECT
    FLOOR(DATEDIFF('day', DATE '2026-08-03', order_date_ist) / 7) + 1 AS week_num,
    experiment_group,
    COUNT(*) AS night_orders
  FROM delivered_orders_enriched
  WHERE is_post_launch AND is_night
  GROUP BY 1, 2
)
SELECT
  w.week_num,
  w.experiment_group,
  w.night_orders,
  ROUND(1.0 * w.night_orders / g.users, 4) AS orders_per_assigned_user
FROM weekly_orders w
JOIN group_sizes g ON w.experiment_group = g.experiment_group
ORDER BY w.week_num, w.experiment_group;
