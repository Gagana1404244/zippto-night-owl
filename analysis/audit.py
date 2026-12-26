import pandas as pd
import numpy as np

base = "zippto-night-owl/data/raw"
orders = pd.read_csv(f"{base}/orders.csv", low_memory=False)
customers = pd.read_csv(f"{base}/customers.csv")
stores = pd.read_csv(f"{base}/stores.csv")
riders = pd.read_csv(f"{base}/riders.csv")
exp = pd.read_csv(f"{base}/experiment_assignment.csv")

# Inspect non-exact duplicates!
exact_dedup = orders.drop_duplicates()
non_exact = exact_dedup[exact_dedup.duplicated(subset=["order_id"], keep=False)].sort_values("order_id")
print(f"=== NON-EXACT DUPLICATES (same order_id, after exact drop_duplicates) ===")
print(f"Rows: {len(non_exact):,}, unique order_ids: {non_exact['order_id'].nunique():,}")
for col in orders.columns:
    ndiff = non_exact.groupby("order_id")[col].nunique(dropna=False)
    if (ndiff > 1).any():
        print(f"  Column '{col}' differs in {(ndiff > 1).sum():,} order_ids")

print("\nSample differing pairs:")
sample_oids = non_exact["order_id"].unique()[:5]
print(non_exact[non_exact["order_id"].isin(sample_oids)].to_string())

# Also check if any duplicates have differing timestamps in UTC vs IST
city_map = {
    "bengaluru": "Bengaluru", "bangalore": "Bengaluru", "blr": "Bengaluru",
    "mumbai": "Mumbai", "bombay": "Mumbai", "mum": "Mumbai",
    "gurugram": "Gurugram", "gurgaon": "Gurugram", "ggn": "Gurugram",
    "hyderabad": "Hyderabad", "hyd": "Hyderabad",
}

def parse_to_ist(df):
    ts = pd.Series(pd.NaT, index=df.index, dtype="datetime64[ns]")
    utc_mask = df["source_system"] == "legacy_pos"
    ts_utc = pd.to_datetime(df.loc[utc_mask, "created_at"], utc=True)
    ts.loc[utc_mask] = ts_utc.dt.tz_convert("Asia/Kolkata").dt.tz_localize(None)
    ts.loc[~utc_mask] = pd.to_datetime(df.loc[~utc_mask, "created_at"])
    return ts

orders["city_clean"] = orders["city"].str.strip().str.lower().map(city_map)
orders["ts_ist"] = parse_to_ist(orders)
print("\n=== CHECK UNMAPPED CITIES ===")
print(orders["city_clean"].isna().sum())

# Check non-exact duplicate differences AFTER cleaning city and converting timestamps to IST
non_exact_clean = orders.loc[non_exact.index].copy()
print("\nDifferences in non_exact after city_clean + ts_ist:")
for col in ["customer_id", "store_id", "rider_id", "city_clean", "ts_ist", "source_system", "status", "gmv", "discount", "delivery_fee", "promo_code", "promised_minutes", "delivered_minutes", "is_test"]:
    ndiff = non_exact_clean.groupby("order_id")[col].nunique(dropna=False)
    if (ndiff > 1).any():
        print(f"  Column '{col}' differs in {(ndiff > 1).sum():,} order_ids")

# Check max count per order_id
print("\nValue counts of row count per order_id in raw orders:")
print(orders["order_id"].value_counts().value_counts())

# Deduplicate by order_id
dedup = orders.drop_duplicates(subset=["order_id"], keep="first").copy()
print(f"\nRaw rows: {len(orders):,}")
print(f"Unique order_ids: {len(dedup):,}")
print(f"Total duplicate order_id rows removed: {len(orders) - len(dedup):,}")
print(f"  of which DELIVERED: {(orders['status']=='DELIVERED').sum() - (dedup['status']=='DELIVERED').sum():,}")
print(f"  of which REFUNDED:  {(orders['status']=='REFUNDED').sum() - (dedup['status']=='REFUNDED').sum():,}")
print(f"  of which CANCELLED: {(orders['status']=='CANCELLED').sum() - (dedup['status']=='CANCELLED').sum():,}")

