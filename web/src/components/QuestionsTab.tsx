import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Code2, Copy, Search } from 'lucide-react';
import { DATA } from '../data';

export const QuestionsTab: React.FC = () => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [expanded, setExpanded] = useState<Record<number, boolean>>({ 1: true, 6: true, 12: true });
  const [copiedNum, setCopiedNum] = useState<number | null>(null);

  const categories = ['ALL', 'Cleaning', 'Revenue', 'Volume', 'Operations', 'Unit Economics', 'Retention', 'Quality', 'Experiment'];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DATA.questions.filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q) ||
        item.sql.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  const handleCopy = (num: number, sql: string) => {
    navigator.clipboard.writeText(sql);
    setCopiedNum(num);
    setTimeout(() => setCopiedNum(null), 1500);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search questions, answers, or SQL..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                category === c
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map((item) => {
          const isOpen = !!expanded[item.num];
          return (
            <div key={item.num} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <button
                onClick={() => setExpanded((prev) => ({ ...prev, [item.num]: !prev[item.num] }))}
                className="w-full text-left px-5 py-4 flex items-start justify-between gap-4 hover:bg-slate-50/70 transition"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="shrink-0 w-8 h-8 rounded-lg bg-midnight-900 text-amber-400 font-mono font-bold text-xs flex items-center justify-center">
                    Q{item.num}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {item.category}
                      </span>
                      <h3 className="text-sm font-semibold text-slate-900">{item.question}</h3>
                    </div>
                    <div className="mt-1.5 text-base font-display font-bold text-indigo-700 tabular-nums">
                      {item.answer}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 leading-relaxed">{item.detail}</p>
                  </div>
                </div>
                <span className="shrink-0 mt-1 text-slate-400">
                  {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </span>
              </button>

              {isOpen && (
                <div className="border-t border-slate-100 bg-midnight-950 text-slate-200 px-5 py-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-amber-400">
                      <Code2 className="w-3.5 h-3.5" /> Reproducible SQL Query
                    </div>
                    <button
                      onClick={() => handleCopy(item.num, item.sql)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold bg-midnight-800 hover:bg-midnight-700 text-slate-200 px-2.5 py-1 rounded-md transition"
                    >
                      {copiedNum === item.num ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy SQL
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed">
                    {item.sql}
                  </pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
