import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckCircle2, Clock, CopyCheck, MapPin, ShieldCheck } from 'lucide-react';
import { CITY_COLORS, DATA, fmtNum } from '../data';

export const DataQualityTab: React.FC = () => {
  const a = DATA.audit;

  const nonCanonicalVariants = a.city_variants
    .filter((v) => v.is_noncanonical)
    .sort((x, y) => y.rows - x.rows);

  const issueCards = [
    {
      icon: CopyCheck,
      title: 'Duplicate Order Rows',
      count: `${fmtNum(a.dup_rows_removed)} removed`,
      color: 'text-rose-600 bg-rose-50 border-rose-200',
      detail: `${fmtNum(a.exact_dups)} exact duplicates + ${fmtNum(a.non_exact_dups)} cross-system duplicates differing ONLY in city spelling or UTC/IST source format. (3,685 non-test + 17 test dupes.)`,
    },
    {
      icon: Clock,
      title: 'UTC vs IST Mixed Timestamps',
      count: `${fmtNum(a.utc_rows_raw)} raw rows`,
      color: 'text-amber-700 bg-amber-50 border-amber-200',
      detail: `100% of legacy_pos rows end in 'Z' (UTC). Shifting +05:30 prevents ${fmtNum(a.utc_shift_total_post)} post-launch delivered orders from switching between night and day.`,
    },
    {
      icon: MapPin,
      title: 'Non-Canonical City Spellings',
      count: `${fmtNum(a.non_canonical_city_rows)} rows fixed`,
      color: 'text-indigo-700 bg-indigo-50 border-indigo-200',
      detail: 'Mapped 9 messy variants (Bombay, mumbai, Bangalore, BLR, bengaluru , Gurgaon, gurugram, Hyd, hyderabad ) to 4 canonical names. 0 store-city mismatches post-clean.',
    },
    {
      icon: AlertCircle,
      title: 'Negative Refund Rows',
      count: `${fmtNum(a.clean_refunded)} unique rows`,
      color: 'text-sky-700 bg-sky-50 border-sky-200',
      detail: "Refund order_ids carry a '-R' suffix (e.g. O0306630-R). Stripping '-R' links 100% to DELIVERED orders (0 orphans, avg refund = 60% of original GMV).",
    },
    {
      icon: ShieldCheck,
      title: 'QA Test Orders',
      count: `${fmtNum(a.test_rows_dedup)} unique removed`,
      color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      detail: `${fmtNum(a.test_rows_raw)} raw rows flagged is_test = TRUE (customer_id = 'C_TEST_QA'; 870 delivered, 30 cancelled after deduplication).`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Issue Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {issueCards.map((ic) => {
          const Icon = ic.icon;
          return (
            <div key={ic.title} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${ic.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-xs font-mono font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-full">
                  {ic.count}
                </span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 mt-3">{ic.title}</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{ic.detail}</p>
            </div>
          );
        })}

        {/* Integrity Pass Card */}
        <div className="bg-emerald-950 text-emerald-50 rounded-2xl border border-emerald-800 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <CheckCircle2 className="w-4 h-4" /> Post-Clean Invariants Verified
            </div>
            <ul className="mt-3 space-y-2 text-xs text-emerald-100/90">
              <li>• Orphan refund rows: <strong>0</strong></li>
              <li>• Store ↔ Order city mismatches: <strong>0</strong></li>
              <li>• Customer ↔ Order city mismatches: <strong>0</strong></li>
              <li>• Zero-order store-nights: <strong>0 / 896</strong></li>
              <li>• Experiment fee compliance: <strong>100.0%</strong></li>
            </ul>
          </div>
          <div className="mt-3 pt-3 border-t border-emerald-800 text-[11px] font-mono text-emerald-300">
            Final clean delivered: {fmtNum(a.clean_delivered)}
          </div>
        </div>
      </div>

      {/* Cleaning Funnel Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">End-to-End Cleaning Pipeline (Before &amp; After Counts)</h3>
          <p className="text-xs text-slate-500">Every row accounted for from raw ingestion to final analytical table</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="text-left px-5 py-3">Pipeline Step</th>
                <th className="text-right px-3 py-3">Rows In</th>
                <th className="text-right px-3 py-3">Delta</th>
                <th className="text-right px-3 py-3">Rows Out</th>
                <th className="text-left px-5 py-3">Details &amp; Fix</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {a.pipeline_steps.map((s, idx) => (
                <tr key={s.step} className={idx === a.pipeline_steps.length - 1 ? 'bg-indigo-50/50 font-semibold' : 'hover:bg-slate-50'}>
                  <td className="px-5 py-3 font-semibold text-slate-900">{s.step}</td>
                  <td className="px-3 py-3 text-right font-mono text-slate-600">{fmtNum(s.rows_in)}</td>
                  <td className={`px-3 py-3 text-right font-mono font-bold ${s.delta < 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                    {s.delta < 0 ? fmtNum(s.delta) : '—'}
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-bold text-slate-900">{fmtNum(s.rows_out)}</td>
                  <td className="px-5 py-3 text-slate-600">{s.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* UTC Shift Spotlight + City Spelling Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">9 Non-Canonical City Aliases Fixed ({fmtNum(a.non_canonical_city_rows)} raw rows)</h3>
          <p className="text-xs text-slate-500 mb-4">Whitespace, casing, and legacy city names standardized to 4 canonical names</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={nonCanonicalVariants} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="city" tick={{ fontSize: 11, fill: '#334155', fontFamily: 'JetBrains Mono' }} width={95} />
                <Tooltip formatter={(v: any) => `${fmtNum(Number(v))} rows`} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="rows" name="Raw Rows" radius={[0, 5, 5, 0]}>
                  {nonCanonicalVariants.map((v) => (
                    <Cell key={v.city} fill={CITY_COLORS[v.canonical] || '#64748b'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-midnight-900 text-white rounded-2xl border border-midnight-700 p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Why UTC → IST Matters Most at Midnight
            </div>
            <h3 className="text-lg font-display font-bold mt-1">
              {fmtNum(a.utc_shift_total_post)} post-launch delivered orders change period if UTC is ignored!
            </h3>
            <p className="text-xs text-slate-300 mt-2 leading-relaxed">
              <code>legacy_pos</code> stamps <strong>{fmtNum(a.utc_rows_raw)}</strong> raw rows in UTC (+05:30 behind IST).
              A 01:30 AM IST night order appears as 20:00 UTC the previous evening — silently vanishing from night metrics.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 mt-5">
            <div className="bg-midnight-800 border border-midnight-700 rounded-xl p-3.5">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">False Night (If Untreated)</div>
              <div className="text-2xl font-mono font-bold text-rose-400 mt-1">
                {fmtNum(a.utc_shift_false_night_post)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Actually morning (05:30–09:29 IST)</div>
            </div>
            <div className="bg-midnight-800 border border-midnight-700 rounded-xl p-3.5">
              <div className="text-[10px] uppercase text-slate-400 font-semibold">Missed Night (If Untreated)</div>
              <div className="text-2xl font-mono font-bold text-amber-400 mt-1">
                {fmtNum(a.utc_shift_missed_night_post)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Actually night (00:00–03:59 IST)</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
