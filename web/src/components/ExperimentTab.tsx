import React from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  ErrorBar,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { CITY_COLORS, DATA, fmtINR, fmtNum, fmtP } from '../data';

const formatMetricVal = (val: number, fmt: string) => {
  if (fmt === 'dec4') return val.toFixed(4);
  if (fmt === 'dec3') return val.toFixed(3);
  if (fmt === 'pct2') return `${val.toFixed(2)}%`;
  if (fmt === 'inr2') return fmtINR(val, 2);
  return String(val);
};

export const ExperimentTab: React.FC = () => {
  const rand = DATA.experiment.randomization;
  const noveltyData = DATA.experiment.weekly_novelty.map((w) => ({
    ...w,
    errBand: [Number((w.lift_pct - w.lift_ci_lo).toFixed(2)), Number((w.lift_ci_hi - w.lift_pct).toFixed(2))],
    bandRange: [w.lift_ci_lo, w.lift_ci_hi],
  }));

  const checks = [
    {
      label: 'Sample Ratio Mismatch (SRM)',
      detail: `${fmtNum(rand.free_delivery_users)} FD vs ${fmtNum(rand.control_users)} Ctrl`,
      stat: `χ² = ${rand.srm_chi2}, p = ${rand.srm_p}`,
      pass: rand.srm_pass,
    },
    {
      label: 'City Distribution Balance',
      detail: 'Across all 4 launch cities',
      stat: `χ² = ${rand.city_chi2}, p = ${rand.city_p}`,
      pass: rand.city_p > 0.05,
    },
    {
      label: 'Pre-Launch Order Volume',
      detail: `${rand.pre_orders_fd.toFixed(3)} vs ${rand.pre_orders_ctrl.toFixed(3)} ord/user`,
      stat: `p = ${rand.pre_orders_p}`,
      pass: rand.pre_orders_p > 0.05,
    },
    {
      label: 'Pre-Launch GMV Balance',
      detail: `${fmtINR(rand.pre_gmv_fd, 0)} vs ${fmtINR(rand.pre_gmv_ctrl, 0)} / user`,
      stat: `p = ${rand.pre_gmv_p}`,
      pass: rand.pre_gmv_p > 0.05,
    },
    {
      label: 'Signup Tenure Balance',
      detail: `${rand.tenure_fd.toFixed(1)} vs ${rand.tenure_ctrl.toFixed(1)} days`,
      stat: `p = ${rand.tenure_p}`,
      pass: rand.tenure_p > 0.05,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Randomization Check Cards */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">1. Randomization &amp; Covariate Balance Audit</h2>
            <p className="text-xs text-slate-500">
              42,000 users assigned 28 Sep 2026 · 100% delivery-fee compliance verified (₹0 FD vs ₹25 Control at night)
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {checks.map((c) => (
            <div
              key={c.label}
              className={`rounded-xl border p-4 bg-white shadow-sm ${
                c.pass ? 'border-slate-200' : 'border-amber-300 bg-amber-50/40'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-[11px] font-bold text-slate-700 leading-tight">{c.label}</div>
                {c.pass ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                )}
              </div>
              <div className="text-xs text-slate-500 mt-2">{c.detail}</div>
              <div className={`text-[11px] font-mono font-semibold mt-1 ${c.pass ? 'text-emerald-700' : 'text-amber-700'}`}>
                {c.stat} {c.pass ? '(Pass)' : '(Flag)'}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Novelty Effect Chart (Hero Visual!) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                2. Weekly Lift &amp; Novelty Effect Decay (Night Orders / Assigned User)
              </h3>
              <p className="text-xs text-slate-500">
                Slope: <strong className="text-rose-600">{DATA.experiment.novelty_slope_pp_per_week} pp/week</strong>{' '}
                (r = {DATA.experiment.novelty_r}, p = {DATA.experiment.novelty_slope_p}) · 95% CI shaded
              </p>
            </div>
            <span className="text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-full">
              W9 +36.6% → W16 −0.03%
            </span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={noveltyData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="week_label" tick={{ fontSize: 12, fill: '#475569', fontWeight: 600 }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} domain={[-12, 52]} />
                <Tooltip
                  formatter={(v: any, name: string) =>
                    name === '95% CI' ? `[${v[0]}%, ${v[1]}%]` : `${Number(v).toFixed(2)}%`
                  }
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <ReferenceLine y={0} stroke="#0f172a" strokeWidth={1.5} />
                <ReferenceLine y={14.85} stroke="#6366f1" strokeDasharray="4 4" label={{ value: '8-wk avg +14.9%', position: 'right', fill: '#4338ca', fontSize: 10 }} />
                <Area type="monotone" dataKey="bandRange" name="95% CI" fill="#f59e0b" fillOpacity={0.18} stroke="none" />
                <Line
                  type="monotone"
                  dataKey="lift_pct"
                  name="Free Delivery Lift %"
                  stroke="#e11d48"
                  strokeWidth={3}
                  dot={{ r: 5, fill: '#e11d48', strokeWidth: 2, stroke: '#fff' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col">
          <h3 className="text-sm font-bold text-slate-900">Lift by City (8-Wk Pooled)</h3>
          <p className="text-xs text-slate-500 mb-4">Consistent positive lift, universally negative CM delta</p>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={DATA.experiment.by_city} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="city" tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${v}%`} />
                <Tooltip formatter={(v: any) => `+${Number(v).toFixed(2)}%`} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="lift_pct" name="Orders/User Lift %" radius={[5, 5, 0, 0]}>
                  {DATA.experiment.by_city.map((c) => (
                    <Cell key={c.city} fill={CITY_COLORS[c.city]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-auto space-y-1.5 pt-3 border-t border-slate-100 text-[11px]">
            {DATA.experiment.by_city.map((c) => (
              <div key={c.city} className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">{c.city}</span>
                <span className="font-mono text-slate-500">
                  {c.fd_cm_order.toFixed(1)} vs {c.ctrl_cm_order.toFixed(1)} ₹/ord
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Full ITT Metrics Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">
            3. Complete Intent-to-Treat (ITT) Experiment Scorecard
          </h3>
          <p className="text-xs text-slate-500">
            Welch two-sample t-tests with 95% confidence intervals across all 42,000 assigned users
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="text-left px-4 py-3">Metric</th>
                <th className="text-right px-3 py-3">Free Delivery</th>
                <th className="text-right px-3 py-3">Control</th>
                <th className="text-right px-3 py-3">Diff (95% CI)</th>
                <th className="text-right px-3 py-3">% Lift</th>
                <th className="text-right px-4 py-3">p-value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {DATA.experiment.metrics.map((m) => {
                const sig = m.p_val < 0.05;
                const isNegGood = m.metric.includes('CM') && m.diff < 0;
                return (
                  <tr key={m.metric} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{m.metric}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{formatMetricVal(m.treatment, m.format)}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-600">{formatMetricVal(m.control, m.format)}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                      <div className="font-semibold">{m.diff >= 0 ? '+' : ''}{formatMetricVal(m.diff, m.format)}</div>
                      <div className="text-[10px] text-slate-400">
                        [{formatMetricVal(m.ci_lo, m.format)}, {formatMetricVal(m.ci_hi, m.format)}]
                      </div>
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono font-bold ${
                        !sig ? 'text-slate-400' : isNegGood ? 'text-rose-600' : m.lift_pct > 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {m.lift_pct >= 0 ? '+' : ''}{m.lift_pct.toFixed(2)}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          sig ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {fmtP(m.p_val)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Walkthrough Question Card: Could the result be wrong? */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-700">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400 mb-2">
          <ShieldAlert className="w-4 h-4" /> Honest Uncertainty · Could This Experiment Result Be Wrong?
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-300 mt-3">
          <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700">
            <div className="font-bold text-white mb-1">1. Novelty Decay vs True Equilibrium</div>
            <p className="leading-relaxed">
              Reporting only the pooled 8-week lift (+14.85%) overstates steady-state demand. By Week 16 the
              lift reached <strong>−0.03% (p = 0.994)</strong> — yet conversely, only 8 weeks of data cannot
              completely rule out a smaller rebound if free delivery were reintroduced during peak winter/holidays.
            </p>
          </div>
          <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700">
            <div className="font-bold text-white mb-1">2. Subtle Tenure Imbalance (p = 0.0088)</div>
            <p className="leading-relaxed">
              Treatment users signed up ~3.0 days more recently than control (253.6 vs 256.6 days). While small
              in magnitude and unrelated to pre-launch orders (p = 0.83) or GMV (p = 0.53), we should run
              CUPED/regression adjustment before scaling high-stakes pricing changes.
            </p>
          </div>
          <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700">
            <div className="font-bold text-white mb-1">3. Store Capacity &amp; SUTVA Interference</div>
            <p className="leading-relaxed">
              Treatment and control share the exact same 16 night stores and 240 riders. Surge demand from free-delivery
              users in W9–W10 can slow deliveries for control users (suppressing control orders and exaggerating
              early lift) and changes allocated fixed cost per order.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