# Check test orders
print(f"\nTest rows in raw: {orders['is_test'].sum():,}")
print(f"Test rows in dedup: {dedup['is_test'].sum():,}")
print(f"Test rows dup count: {orders['is_test'].sum() - dedup['is_test'].sum():,}")
print("Test rows status in dedup:", dedup.loc[dedup['is_test'], 'status'].value_counts().to_dict())
print("Test rows customer_id sample:", dedup.loc[dedup['is_test'], 'customer_id'].head(5).tolist())
print("Test rows in customers.csv:", dedup.loc[dedup['is_test'], 'customer_id'].isin(customers['customer_id']).sum())
print("Test rows store_id valid:", dedup.loc[dedup['is_test'], 'store_id'].isin(stores['store_id']).value_counts().to_dict())

# Non-test dedup
clean_all = dedup[~dedup["is_test"]].copy()
print(f"\nClean non-test rows (all statuses): {len(clean_all):,}")
print(clean_all["status"].value_counts())

# Check duplicates among non-test only
nt_raw = orders[~orders["is_test"]]
print(f"Non-test duplicate order_id rows: {len(nt_raw) - len(clean_all):,}")

# Check refund linkage
ref = clean_all[clean_all["status"] == "REFUNDED"].copy()
ref["base_order_id"] = ref["order_id"].str.replace(r"-R$", "", regex=True)
del_df = clean_all[clean_all["status"] == "DELIVERED"].copy()
can_df = clean_all[clean_all["status"] == "CANCELLED"].copy()

del_ids = set(del_df["order_id"])
can_ids = set(can_df["order_id"])
print(f"\n=== REFUND LINKAGE ===")
print(f"Refund rows: {len(ref):,}, unique base_order_ids: {ref['base_order_id'].nunique():,}")
print(f"Matched to DELIVERED: {ref['base_order_id'].isin(del_ids).sum():,}")
print(f"Matched to CANCELLED: {ref['base_order_id'].isin(can_ids).sum():,}")
print(f"Orphan refunds: {(~ref['base_order_id'].isin(del_ids | can_ids)).sum():,}")

# Check refund amount vs original gmv
ref = ref.merge(del_df[["order_id", "gmv", "ts_ist", "city_clean", "store_id", "customer_id", "delivery_fee", "discount"]], left_on="base_order_id", right_on="order_id", suffixes=("_ref", "_orig"))
ref["ratio"] = (-ref["gmv_ref"]) / ref["gmv_orig"]
print("Refund ratio (-ref_gmv / orig_gmv) describe:")
print(ref["ratio"].describe())
print("Full refunds (0.99-1.01):", ref["ratio"].between(0.99, 1.01).sum())
print("Partial refunds (<0.99):", (ref["ratio"] < 0.99).sum())
print("Refund ts_ist == orig ts_ist:", (ref["ts_ist_ref"] == ref["ts_ist_orig"]).sum())
print("Refund ts_ist < orig ts_ist:", (ref["ts_ist_ref"] < ref["ts_ist_orig"]).sum())
print("Refund city != orig city:", (ref["city_clean_ref"] != ref["city_clean_orig"]).sum())
print("Refund store != orig store:", (ref["store_id_ref"] != ref["store_id_orig"]).sum())

