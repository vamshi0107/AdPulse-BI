import {
  CleanedAdRecord,
  CleaningAudit,
  CleaningConfig,
  CleaningIssueLog,
  RawAdRecord,
} from '../types/adData';

export const DEFAULT_CLEANING_CONFIG: CleaningConfig = {
  removeDuplicates: true,
  missingValueStrategy: 'median',
  standardizePlatforms: true,
  filterAnomalies: true,
  computeDerivedMetrics: true,
};

const PLATFORM_MAP: Record<string, string> = {
  'google ads': 'Google Ads',
  google_ads: 'Google Ads',
  googleads: 'Google Ads',
  google: 'Google Ads',
  'facebook ads': 'Facebook Ads',
  facebook_ads: 'Facebook Ads',
  facebook: 'Facebook Ads',
  'fb ads': 'Facebook Ads',
  fb: 'Facebook Ads',
  meta: 'Facebook Ads',
  'instagram ads': 'Instagram Ads',
  instagram: 'Instagram Ads',
  ig_ads: 'Instagram Ads',
  ig: 'Instagram Ads',
  'linkedin ads': 'LinkedIn Ads',
  linkedin: 'LinkedIn Ads',
  linkedin_b2b: 'LinkedIn Ads',
  'li ads': 'LinkedIn Ads',
  'tiktok ads': 'TikTok Ads',
  tiktok: 'TikTok Ads',
  tiktok_ads: 'TikTok Ads',
  'tt ads': 'TikTok Ads',
};

