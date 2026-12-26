# Zippto Night Owl — Data Analyst (Gen AI) Case Study

Interactive analytics website, reproducible SQL pipeline, Python audit/analysis scripts, and executive CFO memo answering: **"Are Zippto's late-night orders making or losing money?"**

## Key Findings
- **Headline verdict:** Losing **₹−21.52/order** (`₹−6.32L` over 8 weeks) on `29,343` night orders — **NOT** because variable unit economics are broken (`+₹61.99/order` variable CM at ₹25 fee), but due to **fixed store-night costs in low-density cities** (Hyderabad `22.6/night`, Gurugram `23.4/night`) and **free-delivery subsidy** whose lift decayed from **+36.6% (W9)** to **−0.03% (W16)**.
- **Recommendation:** End free delivery immediately (restore ₹25 fee), keep Bengaluru & Mumbai at full 4-store coverage, and consolidate Gurugram & Hyderabad to 2 hubs each (**projected +₹2.74L / 8 weeks**).

## Project Structure
```
zippto-night-owl/
├── analysis/
│   ├── audit.py              # Full raw data quality audit
│   └── analyze_all.py        # Cleaning, Q1–Q12, UE, Experiment, Forecast & JSON cube
├── sql/
│   └── zippto_night_owl_analysis.sql  # Complete DuckDB/PostgreSQL query pipeline
├── web/                      # Zero-login interactive React + Vite + Tailwind + Recharts app
├── REPORT_AND_CFO_MEMO.md    # 1-page CFO memo + M1/M3/M7 summary
└── README.md
```

## Run Locally
```bash
# 1. Re-run Python audit & regenerate dashboard data JSON
python zippto-night-owl/analysis/analyze_all.py

# 2. Start the interactive dashboard website
cd zippto-night-owl/web
npm install
npm run dev
```

## Build for Deployment (Vercel / Netlify / GitHub Pages)
```bash
cd zippto-night-owl/web
npm run build
```
Output is a pure static SPA in `web/dist/` that opens instantly without any login or backend.