# Check delivered timestamp range and weeks
print("\n=== TIME RANGE (DELIVERED, IST) ===")
print(f"min ts_ist: {del_df['ts_ist'].min()}")
print(f"max ts_ist: {del_df['ts_ist'].max()}")
print(f"Total days spanned: {(del_df['ts_ist'].max() - del_df['ts_ist'].min()).days + 1}")
del_df["date_ist"] = del_df["ts_ist"].dt.date
del_df["hour_ist"] = del_df["ts_ist"].dt.hour
del_df["week_num"] = ((del_df["ts_ist"] - pd.Timestamp("2026-08-03")).dt.days // 7) + 1
print("Orders by week:")
print(del_df.groupby("week_num").agg(
    min_dt=("date_ist", "min"),
    max_dt=("date_ist", "max"),
    orders=("order_id", "count"),
    night_orders=("hour_ist", lambda s: (s < 4).sum())
).to_string())

# Check order hour distribution pre-launch vs post-launch
print("\n=== ORDER COUNT BY HOUR (pre-launch vs post-launch) ===")
pre = del_df[del_df["ts_ist"] < "2026-09-28"]
post = del_df[del_df["ts_ist"] >= "2026-09-28"]
print(pd.DataFrame({
    "pre_launch": pre["hour_ist"].value_counts().sort_index(),
    "post_launch": post["hour_ist"].value_counts().sort_index()
}).fillna(0).astype(int).to_string())

# Check store city mismatch in clean delivered
del_stores = del_df.merge(stores.rename(columns={"city": "store_city"}), on="store_id", how="left")
print("\n=== CHECK STORE CITY / NIGHT ENABLED ===")
print("Order city != store city:", (del_stores["city_clean"] != del_stores["store_city"]).sum())
print("Night orders (post-launch) by night_enabled:")
post_s = del_stores[del_stores["ts_ist"] >= "2026-09-28"]
print(post_s.groupby([post_s["hour_ist"] < 4, "night_enabled"])["order_id"].count())

# Check UTC rows breakdown
print("\n=== UTC ROWS BREAKDOWN ===")
utc_raw = orders["source_system"] == "legacy_pos"
print(f"Raw rows UTC (legacy_pos / Z): {utc_raw.sum():,}")
print(f"Raw non-test UTC: {(utc_raw & ~orders['is_test']).sum():,}")
print(f"Dedup all UTC: {(dedup['source_system']=='legacy_pos').sum():,}")
print(f"Dedup non-test UTC: {(clean_all['source_system']=='legacy_pos').sum():,}")
print(f"Dedup non-test delivered UTC: {(del_df['source_system']=='legacy_pos').sum():,}")
# How many delivered orders shift between night and day when converting UTC->IST?!
utc_del = del_df[del_df["source_system"] == "legacy_pos"].copy()
utc_del["raw_hour"] = pd.to_datetime(utc_del["created_at"], utc=True).dt.hour
utc_del["ist_hour"] = utc_del["hour_ist"]
raw_night = utc_del["raw_hour"] < 4
ist_night = utc_del["ist_hour"] < 4
print(f"UTC delivered rows labeled night BEFORE conversion: {raw_night.sum():,}")
print(f"UTC delivered rows labeled night AFTER conversion:  {ist_night.sum():,}")
print(f"Misclassified night->day (false night if untreated): {(raw_night & ~ist_night).sum():,}")
print(f"Misclassified day->night (missed night if untreated): {(~raw_night & ist_night).sum():,}")
print(f"Total shifted between day/night post-launch: {((utc_del['ts_ist'] >= '2026-09-28') & (raw_night != ist_night)).sum():,}")

# Check promo codes, delivery fees, promised minutes vs night/day
print("\n=== PROMO CODES BY NIGHT/DAY (post-launch delivered) ===")
post = post.copy()
post["is_night"] = post["hour_ist"] < 4
print(pd.crosstab(post["promo_code"].fillna("NONE"), post["is_night"]))
print("\n=== DELIVERY FEE BY NIGHT/DAY AND EXP GROUP (post-launch delivered) ===")
post_e = post.merge(exp, on="customer_id", how="left")
print(pd.crosstab([post_e["is_night"], post_e["experiment_group"]], post_e["delivery_fee"]))
print("\n=== PROMISED MINUTES BY NIGHT/DAY (post-launch delivered) ===")
print(pd.crosstab(post["is_night"], post["promised_minutes"]))

# Check customer city vs order city
del_c = del_df.merge(customers.rename(columns={"city": "cust_city"}), on="customer_id", how="left")
print(f"\nOrder city != customer city: {(del_c['city_clean'] != del_c['cust_city']).sum():,}")
# Check rider city vs store city
del_r = del_df.merge(riders.rename(columns={"city": "rider_city"}), on="rider_id", how="left")
print(f"Order city != rider city: {(del_r['city_clean'] != del_r['rider_city']).sum():,}")

# Check night-enabled stores & store-nights since launch
post_night_dates = sorted(post["date_ist"].unique())
print(f"\n=== DATES SINCE LAUNCH ===")
print(f"First date: {post_night_dates[0]}, Last date: {post_night_dates[-1]}, Count of days: {len(post_night_dates)}")
night_stores = stores[stores["night_enabled"]]["store_id"].tolist()
print(f"Night-enabled stores: {len(night_stores)} ({len(night_stores)*len(post_night_dates)} store-nights)")
actual_sn = post[post["hour_ist"] < 4].groupby(["store_id", "date_ist"]).size()
print(f"Store-nights WITH orders: {len(actual_sn)}")
print(f"Zero-order store-nights: {len(night_stores)*len(post_night_dates) - len(actual_sn)}")

# Check any orders before 2026-08-03 or after 2026-11-22
print(f"\n=== RAW TIMESTAMP RANGE (ALL ROWS, IST) ===")
print(f"min: {orders['ts_ist'].min()}, max: {orders['ts_ist'].max()}")
print("Check if raw rows have any out-of-range delivered_minutes or gmv outliers:")
print(del_df[["gmv", "discount", "delivery_fee", "promised_minutes", "delivered_minutes"]].describe().to_string())
