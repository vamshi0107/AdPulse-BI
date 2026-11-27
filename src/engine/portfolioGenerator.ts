import { CleaningAudit, RegressionResult } from '../types/adData';
import { KpiSummary, PlatformAggregate } from './etl';

export interface PortfolioFiles {
  readme: string;
  etlPython: string;
  mysqlSql: string;
  modelPython: string;
}

export function generatePortfolioFiles(params: {
  datasetName: string;
  audit: CleaningAudit;
  kpi: KpiSummary;
  byPlatform: PlatformAggregate[];
  regression: RegressionResult;
}): PortfolioFiles {
  const { datasetName, audit, kpi, byPlatform, regression } = params;
  const topPlatform = byPlatform[0];
  const bestRoasPlatform = [...byPlatform].sort((a, b) => b.roas - a.roas)[0];

  const etlPython = `"""
etl_pipeline.py
Extract raw social media ad campaign CSV, clean & engineer KPIs with Pandas/NumPy,
and load the curated table into MySQL.
"""

import os
import numpy as np
import pandas as pd
from sqlalchemy import create_engine

RAW_CSV_PATH = "data/raw_ad_campaigns.csv"
CLEAN_CSV_PATH = "data/cleaned_ad_campaigns.csv"

PLATFORM_MAP = {
    "google ads": "Google Ads",
    "google_ads": "Google Ads",
    "googleads": "Google Ads",
    "facebook ads": "Facebook Ads",
    "facebook": "Facebook Ads",
    "fb ads": "Facebook Ads",
    "instagram ads": "Instagram Ads",
    "instagram": "Instagram Ads",
    "ig_ads": "Instagram Ads",
    "linkedin ads": "LinkedIn Ads",
    "linkedin": "LinkedIn Ads",
    "linkedin_b2b": "LinkedIn Ads",
    "tiktok ads": "TikTok Ads",
    "tiktok": "TikTok Ads",
    "tiktok_ads": "TikTok Ads",
}


def extract(csv_path: str) -> pd.DataFrame:
    df = pd.read_csv(csv_path)
    print(f"[Extract] Loaded {len(df):,} raw rows from {csv_path}")
    return df


def transform(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()

    # 1. Standardize platform names & dates
    df["platform"] = (
        df["platform"]
        .astype(str)
        .str.strip()
        .str.lower()
        .map(lambda x: PLATFORM_MAP.get(x, x.title()))
    )
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    df = df.dropna(subset=["date"])
    df["month"] = df["date"].dt.strftime("%Y-%m")

    # 2. Remove exact/composite duplicates
    before_dedup = len(df)
    df = df.drop_duplicates(subset=["campaign_id", "date", "campaign_name"])
    print(f"[Transform] Removed {before_dedup - len(df)} duplicate rows")

    # 3. Impute missing numeric values with column medians
    numeric_cols = ["impressions", "clicks", "spend", "conversions", "revenue"]
    for col in numeric_cols:
        df[col] = pd.to_numeric(df[col], errors="coerce")
        median_val = df[col].median()
        df[col] = df[col].fillna(median_val)

    # 4. Filter invalid anomalies (negative spend, zero impressions, clicks > impressions)
    valid_mask = (df["spend"] >= 0) & (df["impressions"] > 0) & (df["clicks"] <= df["impressions"])
    df = df[valid_mask].copy()

    # 5. Feature engineering: CTR, CPC, CVR, CPA, ROAS
    df["ctr"] = np.round((df["clicks"] / df["impressions"]) * 100, 2)
    df["cpc"] = np.round(np.where(df["clicks"] > 0, df["spend"] / df["clicks"], 0), 2)
    df["cvr"] = np.round(np.where(df["clicks"] > 0, (df["conversions"] / df["clicks"]) * 100, 0), 2)
    df["cpa"] = np.round(np.where(df["conversions"] > 0, df["spend"] / df["conversions"], 0), 2)
    df["roas"] = np.round(np.where(df["spend"] > 0, df["revenue"] / df["spend"], 0), 2)

    df["date"] = df["date"].dt.strftime("%Y-%m-%d")
    print(f"[Transform] Cleaned dataset ready: {len(df):,} rows")
    return df


def load_to_mysql(df: pd.DataFrame) -> None:
    db_url = os.getenv(
        "MYSQL_URL",
        "mysql+mysqlconnector://root:password@localhost:3306/ad_performance_db",
    )
    engine = create_engine(db_url)
    df.to_sql("ad_campaigns", con=engine, if_exists="replace", index=False)
    print(f"[Load] Wrote {len(df):,} rows to MySQL table 'ad_campaigns'")


if __name__ == "__main__":
    raw_df = extract(RAW_CSV_PATH)
    clean_df = transform(raw_df)
    clean_df.to_csv(CLEAN_CSV_PATH, index=False)
    load_to_mysql(clean_df)
`;

  const mysqlSql = `-- schema_and_queries.sql
-- MySQL DDL + Analytical SQL Queries for Social Media Ad Performance Dashboard

CREATE DATABASE IF NOT EXISTS ad_performance_db;
USE ad_performance_db;

CREATE TABLE IF NOT EXISTS ad_campaigns (
    campaign_id     VARCHAR(32)    NOT NULL,
    campaign_name   VARCHAR(160)   NOT NULL,
    platform        VARCHAR(48)    NOT NULL,
    objective       VARCHAR(48)    NOT NULL,
    date            DATE           NOT NULL,
    month           CHAR(7)        NOT NULL,
    impressions     INT UNSIGNED   NOT NULL,
    clicks          INT UNSIGNED   NOT NULL,
    spend           DECIMAL(12, 2) NOT NULL,
    conversions     INT UNSIGNED   NOT NULL,
    revenue         DECIMAL(12, 2) NOT NULL,
    ctr             DECIMAL(6, 2)  NOT NULL,
    cpc             DECIMAL(8, 2)  NOT NULL,
    cvr             DECIMAL(6, 2)  NOT NULL,
    cpa             DECIMAL(8, 2)  NOT NULL,
    roas            DECIMAL(8, 2)  NOT NULL,
    PRIMARY KEY (campaign_id, date),
    INDEX idx_platform (platform),
    INDEX idx_month (month)
);

-- 1. Spend vs. Clicks & Efficiency by Platform
SELECT
    platform,
    COUNT(campaign_id) AS campaigns,
    ROUND(SUM(spend), 2) AS total_spend,
    SUM(impressions) AS total_impressions,
    SUM(clicks) AS total_clicks,
    ROUND(SUM(clicks) / SUM(impressions) * 100, 2) AS ctr_pct,
    ROUND(SUM(spend) / SUM(clicks), 2) AS avg_cpc,
    ROUND(SUM(revenue) / SUM(spend), 2) AS blended_roas
FROM ad_campaigns
GROUP BY platform
ORDER BY total_spend DESC;

-- 2. Top 10 Performing Campaigns by ROAS
SELECT
    campaign_id,
    campaign_name,
    platform,
    month,
    spend,
    clicks,
    conversions,
    ctr,
    cpc,
    roas
FROM ad_campaigns
WHERE spend >= 50000
ORDER BY roas DESC
LIMIT 10;

-- 3. Monthly Ad Spend, Clicks & CTR Trends
SELECT
    month,
    COUNT(campaign_id) AS active_campaigns,
    ROUND(SUM(spend), 2) AS monthly_spend,
    SUM(clicks) AS monthly_clicks,
    SUM(conversions) AS monthly_conversions,
    ROUND(SUM(clicks) / SUM(impressions) * 100, 2) AS ctr_pct,
    ROUND(SUM(spend) / SUM(clicks), 2) AS avg_cpc
FROM ad_campaigns
GROUP BY month
ORDER BY month ASC;

-- 4. High-Spend / Low-CTR Underperforming Campaign Audit
SELECT
    campaign_id,
    campaign_name,
    platform,
    spend,
    impressions,
    clicks,
    ctr,
    cpc,
    roas
FROM ad_campaigns
WHERE spend > 75000 AND ctr < 2.2
ORDER BY spend DESC;
`;

  const modelPython = `"""
train_model.py
Train and evaluate a Scikit-learn Linear Regression model to predict
ad ${regression.target} from spend, impressions, and platform indicators.
"""

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split

DATA_PATH = "data/cleaned_ad_campaigns.csv"
TARGET = "${regression.target}"

df = pd.read_csv(DATA_PATH)

# Feature matrix: spend, impressions, and one-hot encoded platform
X = pd.get_dummies(
    df[["spend", "impressions", "platform"]],
    columns=["platform"],
    drop_first=True,
    dtype=float,
)
y = df[TARGET]

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.20, random_state=42
)

model = LinearRegression()
model.fit(X_train, y_train)

y_pred_test = model.predict(X_test)
r2 = r2_score(y_test, y_pred_test)
rmse = np.sqrt(mean_squared_error(y_test, y_pred_test))
mae = mean_absolute_error(y_test, y_pred_test)

print(f"Target Variable : {TARGET}")
print(f"Test R^2 Score  : {r2:.4f}   (Observed in workspace: ${regression.r2Test.toFixed(4)})")
print(f"Test RMSE       : {rmse:.2f}")
print(f"Test MAE        : {mae:.2f}")
print("\\nLearned Coefficients:")
print(f"  Intercept     : {model.intercept_:.4f}")
for col, coef in zip(X.columns, model.coef_):
    print(f"  {col:<22}: {coef:.6f}")

# Export test predictions for Power BI Forecast Slide
predictions_df = X_test[["spend", "impressions"]].copy()
predictions_df["actual_" + TARGET] = y_test.values
predictions_df["predicted_" + TARGET] = np.round(y_pred_test, 1)
predictions_df.to_csv("data/model_predictions.csv", index=False)
print("\\nSaved data/model_predictions.csv for Power BI reporting.")
`;

  const readme = `# Social Media Ad Performance Dashboard

End-to-end marketing analytics pipeline turning raw multi-platform ad campaign CSV data (**${datasetName}**) into a cleaned MySQL warehouse, a Scikit-learn Linear Regression forecast model, and an executive Power BI-style performance dashboard.

## Project Architecture

\`\`\`
Raw Kaggle CSV  -->  Pandas / NumPy ETL  -->  MySQL (ad_campaigns)  -->  SQL Analytics + Scikit-learn OLS  -->  Power BI Dashboard
\`\`\`

## Key Findings (Live Dataset Snapshot)

- **ETL Data Quality**: Processed **${audit.rawRowCount}** raw rows → **${audit.cleanedRowCount}** clean records (${audit.duplicatesRemoved} duplicates removed, ${audit.missingValuesHandled} missing values handled, ${audit.platformsStandardized} platform names standardized, ${audit.anomaliesRemoved} anomalies filtered).
- **Total Spend & Scale**: **₹${kpi.totalSpend.toLocaleString('en-IN')}** invested across **${kpi.campaignCount}** campaigns delivering **${kpi.totalImpressions.toLocaleString('en-IN')}** impressions and **${kpi.totalClicks.toLocaleString('en-IN')}** clicks.
- **Efficiency Benchmarks**: Blended **${kpi.avgCtr}% CTR**, **₹${kpi.avgCpc.toFixed(2)} CPC**, **₹${kpi.avgCpa.toFixed(2)} CPA**, and **${kpi.blendedRoas.toFixed(2)}x ROAS**.
${topPlatform ? `- **Top Volume Channel**: **${topPlatform.platform}** led budget allocation (₹${topPlatform.spend.toLocaleString('en-IN')} spend, ${topPlatform.clicks.toLocaleString('en-IN')} clicks).` : ''}
${bestRoasPlatform ? `- **Highest Efficiency Channel**: **${bestRoasPlatform.platform}** achieved **${bestRoasPlatform.roas.toFixed(2)}x ROAS** at **₹${bestRoasPlatform.cpc.toFixed(2)} CPC**.` : ''}
- **Predictive Model Performance**: Linear Regression predicting **${regression.target}** achieved a Test **R² = ${regression.r2Test.toFixed(4)}** (RMSE: ${regression.rmseTest}, MAE: ${regression.maeTest}).

## Repository Structure

\`\`\`
├── data/
│   ├── raw_ad_campaigns.csv
│   ├── cleaned_ad_campaigns.csv
│   └── model_predictions.csv
├── etl_pipeline.py            # Pandas & NumPy cleaning + MySQL loader
├── schema_and_queries.sql     # MySQL DDL + business intelligence SQL queries
├── train_model.py             # Scikit-learn Linear Regression + R² evaluation
└── dashboard/
    └── ad_performance.pbix    # Power BI Executive Report & Prediction Slide
\`\`\`

## How to Run Locally

\`\`\`bash
pip install pandas numpy scikit-learn sqlalchemy mysql-connector-python
python etl_pipeline.py
mysql -u root -p < schema_and_queries.sql
python train_model.py
\`\`\`
`;

  return { readme, etlPython, mysqlSql, modelPython };
}
