import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpDown, Filter, RotateCcw } from 'lucide-react';
import { CITY_COLORS, DATA, fmtINR, fmtINRShort, fmtNum } from '../data';

export const DashboardTab: React.FC = () => {
  const [city, setCity] = useState<string>('ALL');
  const [band, setBand] = useState<string>('ALL');
  const [weekScope, setWeekScope] = useState<string>('POST'); // POST | ALL | PRE | W9..W16
  const [expGroup, setExpGroup] = useState<string>('ALL');
  const [cmBasis, setCmBasis] = useState<'literal' | 'net_refund'>('literal');
  const [storeSort, setStoreSort] = useState<'cm' | 'orders' | 'opn' | 'ontime'>('cm');
  const [drillCity, setDrillCity] = useState<string>('ALL');

  const filteredCube = useMemo(() => {
    return DATA.cube.filter((r) => {
      if (city !== 'ALL' && r.city !== city) return false;
      if (band !== 'ALL' && r.band !== band) return false;
      if (expGroup !== 'ALL' && r.grp !== expGroup) return false;
      if (weekScope === 'POST' && r.post !== 1) return false;
      if (weekScope === 'PRE' && r.post !== 0) return false;
      if (weekScope.startsWith('W')) {
        const w = Number(weekScope.slice(1));
        if (r.week !== w) return false;
      }
      return true;
    });
  }, [city, band, weekScope, expGroup]);

  const kpis = useMemo(() => {
    const s = filteredCube.reduce(
      (acc, r) => {
        acc.orders += r.orders;
        acc.gmv += r.gmv;
        acc.netGmv += r.net_gmv;
        acc.ref += r.ref;
        acc.cm += cmBasis === 'literal' ? r.cm : r.cm_net;
        acc.ontime += r.ontime;
        acc.custs += r.custs;
        return acc;
      },
      { orders: 0, gmv: 0, netGmv: 0, ref: 0, cm: 0, ontime: 0, custs: 0 }
    );
    const periodKey =
      band === '00-04 Night' ? 'Night' : band === 'ALL' ? 'ALL' : 'Day';
    const repObj = DATA.repeat_lookup[`${city}|${periodKey}|${expGroup}`];
    return {
      orders: s.orders,
      netGmv: s.netGmv,
      aov: s.orders ? s.gmv / s.orders : 0,
      cmPerOrder: s.orders ? s.cm / s.orders : 0,
      totalCm: s.cm,
      onTimePct: s.orders ? (s.ontime / s.orders) * 100 : 0,
      refundPct: s.gmv ? (s.ref / s.gmv) * 100 : 0,
      repeatPct: repObj ? repObj.repeat_pct : 0,
      repeatNote:
        band !== 'ALL' && band !== '00-04 Night'
          ? `${periodKey} period avg`
          : weekScope === 'POST'
          ? 'Exact post-launch'
          : 'Post-launch ref',
    };
  }, [filteredCube, city, band, expGroup, weekScope, cmBasis]);

  const weeklySeries = useMemo(() => {
    const map = new Map<number, { week: number; label: string; orders: number; cm: number; gmv: number; ontime: number }>();
    for (const r of DATA.cube) {
      if (city !== 'ALL' && r.city !== city) continue;
      if (band !== 'ALL' && r.band !== band) continue;
      if (expGroup !== 'ALL' && r.grp !== expGroup) continue;
      const cur = map.get(r.week) || { week: r.week, label: `W${r.week}`, orders: 0, cm: 0, gmv: 0, ontime: 0 };
      cur.orders += r.orders;
      cur.cm += cmBasis === 'literal' ? r.cm : r.cm_net;
      cur.gmv += r.net_gmv;
      cur.ontime += r.ontime;
      map.set(r.week, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => a.week - b.week)
      .map((x) => ({
        ...x,
        cmPerOrder: x.orders ? Number((x.cm / x.orders).toFixed(2)) : 0,
        onTimePct: x.orders ? Number(((x.ontime / x.orders) * 100).toFixed(1)) : 0,
      }));
  }, [city, band, expGroup, cmBasis]);

  const hourlySeries = useMemo(() => {
    const map = new Map<number, { hour: string; h: number; orders: number; cm: number }>();
    for (const r of DATA.hourly) {
      if (city !== 'ALL' && r.city !== city) continue;
      if (expGroup !== 'ALL' && r.grp !== expGroup) continue;
      const cur = map.get(r.h) || { hour: `${String(r.h).padStart(2, '0')}:00`, h: r.h, orders: 0, cm: 0 };
      cur.orders += r.orders;
      cur.cm += cmBasis === 'literal' ? r.cm : r.cm_net;
      map.set(r.h, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => a.h - b.h)
      .map((x) => ({
        ...x,
        cmPerOrder: x.orders ? Number((x.cm / x.orders).toFixed(2)) : 0,
      }));
  }, [city, expGroup, cmBasis]);

  const citySeries = useMemo(() => {
    const map = new Map<string, { city: string; orders: number; netGmv: number; cm: number }>();
    for (const r of filteredCube) {
      const cur = map.get(r.city) || { city: r.city, orders: 0, netGmv: 0, cm: 0 };
      cur.orders += r.orders;
      cur.netGmv += r.net_gmv;
      cur.cm += cmBasis === 'literal' ? r.cm : r.cm_net;
      map.set(r.city, cur);
    }
    return Array.from(map.values())
      .map((x) => ({
        ...x,
        cmPerOrder: x.orders ? Number((x.cm / x.orders).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.netGmv - a.netGmv);
  }, [filteredCube, cmBasis]);

  const storesList = useMemo(() => {
    const activeCity = drillCity !== 'ALL' ? drillCity : city;
    return DATA.unit_economics.stores_night
      .filter((s) => activeCity === 'ALL' || s.city_clean === activeCity)
      .slice()
      .sort((a, b) => {
        if (storeSort === 'cm') {
          const av = cmBasis === 'literal' ? a.cm_literal_per_order : a.cm_net_refund_per_order;
          const bv = cmBasis === 'literal' ? b.cm_literal_per_order : b.cm_net_refund_per_order;
          return av - bv;
        }
        if (storeSort === 'orders') return b.orders - a.orders;
        if (storeSort === 'opn') return b.orders_per_night - a.orders_per_night;
        return b.on_time_pct - a.on_time_pct;
      });
  }, [city, drillCity, storeSort, cmBasis]);

  const resetFilters = () => {
    setCity('ALL');
    setBand('ALL');
    setWeekScope('POST');
    setExpGroup('ALL');
    setDrillCity('ALL');
  };

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">
            <Filter className="w-3.5 h-3.5" /> Filters
          </div>

          <select
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setDrillCity('ALL');
            }}
            className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            <option value="ALL">All Cities (4)</option>
            {DATA.meta.cities.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={band}
            onChange={(e) => setBand(e.target.value)}
            className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            <option value="ALL">All Hour Bands</option>
            {DATA.meta.band_order.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>

          <select
            value={weekScope}
            onChange={(e) => setWeekScope(e.target.value)}
            className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            <option value="POST">Since Launch (W9–W16)</option>
            <option value="ALL">All 16 Weeks (W1–W16)</option>
            <option value="PRE">Pre-Launch (W1–W8)</option>
            {[9, 10, 11, 12, 13, 14, 15, 16].map((w) => (
              <option key={w} value={`W${w}`}>Week {w}</option>
            ))}
          </select>

          <select
            value={expGroup}
            onChange={(e) => setExpGroup(e.target.value)}
            className="text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            <option value="ALL">All Experiment Groups</option>
            <option value="free_delivery">Free Delivery (₹0 Night)</option>
            <option value="control">Control (₹25 Night)</option>
          </select>

          <div className="flex items-center bg-slate-100 rounded-lg p-0.5 text-[11px] font-semibold ml-auto">
            <button
              onClick={() => setCmBasis('literal')}
              className={`px-2.5 py-1.5 rounded-md transition ${
                cmBasis === 'literal' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Cost Sheet Literal
            </button>
            <button
              onClick={() => setCmBasis('net_refund')}
              className={`px-2.5 py-1.5 rounded-md transition ${
                cmBasis === 'net_refund' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Net of Refund Drag
            </button>
          </div>

          <button
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 px-2.5 py-2"
            title="Reset all filters"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {[
          { label: 'Delivered Orders', val: fmtNum(kpis.orders), sub: `${kpis.refundPct.toFixed(2)}% refund GMV` },
          { label: 'Net GMV', val: fmtINRShort(kpis.netGmv), sub: 'GMV minus refunds' },
          { label: 'AOV (GMV)', val: fmtINR(kpis.aov, 2), sub: 'Gross basket avg' },
          {
            label: 'CM / Order',
            val: fmtINR(kpis.cmPerOrder, 2),
            sub: `${fmtINRShort(kpis.totalCm)} total`,
            color: kpis.cmPerOrder >= 0 ? 'text-emerald-600' : 'text-rose-600',
          },
          { label: 'Repeat Rate', val: `${kpis.repeatPct.toFixed(2)}%`, sub: kpis.repeatNote },
          {
            label: 'On-Time %',
            val: `${kpis.onTimePct.toFixed(2)}%`,
            sub: band === '00-04 Night' ? '15-min SLA' : '10m day / 15m night',
          },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {k.label}
            </div>
            <div className={`text-xl font-display font-bold mt-1.5 tabular-nums ${k.color || 'text-slate-900'}`}>
              {k.val}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Weekly Orders &amp; CM / Order (W1–W16)</h3>
              <p className="text-xs text-slate-500">Night Owl launched Week 9 (28 Sep 2026)</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={weeklySeries} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip
                  formatter={(v: any, name: string) =>
                    name === 'Orders' ? fmtNum(Number(v)) : fmtINR(Number(v), 2)
                  }
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <ReferenceLine x="W9" yAxisId="left" stroke="#f59e0b" strokeDasharray="4 4" label={{ value: 'Launch', position: 'top', fill: '#b45309', fontSize: 10 }} />
                <ReferenceLine y={0} yAxisId="right" stroke="#94a3b8" strokeDasharray="2 2" />
                <Bar yAxisId="left" dataKey="orders" name="Orders" fill="#1e293b" radius={[4, 4, 0, 0]} maxBarSize={26} />
                <Line yAxisId="right" type="monotone" dataKey="cmPerOrder" name="CM / Order" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-900">Hourly Contribution Margin Profile (Post-Launch IST)</h3>
            <p className="text-xs text-slate-500">
              00:00–03:59 is deeply negative; shoulder &amp; daytime hours earn ₹79–₹101/order
            </p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlySeries} margin={{ top: 10, right: 10, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="hour" tick={{ fontSize: 10, fill: '#64748b' }} interval={1} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip
                  formatter={(v: any, name: string) =>
                    name === 'CM / Order' ? fmtINR(Number(v), 2) : fmtNum(Number(v))
                  }
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <ReferenceLine y={0} stroke="#475569" />
                <Bar dataKey="cmPerOrder" name="CM / Order" radius={[4, 4, 0, 0]}>
                  {hourlySeries.map((entry) => (
                    <Cell
                      key={entry.h}
                      fill={entry.cmPerOrder < 0 ? '#f43f5e' : entry.h >= 22 ? '#f59e0b' : '#10b981'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* City Drill-Down + Store Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">City Comparison (Click to Drill Down)</h3>
              <p className="text-xs text-slate-500">Net GMV and CM / Order for current filters</p>
            </div>
            {drillCity !== 'ALL' && (
              <button
                onClick={() => setDrillCity('ALL')}
                className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-1 rounded-md"
              >
                Clear: {drillCity}
              </button>
            )}
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={citySeries} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => fmtINRShort(v)} />
                <YAxis type="category" dataKey="city" tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }} width={80} />
                <Tooltip
                  formatter={(v: any) => fmtINRShort(Number(v))}
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Bar
                  dataKey="netGmv"
                  name="Net GMV"
                  radius={[0, 6, 6, 0]}
                  cursor="pointer"
                  onClick={(d: any) => setDrillCity(d.city === drillCity ? 'ALL' : d.city)}
                >
                  {citySeries.map((c) => (
                    <Cell
                      key={c.city}
                      fill={CITY_COLORS[c.city] || '#64748b'}
                      fillOpacity={drillCity === 'ALL' || drillCity === c.city ? 1 : 0.35}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {citySeries.map((c) => (
              <button
                key={c.city}
                onClick={() => setDrillCity(c.city === drillCity ? 'ALL' : c.city)}
                className={`text-left p-2.5 rounded-lg border text-xs transition ${
                  drillCity === c.city ? 'border-amber-400 bg-amber-50' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="font-semibold text-slate-900">{c.city}</div>
                <div className={`font-mono font-bold mt-0.5 ${c.cmPerOrder >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {fmtINR(c.cmPerOrder, 2)}/ord
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Night-Enabled Store Drill-Down ({storesList.length} Stores)
              </h3>
              <p className="text-xs text-slate-500">
                Post-launch night performance (00:00–04:00 IST) · Only SBEN01 is currently CM+ blended
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px]">
              <ArrowUpDown className="w-3 h-3 text-slate-400" />
              {[
                { id: 'cm', label: 'CM/ord' },
                { id: 'opn', label: 'Orders/Night' },
                { id: 'ontime', label: 'On-Time %' },
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => setStoreSort(s.id as any)}
                  className={`px-2 py-1 rounded font-semibold ${
                    storeSort === s.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] sticky top-0">
                <tr>
                  <th className="text-left px-4 py-2.5">Store</th>
                  <th className="text-left px-3 py-2.5">City</th>
                  <th className="text-right px-3 py-2.5">Orders</th>
                  <th className="text-right px-3 py-2.5">Ord/Night</th>
                  <th className="text-right px-3 py-2.5">AOV</th>
                  <th className="text-right px-3 py-2.5">On-Time</th>
                  <th className="text-right px-4 py-2.5">CM / Ord</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {storesList.map((s) => {
                  const cmVal = cmBasis === 'literal' ? s.cm_literal_per_order : s.cm_net_refund_per_order;
                  return (
                    <tr key={s.store_id} className="hover:bg-slate-50">
                      <td className="px-4 py-2 font-mono font-semibold text-slate-900">{s.store_id}</td>
                      <td className="px-3 py-2 text-slate-600">{s.city_clean}</td>
                      <td className="px-3 py-2 text-right font-mono text-slate-700">{fmtNum(s.orders)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-slate-800">
                        {s.orders_per_night.toFixed(1)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-600">{fmtINR(s.aov, 0)}</td>
                      <td className="px-3 py-2 text-right font-mono text-slate-600">{s.on_time_pct.toFixed(1)}%</td>
                      <td className="px-4 py-2 text-right font-mono font-bold">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full ${
                            cmVal >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {fmtINR(cmVal, 2)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
