import React from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bot, CheckCircle2, Sparkles, XCircle } from 'lucide-react';
import { DATA, fmtNum, fmtP } from '../data';

export const BonusAndAITab: React.FC = () => {
  const sp = DATA.bonus.day_spillover;
  const fc = DATA.bonus.forecast;

  const forecastData = fc.series.map((s) => ({
    ...s,
    ciBand: s.lo95 !== null && s.hi95 !== null ? [s.lo95, s.hi95] : null,
  }));

  const maxOffset = 7;

  return (
    <div className="space-y-6">
      {/* Bonus 1: Daytime Spillover */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full">
            Bonus 1 · Habit Hypothesis Test
          </span>
          <h3 className="text-base font-bold text-slate-900 mt-2">
            Do Night Users Order More During the Day?
          </h3>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
            <strong>No.</strong> Night shoppers and day-only shoppers place virtually identical daytime orders
            both before and after launch. Neither Difference-in-Differences nor the randomized A/B test supports
            Growth&apos;s daytime habit claim.
          </p>
          <div className="grid grid-cols-2 gap-3 mt-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="text-[10px] uppercase font-semibold text-slate-500">DiD Estimate</div>
              <div className="text-xl font-mono font-bold text-slate-900 mt-1">
                {sp.did_orders_per_user >= 0 ? '+' : ''}{sp.did_orders_per_user.toFixed(3)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">orders/user (p = {fmtP(sp.did_p_val)})</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="text-[10px] uppercase font-semibold text-slate-500">Causal A/B Day Lift</div>
              <div className="text-xl font-mono font-bold text-slate-900 mt-1">
                +{sp.causal_day_lift_pct.toFixed(2)}%
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">p = {fmtP(sp.causal_day_p_val)} (n.s.)</div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-1">
            Pre- vs Post-Launch Day Orders by Night Frequency Tier
          </h3>
          <p className="text-xs text-slate-500 mb-4">Even 3+ night order power-users show flat daytime orders</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sp.tiers} margin={{ top: 5, right: 10, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="night_tier" tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }} />
                <YAxis domain={[3, 3.7]} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(v: any) => Number(v).toFixed(3)} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="pre_day_orders" name="Pre-Launch Day Orders (W1–W8)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="post_day_orders" name="Post-Launch Day Orders (W9–W16)" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bonus 2: 4-Week Night Demand Forecast */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">
              Bonus 2 · 4-Week Demand Forecast
            </span>
            <h3 className="text-base font-bold text-slate-900 mt-1">
              Night Order Forecast: Weeks 17–20 (23 Nov – 20 Dec 2026)
            </h3>
            <p className="text-xs text-slate-500">
              {fc.method} · Slope: <strong>{fc.slope_orders_per_week} orders/week</strong> (R² = {fc.r_squared}, p = {fmtP(fc.p_value)})
            </p>
          </div>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={forecastData} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="week_label" tick={{ fontSize: 12, fill: '#475569', fontWeight: 600 }} />
              <YAxis domain={[2800, 4200]} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip
                formatter={(v: any, name: string) =>
                  name === '95% Prediction Band'
                    ? `[${fmtNum(Number(v[0]))}, ${fmtNum(Number(v[1]))}]`
                    : `${fmtNum(Number(v))} orders`
                }
                contentStyle={{ borderRadius: 10, fontSize: 12 }}
              />
              <ReferenceLine x="W16" stroke="#f59e0b" strokeDasharray="4 4" label={{ value: 'Forecast →', position: 'top', fill: '#b45309', fontSize: 10 }} />
              <Area type="monotone" dataKey="ciBand" name="95% Prediction Band" fill="#6366f1" fillOpacity={0.18} stroke="none" />
              <Line type="monotone" dataKey="orders" name="Actual / Forecast" stroke="#0f172a" strokeWidth={2.5} dot={{ r: 4 }} />
              <Line type="monotone" dataKey="fitted" name="Trend Fit" stroke="#f59e0b" strokeWidth={1.8} strokeDasharray="5 5" dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
          {fc.series
            .filter((s) => s.type === 'forecast')
            .map((s) => (
              <div key={s.week_label} className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs">
                <div className="font-bold text-slate-900">
                  {s.week_label} <span className="font-normal text-slate-400">({s.week_start})</span>
                </div>
                <div className="text-lg font-mono font-bold text-indigo-700 mt-0.5">{fmtNum(s.orders)}</div>
                <div className="text-[10px] text-slate-500">
                  95% PI: {fmtNum(s.lo95 || 0)} – {fmtNum(s.hi95 || 0)}
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Night Cohort Retention Heatmap */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm overflow-x-auto">
        <h3 className="text-sm font-bold text-slate-900 mb-1">Night Shopper Cohort Retention Heatmap (W9–W16)</h3>
        <p className="text-xs text-slate-500 mb-4">% of first-time night cohort returning in subsequent weeks</p>
        <table className="w-full text-xs border-separate border-spacing-1">
          <thead>
            <tr className="text-[10px] uppercase text-slate-500">
              <th className="text-left px-2 py-1">Cohort</th>
              <th className="text-right px-2 py-1">Users</th>
              {Array.from({ length: maxOffset + 1 }, (_, i) => (
                <th key={i} className="text-center px-2 py-1">+{i}w</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DATA.bonus.cohorts.map((coh) => (
              <tr key={coh.cohort}>
                <td className="font-mono font-bold text-slate-900 px-2 py-1">{coh.cohort}</td>
                <td className="text-right font-mono text-slate-500 px-2 py-1">{fmtNum(coh.size)}</td>
                {Array.from({ length: maxOffset + 1 }, (_, offset) => {
                  const cell = coh.retention.find((r) => r.offset === offset);
                  if (!cell) return <td key={offset} className="px-2 py-1.5" />;
                  const alpha = offset === 0 ? 0.9 : Math.min(0.85, Math.max(0.1, cell.pct / 55));
                  const isDark = alpha > 0.45;
                  return (
                    <td
                      key={offset}
                      className={`text-center font-mono font-semibold rounded-md px-2 py-1.5 ${
                        isDark ? 'text-white' : 'text-slate-800'
                      }`}
                      style={{ backgroundColor: `rgba(99, 102, 241, ${alpha})` }}
                      title={`${coh.cohort} → W${cell.week}: ${cell.active} users (${cell.pct}%)`}
                    >
                      {cell.pct.toFixed(1)}%
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* M7: AI Judgment */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">M7 · AI Judgment Log</span>
            <h3 className="text-base font-bold text-slate-900">Where AI Helped, How We Checked It &amp; Where It Was Wrong</h3>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="flex items-center gap-1.5 font-bold text-emerald-900 mb-2">
              <Sparkles className="w-4 h-4 text-emerald-600" /> Where AI Helped
            </div>
            <ul className="space-y-1.5 text-emerald-950/80 leading-relaxed">
              <li>• Profiled 340,249 rows across 9 messy tables in seconds, surfacing the <code>legacy_pos</code> UTC flag and 9 city spelling aliases.</li>
              <li>• Wrote the full SQL pipeline, Welch t-test / CI experiment harness, and novelty regression cleanly.</li>
              <li>• Built this zero-login interactive dashboard, P&amp;L simulator, and data-grounded chat assistant.</li>
            </ul>
          </div>

          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
            <div className="flex items-center gap-1.5 font-bold text-indigo-900 mb-2">
              <CheckCircle2 className="w-4 h-4 text-indigo-600" /> How We Verified It
            </div>
            <ul className="space-y-1.5 text-indigo-950/80 leading-relaxed">
              <li>• Enforced hard data invariants: <strong>0</strong> orphan refunds, <strong>0</strong> store-city mismatches, and <strong>₹20,60,800</strong> exact store-cost sum (896 × ₹2,300).</li>
              <li>• Verified <strong>100%</strong> experiment delivery-fee compliance (₹0 FD vs ₹25 Ctrl at night; ₹15 day).</li>
              <li>• Checked refund sensitivity 3 ways (literal, 22% margin drag, 100% GMV deduction).</li>
            </ul>
          </div>

          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
            <div className="flex items-center gap-1.5 font-bold text-rose-900 mb-2">
              <XCircle className="w-4 h-4 text-rose-600" /> Specific Places AI Was Wrong
            </div>
            <ul className="space-y-1.5 text-rose-950/80 leading-relaxed">
              <li>• <strong>Exact dedup trap:</strong> Naive <code>drop_duplicates()</code> caught only <strong>1,133</strong> rows, missing <strong>2,569</strong> cross-system/alias duplicate <code>order_id</code>s.</li>
              <li>• <strong>Refund suffix miss:</strong> Initial join reported 10,005 orphan refunds until inspecting the <code>-R</code> suffix.</li>
              <li>• <strong>Draft math slip:</strong> Hardcoded Q2 summary initially read ₹3.40 Cr instead of actual <strong>₹3.21 Cr</strong> — caught &amp; replaced with live dataframe formatting.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