function canonicalizePlatform(raw: string): string {
  const normalized = raw.trim().toLowerCase();
  if (PLATFORM_MAP[normalized]) return PLATFORM_MAP[normalized];
  // Title case fallback
  return raw
    .trim()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export interface EtlPipelineResult {
  cleanedRows: CleanedAdRecord[];
  audit: CleaningAudit;
}

export function runEtlPipeline(
  rawRows: RawAdRecord[],
  config: CleaningConfig
): EtlPipelineResult {
  const issues: CleaningIssueLog[] = [];
  let duplicatesRemoved = 0;
  let missingValuesHandled = 0;
  let platformsStandardized = 0;
  let anomaliesRemoved = 0;

  // Step 1: Precompute column medians from valid positive numeric values (for imputation)
  const validImpressions = rawRows
    .map((r) => r.impressions)
    .filter((v): v is number => v !== null && v > 0);
  const validClicks = rawRows
    .map((r) => r.clicks)
    .filter((v): v is number => v !== null && v > 0);
  const validSpend = rawRows
    .map((r) => r.spend)
    .filter((v): v is number => v !== null && v > 0);
  const validConversions = rawRows
    .map((r) => r.conversions)
    .filter((v): v is number => v !== null && v >= 0);
  const validRevenue = rawRows
    .map((r) => r.revenue)
    .filter((v): v is number => v !== null && v >= 0);

  const medImpressions = Math.round(median(validImpressions)) || 350000;
  const medClicks = Math.round(median(validClicks)) || 8500;
  const medSpend = Number(median(validSpend).toFixed(2)) || 65000;
  const medConversions = Math.round(median(validConversions)) || 120;
  const medRevenue = Number(median(validRevenue).toFixed(2)) || 280000;

  const seenKeys = new Set<string>();
  const cleanedRows: CleanedAdRecord[] = [];

  for (const raw of rawRows) {
    // 1. Standardize platform
    let platform = raw.platform.trim();
    if (config.standardizePlatforms) {
      const canonical = canonicalizePlatform(platform);
      if (canonical !== platform) {
        platformsStandardized++;
        issues.push({
          rowIndex: raw.rowIndex,
          campaign_id: raw.campaign_id,
          reason: `Platform "${platform}" normalized to "${canonical}"`,
          action: 'Standardized',
        });
        platform = canonical;
      }
    }

    // 2. Deduplication (by campaign_id + date + campaign_name)
    const dedupKey = `${raw.campaign_id}|${raw.date}|${raw.campaign_name}`;
    if (config.removeDuplicates && seenKeys.has(dedupKey)) {
      duplicatesRemoved++;
      issues.push({
        rowIndex: raw.rowIndex,
        campaign_id: raw.campaign_id,
        reason: `Duplicate record (${raw.campaign_id} on ${raw.date})`,
        action: 'Removed',
      });
      continue;
    }
    seenKeys.add(dedupKey);

    // 3. Handle missing values
    const missingFields: string[] = [];
    if (raw.impressions === null) missingFields.push('impressions');
    if (raw.clicks === null) missingFields.push('clicks');
    if (raw.spend === null) missingFields.push('spend');
    if (raw.conversions === null) missingFields.push('conversions');
    if (raw.revenue === null) missingFields.push('revenue');

    if (missingFields.length > 0) {
      if (config.missingValueStrategy === 'drop') {
        missingValuesHandled += missingFields.length;
        issues.push({
          rowIndex: raw.rowIndex,
          campaign_id: raw.campaign_id,
          reason: `Dropped row with null ${missingFields.join(', ')}`,
          action: 'Removed',
        });
        continue;
      } else {
        missingValuesHandled += missingFields.length;
        issues.push({
          rowIndex: raw.rowIndex,
          campaign_id: raw.campaign_id,
          reason: `Imputed null ${missingFields.join(', ')} with column median`,
          action: 'Imputed',
        });
      }
    }

    const impressions = raw.impressions ?? medImpressions;
    const clicks = raw.clicks ?? medClicks;
    const spend = raw.spend ?? medSpend;
    const conversions = raw.conversions ?? medConversions;
    const revenue = raw.revenue ?? medRevenue;

    // 4. Anomaly filtering (negative spend, zero impressions, clicks > impressions)
    if (config.filterAnomalies) {
      if (spend < 0 || impressions <= 0 || clicks < 0 || clicks > impressions) {
        anomaliesRemoved++;
        const detail =
          spend < 0
            ? `Negative spend (₹${spend.toLocaleString('en-IN', { minimumFractionDigits: 2 })})`
            : impressions <= 0
              ? `Zero/negative impressions (${impressions})`
              : `Impossible clicks (${clicks}) > impressions (${impressions})`;
        issues.push({
          rowIndex: raw.rowIndex,
          campaign_id: raw.campaign_id,
          reason: detail,
          action: 'Removed',
        });
        continue;
      }
    }

    // 5. Feature engineering (CTR, CPC, CVR, CPA, ROAS)
    const safeImp = impressions > 0 ? impressions : 1;
    const safeClicks = clicks > 0 ? clicks : 1;
    const safeConv = conversions > 0 ? conversions : 1;
    const safeSpend = spend > 0 ? spend : 1;

    const ctr = config.computeDerivedMetrics
      ? Number(((clicks / safeImp) * 100).toFixed(2))
      : 0;
    const cpc = config.computeDerivedMetrics
      ? Number((clicks > 0 ? spend / safeClicks : 0).toFixed(2))
      : 0;
    const cvr = config.computeDerivedMetrics
      ? Number((clicks > 0 ? (conversions / safeClicks) * 100 : 0).toFixed(2))
      : 0;
    const cpa = config.computeDerivedMetrics
      ? Number((conversions > 0 ? spend / safeConv : 0).toFixed(2))
      : 0;
    const roas = config.computeDerivedMetrics
      ? Number((spend > 0 ? revenue / safeSpend : 0).toFixed(2))
      : 0;

    const month = raw.date.slice(0, 7);

    cleanedRows.push({
      campaign_id: raw.campaign_id,
      campaign_name: raw.campaign_name,
      platform,
      objective: raw.objective,
      date: raw.date,
      month,
      impressions,
      clicks,
      spend: Number(spend.toFixed(2)),
      conversions,
      revenue: Number(revenue.toFixed(2)),
      ctr,
      cpc,
      cvr,
      cpa,
      roas,
    });
  }

  const retentionRate =
    rawRows.length > 0
      ? Number(((cleanedRows.length / rawRows.length) * 100).toFixed(1))
      : 0;

  return {
    cleanedRows,
    audit: {
      rawRowCount: rawRows.length,
      cleanedRowCount: cleanedRows.length,
      duplicatesRemoved,
      missingValuesHandled,
      platformsStandardized,
      anomaliesRemoved,
      retentionRate,
      issues,
    },
  };
}

export interface KpiSummary {
  totalSpend: number;
  totalImpressions: number;
  totalClicks: number;
  totalConversions: number;
  totalRevenue: number;
  avgCtr: number;
  avgCpc: number;
  avgCvr: number;
  avgCpa: number;
  blendedRoas: number;
  campaignCount: number;
  spendMomDelta: number | null;
  clicksMomDelta: number | null;
  ctrMomDelta: number | null;
  roasMomDelta: number | null;
}

export interface PlatformAggregate {
  platform: string;
  campaigns: number;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
  ctr: number;
  cpc: number;
  cpa: number;
  roas: number;
}

export interface MonthlyAggregate {
  month: string;
  label: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
  ctr: number;
  cpc: number;
  roas: number;
}

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Number(m) - 1;
  if (idx >= 0 && idx < 12) {
    return `${names[idx]} '${y.slice(2)}`;
  }
  return ym;
}

