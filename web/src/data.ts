import rawData from './data/analysis_data.json';

export const DATA = rawData as AnalysisData;

export interface CubeRow {
  city: string;
  band: string;
  week: number;
  ws: string;
  grp: string;
  post: number;
  night: number;
  orders: number;
  gmv: number;
  disc: number;
  dfee: number;
  ref: number;
  ref_ord: number;
  net_gmv: number;
  nrev: number;
  nrev_net: number;
  rcost: number;
  pcost: number;
  scost: number;
  cm: number;
  cm_net: number;
  ontime: number;
  dmin: number;
  pmin: number;
  custs: number;
  promo: number;
}

export interface HourlyRow {
  h: number;
  city: string;
  grp: string;
  orders: number;
  gmv: number;
  disc: number;
  dfee: number;
  ref: number;
  nrev: number;
  rcost: number;
  pcost: number;
  scost: number;
  cm: number;
  cm_net: number;
  ontime: number;
}

export interface AnalysisData {
  meta: {
    generated_at: string;
    dataset_version: string;
    date_range_start: string;
    date_range_end: string;
    launch_date: string;
    weeks_total: number;
    weeks_post_launch: number;
    days_post_launch: number;
    total_stores: number;
    night_enabled_stores: number;
    total_store_nights: number;
    zero_order_store_nights: number;
    total_riders: number;
    total_customers: number;
    cost_sheet: {
      gross_margin_on_goods: number;
      packaging_cost_per_order: number;
      night_store_cost_per_store_per_night_inr: number;
      rider_cost_night: number;
      rider_cost_shoulder: number;
      rider_cost_day: number;
    };
    band_order: string[];
    cities: string[];
  };
  audit: {
    raw_rows: number;
    raw_delivered: number;
    raw_refunded: number;
    raw_cancelled: number;
    dup_rows_removed: number;
    exact_dups: number;
    non_exact_dups: number;
    dup_by_status: Record<string, number>;
    test_rows_raw: number;
    test_rows_dedup: number;
    test_dups: number;
    non_canonical_city_rows: number;
    utc_rows_raw: number;
    utc_rows_dedup: number;
    utc_rows_clean_delivered: number;
    utc_shift_false_night_post: number;
    utc_shift_missed_night_post: number;
    utc_shift_total_post: number;
    clean_all_statuses: number;
    clean_delivered: number;
    clean_refunded: number;
    clean_cancelled: number;
    pre_launch_delivered: number;
    post_launch_delivered: number;
    post_launch_night: number;
    post_launch_day: number;
    orphan_refunds: number;
    store_city_mismatches: number;
    city_variants: Array<{ canonical: string; city: string; is_noncanonical: boolean; rows: number }>;
    pipeline_steps: Array<{ step: string; rows_in: number; delta: number; rows_out: number; note: string }>;
  };
  questions: Array<{
    num: number;
    question: string;
    answer: string;
    detail: string;
    category: string;
    sql: string;
    table?: Array<Record<string, any>>;
  }>;
  unit_economics: {
    by_band: Array<{
      band: string;
      orders: number;
      share_pct: number;
      aov: number;
      discount: number;
      goods_margin: number;
      delivery_fee: number;
      net_revenue: number;
      rider_cost: number;
      packaging_cost: number;
      store_cost: number;
      refund_margin_drag: number;
      cm_literal: number;
      cm_net_refund: number;
      total_cm_literal: number;
      total_cm_net_refund: number;
      on_time_pct: number;
      avg_delivery_min: number;
      promised_min: number;
      refund_rate_pct: number;
    }>;
    by_city_night: Array<{
      city_clean: string;
      night_orders: number;
      aov: number;
      discount_avg: number;
      delivery_fee_avg: number;
      net_rev_avg: number;
      rider_cost_avg: number;
      pkg_cost_avg: number;
      store_cost_avg: number;
      cm_literal_avg: number;
      cm_net_refund_avg: number;
      total_cm_literal: number;
      total_cm_net_refund: number;
    }>;
    stores_night: Array<{
      city_clean: string;
      store_id: string;
      orders: number;
      active_nights: number;
      orders_per_night: number;
      gmv: number;
      discount: number;
      delivery_fee: number;
      refund_gmv: number;
      rider_cost: number;
      packaging_cost: number;
      store_cost: number;
      cm_literal: number;
      cm_net_refund: number;
      cm_literal_per_order: number;
      cm_net_refund_per_order: number;
      on_time_pct: number;
      aov: number;
    }>;
    breakeven_cities: Array<{
      city: string;
      actual_orders_per_store_night: number;
      var_cm_all: number;
      var_cm_ctrl: number;
      var_cm_fd: number;
      be_all: number;
      be_ctrl: number;
      be_fd: number;
      gap_all: number;
    }>;
    promo_summary: Array<{
      period: string;
      promo_code: string;
      orders: number;
      share_pct: number;
      avg_gmv: number;
      avg_discount: number;
      avg_cm_literal: number;
      total_discount: number;
    }>;
    sensitivity: {
      night_cm_literal: number;
      day_cm_literal: number;
      night_cm_net_refund: number;
      day_cm_net_refund: number;
      night_cm_full_refund: number;
      day_cm_full_refund: number;
      total_night_cm_literal: number;
      total_day_cm_literal: number;
      total_night_cm_net_refund: number;
      total_day_cm_net_refund: number;
    };
  };
  experiment: {
    randomization: {
      free_delivery_users: number;
      control_users: number;
      total_users: number;
      srm_chi2: number;
      srm_p: number;
      srm_pass: boolean;
      city_chi2: number;
      city_p: number;
      pre_orders_fd: number;
      pre_orders_ctrl: number;
      pre_orders_p: number;
      pre_gmv_fd: number;
      pre_gmv_ctrl: number;
      pre_gmv_p: number;
      tenure_fd: number;
      tenure_ctrl: number;
      tenure_p: number;
      city_balance: Array<{ city: string; control: number; free_delivery: number }>;
    };
    metrics: Array<{
      metric: string;
      unit: string;
      format: string;
      treatment: number;
      control: number;
      diff: number;
      se: number;
      ci_lo: number;
      ci_hi: number;
      t_stat: number;
      p_val: number;
      lift_pct: number;
      lift_ci_lo: number;
      lift_ci_hi: number;
    }>;
    weekly_novelty: Array<{
      week: number;
      week_label: string;
      week_start: string;
      fd_orders: number;
      ctrl_orders: number;
      fd_rate: number;
      ctrl_rate: number;
      diff: number;
      ci_lo: number;
      ci_hi: number;
      lift_pct: number;
      lift_ci_lo: number;
      lift_ci_hi: number;
      p_val: number;
      fd_cm_lit_avg: number;
      ctrl_cm_lit_avg: number;
      fd_aov: number;
      ctrl_aov: number;
    }>;
    novelty_slope_pp_per_week: number;
    novelty_slope_p: number;
    novelty_r: number;
    by_city: Array<{
      city: string;
      fd_users: number;
      ctrl_users: number;
      fd_rate: number;
      ctrl_rate: number;
      lift_pct: number;
      ci_lo: number;
      ci_hi: number;
      p_val: number;
      fd_conv_pct: number;
      ctrl_conv_pct: number;
      fd_aov: number;
      ctrl_aov: number;
      fd_cm_order: number;
      ctrl_cm_order: number;
      fd_cm_user: number;
      ctrl_cm_user: number;
      cm_user_diff: number;
    }>;
  };
  bonus: {
    day_spillover: {
      night_users_count: number;
      non_night_users_count: number;
      night_user_pre_day_orders: number;
      night_user_post_day_orders: number;
      non_night_user_pre_day_orders: number;
      non_night_user_post_day_orders: number;
      did_orders_per_user: number;
      did_p_val: number;
      causal_day_lift_orders: number;
      causal_day_lift_pct: number;
      causal_day_p_val: number;
      tiers: Array<{
        night_tier: string;
        users: number;
        pre_day_orders: number;
        post_day_orders: number;
        post_day_gmv: number;
        post_night_orders: number;
        delta_day_orders: number;
      }>;
    };
    forecast: {
      method: string;
      slope_orders_per_week: number;
      intercept: number;
      r_squared: number;
      p_value: number;
      series: Array<{
        week: number;
        week_label: string;
        week_start: string;
        type: 'actual' | 'forecast';
        orders: number;
        fitted: number;
        lo95: number | null;
        hi95: number | null;
        gmv: number;
        by_city?: Record<string, number>;
      }>;
    };
    cohorts: Array<{
      cohort: string;
      cohort_week: number;
      size: number;
      retention: Array<{ offset: number; week: number; active: number; pct: number }>;
    }>;
  };
  cube: CubeRow[];
  hourly: HourlyRow[];
  repeat_lookup: Record<string, { customers: number; repeat_customers: number; repeat_pct: number }>;
}

export const fmtINR = (val: number, decimals = 0) => {
  const sign = val < 0 ? '−' : '';
  return `${sign}₹${Math.abs(val).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
};

export const fmtINRShort = (val: number) => {
  const sign = val < 0 ? '−' : '';
  const abs = Math.abs(val);
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}k`;
  return `${sign}₹${abs.toFixed(0)}`;
};

export const fmtNum = (val: number, decimals = 0) =>
  val.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

export const fmtP = (p: number) => {
  if (p < 0.0001) return p.toExponential(2);
  return p.toFixed(4);
};

export const CITY_COLORS: Record<string, string> = {
  Bengaluru: '#6366F1',
  Mumbai: '#F59E0B',
  Gurugram: '#10B981',
  Hyderabad: '#F43F5E',
};
