# AdPulse BI — Social Media Ad Performance & Forecasting Studio

An end-to-end **Marketing & Business Intelligence Analytics Studio** built with React, TypeScript, and Recharts. Designed to demonstrate a complete Data Analyst workflow—from cleaning messy multi-platform CSV exports and running SQL aggregations to training an Ordinary Least Squares (OLS) linear regression budget forecaster and exporting production-ready Python & MySQL scripts.

---

## Problem Statement & Business Context

Paid media teams running campaigns across **Google Ads, Facebook Ads, Instagram Ads, LinkedIn Ads, and TikTok Ads** often deal with fragmented CSV exports containing duplicate entries, missing spend/click fields, inconsistent channel labels (`FB Ads`, `google_ads`, `IG_Ads`), and corrupted records (`clicks > impressions`).

**AdPulse BI** solves this by unifying four analytical stages into one interactive workspace:
1. **Extract & Clean** messy campaign CSVs with an auditable ETL pipeline.
2. **Query** the curated `ad_campaigns` table using analytical SQL.
3. **Visualize & Translate** channel performance (`CTR`, `CPC`, `CVR`, `CPA`, `ROAS`) into executive takeaways.
4. **Forecast** expected clicks or conversions from planned ad spend using linear regression.

---

## Key Features & Analytical Workflow

### 1. Executive Overview Dashboard (`src/components/DashboardView.tsx`)
- **KPI Summary Cards with Sparklines**: Tracks Total Spend (`₹`), Impressions, Clicks, Average CTR, Average CPC, and Blended ROAS with month-over-month deltas.
- **Interactive Visualizations**: Dual-axis monthly performance trend chart (`Spend & Clicks`, `CTR & CPC`, `Conversions & ROAS`) and cross-platform spend vs. clicks comparison.
- **Channel Mix & Campaign Ledger**: Filterable by platform, objective, month, and search query, with sortable campaign rows and a **Client Business Translation** summary panel.

### 2. ETL & Data Cleaning Studio (`src/components/EtlStudioView.tsx`, `src/engine/etl.ts`)
- **Dataset Presets & Custom Upload**: Includes 3 realistic Kaggle-style datasets (`Multi-Platform Ad Campaigns`, `Facebook & Instagram Ads Conversion Data`, `Indian D2C Paid Funnel`) plus custom `.csv` upload.
- **Configurable Cleaning Pipeline**:
  - Composite deduplication (`campaign_id`, `date`, `campaign_name`)
  - Missing value strategy (`Median Impute` vs. `Drop Null Rows`)
  - Platform name canonicalization (`FB Ads` → `Facebook Ads`, `IG_Ads` → `Instagram Ads`, etc.)
  - Anomaly filtering (`spend < 0`, `impressions <= 0`, `clicks > impressions`)
  - Derived metric calculation (`CTR`, `CPC`, `CVR`, `CPA`, `ROAS`)
- **Row-Level Audit Log & CSV Export**: Inspect Cleaned, Raw, and Cleaning Log tables and download `cleaned_ad_campaigns.csv`.

### 3. MySQL Query Workbench (`src/components/SqlWorkbenchView.tsx`, `src/engine/sqlEngine.ts`)
- Built-in query editor running live analytical SQL (`SELECT`, `WHERE`, `GROUP BY`, `ORDER BY`, `LIMIT`, aggregations) against the cleaned `ad_campaigns` table.
- Preloaded with analytical templates (platform efficiency, top campaigns, monthly trends, high-spend/low-CTR audit) and one-click CSV result export.

### 4. ML Predictions & Budget Simulator (`src/components/PredictionLabView.tsx`, `src/engine/regression.ts`)
- **OLS Linear Regression**: Fits a multiple linear regression model predicting `clicks` or `conversions` using Spend (`₹`), Impressions, and one-hot encoded Platform features with a deterministic 80/20 train-test split (`random_state=42`).
- **Model Diagnostics**: Displays Actual vs. Predicted scatter plot with 45° reference line, Test `R²`, Train `R²`, Adjusted `R²`, `RMSE`, `MAE`, and standardized feature coefficients.
- **Executive Forecast Simulator**: Interactive sliders for planned campaign spend and expected impressions with predicted outcome intervals.

