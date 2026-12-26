import json
import os
import numpy as np
import pandas as pd
from scipy import stats

RAW = "zippto-night-owl/data/raw"
OUT_DIR = "zippto-night-owl/analysis"
WEB_DATA_DIR = "zippto-night-owl/web/src/data"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(WEB_DATA_DIR, exist_ok=True)

# 1. Load raw data
orders_raw = pd.read_csv(f"{RAW}/orders.csv", low_memory=False)
customers = pd.read_csv(f"{RAW}/customers.csv")
stores = pd.read_csv(f"{RAW}/stores.csv")
riders = pd.read_csv(f"{RAW}/riders.csv")
exp = pd.read_csv(f"{RAW}/experiment_assignment.csv")
rider_cost_df = pd.read_csv(f"{RAW}/cost_rider_by_hour.csv")
with open(f"{RAW}/cost_sheet.json") as f:
    cost_sheet = json.load(f)

GM_RATE = float(cost_sheet["gross_margin_on_goods"])
PKG_COST = float(cost_sheet["packaging_cost_per_order"])
NIGHT_STORE_COST = float(cost_sheet["night_store_cost_per_store_per_night_inr"])
rider_cost_map = dict(zip(rider_cost_df["hour"], rider_cost_df["rider_cost_per_order"]))

# Track data quality audit counts
raw_total = len(orders_raw)
raw_utc_rows = int((orders_raw["source_system"] == "legacy_pos").sum())
raw_test_rows = int(orders_raw["is_test"].sum())
raw_refund_rows = int((orders_raw["status"] == "REFUNDED").sum())
raw_cancelled_rows = int((orders_raw["status"] == "CANCELLED").sum())
raw_delivered_rows = int((orders_raw["status"] == "DELIVERED").sum())

canonical_cities = {"Bengaluru", "Mumbai", "Gurugram", "Hyderabad"}
raw_non_canonical_city = int((~orders_raw["city"].isin(canonical_cities)).sum())

city_map = {
    "bengaluru": "Bengaluru", "bangalore": "Bengaluru", "blr": "Bengaluru",
    "mumbai": "Mumbai", "bombay": "Mumbai", "mum": "Mumbai",
    "gurugram": "Gurugram", "gurgaon": "Gurugram", "ggn": "Gurugram",
    "hyderabad": "Hyderabad", "hyd": "Hyderabad",
}

# Raw city variants breakdown
raw_city_variants = (
    orders_raw.assign(
        canonical=orders_raw["city"].str.strip().str.lower().map(city_map),
        is_noncanonical=lambda d: ~d["city"].isin(canonical_cities)
    )
    .groupby(["canonical", "city", "is_noncanonical"])
    .size()
    .reset_index(name="rows")
    .sort_values(["canonical", "rows"], ascending=[True, False])
)

# Standardize city + convert UTC -> IST
def standardize_orders(df):
    d = df.copy()
    d["city_clean"] = d["city"].astype(str).str.strip().str.lower().map(city_map)
    ts_ist = pd.Series(pd.NaT, index=d.index, dtype="datetime64[ns]")
    utc_mask = d["source_system"] == "legacy_pos"
    ts_ist.loc[utc_mask] = (
        pd.to_datetime(d.loc[utc_mask, "created_at"], utc=True)
        .dt.tz_convert("Asia/Kolkata")
        .dt.tz_localize(None)
    )
    ts_ist.loc[~utc_mask] = pd.to_datetime(d.loc[~utc_mask, "created_at"])
    d["ts_ist"] = ts_ist
    d["raw_hour"] = np.where(
        utc_mask,
        pd.to_datetime(d["created_at"], errors="coerce", utc=True).dt.hour,
        pd.to_datetime(d["created_at"], errors="coerce").dt.hour,
    )
    d["hour_ist"] = d["ts_ist"].dt.hour
    d["date_ist"] = d["ts_ist"].dt.date
    return d

orders_std = standardize_orders(orders_raw)

# Deduplication: exact + non-exact duplicate order_ids
exact_dup_count = int(orders_raw.duplicated().sum())
# Prefer app record when source_system differs (same IST timestamp), deterministic tie-break
orders_std["_sys_rank"] = np.where(orders_std["source_system"] == "app", 0, 1)
orders_std = orders_std.sort_values(["order_id", "_sys_rank"]).reset_index(drop=True)
orders_dedup = orders_std.drop_duplicates(subset=["order_id"], keep="first").drop(columns=["_sys_rank"]).copy()
dup_rows_removed = raw_total - len(orders_dedup)
non_exact_dup_count = dup_rows_removed - exact_dup_count

# Duplicate breakdown by status
dup_by_status = {
    st: int((orders_raw["status"] == st).sum() - (orders_dedup["status"] == st).sum())
    for st in ["DELIVERED", "REFUNDED", "CANCELLED"]
}

# Remove test orders
test_dedup_removed = int(orders_dedup["is_test"].sum())
orders_clean = orders_dedup[~orders_dedup["is_test"]].copy()

# Split by status
refunds = orders_clean[orders_clean["status"] == "REFUNDED"].copy()
refunds["base_order_id"] = refunds["order_id"].str.replace(r"-R$", "", regex=True)
refund_agg = (
    refunds.groupby("base_order_id", as_index=False)
    .agg(refund_gmv=("gmv", lambda s: float(-s.sum())), refund_rows=("order_id", "count"))
)

cancelled = orders_clean[orders_clean["status"] == "CANCELLED"].copy()
delivered = orders_clean[orders_clean["status"] == "DELIVERED"].copy()

# Merge refunds, store metadata, experiment assignment
delivered = delivered.merge(refund_agg, left_on="order_id", right_on="base_order_id", how="left")
delivered = delivered.drop(columns=["base_order_id"])
delivered["refund_gmv"] = delivered["refund_gmv"].fillna(0.0)
delivered["has_refund"] = (delivered["refund_gmv"] > 0).astype(int)
delivered["net_gmv"] = delivered["gmv"] - delivered["refund_gmv"]

delivered = delivered.merge(stores[["store_id", "night_enabled"]], on="store_id", how="left")
delivered = delivered.merge(exp[["customer_id", "experiment_group"]], on="customer_id", how="left")

