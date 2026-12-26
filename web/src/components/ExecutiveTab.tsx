import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Printer,
  Sliders,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { DATA, fmtINR, fmtINRShort, fmtNum } from '../data';

interface Props {
  onNavigate: (tab: string) => void;
}

export const ExecutiveTab: React.FC<Props> = ({ onNavigate }) => {
  const [restoreFee, setRestoreFee] = useState(true);
  const [hubMode, setHubMode] = useState<'keep_all' | 'pause_low' | 'hubs_2'>('hubs_2');
  const [retentionPct, setRetentionPct] = useState(90);
  const [includeRefundDrag, setIncludeRefundDrag] = useState(false);

  const sim = useMemo(() => {
    const fixedPerStoreNight = DATA.meta.cost_sheet.night_store_cost_per_store_per_night_inr;
    const days = DATA.meta.days_post_launch; // 56
    let current8wk = 0;
    let projected8wk = 0;
    let activeStores = 0;

    const cityRows = DATA.unit_economics.breakeven_cities.map((b) => {
      const baseOpn = b.actual_orders_per_store_night;
      const refundDrag = includeRefundDrag ? 2.84 : 0; // ~22% of refund GMV/order
      const varAll = b.var_cm_all - refundDrag;
      const varCtrl = b.var_cm_ctrl - refundDrag;

      const curCity8wk = (baseOpn * varAll - fixedPerStoreNight) * 4 * days;
      current8wk += curCity8wk;

      const isLow = b.city === 'Gurugram' || b.city === 'Hyderabad';
      let stores = 4;
      let cityOrdersPerNight = baseOpn * 4;
      if (isLow && hubMode === 'pause_low') {
        stores = 0;
        cityOrdersPerNight = 0;
      } else if (isLow && hubMode === 'hubs_2') {
        stores = 2;
        cityOrdersPerNight = baseOpn * 4 * (retentionPct / 100);
      }

      activeStores += stores;
      const unitVar = restoreFee ? varCtrl : varAll;
      const projCity8wk =
        stores === 0 ? 0 : (cityOrdersPerNight * unitVar - stores * fixedPerStoreNight) * days;
      projected8wk += projCity8wk;

      return {
        city: b.city,
        stores,
        ordersPerStoreNight: stores > 0 ? cityOrdersPerNight / stores : 0,
        curCity8wk,
        projCity8wk,
        delta: projCity8wk - curCity8wk,
      };
    });

    return {
      current8wk,
      projected8wk,
      annualized: projected8wk * (52 / 8),
      swing8wk: projected8wk - current8wk,
      activeStores,
      cityRows,
    };
  }, [restoreFee, hubMode, retentionPct, includeRefundDrag]);

  const sens = DATA.unit_economics.sensitivity;
  const nightCm = includeRefundDrag ? sens.night_cm_net_refund : sens.night_cm_literal;
  const dayCm = includeRefundDrag ? sens.day_cm_net_refund : sens.day_cm_literal;

  return (
    <div className="space-y-6">
      {/* Verdict Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Night CM / Order
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-display font-bold text-rose-600 tabular-nums">
              {fmtINR(nightCm, 2)}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            vs <span className="font-semibold text-emerald-600">{fmtINR(dayCm, 2)}</span> day orders
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            8-Week Night Loss
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-display font-bold text-rose-600 tabular-nums">
              {fmtINRShort(includeRefundDrag ? sens.total_night_cm_net_refund : sens.total_night_cm_literal)}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            across <span className="font-semibold text-slate-700">{fmtNum(DATA.audit.post_launch_night)}</span> night orders
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Free Delivery Lift
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-display font-bold text-amber-600 tabular-nums">
              +14.85%
            </span>
            <span className="text-xs font-medium text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full">
              W16: −0.03%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Steep novelty decay (−4.26 pp/wk, p = 0.002)
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Night Repeat Rate
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-display font-bold text-indigo-600 tabular-nums">
              85.72%
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            7,687 / 8,968 buyers ordered 2+ times
          </p>
        </div>
      </div>

      {/* Interactive CFO Scenario Simulator */}
      <div className="bg-midnight-900 text-white rounded-2xl border border-midnight-700 p-6 shadow-xl overflow-hidden relative">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
              <Sliders className="w-3.5 h-3.5" /> Interactive P&amp;L Turnaround Simulator
            </div>
            <h2 className="text-xl font-display font-bold mt-1">
              Test the recommended fix before Week 17
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label className="flex items-center gap-2 bg-midnight-800 border border-midnight-700 px-3 py-1.5 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={includeRefundDrag}
                onChange={(e) => setIncludeRefundDrag(e.target.checked)}
                className="accent-amber-500 rounded"
              />
              <span className="text-slate-300">Deduct 22% refund margin drag</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Controls */}
          <div className="lg:col-span-5 space-y-5 bg-midnight-850/90 border border-midnight-700 rounded-xl p-5">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                1. Night Delivery Fee Policy
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setRestoreFee(false)}
                  className={`px-3 py-2.5 rounded-lg text-sm font-medium border transition ${
                    !restoreFee
                      ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                      : 'bg-midnight-800 border-midnight-700 text-slate-400 hover:text-white'
                  }`}
                >
                  Keep 50% Free
                </button>
                <button
                  onClick={() => setRestoreFee(true)}
                  className={`px-3 py-2.5 rounded-lg text-sm font-medium border transition ${
                    restoreFee
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-midnight-800 border-midnight-700 text-slate-400 hover:text-white'
                  }`}
                >
                  Restore ₹25 Fee
                </button>
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                2. Gurugram &amp; Hyderabad Footprint
              </div>
              <div className="space-y-2">
                {[
                  { id: 'keep_all', label: 'Keep all 4 stores / city (16 total)', sub: 'High fixed-cost drag' },
                  { id: 'pause_low', label: 'Pause overnight (8 stores total)', sub: 'BLR + MUM only' },
                  { id: 'hubs_2', label: 'Consolidate to 2 hubs / city (12 total)', sub: 'Recommended pilot' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setHubMode(opt.id as any)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition flex items-center justify-between ${
                      hubMode === opt.id
                        ? 'bg-amber-500/15 border-amber-400 text-white'
                        : 'bg-midnight-800 border-midnight-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-medium">{opt.label}</div>
                      <div className="text-[11px] text-slate-400">{opt.sub}</div>
                    </div>
                    {hubMode === opt.id && <CheckCircle2 className="w-4 h-4 text-amber-400" />}
                  </button>
                ))}
              </div>
            </div>

            {hubMode === 'hubs_2' && (
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-slate-400 font-medium">Hub Order Retention Assumption</span>
                  <span className="text-amber-400 font-mono font-semibold">{retentionPct}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  step={5}
                  value={retentionPct}
                  onChange={(e) => setRetentionPct(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
                <div className="flex justify-between text-[10px] text-slate-500 mt-0.5">
                  <span>50% (pessimistic)</span>
                  <span>80% (conservative)</span>
                  <span>100%</span>
                </div>
              </div>
            )}
          </div>

          {/* Live Projected Outcome */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-midnight-850 border border-midnight-700 rounded-xl p-4">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Projected 8-Wk P&amp;L</div>
                <div
                  className={`text-2xl font-display font-bold mt-1 tabular-nums ${
                    sim.projected8wk >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {sim.projected8wk >= 0 ? '+' : ''}
                  {fmtINRShort(sim.projected8wk)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">{sim.activeStores} night stores open</div>
              </div>
              <div className="bg-midnight-850 border border-midnight-700 rounded-xl p-4">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Swing vs Current</div>
                <div className="text-2xl font-display font-bold mt-1 text-amber-400 tabular-nums">
                  {sim.swing8wk >= 0 ? '+' : ''}
                  {fmtINRShort(sim.swing8wk)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">per 8-week cycle</div>
              </div>
              <div className="bg-midnight-850 border border-midnight-700 rounded-xl p-4">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Annualized Run-Rate</div>
                <div
                  className={`text-2xl font-display font-bold mt-1 tabular-nums ${
                    sim.annualized >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {sim.annualized >= 0 ? '+' : ''}
                  {fmtINRShort(sim.annualized)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">52-week projection</div>
              </div>
            </div>

            <div className="bg-midnight-850 border border-midnight-700 rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-midnight-800 text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="text-left px-4 py-2.5">City</th>
                    <th className="text-right px-3 py-2.5">Stores</th>
                    <th className="text-right px-3 py-2.5">Orders / Store-Night</th>
                    <th className="text-right px-3 py-2.5">Current 8-Wk</th>
                    <th className="text-right px-4 py-2.5">Projected 8-Wk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-midnight-700/70">
                  {sim.cityRows.map((r) => (
                    <tr key={r.city} className="hover:bg-midnight-800/50">
                      <td className="px-4 py-2.5 font-medium text-white">{r.city}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-300">{r.stores}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                        {r.stores === 0 ? '—' : r.ordersPerStoreNight.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-rose-400">
                        {fmtINRShort(r.curCity8wk)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono font-semibold ${
                          r.projCity8wk > 0
                            ? 'text-emerald-400'
                            : r.projCity8wk === 0
                            ? 'text-slate-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {r.projCity8wk > 0 ? '+' : ''}
                        {fmtINRShort(r.projCity8wk)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-slate-400">
              Assumes restoring ₹25 fee causes minimal volume loss based on Week 16 experiment lift (−0.03%, p = 0.994).
            </p>
          </div>
        </div>
      </div>



      {/* 1-Page CFO Memo (M6) */}
      <article className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden print-card">
        <div className="bg-slate-50 border-b border-slate-200 px-6 md:px-8 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-amber-700 bg-amber-100 px-2.5 py-0.5 rounded-full">
              M6 · 1-Page CFO Memo
            </span>
            <h2 className="text-2xl font-display font-bold text-slate-900 mt-2">
              Zippto Night Owl: End Free Delivery &amp; Consolidate Low-Density Hubs
            </h2>
          </div>
          <button
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
          >
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </button>
        </div>

        <div className="p-6 md:p-8 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs border-b border-slate-100 pb-5">
            <div>
              <div className="text-slate-400 uppercase font-semibold">To</div>
              <div className="font-semibold text-slate-900 mt-0.5">CFO, Zippto</div>
            </div>
            <div>
              <div className="text-slate-400 uppercase font-semibold">From</div>
              <div className="font-semibold text-slate-900 mt-0.5">Data Analyst (Gen AI)</div>
            </div>
            <div>
              <div className="text-slate-400 uppercase font-semibold">Period Analyzed</div>
              <div className="font-semibold text-slate-900 mt-0.5">3 Aug – 22 Nov 2026</div>
            </div>
            <div>
              <div className="text-slate-400 uppercase font-semibold">Decision</div>
              <div className="font-bold text-emerald-700 mt-0.5">Conditional Go (Fix &amp; Focus)</div>
            </div>
          </div>

          {/* The Decision */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-5">
            <h3 className="text-sm font-bold text-emerald-950 uppercase tracking-wider">
              The Decision
            </h3>

            <p className="mt-1.5 text-sm text-emerald-900 leading-relaxed">
              <strong>Do not shut down Night Owl nationwide.</strong> Today nights burn{' '}
              <strong>₹6.32 Lakh per 8 weeks</strong> (₹−21.52/order), but variable unit economics are healthy.
            </p>

            <p className="mt-2 text-sm text-emerald-900 leading-relaxed">
              Starting Week 17: <strong>(1)</strong> end free delivery and restore the{' '}
              <strong>₹25 night fee</strong> immediately; <strong>(2)</strong> keep all{' '}
              <strong>8 stores</strong> running in Bengaluru and Mumbai; <strong>(3)</strong>{' '}
              consolidate Gurugram and Hyderabad from 4 stores to{' '}
              <strong>2 hub stores each</strong> on a 2-week SLA pilot.
            </p>

            <p className="mt-2 text-sm text-emerald-900 leading-relaxed">
              This flips Night Owl from <strong>₹−6.32L</strong> to{' '}
              <strong>+₹2.10L</strong> per 8 weeks (+₹13.67L annualized). This represents an
              improvement of ₹8.41L over the current scenario, assuming 90% demand retention
              after consolidating Gurugram and Hyderabad stores and restoring the ₹25 delivery fee.
            </p>
          </div>

          {/* Evidence Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
              <div className="flex items-center gap-2 text-indigo-700 font-bold text-sm">
                <TrendingUp className="w-4 h-4" /> 1. Fixed Store Density Drives Loss
              </div>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Before the ₹2,300/store-night fixed cost, every night order earns{' '}
                <strong>+₹48.71 blended</strong> (<strong>+₹61.99</strong> at ₹25 fee).
                Breakeven is <strong>37.1 orders/store-night</strong> at ₹25 fee.{' '}
                <strong>Bengaluru (45.0)</strong> and <strong>Mumbai (40.1)</strong> already
                clear it; <strong>Gurugram (23.4)</strong> and{' '}
                <strong>Hyderabad (22.6)</strong> cause <strong>84%</strong> of total losses.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
              <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
                <TrendingDown className="w-4 h-4" /> 2. Free Delivery Lift Hit Zero
              </div>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Headline A/B lift looks impressive (<strong>+14.85%</strong>, p = 1.66e-10),
                driven by repeat frequency (+13.0%), not new-user conversion (+0.35 pp,
                p = 0.38). But weekly lift collapsed:{' '}
                <strong>+36.6% (W9) → +12.1% (W11) → −0.03% (W16)</strong> (slope −4.26
                pp/wk, p = 0.0022). We are giving away ₹25/order for zero incremental demand.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/50">
              <div className="flex items-center gap-2 text-amber-700 font-bold text-sm">
                <AlertTriangle className="w-4 h-4" /> 3. No Daytime "Habit" Spillover
              </div>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Growth argued nights build daytime habits. Data refutes this: night users place{' '}
                <strong>3.44 day orders</strong> vs <strong>3.44</strong> for non-night users
                (DiD −0.053, p = 0.089). The randomized free-delivery arm also shows no
                significant daytime lift (+0.95%, p = 0.275).
              </p>
            </div>
          </div>

          {/* Risks and Supporting Tabs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Key Risks &amp; Guardrails
              </h4>
              <ul className="space-y-1.5 text-xs text-slate-700">
                <li>
                  • <strong>Hub SLA risk:</strong> Fewer stores in GUR/HYD increases rider distance.
                  Abort hub pilot and pause overnight if night on-time % drops below{' '}
                  <strong>72%</strong> (currently 80.3%).
                </li>
                <li>
                  • <strong>Entitlement friction:</strong> 85.7% night repeat rate means users
                  notice fee changes. Give 7–10 days notice; restrict <code>NIGHT15</code> to
                  baskets ≥ ₹600.
                </li>
                <li>
                  • <strong>Refund leakage:</strong> Night refund rate (<strong>2.72%</strong>)
                  is 1.5× day (1.81%). Audit late/damaged SKUs before expanding peak night hours.
                </li>
              </ul>
            </div>

            <div className="flex flex-col justify-between bg-slate-50 rounded-xl p-4 border border-slate-200">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Deep-Dive Supporting Tabs
                </h4>
                <p className="text-xs text-slate-600">
                  Explore every underlying table, SQL query, and statistical test across the dashboard.
                </p>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  { id: 'dashboard', label: 'Live Dashboard' },
                  { id: 'unit_economics', label: 'Unit Economics' },
                  { id: 'experiment', label: 'A/B Readout' },
                  { id: 'questions', label: '12 SQL Answers' },
                ].map((l) => (
                  <button
                    key={l.id}
                    onClick={() => onNavigate(l.id)}
                    className="no-print inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-lg transition"
                  >
                    {l.label} <ArrowRight className="w-3 h-3" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </article>
</div>
);
};
