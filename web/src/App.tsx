import React, { useState } from 'react';
import {
  BarChart3,
  Calculator,
  FileSpreadsheet,
  FlaskConical,
  LayoutDashboard,
  Moon,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { DATA, fmtNum } from './data';
import { ExecutiveTab } from './components/ExecutiveTab';
import { DashboardTab } from './components/DashboardTab';
import { UnitEconomicsTab } from './components/UnitEconomicsTab';
import { ExperimentTab } from './components/ExperimentTab';
import { QuestionsTab } from './components/QuestionsTab';
import { DataQualityTab } from './components/DataQualityTab';
import { BonusAndAITab } from './components/BonusAndAITab';
import { AskDataDrawer } from './components/AskDataDrawer';

const TABS = [
  { id: 'executive', label: 'CFO Memo', icon: LayoutDashboard, badge: 'M6' },
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3, badge: 'M5' },
  { id: 'unit_economics', label: 'Unit Economics', icon: Calculator, badge: 'M2' },
  { id: 'experiment', label: 'Experiment', icon: FlaskConical, badge: 'M4' },
  { id: 'questions', label: '12 Questions', icon: FileSpreadsheet, badge: 'M3' },
  { id: 'data_quality', label: 'Data Quality', icon: ShieldCheck, badge: 'M1' },
  { id: 'bonus', label: 'Bonus & AI', icon: Sparkles, badge: 'M7+' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('executive');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Midnight Hero Header */}
      <header className="bg-midnight-950 text-white midnight-grid border-b border-midnight-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-2.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300 bg-amber-500/15 border border-amber-400/30 px-2.5 py-0.5 rounded-full">
                  <Moon className="w-3 h-3" /> Zippto Night Owl · Case Study
                </span>
                <span className="text-[11px] font-mono text-slate-400 bg-midnight-800 px-2.5 py-0.5 rounded-full border border-midnight-700">
                  {fmtNum(DATA.audit.clean_delivered)} clean delivered orders
                </span>
                <span className="text-[11px] font-mono text-slate-400 bg-midnight-800 px-2.5 py-0.5 rounded-full border border-midnight-700">
                  3 Aug – 22 Nov 2026 (IST)
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-white">
                Are late-night orders making or losing money?
              </h1>
              <p className="mt-1.5 text-sm text-slate-300 max-w-3xl">
                Losing <strong className="text-rose-400">₹21.52/order</strong> (₹6.32L / 8 weeks) today —{' '}
                <strong className="text-amber-300">not</strong> because unit economics are broken, but because of{' '}
                <strong className="text-white">free-delivery decay</strong> and{' '}
                <strong className="text-white">fixed store costs in Gurugram &amp; Hyderabad</strong>.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="bg-emerald-500/15 border border-emerald-400/30 rounded-xl px-4 py-2.5 text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Verdict
                </div>
                <div className="text-sm font-display font-bold text-white">
                  Fix &amp; Focus → +₹2.10L / 8 wks
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Sticky Tab Navigation */}
      <nav className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-1 overflow-x-auto py-2.5 scrollbar-none">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                    active
                      ? 'bg-midnight-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>{t.label}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      active ? 'bg-amber-400/20 text-amber-300' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {t.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'executive' && <ExecutiveTab onNavigate={setActiveTab} />}
        {activeTab === 'dashboard' && <DashboardTab />}
        {activeTab === 'unit_economics' && <UnitEconomicsTab />}
        {activeTab === 'experiment' && <ExperimentTab />}
        {activeTab === 'questions' && <QuestionsTab />}
        {activeTab === 'data_quality' && <DataQualityTab />}
        {activeTab === 'bonus' && <BonusAndAITab />}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white mt-8 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            <strong className="text-slate-700">Zippto Night Owl</strong> · Dataset{' '}
            <code>{DATA.meta.dataset_version}</code> · {DATA.meta.night_enabled_stores} night-enabled stores ·{' '}
            {fmtNum(DATA.meta.total_customers)} assigned users · Zero login required
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            All metrics verified against SQL + Python pandas pipeline
          </div>
        </div>
      </footer>

      {/* Floating Bonus "Ask the Data" Chat */}
      <AskDataDrawer />
    </div>
  );
}