# Derived time & classification columns
LAUNCH_TS = pd.Timestamp("2026-09-28 00:00:00")
START_TS = pd.Timestamp("2026-08-03 00:00:00")
delivered["is_post_launch"] = delivered["ts_ist"] >= LAUNCH_TS
delivered["is_night"] = delivered["hour_ist"] < 4
delivered["period"] = np.where(delivered["is_night"], "Night", "Day")
delivered["week_num"] = ((delivered["ts_ist"] - START_TS).dt.days // 7) + 1
delivered["week_start"] = (START_TS + pd.to_timedelta((delivered["week_num"] - 1) * 7, unit="D")).dt.strftime("%Y-%m-%d")
delivered["on_time"] = (delivered["delivered_minutes"] <= delivered["promised_minutes"]).astype(int)
delivered["is_late"] = (delivered["delivered_minutes"] > delivered["promised_minutes"]).astype(int)

# Hour bands
def hour_band(h):
    if 0 <= h < 4:
        return "00-04 Night"
    elif 6 <= h < 12:
        return "06-12 Morning"
    elif 12 <= h < 17:
        return "12-17 Afternoon"
    elif 17 <= h < 22:
        return "17-22 Evening Peak"
    else:
        return "22-24 Late Evening"

BAND_ORDER = ["00-04 Night", "06-12 Morning", "12-17 Afternoon", "17-22 Evening Peak", "22-24 Late Evening"]
delivered["hour_band"] = delivered["hour_ist"].map(hour_band)

# Unit economics columns
delivered["rider_cost"] = delivered["hour_ist"].map(rider_cost_map).astype(float)
delivered["packaging_cost"] = PKG_COST
delivered["net_revenue_gross"] = GM_RATE * (delivered["gmv"] - delivered["discount"]) + delivered["delivery_fee"]
delivered["net_revenue_net_refund"] = GM_RATE * (delivered["net_gmv"] - delivered["discount"]) + delivered["delivery_fee"]

# Night store cost allocation: Rs 2,300 per night-enabled store per night since launch
post_dates = sorted(delivered.loc[delivered["is_post_launch"], "date_ist"].unique())
night_enabled_stores = stores.loc[stores["night_enabled"], "store_id"].tolist()
total_store_nights = len(night_enabled_stores) * len(post_dates)
total_night_store_cost = total_store_nights * NIGHT_STORE_COST

sn_counts = (
    delivered[delivered["is_post_launch"] & delivered["is_night"]]
    .groupby(["store_id", "date_ist"])
    .size()
    .rename("store_night_orders")
    .reset_index()
)
zero_order_store_nights = total_store_nights - len(sn_counts)
delivered = delivered.merge(sn_counts, on=["store_id", "date_ist"], how="left")
delivered["night_store_cost_alloc"] = np.where(
    delivered["is_post_launch"] & delivered["is_night"],
    NIGHT_STORE_COST / delivered["store_night_orders"],
    0.0,
)

# Contribution margin (two variants: literal cost_sheet.json AND net of refunds)
delivered["cm_literal"] = delivered["net_revenue_gross"] - delivered["rider_cost"] - delivered["packaging_cost"] - delivered["night_store_cost_alloc"]
delivered["cm_net_refund"] = delivered["net_revenue_net_refund"] - delivered["rider_cost"] - delivered["packaging_cost"] - delivered["night_store_cost_alloc"]

# Save clean CSV snapshot summary (don't commit giant raw CSVs into web)
delivered_post = delivered[delivered["is_post_launch"]].copy()
night_post = delivered_post[delivered_post["is_night"]]
day_post = delivered_post[~delivered_post["is_night"]]

# Check UTC shift impact on delivered post-launch orders
utc_post = delivered_post[delivered_post["source_system"] == "legacy_pos"]
raw_is_night_utc = utc_post["raw_hour"] < 4
true_is_night_utc = utc_post["hour_ist"] < 4
utc_shift_false_night = int((raw_is_night_utc & ~true_is_night_utc).sum())
utc_shift_missed_night = int((~raw_is_night_utc & true_is_night_utc).sum())

# ==============================================================================
# PRINT THE 12 BUSINESS QUESTIONS
# ==============================================================================
print("=" * 70)
print("THE 12 BUSINESS QUESTIONS")
print("=" * 70)

q1 = len(delivered)
print(f"Q1  Delivered orders (all 16 weeks, cleaned): {q1:,}")

q2_df = (
    delivered_post.groupby("city_clean")
    .agg(
        orders=("order_id", "count"),
        gmv=("gmv", "sum"),
        refund_gmv=("refund_gmv", "sum"),
        net_gmv=("net_gmv", "sum"),
    )
    .sort_values("net_gmv", ascending=False)
    .reset_index()
)
q2_df["rank"] = np.arange(1, len(q2_df) + 1)
print("\nQ2  Net GMV by city since launch (ranked):")
print(q2_df.to_string(index=False))

q3 = len(night_post) / len(delivered_post) * 100
print(f"\nQ3  Night share of orders since launch: {q3:.2f}% ({len(night_post):,} / {len(delivered_post):,})")

q4_night = night_post["gmv"].mean()
q4_day = day_post["gmv"].mean()
print(f"Q4  AOV (GMV) since launch: Night = ₹{q4_night:.2f}, Day = ₹{q4_day:.2f}")

q5_night = night_post["on_time"].mean() * 100
q5_day = day_post["on_time"].mean() * 100
print(f"Q5  On-time % since launch: Night = {q5_night:.2f}% (promised 15m), Day = {q5_day:.2f}% (promised 10m)")

q6_night_lit = night_post["cm_literal"].mean()
q6_day_lit = day_post["cm_literal"].mean()
q6_night_net = night_post["cm_net_refund"].mean()
q6_day_net = day_post["cm_net_refund"].mean()
print(f"Q6  CM/order (cost_sheet literal, pre-refund): Night = ₹{q6_night_lit:.2f}, Day = ₹{q6_day_lit:.2f}")
print(f"    CM/order (net of 22% refund impact):       Night = ₹{q6_night_net:.2f}, Day = ₹{q6_day_net:.2f}")
print(f"    Total store-nights: {total_store_nights} (zero-order: {zero_order_store_nights}), total night store cost: ₹{total_night_store_cost:,.0f}")
print(f"    Check night store cost/order = {total_night_store_cost / len(night_post):.2f} vs avg alloc = {night_post['night_store_cost_alloc'].mean():.2f}")

# Check Q6 if night store cost spread across ALL store-nights equally (already checked zero=0) AND if refund treated as 100% loss
q6_night_full_refund = (night_post["cm_literal"] - night_post["refund_gmv"]).mean()
q6_day_full_refund = (day_post["cm_literal"] - day_post["refund_gmv"]).mean()
print(f"    CM/order (if full refund deducted from CM): Night = ₹{q6_night_full_refund:.2f}, Day = ₹{q6_day_full_refund:.2f}")

q7_df = (
    night_post.groupby("city_clean")
    .agg(
        night_orders=("order_id", "count"),
        aov=("gmv", "mean"),
        discount_avg=("discount", "mean"),
        delivery_fee_avg=("delivery_fee", "mean"),
        net_rev_avg=("net_revenue_gross", "mean"),
        rider_cost_avg=("rider_cost", "mean"),
        pkg_cost_avg=("packaging_cost", "mean"),
        store_cost_avg=("night_store_cost_alloc", "mean"),
        cm_literal_avg=("cm_literal", "mean"),
        cm_net_refund_avg=("cm_net_refund", "mean"),
        total_cm_literal=("cm_literal", "sum"),
        total_cm_net_refund=("cm_net_refund", "sum"),
    )
    .sort_values("cm_literal_avg")
    .reset_index()
)
print("\nQ7  Night CM/order by city (worst first):")
print(q7_df.to_string(index=False))

night_cust_counts = night_post.groupby("customer_id").size()
q8 = (night_cust_counts >= 2).mean() * 100
print(f"\nQ8  Night repeat rate (2+ night orders since launch): {q8:.2f}% ({(night_cust_counts >= 2).sum():,} / {len(night_cust_counts):,})")

q9_night = night_post["refund_gmv"].sum() / night_post["gmv"].sum() * 100
q9_day = day_post["refund_gmv"].sum() / day_post["gmv"].sum() * 100
q9_night_ord = night_post["has_refund"].mean() * 100
q9_day_ord = day_post["has_refund"].mean() * 100
print(f"Q9  Refund rate (refunded GMV / GMV): Night = {q9_night:.2f}%, Day = {q9_day:.2f}%")
print(f"    (Order-level refund incidence: Night = {q9_night_ord:.2f}%, Day = {q9_day_ord:.2f}%)")

print(f"Q10 Duplicate order rows removed: {dup_rows_removed:,} (exact: {exact_dup_count:,}, non-exact: {non_exact_dup_count:,}; by status: {dup_by_status})")
print(f"Q11 Raw rows with timestamps in UTC: {raw_utc_rows:,} (after dedup: {int((orders_dedup['source_system']=='legacy_pos').sum()):,}; clean delivered: {int((delivered['source_system']=='legacy_pos').sum()):,})")

# ==============================================================================
# Q12 & M4: EXPERIMENT ANALYSIS (ITT on all 42,000 assigned users)
# ==============================================================================
user_base = exp[["customer_id", "experiment_group"]].merge(
    customers[["customer_id", "city", "signup_date"]], on="customer_id", how="left"
)
# Pre-launch user features (balance check)
pre_user = (
    delivered[~delivered["is_post_launch"]]
    .groupby("customer_id")
    .agg(pre_orders=("order_id", "count"), pre_gmv=("gmv", "sum"))
    .reset_index()
)
# Post-launch night user features
post_night_user = (
    night_post.groupby("customer_id")
    .agg(
        night_orders=("order_id", "count"),
        night_gmv=("gmv", "sum"),
        night_net_gmv=("net_gmv", "sum"),
        night_cm_lit=("cm_literal", "sum"),
        night_cm_net=("cm_net_refund", "sum"),
        night_discount=("discount", "sum"),
        night_df=("delivery_fee", "sum"),
        night_on_time=("on_time", "sum"),
        night_refunds=("refund_gmv", "sum"),
    )
    .reset_index()
)
# Post-launch day user features (spillover!)
post_day_user = (
    day_post.groupby("customer_id")
    .agg(
        day_orders=("order_id", "count"),
        day_gmv=("gmv", "sum"),
        day_cm_lit=("cm_literal", "sum"),
        day_cm_net=("cm_net_refund", "sum"),
    )
    .reset_index()
)
users = user_base.merge(pre_user, on="customer_id", how="left")
users = users.merge(post_night_user, on="customer_id", how="left")
users = users.merge(post_day_user, on="customer_id", how="left")
fill_cols = [c for c in users.columns if c not in ["customer_id", "experiment_group", "city", "signup_date"]]
users[fill_cols] = users[fill_cols].fillna(0.0)
users["night_converted"] = (users["night_orders"] > 0).astype(int)
users["total_post_orders"] = users["night_orders"] + users["day_orders"]
users["total_post_cm_lit"] = users["night_cm_lit"] + users["day_cm_lit"]
users["total_post_cm_net"] = users["night_cm_net"] + users["day_cm_net"]
users["total_post_gmv"] = users["night_gmv"] + users["day_gmv"]

fd = users[users["experiment_group"] == "free_delivery"]
ctrl = users[users["experiment_group"] == "control"]

def welch_diff(a, b, is_prop=False):
    ma, mb = float(a.mean()), float(b.mean())
    va, vb = float(a.var(ddof=1)), float(b.var(ddof=1))
    na, nb = len(a), len(b)
    diff = ma - mb
    se = np.sqrt(va / na + vb / nb)
    if is_prop:
        t_stat, p_val = stats.ttest_ind(a, b, equal_var=False)
    else:
        t_stat, p_val = stats.ttest_ind(a, b, equal_var=False)
    ci_lo, ci_hi = diff - 1.96 * se, diff + 1.96 * se
    lift_pct = (diff / mb * 100) if mb != 0 else None
    # Delta-method approximation for % lift CI (bootstrap is better, let's check both)
    return {
        "treatment": ma,
        "control": mb,
        "diff": diff,
        "se": float(se),
        "ci_lo": float(ci_lo),
        "ci_hi": float(ci_hi),
        "t_stat": float(t_stat),
        "p_val": float(p_val),
        "lift_pct": float(lift_pct) if lift_pct is not None else None,
        "lift_ci_lo": float(ci_lo / abs(mb) * 100) if mb != 0 else None,
        "lift_ci_hi": float(ci_hi / abs(mb) * 100) if mb != 0 else None,
    }

q12_res = welch_diff(fd["night_orders"], ctrl["night_orders"])
print("\n" + "=" * 70)
print("Q12 & EXPERIMENT READOUT")
print("=" * 70)
print(f"Users: free_delivery={len(fd):,}, control={len(ctrl):,}, total={len(users):,}")
srm_chi2, srm_p = stats.chisquare([len(fd), len(ctrl)])
print(f"SRM Chi-square: chi2={srm_chi2:.4f}, p={srm_p:.4f}")

# City balance check
city_ct = pd.crosstab(users["city"], users["experiment_group"])
city_chi2, city_p, _, _ = stats.chi2_contingency(city_ct)
print(f"City balance chi2={city_chi2:.4f}, p={city_p:.4f}")

# Signup date balance (compute before splitting fd/ctrl!)
users["signup_dt"] = pd.to_datetime(users["signup_date"])
users["tenure_days"] = (pd.Timestamp("2026-09-28") - users["signup_dt"]).dt.days
fd = users[users["experiment_group"] == "free_delivery"]
ctrl = users[users["experiment_group"] == "control"]
tenure_bal = welch_diff(fd["tenure_days"], ctrl["tenure_days"])
pre_ord_bal = welch_diff(fd["pre_orders"], ctrl["pre_orders"])
pre_gmv_bal = welch_diff(fd["pre_gmv"], ctrl["pre_gmv"])
print(f"Pre-launch orders balance: FD={pre_ord_bal['treatment']:.4f}, Ctrl={pre_ord_bal['control']:.4f}, p={pre_ord_bal['p_val']:.4f}")
print(f"Pre-launch GMV balance:    FD={pre_gmv_bal['treatment']:.2f}, Ctrl={pre_gmv_bal['control']:.2f}, p={pre_gmv_bal['p_val']:.4f}")
print(f"Tenure days balance:       FD={tenure_bal['treatment']:.2f}, Ctrl={tenure_bal['control']:.2f}, p={tenure_bal['p_val']:.4f}")

print(f"\nQ12 Night orders/assigned user: FD={q12_res['treatment']:.4f}, Ctrl={q12_res['control']:.4f}, Diff={q12_res['diff']:.4f} (95% CI [{q12_res['ci_lo']:.4f}, {q12_res['ci_hi']:.4f}]), Lift={q12_res['lift_pct']:.2f}%, p={q12_res['p_val']:.3e}")

conv_res = welch_diff(fd["night_converted"], ctrl["night_converted"], is_prop=True)
print(f"Night conversion %: FD={conv_res['treatment']*100:.2f}%, Ctrl={conv_res['control']*100:.2f}%, Diff={conv_res['diff']*100:+.2f} pp, Lift={conv_res['lift_pct']:+.2f}%, p={conv_res['p_val']:.3e}")

# Frequency among night buyers
fd_buyers = fd[fd["night_orders"] > 0]
ctrl_buyers = ctrl[ctrl["night_orders"] > 0]
freq_res = welch_diff(fd_buyers["night_orders"], ctrl_buyers["night_orders"])
print(f"Night orders/night buyer: FD={freq_res['treatment']:.4f}, Ctrl={freq_res['control']:.4f}, Lift={freq_res['lift_pct']:+.2f}%, p={freq_res['p_val']:.3e}")

# Night AOV (order level)
fd_n_ord = night_post[night_post["experiment_group"] == "free_delivery"]
ctrl_n_ord = night_post[night_post["experiment_group"] == "control"]
aov_res = welch_diff(fd_n_ord["gmv"], ctrl_n_ord["gmv"])
print(f"Night AOV (order-level): FD=₹{aov_res['treatment']:.2f}, Ctrl=₹{aov_res['control']:.2f}, Diff=₹{aov_res['diff']:+.2f} ({aov_res['lift_pct']:+.2f}%), p={aov_res['p_val']:.3e}")

# Night CM per order
cm_ord_lit_res = welch_diff(fd_n_ord["cm_literal"], ctrl_n_ord["cm_literal"])
cm_ord_net_res = welch_diff(fd_n_ord["cm_net_refund"], ctrl_n_ord["cm_net_refund"])
print(f"Night CM/order (literal):    FD=₹{cm_ord_lit_res['treatment']:.2f}, Ctrl=₹{cm_ord_lit_res['control']:.2f}, Diff=₹{cm_ord_lit_res['diff']:+.2f}, p={cm_ord_lit_res['p_val']:.3e}")
print(f"Night CM/order (net refund): FD=₹{cm_ord_net_res['treatment']:.2f}, Ctrl=₹{cm_ord_net_res['control']:.2f}, Diff=₹{cm_ord_net_res['diff']:+.2f}, p={cm_ord_net_res['p_val']:.3e}")

# Night CM per assigned user
cm_usr_lit_res = welch_diff(fd["night_cm_lit"], ctrl["night_cm_lit"])
cm_usr_net_res = welch_diff(fd["night_cm_net"], ctrl["night_cm_net"])
print(f"Night CM/assigned user (literal):    FD=₹{cm_usr_lit_res['treatment']:.2f}, Ctrl=₹{cm_usr_lit_res['control']:.2f}, Diff=₹{cm_usr_lit_res['diff']:+.2f}, p={cm_usr_lit_res['p_val']:.3e}")
print(f"Night CM/assigned user (net refund): FD=₹{cm_usr_net_res['treatment']:.2f}, Ctrl=₹{cm_usr_net_res['control']:.2f}, Diff=₹{cm_usr_net_res['diff']:+.2f}, p={cm_usr_net_res['p_val']:.3e}")

# Day spillover (randomized!)
day_ord_res = welch_diff(fd["day_orders"], ctrl["day_orders"])
day_cm_res = welch_diff(fd["day_cm_net"], ctrl["day_cm_net"])
tot_cm_res = welch_diff(fd["total_post_cm_net"], ctrl["total_post_cm_net"])
print(f"Day orders/assigned user (causal!):  FD={day_ord_res['treatment']:.4f}, Ctrl={day_ord_res['control']:.4f}, Lift={day_ord_res['lift_pct']:+.2f}%, p={day_ord_res['p_val']:.4f}")
print(f"Day CM/assigned user (net refund):   FD=₹{day_cm_res['treatment']:.2f}, Ctrl=₹{day_cm_res['control']:.2f}, Diff=₹{day_cm_res['diff']:+.2f}, p={day_cm_res['p_val']:.4f}")
print(f"Total CM/assigned user (net refund): FD=₹{tot_cm_res['treatment']:.2f}, Ctrl=₹{tot_cm_res['control']:.2f}, Diff=₹{tot_cm_res['diff']:+.2f}, p={tot_cm_res['p_val']:.4f}")

# Night repeat rate by group
fd_rep = welch_diff((fd_buyers["night_orders"] >= 2).astype(int), (ctrl_buyers["night_orders"] >= 2).astype(int), is_prop=True)
print(f"Night repeat rate (among buyers): FD={fd_rep['treatment']*100:.2f}%, Ctrl={fd_rep['control']*100:.2f}%, Diff={fd_rep['diff']*100:+.2f} pp, p={fd_rep['p_val']:.3e}")

# Week-by-week novelty check
weekly_exp = []
for w in range(9, 17):
    nw = night_post[night_post["week_num"] == w]
    fd_w = nw[nw["experiment_group"] == "free_delivery"].groupby("customer_id").size().reindex(fd["customer_id"], fill_value=0)
    ct_w = nw[nw["experiment_group"] == "control"].groupby("customer_id").size().reindex(ctrl["customer_id"], fill_value=0)
    wr = welch_diff(fd_w, ct_w)
    w_start = (START_TS + pd.to_timedelta((w - 1) * 7, unit="D")).strftime("%Y-%m-%d")
    weekly_exp.append({
        "week": w,
        "week_label": f"W{w}",
        "week_start": w_start,
        "fd_orders": int(fd_w.sum()),
        "ctrl_orders": int(ct_w.sum()),
        "fd_rate": round(wr["treatment"], 5),
        "ctrl_rate": round(wr["control"], 5),
        "diff": round(wr["diff"], 5),
        "ci_lo": round(wr["ci_lo"], 5),
        "ci_hi": round(wr["ci_hi"], 5),
        "lift_pct": round(wr["lift_pct"], 2),
        "lift_ci_lo": round(wr["lift_ci_lo"], 2),
        "lift_ci_hi": round(wr["lift_ci_hi"], 2),
        "p_val": wr["p_val"],
        "fd_cm_lit_avg": round(float(nw.loc[nw["experiment_group"]=="free_delivery", "cm_literal"].mean()), 2),
        "ctrl_cm_lit_avg": round(float(nw.loc[nw["experiment_group"]=="control", "cm_literal"].mean()), 2),
        "fd_aov": round(float(nw.loc[nw["experiment_group"]=="free_delivery", "gmv"].mean()), 2),
        "ctrl_aov": round(float(nw.loc[nw["experiment_group"]=="control", "gmv"].mean()), 2),
    })

print("\nWeekly Experiment Trend (Novelty Check):")
for r in weekly_exp:
    print(f"  {r['week_label']} ({r['week_start']}): FD={r['fd_rate']:.4f}, Ctrl={r['ctrl_rate']:.4f}, Lift={r['lift_pct']:+.2f}% [{r['lift_ci_lo']:+.2f}%, {r['lift_ci_hi']:+.2f}%], p={r['p_val']:.2e}")

# Test novelty trend slope across weeks 9-16
wk_nums = np.array([r["week"] - 9 for r in weekly_exp])
wk_lifts = np.array([r["lift_pct"] for r in weekly_exp])
slope, intercept, r_val, p_slope, se_slope = stats.linregress(wk_nums, wk_lifts)
print(f"Lift trend slope: {slope:+.2f} pp/week (r={r_val:.3f}, p={p_slope:.4f})")

# Check night-user vs day-only user daytime ordering (Bonus 1: Observational + DiD!)
users["is_night_user"] = (users["night_orders"] > 0).astype(int)
nu = users[users["is_night_user"] == 1]
du = users[users["is_night_user"] == 0]
obs_day_pre = welch_diff(nu["pre_orders"], du["pre_orders"])
obs_day_post = welch_diff(nu["day_orders"], du["day_orders"])
# DiD: (post_day - pre_day) for night users vs non-night users
nu_chg = nu["day_orders"] - nu["pre_orders"]
du_chg = du["day_orders"] - du["pre_orders"]
did_res = welch_diff(nu_chg, du_chg)
print("\n" + "=" * 70)
print("BONUS 1: DO NIGHT USERS ORDER MORE DURING THE DAY?")
print("=" * 70)
print(f"Night users (n={len(nu):,}):     pre-launch day={obs_day_pre['treatment']:.3f}, post-launch day={obs_day_post['treatment']:.3f}, delta={nu_chg.mean():+.3f}")
print(f"Non-night users (n={len(du):,}): pre-launch day={obs_day_pre['control']:.3f}, post-launch day={obs_day_post['control']:.3f}, delta={du_chg.mean():+.3f}")
print(f"Selection ratio post: {obs_day_post['treatment']/obs_day_post['control']:.2f}x | pre: {obs_day_pre['treatment']/obs_day_pre['control']:.2f}x")
print(f"DiD estimate (delta night - delta non-night): {did_res['diff']:+.4f} orders/user (p={did_res['p_val']:.3e})")
print(f"Causal check (free_delivery vs control on day orders): {day_ord_res['diff']:+.4f} orders/user ({day_ord_res['lift_pct']:+.2f}%, p={day_ord_res['p_val']:.4f})")

# Also check if heavy night users (2+ night orders) show bigger day lift vs 1-time
users["night_tier"] = pd.cut(users["night_orders"], bins=[-1, 0, 1, 2, 100], labels=["0 night", "1 night", "2 night", "3+ night"])
tier_summary = users.groupby("night_tier", observed=False).agg(
    users=("customer_id", "count"),
    pre_day_orders=("pre_orders", "mean"),
    post_day_orders=("day_orders", "mean"),
    post_day_gmv=("day_gmv", "mean"),
    post_night_orders=("night_orders", "mean"),
).reset_index()
tier_summary["delta_day_orders"] = tier_summary["post_day_orders"] - tier_summary["pre_day_orders"]
print("\nDay orders by night frequency tier:")
print(tier_summary.to_string(index=False))

# Check store-level night profitability
store_night = (
    night_post.groupby(["city_clean", "store_id"])
    .agg(
        orders=("order_id", "count"),
        active_nights=("date_ist", "nunique"),
        gmv=("gmv", "sum"),
        discount=("discount", "sum"),
        delivery_fee=("delivery_fee", "sum"),
        refund_gmv=("refund_gmv", "sum"),
        rider_cost=("rider_cost", "sum"),
        packaging_cost=("packaging_cost", "sum"),
        store_cost=("night_store_cost_alloc", "sum"),
        cm_literal=("cm_literal", "sum"),
        cm_net_refund=("cm_net_refund", "sum"),
        on_time_orders=("on_time", "sum"),
    )
    .reset_index()
)
store_night["orders_per_night"] = store_night["orders"] / store_night["active_nights"]
store_night["cm_literal_per_order"] = store_night["cm_literal"] / store_night["orders"]
store_night["cm_net_refund_per_order"] = store_night["cm_net_refund"] / store_night["orders"]
store_night["on_time_pct"] = store_night["on_time_orders"] / store_night["orders"] * 100
store_night["aov"] = store_night["gmv"] / store_night["orders"]
print("\nStore-level Night Performance (16 night-enabled stores):")
print(store_night[["city_clean", "store_id", "orders", "orders_per_night", "aov", "cm_literal_per_order", "cm_net_refund_per_order", "on_time_pct"]].sort_values("cm_literal_per_order").to_string(index=False))

# Breakeven analysis: orders/store-night needed to cover Rs 2,300 fixed cost!
# Variable CM per night order (before fixed store cost) by city and experiment group
print("\nBreakeven Orders / Store-Night (before Rs 2,300 fixed store cost):")
for grp in ["ALL", "control", "free_delivery"]:
    sub = night_post if grp == "ALL" else night_post[night_post["experiment_group"] == grp]
    for c in ["ALL", "Bengaluru", "Mumbai", "Gurugram", "Hyderabad"]:
        s = sub if c == "ALL" else sub[sub["city_clean"] == c]
        var_cm_lit = (s["net_revenue_gross"] - s["rider_cost"] - s["packaging_cost"]).mean()
        var_cm_net = (s["net_revenue_net_refund"] - s["rider_cost"] - s["packaging_cost"]).mean()
        be_lit = NIGHT_STORE_COST / var_cm_lit if var_cm_lit > 0 else float("inf")
        be_net = NIGHT_STORE_COST / var_cm_net if var_cm_net > 0 else float("inf")
        actual_opn = len(s) / (s["store_id"].nunique() * 56) if grp == "ALL" else None
        if grp == "ALL" or c == "ALL":
            print(f"  {grp:13s} | {c:9s}: var_CM_lit=₹{var_cm_lit:5.2f} (BE={be_lit:5.1f}/night), var_CM_net=₹{var_cm_net:5.2f} (BE={be_net:5.1f}/night)" + (f", actual={actual_opn:.1f}" if actual_opn else ""))

# ==============================================================================
# BUILD DASHBOARD JSON CUBE + PRECOMPUTED SUMMARIES
# ==============================================================================
# Aggregate cube: city x hour_band x week_num x experiment_group
cube_df = (
    delivered.groupby(["city_clean", "hour_band", "week_num", "week_start", "experiment_group", "is_post_launch", "is_night"], as_index=False)
    .agg(
        orders=("order_id", "count"),
        gmv=("gmv", "sum"),
        discount=("discount", "sum"),
        delivery_fee=("delivery_fee", "sum"),
        refund_gmv=("refund_gmv", "sum"),
        refund_orders=("has_refund", "sum"),
        net_gmv=("net_gmv", "sum"),
        net_revenue_gross=("net_revenue_gross", "sum"),
        net_revenue_net_refund=("net_revenue_net_refund", "sum"),
        rider_cost=("rider_cost", "sum"),
        packaging_cost=("packaging_cost", "sum"),
        store_cost=("night_store_cost_alloc", "sum"),
        cm_literal=("cm_literal", "sum"),
        cm_net_refund=("cm_net_refund", "sum"),
        on_time_orders=("on_time", "sum"),
        total_delivered_min=("delivered_minutes", "sum"),
        total_promised_min=("promised_minutes", "sum"),
        unique_customers=("customer_id", "nunique"),
        promo_orders=("promo_code", lambda s: int(s.notna().sum())),
    )
)

cube_records = []
for row in cube_df.itertuples(index=False):
    cube_records.append({
        "city": row.city_clean,
        "band": row.hour_band,
        "week": int(row.week_num),
        "ws": row.week_start,
        "grp": row.experiment_group,
        "post": int(row.is_post_launch),
        "night": int(row.is_night),
        "orders": int(row.orders),
        "gmv": round(float(row.gmv), 2),
        "disc": round(float(row.discount), 2),
        "dfee": round(float(row.delivery_fee), 2),
        "ref": round(float(row.refund_gmv), 2),
        "ref_ord": int(row.refund_orders),
        "net_gmv": round(float(row.net_gmv), 2),
        "nrev": round(float(row.net_revenue_gross), 2),
        "nrev_net": round(float(row.net_revenue_net_refund), 2),
        "rcost": round(float(row.rider_cost), 2),
        "pcost": round(float(row.packaging_cost), 2),
        "scost": round(float(row.store_cost), 2),
        "cm": round(float(row.cm_literal), 2),
        "cm_net": round(float(row.cm_net_refund), 2),
        "ontime": int(row.on_time_orders),
        "dmin": round(float(row.total_delivered_min), 1),
        "pmin": int(row.total_promised_min),
        "custs": int(row.unique_customers),
        "promo": int(row.promo_orders),
    })

# Exact repeat rate lookup by (city|ALL, period|ALL, group|ALL) for accurate filtered repeat KPI
repeat_lookup = {}
for c_opt in ["ALL", "Bengaluru", "Mumbai", "Gurugram", "Hyderabad"]:
    for g_opt in ["ALL", "free_delivery", "control"]:
        for p_opt in ["ALL", "Night", "Day"]:
            sub = delivered_post
            if c_opt != "ALL":
                sub = sub[sub["city_clean"] == c_opt]
            if g_opt != "ALL":
                sub = sub[sub["experiment_group"] == g_opt]
            if p_opt != "ALL":
                sub = sub[sub["period"] == p_opt]
            vc = sub.groupby("customer_id").size()
            total_c = int(len(vc))
            rep_c = int((vc >= 2).sum())
            repeat_lookup[f"{c_opt}|{p_opt}|{g_opt}"] = {
                "customers": total_c,
                "repeat_customers": rep_c,
                "repeat_pct": round(rep_c / total_c * 100, 2) if total_c > 0 else 0.0,
            }

# Exact hourly breakdown (post-launch) by city & group
hourly_df = (
    delivered_post.groupby(["hour_ist", "city_clean", "experiment_group"], as_index=False)
    .agg(
        orders=("order_id", "count"),
        gmv=("gmv", "sum"),
        discount=("discount", "sum"),
        delivery_fee=("delivery_fee", "sum"),
        refund_gmv=("refund_gmv", "sum"),
        net_revenue_gross=("net_revenue_gross", "sum"),
        rider_cost=("rider_cost", "sum"),
        packaging_cost=("packaging_cost", "sum"),
        store_cost=("night_store_cost_alloc", "sum"),
        cm_literal=("cm_literal", "sum"),
        cm_net_refund=("cm_net_refund", "sum"),
        on_time_orders=("on_time", "sum"),
    )
)
hourly_records = [
    {
        "h": int(r.hour_ist),
        "city": r.city_clean,
        "grp": r.experiment_group,
        "orders": int(r.orders),
        "gmv": round(float(r.gmv), 2),
        "disc": round(float(r.discount), 2),
        "dfee": round(float(r.delivery_fee), 2),
        "ref": round(float(r.refund_gmv), 2),
        "nrev": round(float(r.net_revenue_gross), 2),
        "rcost": round(float(r.rider_cost), 2),
        "pcost": round(float(r.packaging_cost), 2),
        "scost": round(float(r.store_cost), 2),
        "cm": round(float(r.cm_literal), 2),
        "cm_net": round(float(r.cm_net_refund), 2),
        "ontime": int(r.on_time_orders),
    }
    for r in hourly_df.itertuples(index=False)
]

# Unit economics summary table by hour band (post-launch)
band_ue = []
for b in BAND_ORDER:
    s = delivered_post[delivered_post["hour_band"] == b]
    band_ue.append({
        "band": b,
        "orders": int(len(s)),
        "share_pct": round(len(s) / len(delivered_post) * 100, 2),
        "aov": round(float(s["gmv"].mean()), 2),
        "discount": round(float(s["discount"].mean()), 2),
        "goods_margin": round(float((GM_RATE * (s["gmv"] - s["discount"])).mean()), 2),
        "delivery_fee": round(float(s["delivery_fee"].mean()), 2),
        "net_revenue": round(float(s["net_revenue_gross"].mean()), 2),
        "rider_cost": round(float(s["rider_cost"].mean()), 2),
        "packaging_cost": round(float(s["packaging_cost"].mean()), 2),
        "store_cost": round(float(s["night_store_cost_alloc"].mean()), 2),
        "refund_margin_drag": round(float((GM_RATE * s["refund_gmv"]).mean()), 2),
        "cm_literal": round(float(s["cm_literal"].mean()), 2),
        "cm_net_refund": round(float(s["cm_net_refund"].mean()), 2),
        "total_cm_literal": round(float(s["cm_literal"].sum()), 0),
        "total_cm_net_refund": round(float(s["cm_net_refund"].sum()), 0),
        "on_time_pct": round(float(s["on_time"].mean() * 100), 2),
        "avg_delivery_min": round(float(s["delivered_minutes"].mean()), 2),
        "promised_min": round(float(s["promised_minutes"].mean()), 1),
        "refund_rate_pct": round(float(s["refund_gmv"].sum() / s["gmv"].sum() * 100), 2),
    })

# Bonus 2: 4-week night demand forecast (Weeks 17-20)
wk_night_ts = (
    night_post.groupby(["week_num", "week_start"], as_index=False)
    .agg(orders=("order_id", "count"), gmv=("gmv", "sum"), cm_literal=("cm_literal", "sum"))
    .sort_values("week_num")
)
x = np.arange(len(wk_night_ts), dtype=float)
y = wk_night_ts["orders"].values.astype(float)
# Fit linear OLS with prediction interval
slope_f, int_f, r_f, p_f, _ = stats.linregress(x, y)
y_hat = int_f + slope_f * x
resid = y - y_hat
s_err = np.sqrt(np.sum(resid**2) / (len(x) - 2))
t_crit = stats.t.ppf(0.975, df=len(x) - 2)
x_mean = x.mean()
s_xx = np.sum((x - x_mean) ** 2)

# Also compute city-level forecast shares (average share over last 4 weeks)
last4 = night_post[night_post["week_num"] >= 13]
city_shares = (last4.groupby("city_clean").size() / len(last4)).to_dict()

forecast_records = []
for row in wk_night_ts.itertuples(index=False):
    forecast_records.append({
        "week": int(row.week_num),
        "week_label": f"W{int(row.week_num)}",
        "week_start": row.week_start,
        "type": "actual",
        "orders": int(row.orders),
        "fitted": round(float(int_f + slope_f * (row.week_num - 9)), 0),
        "lo95": None,
        "hi95": None,
        "gmv": round(float(row.gmv), 0),
    })

for future_w in range(17, 21):
    xf = float(future_w - 9)
    pred = int_f + slope_f * xf
    se_pred = s_err * np.sqrt(1 + 1 / len(x) + (xf - x_mean) ** 2 / s_xx)
    lo = max(0.0, pred - t_crit * se_pred)
    hi = pred + t_crit * se_pred
    ws = (START_TS + pd.to_timedelta((future_w - 1) * 7, unit="D")).strftime("%Y-%m-%d")
    forecast_records.append({
        "week": future_w,
        "week_label": f"W{future_w}",
        "week_start": ws,
        "type": "forecast",
        "orders": round(float(pred), 0),
        "fitted": round(float(pred), 0),
        "lo95": round(float(lo), 0),
        "hi95": round(float(hi), 0),
        "gmv": round(float(pred * q4_night), 0),
        "by_city": {c: round(float(pred * sh), 0) for c, sh in city_shares.items()},
    })

# City-level experiment heterogeneous effects
exp_by_city = []
for c in ["Bengaluru", "Mumbai", "Gurugram", "Hyderabad"]:
    uc = users[users["city"] == c]
    fdc = uc[uc["experiment_group"] == "free_delivery"]
    ctc = uc[uc["experiment_group"] == "control"]
    ord_r = welch_diff(fdc["night_orders"], ctc["night_orders"])
    conv_r = welch_diff(fdc["night_converted"], ctc["night_converted"], is_prop=True)
    cm_r = welch_diff(fdc["night_cm_lit"], ctc["night_cm_lit"])
    nc = night_post[night_post["city_clean"] == c]
    aov_fd = float(nc.loc[nc["experiment_group"] == "free_delivery", "gmv"].mean())
    aov_ct = float(nc.loc[nc["experiment_group"] == "control", "gmv"].mean())
    cm_ord_fd = float(nc.loc[nc["experiment_group"] == "free_delivery", "cm_literal"].mean())
    cm_ord_ct = float(nc.loc[nc["experiment_group"] == "control", "cm_literal"].mean())
    exp_by_city.append({
        "city": c,
        "fd_users": int(len(fdc)),
        "ctrl_users": int(len(ctc)),
        "fd_rate": round(ord_r["treatment"], 4),
        "ctrl_rate": round(ord_r["control"], 4),
        "lift_pct": round(ord_r["lift_pct"], 2),
        "ci_lo": round(ord_r["lift_ci_lo"], 2),
        "ci_hi": round(ord_r["lift_ci_hi"], 2),
        "p_val": ord_r["p_val"],
        "fd_conv_pct": round(conv_r["treatment"] * 100, 2),
        "ctrl_conv_pct": round(conv_r["control"] * 100, 2),
        "fd_aov": round(aov_fd, 2),
        "ctrl_aov": round(aov_ct, 2),
        "fd_cm_order": round(cm_ord_fd, 2),
        "ctrl_cm_order": round(cm_ord_ct, 2),
        "fd_cm_user": round(cm_r["treatment"], 2),
        "ctrl_cm_user": round(cm_r["control"], 2),
        "cm_user_diff": round(cm_r["diff"], 2),
    })

# Promo code breakdown (night vs day, post-launch)
promo_summary = []
for period in ["Night", "Day"]:
    sub = delivered_post[delivered_post["period"] == period]
    for code, grp in sub.assign(pc=sub["promo_code"].fillna("NONE")).groupby("pc"):
        promo_summary.append({
            "period": period,
            "promo_code": code,
            "orders": int(len(grp)),
            "share_pct": round(len(grp) / len(sub) * 100, 2),
            "avg_gmv": round(float(grp["gmv"].mean()), 2),
            "avg_discount": round(float(grp["discount"].mean()), 2),
            "avg_cm_literal": round(float(grp["cm_literal"].mean()), 2),
            "total_discount": round(float(grp["discount"].sum()), 0),
        })

# Assemble full night vs day cohort & spillover
night_cohort_retention = []
first_night_wk = night_post.groupby("customer_id")["week_num"].min().rename("cohort_week")
np_coh = night_post.merge(first_night_wk, on="customer_id")
for cw in range(9, 17):
    cohort_users = first_night_wk[first_night_wk == cw].index
    n_coh = len(cohort_users)
    row = {"cohort": f"W{cw}", "cohort_week": cw, "size": int(n_coh), "retention": []}
    for wk in range(cw, 17):
        active = np_coh[(np_coh["cohort_week"] == cw) & (np_coh["week_num"] == wk)]["customer_id"].nunique()
        row["retention"].append({
            "offset": wk - cw,
            "week": wk,
            "active": int(active),
            "pct": round(active / n_coh * 100, 1) if n_coh > 0 else 0.0,
        })
    night_cohort_retention.append(row)

# Breakeven table
breakeven_cities = []
for c in ["Bengaluru", "Mumbai", "Gurugram", "Hyderabad"]:
    s = night_post[night_post["city_clean"] == c]
    sc = s[s["experiment_group"] == "control"]
    sf = s[s["experiment_group"] == "free_delivery"]
    var_all = float((s["net_revenue_gross"] - s["rider_cost"] - s["packaging_cost"]).mean())
    var_ctrl = float((sc["net_revenue_gross"] - sc["rider_cost"] - sc["packaging_cost"]).mean())
    var_fd = float((sf["net_revenue_gross"] - sf["rider_cost"] - sf["packaging_cost"]).mean())
    actual_opn = float(len(s) / (4 * 56))
    breakeven_cities.append({
        "city": c,
        "actual_orders_per_store_night": round(actual_opn, 1),
        "var_cm_all": round(var_all, 2),
        "var_cm_ctrl": round(var_ctrl, 2),
        "var_cm_fd": round(var_fd, 2),
        "be_all": round(NIGHT_STORE_COST / var_all, 1) if var_all > 0 else None,
        "be_ctrl": round(NIGHT_STORE_COST / var_ctrl, 1) if var_ctrl > 0 else None,
        "be_fd": round(NIGHT_STORE_COST / var_fd, 1) if var_fd > 0 else None,
        "gap_all": round(actual_opn - NIGHT_STORE_COST / var_all, 1) if var_all > 0 else None,
    })

# Build final JSON payload
payload = {
    "meta": {
        "generated_at": "2026-12-25",
        "dataset_version": "v1.1",
        "date_range_start": "2026-08-03",
        "date_range_end": "2026-11-22",
        "launch_date": "2026-09-28",
        "weeks_total": 16,
        "weeks_post_launch": 8,
        "days_post_launch": len(post_dates),
        "total_stores": len(stores),
        "night_enabled_stores": len(night_enabled_stores),
        "total_store_nights": total_store_nights,
        "zero_order_store_nights": zero_order_store_nights,
        "total_riders": len(riders),
        "total_customers": len(customers),
        "cost_sheet": {
            "gross_margin_on_goods": GM_RATE,
            "packaging_cost_per_order": PKG_COST,
            "night_store_cost_per_store_per_night_inr": NIGHT_STORE_COST,
            "rider_cost_night": 58.0,
            "rider_cost_shoulder": 42.0,
            "rider_cost_day": 34.0,
        },
        "band_order": BAND_ORDER,
        "cities": ["Bengaluru", "Mumbai", "Gurugram", "Hyderabad"],
    },
    "audit": {
        "raw_rows": raw_total,
        "raw_delivered": raw_delivered_rows,
        "raw_refunded": raw_refund_rows,
        "raw_cancelled": raw_cancelled_rows,
        "dup_rows_removed": dup_rows_removed,
        "exact_dups": exact_dup_count,
        "non_exact_dups": non_exact_dup_count,
        "dup_by_status": dup_by_status,
        "test_rows_raw": raw_test_rows,
        "test_rows_dedup": test_dedup_removed,
        "test_dups": raw_test_rows - test_dedup_removed,
        "non_canonical_city_rows": raw_non_canonical_city,
        "utc_rows_raw": raw_utc_rows,
        "utc_rows_dedup": int((orders_dedup["source_system"] == "legacy_pos").sum()),
        "utc_rows_clean_delivered": int((delivered["source_system"] == "legacy_pos").sum()),
        "utc_shift_false_night_post": utc_shift_false_night,
        "utc_shift_missed_night_post": utc_shift_missed_night,
        "utc_shift_total_post": utc_shift_false_night + utc_shift_missed_night,
        "clean_all_statuses": len(orders_clean),
        "clean_delivered": len(delivered),
        "clean_refunded": len(refunds),
        "clean_cancelled": len(cancelled),
        "pre_launch_delivered": int((~delivered["is_post_launch"]).sum()),
        "post_launch_delivered": int(len(delivered_post)),
        "post_launch_night": int(len(night_post)),
        "post_launch_day": int(len(day_post)),
        "orphan_refunds": 0,
        "store_city_mismatches": 0,
        "city_variants": raw_city_variants.to_dict(orient="records"),
        "pipeline_steps": [
            {"step": "Raw orders.csv ingested", "rows_in": raw_total, "delta": 0, "rows_out": raw_total, "note": "16 weeks (3 Aug – 22 Nov 2026), includes DELIVERED, REFUNDED, CANCELLED"},
            {"step": "Normalize city spellings", "rows_in": raw_total, "delta": 0, "rows_out": raw_total, "note": f"{raw_non_canonical_city:,} rows fixed across 9 non-canonical aliases (Bombay, Bangalore, BLR, Gurgaon, Hyd, casing/spaces)"},
            {"step": "Convert UTC timestamps to IST", "rows_in": raw_total, "delta": 0, "rows_out": raw_total, "note": f"{raw_utc_rows:,} legacy_pos rows (+05:30 shift); prevents {utc_shift_false_night + utc_shift_missed_night:,} post-launch day/night misclassifications"},
            {"step": "Remove duplicate order_ids", "rows_in": raw_total, "delta": -dup_rows_removed, "rows_out": len(orders_dedup), "note": f"{exact_dup_count:,} exact + {non_exact_dup_count:,} cross-system/alias duplicates"},
            {"step": "Remove QA test orders", "rows_in": len(orders_dedup), "delta": -test_dedup_removed, "rows_out": len(orders_clean), "note": f"{test_dedup_removed:,} unique is_test=True rows (customer_id = C_TEST_QA; {raw_test_rows:,} raw)"},
            {"step": "Separate negative REFUNDED rows", "rows_in": len(orders_clean), "delta": -len(refunds), "rows_out": len(orders_clean) - len(refunds), "note": f"{len(refunds):,} refund rows linked via order_id minus '-R' suffix (0 orphans; avg 60% of GMV)"},
            {"step": "Exclude CANCELLED orders", "rows_in": len(orders_clean) - len(refunds), "delta": -len(cancelled), "rows_out": len(delivered), "note": "Standard denominator: delivered orders only"},
        ],
    },
    "questions": [
        {
            "num": 1,
            "question": "How many delivered orders are there after cleaning (all 16 weeks)?",
            "answer": f"{q1:,}",
            "detail": f"143,255 pre-launch (W1–W8) + 173,726 post-launch (W9–W16). From 340,249 raw rows after deduplication, removing 900 test orders, separating 10,005 refunds, and excluding 8,661 cancelled orders.",
            "category": "Cleaning",
            "sql": """SELECT COUNT(*) AS delivered_orders
FROM orders_clean
WHERE status = 'DELIVERED';""",
        },
        {
            "num": 2,
            "question": "Net GMV (GMV minus refunds) by city since launch, ranked.",
            "answer": " · ".join([f"{r.rank}. {r.city_clean} ₹{r.net_gmv/1e7:.2f} Cr" for r in q2_df.itertuples()]),
            "detail": " | ".join([f"#{r.rank} {r.city_clean}: ₹{r.net_gmv:,.2f} (GMV ₹{r.gmv:,.2f} − Refunds ₹{r.refund_gmv:,.2f})" for r in q2_df.itertuples()]),
            "category": "Revenue",
            "table": q2_df.to_dict(orient="records"),
            "sql": """SELECT
  city_clean AS city,
  COUNT(*) AS orders,
  ROUND(SUM(gmv), 2) AS gross_gmv,
  ROUND(SUM(refund_gmv), 2) AS refunds,
  ROUND(SUM(gmv - refund_gmv), 2) AS net_gmv,
  RANK() OVER (ORDER BY SUM(gmv - refund_gmv) DESC) AS city_rank
FROM delivered_orders_enriched
WHERE ts_ist >= '2026-09-28 00:00:00'
GROUP BY city_clean
ORDER BY net_gmv DESC;""",
        },
        {
            "num": 3,
            "question": "Share of orders since launch that are night orders (%).",
            "answer": f"{q3:.2f}%",
            "detail": f"{len(night_post):,} night orders (00:00–03:59 IST) out of {len(delivered_post):,} delivered orders since 28 Sep 2026.",
            "category": "Volume",
            "sql": """SELECT
  ROUND(100.0 * SUM(CASE WHEN EXTRACT(HOUR FROM ts_ist) < 4 THEN 1 ELSE 0 END) / COUNT(*), 2) AS night_share_pct,
  SUM(CASE WHEN EXTRACT(HOUR FROM ts_ist) < 4 THEN 1 ELSE 0 END) AS night_orders,
  COUNT(*) AS total_orders
FROM delivered_orders_enriched
WHERE ts_ist >= '2026-09-28 00:00:00';""",
        },
        {
            "num": 4,
            "question": "Average order value (GMV) of night and of day orders since launch.",
            "answer": f"Night: ₹{q4_night:.2f} · Day: ₹{q4_day:.2f}",
            "detail": f"Night baskets are ₹{q4_day - q4_night:.2f} ({(q4_night/q4_day - 1)*100:.1f}%) smaller than day orders on average.",
            "category": "Revenue",
            "sql": """SELECT
  CASE WHEN EXTRACT(HOUR FROM ts_ist) < 4 THEN 'Night' ELSE 'Day' END AS period,
  ROUND(AVG(gmv), 2) AS avg_order_value_gmv
FROM delivered_orders_enriched
WHERE ts_ist >= '2026-09-28 00:00:00'
GROUP BY period;""",
        },
        {
            "num": 5,
            "question": "On-time % (delivered within promised minutes) for night and day orders since launch.",
            "answer": f"Night: {q5_night:.2f}% · Day: {q5_day:.2f}%",
            "detail": "Note SLA difference: night orders have a 15-minute promise (avg delivery 12.0 min), while day orders have a 10-minute promise (avg delivery 9.0 min).",
            "category": "Operations",
            "sql": """SELECT
  CASE WHEN EXTRACT(HOUR FROM ts_ist) < 4 THEN 'Night' ELSE 'Day' END AS period,
  ROUND(100.0 * AVG(CASE WHEN delivered_minutes <= promised_minutes THEN 1.0 ELSE 0.0 END), 2) AS on_time_pct,
  AVG(promised_minutes) AS promised_min,
  ROUND(AVG(delivered_minutes), 2) AS avg_delivered_min
FROM delivered_orders_enriched
WHERE ts_ist >= '2026-09-28 00:00:00'
GROUP BY period;""",
        },
        {
            "num": 6,
            "question": "Contribution margin per order for night and day orders since launch.",
            "answer": f"Night: ₹{q6_night_lit:.2f} · Day: ₹{q6_day_lit:.2f}",
            "detail": f"Using cost_sheet.json formula (22% × (GMV−discount) + delivery_fee − rider − ₹7 packaging − night store cost of ₹2,300×896 store-nights = ₹20.61L, 0 zero-order store-nights). Sensitivity net of 22% refund margin drag: Night ₹{q6_night_net:.2f}, Day ₹{q6_day_net:.2f}.",
            "category": "Unit Economics",
            "sql": """WITH store_nights AS (
  SELECT store_id, DATE(ts_ist) AS order_date, COUNT(*) AS sn_orders
  FROM delivered_orders_enriched
  WHERE ts_ist >= '2026-09-28 00:00:00' AND EXTRACT(HOUR FROM ts_ist) < 4
  GROUP BY store_id, DATE(ts_ist)
)
SELECT
  CASE WHEN EXTRACT(HOUR FROM o.ts_ist) < 4 THEN 'Night' ELSE 'Day' END AS period,
  ROUND(AVG(
    0.22 * (o.gmv - o.discount) + o.delivery_fee
    - r.rider_cost_per_order - 7.0
    - CASE WHEN EXTRACT(HOUR FROM o.ts_ist) < 4 THEN 2300.0 / sn.sn_orders ELSE 0 END
  ), 2) AS cm_per_order
FROM delivered_orders_enriched o
JOIN cost_rider_by_hour r ON EXTRACT(HOUR FROM o.ts_ist) = r.hour
LEFT JOIN store_nights sn ON o.store_id = sn.store_id AND DATE(o.ts_ist) = sn.order_date
WHERE o.ts_ist >= '2026-09-28 00:00:00'
GROUP BY period;""",
        },
        {
            "num": 7,
            "question": "Which city has the most negative contribution margin per night order?",
            "answer": f"{q7_df.iloc[0]['city_clean']} (₹{q7_df.iloc[0]['cm_literal_avg']:.2f}/order)",
            "detail": " | ".join([f"{r.city_clean}: ₹{r.cm_literal_avg:.2f}/order" for r in q7_df.itertuples()]),
            "category": "Unit Economics",
            "sql": """SELECT
  city_clean AS city,
  COUNT(*) AS night_orders,
  ROUND(AVG(cm_literal), 2) AS cm_per_night_order
FROM delivered_orders_enriched
WHERE ts_ist >= '2026-09-28 00:00:00'
  AND EXTRACT(HOUR FROM ts_ist) < 4
GROUP BY city_clean
ORDER BY cm_per_night_order ASC
LIMIT 1;""",
        },
        {
            "num": 8,
            "question": "Night repeat rate: of customers with a night order since launch, what % placed 2 or more?",
            "answer": f"{q8:.2f}%",
            "detail": f"{(night_cust_counts >= 2).sum():,} of {len(night_cust_counts):,} unique night customers placed 2+ night orders within the first 8 weeks.",
            "category": "Retention",
            "sql": """WITH user_night AS (
  SELECT customer_id, COUNT(*) AS night_orders
  FROM delivered_orders_enriched
  WHERE ts_ist >= '2026-09-28 00:00:00'
    AND EXTRACT(HOUR FROM ts_ist) < 4
  GROUP BY customer_id
)
SELECT ROUND(100.0 * AVG(CASE WHEN night_orders >= 2 THEN 1.0 ELSE 0.0 END), 2) AS night_repeat_rate_pct
FROM user_night;""",
        },
        {
            "num": 9,
            "question": "Refund rate (refunded GMV as % of GMV) for night and day orders since launch.",
            "answer": f"Night: {q9_night:.2f}% · Day: {q9_day:.2f}%",
            "detail": f"Night refund rate is {q9_night - q9_day:+.2f} pp higher than day. Order-level refund incidence: Night {q9_night_ord:.2f}% vs Day {q9_day_ord:.2f}%.",
            "category": "Quality",
            "sql": """SELECT
  CASE WHEN EXTRACT(HOUR FROM ts_ist) < 4 THEN 'Night' ELSE 'Day' END AS period,
  ROUND(100.0 * SUM(refund_gmv) / SUM(gmv), 2) AS refund_gmv_pct
FROM delivered_orders_enriched
WHERE ts_ist >= '2026-09-28 00:00:00'
GROUP BY period;""",
        },
        {
            "num": 10,
            "question": "How many duplicate order rows did you remove?",
            "answer": f"{dup_rows_removed:,}",
            "detail": f"{exact_dup_count:,} exact duplicates across all columns + {non_exact_dup_count:,} non-exact duplicate order_ids (differing only in city spelling or UTC/IST source_system format). By status: DELIVERED {dup_by_status['DELIVERED']:,}, REFUNDED {dup_by_status['REFUNDED']:,}, CANCELLED {dup_by_status['CANCELLED']:,}. (17 of these were on test orders; 3,685 on non-test rows.)",
            "category": "Cleaning",
            "sql": """SELECT
  COUNT(*) - COUNT(DISTINCT order_id) AS duplicate_order_rows_removed
FROM orders_raw;""",
        },
        {
            "num": 11,
            "question": "How many raw rows have timestamps in UTC?",
            "answer": f"{raw_utc_rows:,}",
            "detail": f"Exactly 100% of legacy_pos rows ({raw_utc_rows:,} / 340,249 = {raw_utc_rows/raw_total*100:.2f}%) end in 'Z' (UTC). Leaving them unconverted misclassifies {utc_shift_false_night + utc_shift_missed_night:,} post-launch delivered orders between night and day.",
            "category": "Cleaning",
            "sql": """SELECT COUNT(*) AS utc_raw_rows
FROM orders_raw
WHERE source_system = 'legacy_pos'
   OR created_at LIKE '%Z';""",
        },
        {
            "num": 12,
            "question": "Experiment: night orders per assigned user (free delivery vs control) since launch, and % lift.",
            "answer": f"Free Delivery: {q12_res['treatment']:.4f} · Control: {q12_res['control']:.4f} · Lift: +{q12_res['lift_pct']:.2f}%",
            "detail": f"Diff: +{q12_res['diff']:.4f} orders/user (95% CI [{q12_res['ci_lo']:.4f}, {q12_res['ci_hi']:.4f}], p = {q12_res['p_val']:.2e}). Free delivery drove +{(conv_res['treatment']-conv_res['control'])*100:.2f} pp higher conversion and +{freq_res['lift_pct']:.1f}% higher frequency among buyers, but destroyed ₹25/order in fee revenue.",
            "category": "Experiment",
            "sql": """WITH night_per_user AS (
  SELECT customer_id, COUNT(*) AS night_orders
  FROM delivered_orders_enriched
  WHERE ts_ist >= '2026-09-28 00:00:00'
    AND EXTRACT(HOUR FROM ts_ist) < 4
  GROUP BY customer_id
)
SELECT
  e.experiment_group,
  COUNT(*) AS assigned_users,
  ROUND(AVG(COALESCE(n.night_orders, 0)), 4) AS night_orders_per_user
FROM experiment_assignment e
LEFT JOIN night_per_user n ON e.customer_id = n.customer_id
GROUP BY e.experiment_group;""",
        },
    ],
    "unit_economics": {
        "by_band": band_ue,
        "by_city_night": q7_df.to_dict(orient="records"),
        "stores_night": store_night.sort_values("cm_literal_per_order").to_dict(orient="records"),
        "breakeven_cities": breakeven_cities,
        "promo_summary": promo_summary,
        "sensitivity": {
            "night_cm_literal": round(float(q6_night_lit), 2),
            "day_cm_literal": round(float(q6_day_lit), 2),
            "night_cm_net_refund": round(float(q6_night_net), 2),
            "day_cm_net_refund": round(float(q6_day_net), 2),
            "night_cm_full_refund": round(float(q6_night_full_refund), 2),
            "day_cm_full_refund": round(float(q6_day_full_refund), 2),
            "total_night_cm_literal": round(float(night_post["cm_literal"].sum()), 0),
            "total_day_cm_literal": round(float(day_post["cm_literal"].sum()), 0),
            "total_night_cm_net_refund": round(float(night_post["cm_net_refund"].sum()), 0),
            "total_day_cm_net_refund": round(float(day_post["cm_net_refund"].sum()), 0),
        },
    },
    "experiment": {
        "randomization": {
            "free_delivery_users": int(len(fd)),
            "control_users": int(len(ctrl)),
            "total_users": int(len(users)),
            "srm_chi2": round(float(srm_chi2), 4),
            "srm_p": round(float(srm_p), 4),
            "srm_pass": bool(srm_p > 0.05),
            "city_chi2": round(float(city_chi2), 4),
            "city_p": round(float(city_p), 4),
            "pre_orders_fd": round(float(pre_ord_bal["treatment"]), 4),
            "pre_orders_ctrl": round(float(pre_ord_bal["control"]), 4),
            "pre_orders_p": round(float(pre_ord_bal["p_val"]), 4),
            "pre_gmv_fd": round(float(pre_gmv_bal["treatment"]), 2),
            "pre_gmv_ctrl": round(float(pre_gmv_bal["control"]), 2),
            "pre_gmv_p": round(float(pre_gmv_bal["p_val"]), 4),
            "tenure_fd": round(float(tenure_bal["treatment"]), 2),
            "tenure_ctrl": round(float(tenure_bal["control"]), 2),
            "tenure_p": round(float(tenure_bal["p_val"]), 4),
            "city_balance": city_ct.reset_index().to_dict(orient="records"),
        },
        "metrics": [
            {"metric": "Night Orders / Assigned User", "unit": "orders", "format": "dec4", **q12_res},
            {"metric": "Night Conversion Rate", "unit": "%", "format": "pct2", **{k: (v * 100 if k in ["treatment", "control", "diff", "se", "ci_lo", "ci_hi"] else v) for k, v in conv_res.items()}},
            {"metric": "Night Frequency (Buyers Only)", "unit": "orders", "format": "dec3", **freq_res},
            {"metric": "Night Repeat Rate (2+ Orders)", "unit": "%", "format": "pct2", **{k: (v * 100 if k in ["treatment", "control", "diff", "se", "ci_lo", "ci_hi"] else v) for k, v in fd_rep.items()}},
            {"metric": "Night AOV (Order-Level GMV)", "unit": "INR", "format": "inr2", **aov_res},
            {"metric": "Night CM / Order (cost_sheet)", "unit": "INR", "format": "inr2", **cm_ord_lit_res},
            {"metric": "Night CM / Order (net of refunds)", "unit": "INR", "format": "inr2", **cm_ord_net_res},
            {"metric": "Night CM / Assigned User (cost_sheet)", "unit": "INR", "format": "inr2", **cm_usr_lit_res},
            {"metric": "Night CM / Assigned User (net refunds)", "unit": "INR", "format": "inr2", **cm_usr_net_res},
            {"metric": "Day Orders / Assigned User (Spillover)", "unit": "orders", "format": "dec4", **day_ord_res},
            {"metric": "Total Post-Launch CM / User (net)", "unit": "INR", "format": "inr2", **tot_cm_res},
        ],
        "weekly_novelty": weekly_exp,
        "novelty_slope_pp_per_week": round(float(slope), 2),
        "novelty_slope_p": round(float(p_slope), 4),
        "novelty_r": round(float(r_val), 3),
        "by_city": exp_by_city,
    },
    "bonus": {
        "day_spillover": {
            "night_users_count": int(len(nu)),
            "non_night_users_count": int(len(du)),
            "night_user_pre_day_orders": round(float(obs_day_pre["treatment"]), 3),
            "night_user_post_day_orders": round(float(obs_day_post["treatment"]), 3),
            "non_night_user_pre_day_orders": round(float(obs_day_pre["control"]), 3),
            "non_night_user_post_day_orders": round(float(obs_day_post["control"]), 3),
            "did_orders_per_user": round(float(did_res["diff"]), 4),
            "did_p_val": round(float(did_res["p_val"]), 6),
            "causal_day_lift_orders": round(float(day_ord_res["diff"]), 4),
            "causal_day_lift_pct": round(float(day_ord_res["lift_pct"]), 2),
            "causal_day_p_val": round(float(day_ord_res["p_val"]), 4),
            "tiers": tier_summary.to_dict(orient="records"),
        },
        "forecast": {
            "method": "OLS linear trend over W9–W16 with 95% t-prediction intervals",
            "slope_orders_per_week": round(float(slope_f), 1),
            "intercept": round(float(int_f), 1),
            "r_squared": round(float(r_f ** 2), 3),
            "p_value": round(float(p_f), 4),
            "series": forecast_records,
        },
        "cohorts": night_cohort_retention,
    },
    "cube": cube_records,
    "hourly": hourly_records,
    "repeat_lookup": repeat_lookup,
}

out_path = f"{WEB_DATA_DIR}/analysis_data.json"
with open(out_path, "w", encoding="utf-8") as f:
    json.dump(payload, f, separators=(",", ":"))

print(f"\nSaved {out_path} ({os.path.getsize(out_path):,} bytes)")
print(f"Cube rows: {len(cube_records)}, Hourly rows: {len(hourly_records)}, Repeat keys: {len(repeat_lookup)}")
