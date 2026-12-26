import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DATA, fmtINR, fmtINRShort, fmtNum } from '../data';

export const UnitEconomicsTab: React.FC = () => {
  const bands = DATA.unit_economics.by_band;
  const sens = DATA.unit_economics.sensitivity;

  const waterfallData = useMemo(() => {
    const night = bands.find((b) => b.band === '00-04 Night')!;
    const day = bands.find((b) => b.band === '17-22 Evening Peak')!;
    return [
      { step: 'Goods Margin (22%)', Night: Number(night.goods_margin.toFixed(2)), DayPeak: Number(day.goods_margin.toFixed(2)) },
      { step: '+ Delivery Fee', Night: Number(night.delivery_fee.toFixed(2)), DayPeak: Number(day.delivery_fee.toFixed(2)) },
      { step: '− Rider Cost', Night: -night.rider_cost, DayPeak: -day.rider_cost },
      { step: '− Packaging', Night: -night.packaging_cost, DayPeak: -day.packaging_cost },
      { step: '− Night Store Cost', Night: -Number(night.store_cost.toFixed(2)), DayPeak: 0 },
      { step: '= Final CM / Order', Night: Number(night.cm_literal.toFixed(2)), DayPeak: Number(day.cm_literal.toFixed(2)) },
    ];
  }, [bands]);

  const breakevenChart = useMemo(() => {
    return DATA.unit_economics.breakeven_cities.map((b) => ({
      city: b.city,
      Actual: b.actual_orders_per_store_night,
      'BE @ ₹25 Fee': b.be_ctrl,
      'BE @ ₹0 Free': b.be_fd,
    }));
  }, []);

  return (
    <div className="space-y-6">
      {/* Margin Build-Up Comparison Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-rose-600">
            Night · Free Delivery (₹0 Fee)
          </div>
          <div className="text-3xl font-display font-bold text-rose-600 mt-2 tabular-nums">
            {fmtINR(DATA.experiment.metrics.find((m) => m.metric.includes('CM / Order (cost_sheet)'))!.treatment, 2)}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Variable CM +₹37.26 · Needs <strong className="text-slate-800">61.7 ord/store-night</strong> to break even
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-600">
            Night · Control (₹25 Fee)
          </div>
          <div className="text-3xl font-display font-bold text-amber-600 mt-2 tabular-nums">
            {fmtINR(DATA.experiment.metrics.find((m) => m.metric.includes('CM / Order (cost_sheet)'))!.control, 2)}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Variable CM +₹61.99 · Needs <strong className="text-slate-800">37.1 ord/store-night</strong> to break even
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
            Daytime Average (06–24 IST)
          </div>
          <div className="text-3xl font-display font-bold text-emerald-600 mt-2 tabular-nums">
            {fmtINR(sens.day_cm_literal, 2)}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            ₹34–42 rider cost, zero night store overhead · <strong className="text-slate-800">{fmtINRShort(sens.total_day_cm_literal)}</strong> / 8 wks
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">
            Per-Order Contribution Margin Build-Up: Night vs Evening Peak
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Every rupee from 22% goods margin down to fixed ₹2,300/store-night cost allocation
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfallData} margin={{ top: 10, right: 10, left: -10, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="step" tick={{ fontSize: 10, fill: '#475569' }} interval={0} angle={-12} textAnchor="end" height={46} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip formatter={(v: any) => fmtINR(Number(v), 2)} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={0} stroke="#475569" />
                <Bar dataKey="Night" name="00–04 Night" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="DayPeak" name="17–22 Evening Peak" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">
            Orders / Store-Night: Actual vs Breakeven Threshold
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            BLR (45.0) &amp; MUM (40.1) already beat the ₹25-fee breakeven (37.1); GUR &amp; HYD fall short
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={breakevenChart} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="city" tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Actual" fill="#6366f1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="BE @ ₹25 Fee" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="BE @ ₹0 Free" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full Unit Economics Table by Hour Band */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">Unit Economics by Hour Band (Post-Launch, W9–W16)</h3>
          <p className="text-xs text-slate-500">
            Formula: 22% × (GMV − Discount) + Delivery Fee − Rider Cost − ₹7 Packaging − Night Store Cost (₹2,300 × 896 store-nights = ₹20.61L)
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="text-left px-4 py-3">Hour Band</th>
                <th className="text-right px-3 py-3">Orders</th>
                <th className="text-right px-3 py-3">Share</th>
                <th className="text-right px-3 py-3">AOV</th>
                <th className="text-right px-3 py-3">Discount</th>
                <th className="text-right px-3 py-3">Del. Fee</th>
                <th className="text-right px-3 py-3">Net Rev</th>
                <th className="text-right px-3 py-3">Rider</th>
                <th className="text-right px-3 py-3">Store Cost</th>
                <th className="text-right px-3 py-3">CM (Literal)</th>
                <th className="text-right px-3 py-3">CM (Net Ref)</th>
                <th className="text-right px-4 py-3">On-Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bands.map((b) => (
                <tr key={b.band} className={b.band === '00-04 Night' ? 'bg-rose-50/40 font-medium' : 'hover:bg-slate-50'}>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{b.band}</td>
                  <td className="px-3 py-2.5 text-right font-mono">{fmtNum(b.orders)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-500">{b.share_pct}%</td>
                  <td className="px-3 py-2.5 text-right font-mono">{fmtINR(b.aov, 2)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-600">{fmtINR(b.discount, 2)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-600">{fmtINR(b.delivery_fee, 2)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-800">{fmtINR(b.net_revenue, 2)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-rose-600">−{fmtINR(b.rider_cost, 0)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-rose-600">
                    {b.store_cost > 0 ? `−${fmtINR(b.store_cost, 2)}` : '—'}
                  </td>
                  <td className={`px-3 py-2.5 text-right font-mono font-bold ${b.cm_literal < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {fmtINR(b.cm_literal, 2)}
                  </td>
                  <td className={`px-3 py-2.5 text-right font-mono ${b.cm_net_refund < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {fmtINR(b.cm_net_refund, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-700">{b.on_time_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Refund Sensitivity + Promo Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Refund Treatment Sensitivity Check</h3>
          <p className="text-xs text-slate-500 mb-4">
            Regardless of how refunds are accounted for, the night-loss conclusion holds identically.
          </p>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="text-left px-3 py-2.5">CM Definition</th>
                <th className="text-right px-3 py-2.5">Night / Ord</th>
                <th className="text-right px-3 py-2.5">Day / Ord</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-3 py-2.5 font-medium text-slate-800">Literal <code>cost_sheet.json</code> (pre-refund)</td>
                <td className="px-3 py-2.5 text-right font-mono font-bold text-rose-600">{fmtINR(sens.night_cm_literal, 2)}</td>
                <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-700">{fmtINR(sens.day_cm_literal, 2)}</td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-medium text-slate-800">Net of 22% refund margin drag (recommended)</td>
                <td className="px-3 py-2.5 text-right font-mono font-bold text-rose-600">{fmtINR(sens.night_cm_net_refund, 2)}</td>
                <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-700">{fmtINR(sens.day_cm_net_refund, 2)}</td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-medium text-slate-800">Conservative (100% refunded GMV deducted)</td>
                <td className="px-3 py-2.5 text-right font-mono font-bold text-rose-600">{fmtINR(sens.night_cm_full_refund, 2)}</td>
                <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-700">{fmtINR(sens.day_cm_full_refund, 2)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Promo Code Impact (Post-Launch)</h3>
          <p className="text-xs text-slate-500 mb-4">
            <code>NIGHT15</code> applies exclusively at night (18.1% of night orders); <code>SAVE15</code> is day-only.
          </p>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="text-left px-3 py-2.5">Period / Code</th>
                <th className="text-right px-3 py-2.5">Orders</th>
                <th className="text-right px-3 py-2.5">Share</th>
                <th className="text-right px-3 py-2.5">Avg Disc</th>
                <th className="text-right px-3 py-2.5">CM / Ord</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {DATA.unit_economics.promo_summary.map((p) => (
                <tr key={`${p.period}-${p.promo_code}`}>
                  <td className="px-3 py-2.5 font-medium text-slate-800">
                    <span className="text-slate-400">{p.period} ·</span>{' '}
                    <code className="bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">{p.promo_code}</code>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">{fmtNum(p.orders)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-500">{p.share_pct}%</td>
                  <td className="px-3 py-2.5 text-right font-mono text-slate-700">{fmtINR(p.avg_discount, 2)}</td>
                  <td className={`px-3 py-2.5 text-right font-mono font-bold ${p.avg_cm_literal < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {fmtINR(p.avg_cm_literal, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
