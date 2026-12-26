import React, { useRef, useState } from 'react';
import { MessageSquare, Send, Sparkles, X } from 'lucide-react';
import { DATA, fmtINR, fmtINRShort, fmtNum } from '../data';

interface Msg {
  role: 'user' | 'assistant';
  text: string;
}

const PROMPTS = [
  'Are night orders losing money?',
  'Which city is worst at night?',
  'Explain the novelty effect',
  'What is the breakeven per store-night?',
  'Do night users order more by day?',
  'What should the CFO do?',
  'How many duplicates and UTC rows?',
  'Forecast for Weeks 17–20',
];

function answerQuery(input: string): string {
  const q = input.toLowerCase();
  const s = DATA.unit_economics.sensitivity;
  const a = DATA.audit;
  const sp = DATA.bonus.day_spillover;
  const q12 = DATA.experiment.metrics[0];

  if (q.includes('worst') || q.includes('hyderabad') || q.includes('q7') || q.includes('most negative')) {
    const worst = DATA.unit_economics.by_city_night[0];
    return `**Hyderabad** has the most negative night contribution margin at **${fmtINR(worst.cm_literal_avg, 2)}/order** (net of refund drag: ${fmtINR(worst.cm_net_refund_avg, 2)}/order). Why? It averages only **22.6 orders/store-night**, pushing fixed store cost to **₹101.80/order** — nearly double Bengaluru (₹51.16/order). Gurugram is close behind at **₹−50.65/order**.`;
  }
  if (q.includes('novelty') || q.includes('week 16') || q.includes('w16') || q.includes('decay')) {
    const w9 = DATA.experiment.weekly_novelty[0];
    const w16 = DATA.experiment.weekly_novelty[DATA.experiment.weekly_novelty.length - 1];
    return `Free delivery suffered steep **novelty decay** (slope **${DATA.experiment.novelty_slope_pp_per_week} pp/week**, p = ${DATA.experiment.novelty_slope_p}):\n• **W9 (launch):** +${w9.lift_pct.toFixed(2)}% (${w9.fd_rate.toFixed(4)} vs ${w9.ctrl_rate.toFixed(4)})\n• **W16 (latest):** ${w16.lift_pct.toFixed(2)}% (p = ${w16.p_val.toFixed(3)})\nZippto is currently subsidizing ₹25/order for **zero incremental demand**.`;
  }
  if (q.includes('breakeven') || q.includes('break even') || q.includes('break-even') || q.includes('store-night')) {
    return `Before the fixed ₹2,300/store-night cost, variable CM is positive everywhere:\n• **At ₹25 fee (Control):** +₹61.99/order → breakeven **37.1 orders/store-night**\n• **At ₹0 fee (Free Delivery):** +₹37.26/order → breakeven **61.7 orders/store-night**\nCurrent actuals: Bengaluru **45.0**, Mumbai **40.1** (both clear ₹25 breakeven!), Gurugram **23.4**, Hyderabad **22.6**.`;
  }
  if (q.includes('cfo') || q.includes('recommend') || q.includes('decision') || q.includes('should')) {
    return `**Conditional Go — Fix & Focus:**\n1. **End free delivery** immediately and restore the **₹25 night fee** (W16 lift = −0.03%).\n2. **Keep Bengaluru & Mumbai** (8 stores) — both clear the 37.1/night breakeven.\n3. **Consolidate Gurugram & Hyderabad** to 2 hubs each on a 2-week SLA pilot.\nProjected 8-week swing: **₹−6.32L → +₹2.74L** (~₹17.8L annualized).`;
  }
  if (q.includes('day') || q.includes('habit') || q.includes('spillover') || q.includes('growth')) {
    return `**No — Growth's habit hypothesis isn't supported.** Post-launch daytime orders are virtually identical for night users (**${sp.night_user_post_day_orders}**) and non-night users (**${sp.non_night_user_post_day_orders}**). DiD estimate = **${sp.did_orders_per_user} orders/user** (p = ${sp.did_p_val}), and the randomized free-delivery check gives **+${sp.causal_day_lift_pct}%** (p = ${sp.causal_day_p_val}, not significant).`;
  }
  if (q.includes('duplicate') || q.includes('utc') || q.includes('clean') || q.includes('q10') || q.includes('q11') || q.includes('q1')) {
    return `**Data cleaning audit summary:**\n• Raw rows: **${fmtNum(a.raw_rows)}** → Clean delivered: **${fmtNum(a.clean_delivered)}**\n• Duplicate \`order_id\` rows removed (Q10): **${fmtNum(a.dup_rows_removed)}** (${fmtNum(a.exact_dups)} exact + ${fmtNum(a.non_exact_dups)} cross-system/alias)\n• UTC raw rows (Q11): **${fmtNum(a.utc_rows_raw)}** (\`legacy_pos\`); prevents **${fmtNum(a.utc_shift_total_post)}** post-launch night/day misclassifications\n• Test orders removed: **${fmtNum(a.test_rows_dedup)}** · Refunds linked: **${fmtNum(a.clean_refunded)}** (0 orphans).`;
  }
  if (q.includes('forecast') || q.includes('w17') || q.includes('w20') || q.includes('next 4')) {
    const fcs = DATA.bonus.forecast.series.filter((x) => x.type === 'forecast');
    return `**4-Week Night Demand Forecast (OLS trend, R² = ${DATA.bonus.forecast.r_squared}):**\n` +
      fcs.map((x) => `• **${x.week_label}** (${x.week_start}): **${fmtNum(x.orders)} orders** (95% PI: ${fmtNum(x.lo95 || 0)}–${fmtNum(x.hi95 || 0)})`).join('\n');
  }
  if (q.includes('experiment') || q.includes('lift') || q.includes('q12') || q.includes('free delivery')) {
    return `**Experiment readout (Q12, 42,000 users):**\n• Free Delivery: **${q12.treatment.toFixed(4)}** night orders/user\n• Control: **${q12.control.toFixed(4)}** night orders/user\n• Pooled lift: **+${q12.lift_pct.toFixed(2)}%** (p = ${q12.p_val.toExponential(2)})\nHowever, it cut CM/order by **₹24.60** and decayed from +36.6% (W9) to **−0.03% (W16)**.`;
  }
  if (q.includes('repeat') || q.includes('q8')) {
    return `**Night repeat rate (Q8):** **85.72%** — **7,687 of 8,968** night buyers placed 2+ night orders in the first 8 weeks. Free delivery buyers repeated at **88.11%** vs **83.26%** for control.`;
  }
  if (q.includes('refund') || q.includes('q9')) {
    return `**Refund rate (Q9, refunded GMV / GMV):** Night = **2.72%** (4.62% of orders) vs Day = **1.81%** (2.99% of orders). Average refund size is **60%** of original order GMV.`;
  }
  if (q.includes('on-time') || q.includes('ontime') || q.includes('sla') || q.includes('q5')) {
    return `**On-time % (Q5):** Night = **80.31%** (15-min SLA, avg 12.0 min) vs Day = **66.58%** (10-min SLA, avg 9.0 min). Night looks better on-time primarily because it has a 5-minute wider promise window.`;
  }
  if (q.includes('money') || q.includes('margin') || q.includes('cm') || q.includes('losing') || q.includes('q6')) {
    return `**Yes — currently losing money overall, fixable by policy:**\n• **Night CM/order:** **${fmtINR(s.night_cm_literal, 2)}** literal (**${fmtINR(s.night_cm_net_refund, 2)}** net of refund drag)\n• **8-week night loss:** **${fmtINRShort(s.total_night_cm_literal)}**\n• **Day CM/order:** **${fmtINR(s.day_cm_literal, 2)}** (+${fmtINRShort(s.total_day_cm_literal)} / 8 wks)\nRemoving free delivery + consolidating GUR/HYD flips Night Owl profitable.`;
  }
  return `I can answer any question from the verified **Zippto Night Owl** dataset (${fmtNum(a.clean_delivered)} clean orders). Try asking about **night margin**, **worst city**, **breakeven**, **novelty decay**, **daytime spillover**, **duplicates & UTC rows**, **forecast**, or **CFO recommendation**!`;
}