### 5. GitHub Code Kit (`src/components/PortfolioExportView.tsx`, `src/engine/portfolioGenerator.ts`)
- Generates downloadable, dataset-synced companion scripts:
  - `etl_pipeline.py` (Pandas, NumPy, SQLAlchemy)
  - `schema_and_queries.sql` (MySQL DDL + analytical queries)
  - `train_model.py` (Scikit-learn `LinearRegression` + metrics)
  - Summary `README.md`

---

## Key Analytical Snapshot (Default Multi-Platform Dataset)

Observed on the built-in **Multi-Platform Ad Campaigns (2025–2026)** preset with default cleaning settings:
- **ETL Data Quality**: `190` raw rows → `180` clean records (**94.7% retained**; `7` duplicates removed, `12` missing values imputed, `45` platform labels standardized, `3` anomalies filtered).
- **Scale & Efficiency**: **₹1,84,14,040** (`₹1.84 Cr`) total spend across **180** campaigns generating **8,22,71,003** impressions, **23,77,610** clicks, **2.89% avg CTR**, **₹7.74 avg CPC**, and **28.63x blended ROAS**.
- **Top Channel (Volume & ROAS)**: **Google Ads** led both spend (**₹45,60,982**) and efficiency (**40.43x ROAS**, **4.33% CTR**), followed by **Facebook Ads** (**32.74x ROAS**, **₹6.04 CPC**).
- **Regression Model (`clicks` target)**: Test **R² = 0.8424** (Train `R² = 0.8714`, Adjusted `R² = 0.8098`, Test `RMSE = 3,725.5`, Test `MAE = 3,063.5`).

---

## Tech Stack

- **Frontend & UI**: React 19, TypeScript, Tailwind CSS v4, Lucide React
- **Data Visualization**: Recharts 3 (`ComposedChart`, `BarChart`, `ScatterChart`) + custom SVG sparklines
- **Analytics Engines**: Custom TypeScript ETL pipeline, SQL query engine, and Gaussian-elimination OLS linear regression solver
- **Exportable Companion Stack**: Python (`pandas`, `numpy`, `scikit-learn`, `sqlalchemy`), MySQL 8.0
- **Build Tooling**: Vite 8, TypeScript 7 (`tsc --noEmit`)

---

## Project Structure

```text
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── components/
    │   ├── DashboardView.tsx         # Executive KPIs, trends & campaign ledger
    │   ├── EtlStudioView.tsx         # CSV upload, cleaning toggles & audit logs
    │   ├── SqlWorkbenchView.tsx      # Interactive SQL editor & result table
    │   ├── PredictionLabView.tsx     # OLS regression diagnostics & forecast simulator
    │   └── PortfolioExportView.tsx   # Python, MySQL & README code kit exporter
    ├── data/
    │   └── datasets.ts               # Preset datasets & CSV parser/exporter
    ├── engine/
    │   ├── etl.ts                    # Data cleaning, KPI derivation & aggregations
    │   ├── sqlEngine.ts              # In-browser SQL parser & executor
    │   ├── regression.ts             # OLS linear regression & train/test split
    │   └── portfolioGenerator.ts     # Dynamic Python/SQL/README generator
    └── types/
        └── adData.ts                 # TypeScript interfaces
```

---

## Getting Started

### Prerequisites
- Node.js (v18+ recommended) and npm

### Run Locally
```bash
git clone https://github.com/vamshi0107/AdPulse-BI.git
cd AdPulse-BI
npm install
npm run dev
```

Open the local URL printed by Vite (default: `http://localhost:3000`). No external API key is required to run the dashboard, ETL studio, SQL workbench, or regression model.

### Type Check & Production Build
```bash
npm run lint
npm run build
```
