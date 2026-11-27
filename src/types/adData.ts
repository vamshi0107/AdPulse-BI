export type PlatformName =
  | 'Google Ads'
  | 'Facebook Ads'
  | 'Instagram Ads'
  | 'LinkedIn Ads'
  | 'TikTok Ads';

export type CampaignObjective =
  | 'Conversions'
  | 'Traffic'
  | 'Lead Gen'
  | 'Brand Awareness'
  | 'Retargeting';

export interface RawAdRecord {
  rowIndex: number;
  campaign_id: string;
  campaign_name: string;
  platform: string;
  objective: string;
  date: string;
  impressions: number | null;
  clicks: number | null;
  spend: number | null;
  conversions: number | null;
  revenue: number | null;
}

export interface CleanedAdRecord {
  campaign_id: string;
  campaign_name: string;
  platform: string;
  objective: string;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  impressions: number;
  clicks: number;
  spend: number;
  conversions: number;
  revenue: number;
  ctr: number; // percentage (0 - 100)
  cpc: number; // currency per click
  cvr: number; // conversion rate % (0 - 100)
  cpa: number; // cost per acquisition
  roas: number; // revenue / spend
}

export interface CleaningConfig {
  removeDuplicates: boolean;
  missingValueStrategy: 'median' | 'drop';
  standardizePlatforms: boolean;
  filterAnomalies: boolean; // remove negative spend, clicks > impressions, zero impressions
  computeDerivedMetrics: boolean;
}

export interface CleaningIssueLog {
  rowIndex: number;
  campaign_id: string;
  reason: string;
  action: 'Removed' | 'Imputed' | 'Standardized';
}

export interface CleaningAudit {
  rawRowCount: number;
  cleanedRowCount: number;
  duplicatesRemoved: number;
  missingValuesHandled: number;
  platformsStandardized: number;
  anomaliesRemoved: number;
  retentionRate: number;
  issues: CleaningIssueLog[];
}

export interface SqlQueryResult {
  columns: string[];
  rows: Record<string, string | number | null>[];
  executionTimeMs: number;
  error?: string;
}

export type RegressionTarget = 'clicks' | 'conversions';

export interface RegressionConfig {
  target: RegressionTarget;
  useSpend: boolean;
  useImpressions: boolean;
  includePlatformFeatures: boolean;
  testSplitRatio: number; // e.g. 0.2
}

export interface RegressionFeatureWeight {
  name: string;
  label: string;
  coefficient: number;
  standardizedBeta: number;
}

export interface RegressionPoint {
  campaign_id: string;
  campaign_name: string;
  platform: string;
  spend: number;
  impressions: number;
  actual: number;
  predicted: number;
  residual: number;
  split: 'train' | 'test';
}

export interface RegressionResult {
  target: RegressionTarget;
  r2Test: number;
  r2Train: number;
  adjustedR2: number;
  rmseTest: number;
  maeTest: number;
  intercept: number;
  weights: RegressionFeatureWeight[];
  equationText: string;
  points: RegressionPoint[];
  trainCount: number;
  testCount: number;
  residualStdErr: number;
  platformsEncoded: string[];
  predict: (input: { spend: number; impressions: number; platform: string }) => {
    predicted: number;
    lowerBound: number;
    upperBound: number;
  };
  error?: string;
}

export type DatasetPresetId = 'multi-platform' | 'facebook-ads' | 'google-ads' | 'custom';

export interface DatasetPresetMeta {
  id: DatasetPresetId;
  name: string;
  sourceLabel: string;
  description: string;
}

export type ActiveTab = 'dashboard' | 'etl' | 'sql' | 'ml' | 'portfolio';