export const AskDataDrawer: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: 'assistant',
      text: "Hi! I'm grounded strictly in the cleaned **Zippto Night Owl** dataset (**316,981 delivered orders**). Ask me anything about margins, cities, Q1–Q12, experiment lift, or the CFO recommendation.",
    },
  ]);
  const endRef = useRef<HTMLDivElement>(null);

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const reply = answerQuery(trimmed);
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }, { role: 'assistant', text: reply }]);
    setInput('');
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 bg-midnight-900 hover:bg-midnight-800 text-white px-4 py-3 rounded-full shadow-2xl border border-amber-400/40 text-sm font-semibold transition transform hover:-translate-y-0.5"
      >
        <Sparkles className="w-4 h-4 text-amber-400" /> Ask the Data
      </button>

      {open && (
        <div className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[2px]">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
            <div className="bg-midnight-900 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
                  <MessageSquare className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <div className="text-sm font-bold">Ask the Data (Bonus)</div>
                  <div className="text-[11px] text-slate-400">Instant verified answers · Zero API key</div>
                </div>
              </div>
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 border-b border-slate-100 bg-slate-50 flex flex-wrap gap-1.5">
              {PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => send(p)}
                  className="text-[11px] font-medium bg-white border border-slate-200 hover:border-amber-400 hover:text-amber-700 px-2.5 py-1 rounded-full transition"
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                      m.role === 'user'
                        ? 'bg-midnight-900 text-white rounded-br-sm'
                        : 'bg-slate-100 text-slate-800 rounded-bl-sm'
                    }`}
                  >
                    {m.text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
                      part.startsWith('**') && part.endsWith('**') ? (
                        <strong key={idx}>{part.slice(2, -2)}</strong>
                      ) : (
                        <span key={idx}>{part}</span>
                      )
                    )}
                  </div>
                </div>
              ))}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="p-3 border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask e.g. Which city is worst at night?"
                className="flex-1 text-xs px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <button
                type="submit"
                className="p-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold transition"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