export function computeDashboardAggregates(rows: CleanedAdRecord[]): {
  kpi: KpiSummary;
  byPlatform: PlatformAggregate[];
  byMonth: MonthlyAggregate[];
} {
  let totalSpend = 0;
  let totalImpressions = 0;
  let totalClicks = 0;
  let totalConversions = 0;
  let totalRevenue = 0;

  const platformMap = new Map<
    string,
    {
      campaigns: number;
      spend: number;
      impressions: number;
      clicks: number;
      conversions: number;
      revenue: number;
    }
  >();

  const monthMap = new Map<
    string,
    {
      spend: number;
      impressions: number;
      clicks: number;
      conversions: number;
      revenue: number;
    }
  >();

  for (const r of rows) {
    totalSpend += r.spend;
    totalImpressions += r.impressions;
    totalClicks += r.clicks;
    totalConversions += r.conversions;
    totalRevenue += r.revenue;

    const p = platformMap.get(r.platform) ?? {
      campaigns: 0,
      spend: 0,
      impressions: 0,
      clicks: 0,
      conversions: 0,
      revenue: 0,
    };
    p.campaigns += 1;
    p.spend += r.spend;
    p.impressions += r.impressions;
    p.clicks += r.clicks;
    p.conversions += r.conversions;
    p.revenue += r.revenue;
    platformMap.set(r.platform, p);

    const m = monthMap.get(r.month) ?? {
      spend: 0,
      impressions: 0,
      clicks: 0,
      conversions: 0,
      revenue: 0,
    };
    m.spend += r.spend;
    m.impressions += r.impressions;
    m.clicks += r.clicks;
    m.conversions += r.conversions;
    m.revenue += r.revenue;
    monthMap.set(r.month, m);
  }

  const byPlatform: PlatformAggregate[] = Array.from(platformMap.entries())
    .map(([platform, d]) => ({
      platform,
      campaigns: d.campaigns,
      spend: Number(d.spend.toFixed(2)),
      impressions: d.impressions,
      clicks: d.clicks,
      conversions: d.conversions,
      revenue: Number(d.revenue.toFixed(2)),
      ctr: d.impressions > 0 ? Number(((d.clicks / d.impressions) * 100).toFixed(2)) : 0,
      cpc: d.clicks > 0 ? Number((d.spend / d.clicks).toFixed(2)) : 0,
      cpa: d.conversions > 0 ? Number((d.spend / d.conversions).toFixed(2)) : 0,
      roas: d.spend > 0 ? Number((d.revenue / d.spend).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.spend - a.spend);

  const byMonth: MonthlyAggregate[] = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, d]) => ({
      month,
      label: formatMonthLabel(month),
      spend: Number(d.spend.toFixed(2)),
      impressions: d.impressions,
      clicks: d.clicks,
      conversions: d.conversions,
      revenue: Number(d.revenue.toFixed(2)),
      ctr: d.impressions > 0 ? Number(((d.clicks / d.impressions) * 100).toFixed(2)) : 0,
      cpc: d.clicks > 0 ? Number((d.spend / d.clicks).toFixed(2)) : 0,
      roas: d.spend > 0 ? Number((d.revenue / d.spend).toFixed(2)) : 0,
    }));

  // Compute latest-month vs previous-month deltas when >= 2 months exist
  let spendMomDelta: number | null = null;
  let clicksMomDelta: number | null = null;
  let ctrMomDelta: number | null = null;
  let roasMomDelta: number | null = null;

  if (byMonth.length >= 2) {
    const curr = byMonth[byMonth.length - 1];
    const prev = byMonth[byMonth.length - 2];
    if (prev.spend > 0) spendMomDelta = Number((((curr.spend - prev.spend) / prev.spend) * 100).toFixed(1));
    if (prev.clicks > 0) clicksMomDelta = Number((((curr.clicks - prev.clicks) / prev.clicks) * 100).toFixed(1));
    if (prev.ctr > 0) ctrMomDelta = Number((curr.ctr - prev.ctr).toFixed(2));
    if (prev.roas > 0) roasMomDelta = Number((((curr.roas - prev.roas) / prev.roas) * 100).toFixed(1));
  }

  return {
    kpi: {
      totalSpend: Number(totalSpend.toFixed(2)),
      totalImpressions,
      totalClicks,
      totalConversions,
      totalRevenue: Number(totalRevenue.toFixed(2)),
      avgCtr: totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0,
      avgCpc: totalClicks > 0 ? Number((totalSpend / totalClicks).toFixed(2)) : 0,
      avgCvr: totalClicks > 0 ? Number(((totalConversions / totalClicks) * 100).toFixed(2)) : 0,
      avgCpa: totalConversions > 0 ? Number((totalSpend / totalConversions).toFixed(2)) : 0,
      blendedRoas: totalSpend > 0 ? Number((totalRevenue / totalSpend).toFixed(2)) : 0,
      campaignCount: rows.length,
      spendMomDelta,
      clicksMomDelta,
      ctrMomDelta,
      roasMomDelta,
    },
    byPlatform,
    byMonth,
  };
}
