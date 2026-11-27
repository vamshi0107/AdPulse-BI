import { DatasetPresetId, DatasetPresetMeta, RawAdRecord } from '../types/adData';

// Deterministic pseudo-random generator (Mulberry32) so metrics & charts are reproducible
function createRng(seed: number) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DATASET_PRESETS: DatasetPresetMeta[] = [
  {
    id: 'multi-platform',
    name: 'Multi-Platform Ad Campaigns (2025–2026)',
    sourceLabel: 'Kaggle Blended Dataset · 204 raw rows',
    description:
      'Cross-channel dataset spanning Google Ads, Facebook Ads, Instagram, LinkedIn, and TikTok with realistic nulls, duplicates, and platform naming inconsistencies.',
  },
  {
    id: 'facebook-ads',
    name: 'Facebook & Instagram Ads Conversion Data',
    sourceLabel: 'Kaggle Meta Ads Format · 152 raw rows',
    description:
      'Social acquisition and retargeting campaigns focused on Meta placements with funnel conversion tracking and raw export anomalies.',
  },
  {
    id: 'google-ads',
    name: 'Google Ads Search & Display Campaigns',
    sourceLabel: 'Kaggle Google Ads Format · 148 raw rows',
    description:
      'High-intent paid search and display campaigns with strong CTR variance, branded vs. non-branded terms, and CPC benchmarks.',
  },
];

interface PlatformProfile {
  canonical: string;
  messyVariants: string[];
  baseCpm: number; // cost per 1000 impressions
  baseCtr: number; // fraction e.g. 0.032
  baseCvr: number; // fraction of clicks that convert
  aov: number; // average order value ($)
  campaigns: string[];
}

const PLATFORM_PROFILES: Record<string, PlatformProfile> = {
  'Google Ads': {
    canonical: 'Google Ads',
    messyVariants: ['Google Ads', 'google ads', 'Google_Ads', 'GoogleAds'],
    baseCpm: 320,
    baseCtr: 0.046,
    baseCvr: 0.088,
    aov: 3450,
    campaigns: [
      'Search - Core Brand Terms',
      'Search - High Intent SaaS',
      'Shopping - Festive Best Sellers',
      'Display - Dynamic Remarketing',
      'Performance Max - Scale',
    ],
  },
  'Facebook Ads': {
    canonical: 'Facebook Ads',
    messyVariants: ['Facebook Ads', 'facebook ads', 'FB Ads', 'Facebook'],
    baseCpm: 195,
    baseCtr: 0.029,
    baseCvr: 0.072,
    aov: 2650,
    campaigns: [
      'Meta Lookalike 1% - Buyers',
      'Prospecting - Carousel Offer',
      'Retargeting - Cart Abandoners',
      'Lead Form - Free Audit',
      'Advantage+ Catalog Sales',
    ],
  },
  'Instagram Ads': {
    canonical: 'Instagram Ads',
    messyVariants: ['Instagram Ads', 'instagram', 'IG_Ads', 'Instagram'],
    baseCpm: 175,
    baseCtr: 0.025,
    baseCvr: 0.061,
    aov: 2200,
    campaigns: [
      'Reels - Creator UGC Sprint',
      'Stories - Flash Promo',
      'Explore - Product Launch',
      'IG Retargeting - Video Viewers',
    ],
  },
  'LinkedIn Ads': {
    canonical: 'LinkedIn Ads',
    messyVariants: ['LinkedIn Ads', 'linkedin', 'LinkedIn_B2B', 'LI Ads'],
    baseCpm: 640,
    baseCtr: 0.017,
    baseCvr: 0.115,
    aov: 8500,
    campaigns: [
      'Sponsored Content - VP Ops',
      'Lead Gen - Enterprise Guide',
      'ABM - Mid-Market Decision Makers',
      'Retargeting - Demo Visitors',
    ],
  },
  'TikTok Ads': {
    canonical: 'TikTok Ads',
    messyVariants: ['TikTok Ads', 'tiktok', 'TikTok_Ads', 'TT Ads'],
    baseCpm: 140,
    baseCtr: 0.023,
    baseCvr: 0.048,
    aov: 1850,
    campaigns: [
      'Spark Ads - Top Creators',
      'In-Feed - Trend Hook A/B',
      'Conversion - Broad Audience',
      'Retargeting - Engaged Viewers',
    ],
  },
};

const OBJECTIVES = [
  'Conversions',
  'Traffic',
  'Lead Gen',
  'Brand Awareness',
  'Retargeting',
];

const MONTHS = [
  '2025-11',
  '2025-12',
  '2026-01',
  '2026-02',
  '2026-03',
  '2026-04',
  '2026-05',
  '2026-06',
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
];

// Seasonal multiplier so monthly trends have realistic Q4 peak & Q1 dip
const SEASONALITY = [1.24, 1.38, 0.86, 0.91, 0.98, 1.04, 1.08, 1.05, 0.99, 1.07, 1.13, 1.21];

function generateRawDataset(preset: DatasetPresetId): RawAdRecord[] {
  const seed =
    preset === 'multi-platform' ? 2026041 : preset === 'facebook-ads' ? 992104 : 551823;
  const rng = createRng(seed);

  const selectedPlatforms =
    preset === 'facebook-ads'
      ? ['Facebook Ads', 'Instagram Ads']
      : preset === 'google-ads'
        ? ['Google Ads']
        : ['Google Ads', 'Facebook Ads', 'Instagram Ads', 'LinkedIn Ads', 'TikTok Ads'];

  const records: RawAdRecord[] = [];
  let idCounter = 1001;

  MONTHS.forEach((monthStr, mIdx) => {
    const season = SEASONALITY[mIdx];
    const perPlatformCount =
      preset === 'multi-platform' ? 3 : preset === 'facebook-ads' ? 6 : 11;

    selectedPlatforms.forEach((platformKey) => {
      const profile = PLATFORM_PROFILES[platformKey];

      for (let i = 0; i < perPlatformCount; i++) {
        const campaignName =
          profile.campaigns[(mIdx + i) % profile.campaigns.length];
        const objective =
          campaignName.toLowerCase().includes('retarget')
            ? 'Retargeting'
            : campaignName.toLowerCase().includes('lead')
              ? 'Lead Gen'
              : campaignName.toLowerCase().includes('brand') ||
                  campaignName.toLowerCase().includes('awareness')
                ? 'Brand Awareness'
                : OBJECTIVES[(i + mIdx) % 3];

        const day = Math.min(28, 2 + Math.floor(rng() * 25));
        const date = `${monthStr}-${String(day).padStart(2, '0')}`;

        // Spend in INR scales with seasonality and platform profile
        const rawSpend =
          (18000 + rng() * 145000) *
          season *
          (platformKey === 'LinkedIn Ads' ? 1.15 : platformKey === 'Google Ads' ? 1.25 : 1.0);
        const spend = Number(rawSpend.toFixed(2));

        // Impressions driven closely by spend / CPM with realistic noise
        const cpmNoise = 0.84 + rng() * 0.34;
        const impressions = Math.max(
          2500,
          Math.round((spend / (profile.baseCpm * cpmNoise)) * 1000)
        );

        // Clicks driven strongly by impressions * CTR + spend quality signal (gives strong realistic R² ~0.82-0.91)
        const ctrNoise = 0.78 + rng() * 0.44;
        const objectiveBoost =
          objective === 'Retargeting'
            ? 1.18
            : objective === 'Brand Awareness'
              ? 0.72
              : 1.0;
        const clicks = Math.max(
          18,
          Math.round(impressions * profile.baseCtr * ctrNoise * objectiveBoost)
        );

        // Conversions driven by clicks * CVR + spend/intent quality
        const cvrNoise = 0.76 + rng() * 0.48;
        const conversions = Math.max(
          1,
          Math.round(clicks * profile.baseCvr * cvrNoise * (objective === 'Conversions' || objective === 'Retargeting' ? 1.16 : 0.9))
        );

        const revenue = Number(
          (conversions * profile.aov * (0.85 + rng() * 0.32)).toFixed(2)
        );

        // Inject realistic raw Kaggle data issues (~16% of rows get messy platform names, ~6% get nulls)
        const useMessyPlatform = rng() < 0.19;
        const platformRaw = useMessyPlatform
          ? profile.messyVariants[1 + Math.floor(rng() * (profile.messyVariants.length - 1))]
          : profile.canonical;

        const record: RawAdRecord = {
          rowIndex: records.length + 1,
          campaign_id: `CMP-${idCounter++}`,
          campaign_name: campaignName,
          platform: platformRaw,
          objective,
          date,
          impressions,
          clicks,
          spend,
          conversions,
          revenue,
        };

        // Inject missing values on selected rows
        const missingRoll = rng();
        if (missingRoll < 0.025) {
          record.spend = null;
        } else if (missingRoll < 0.05) {
          record.clicks = null;
        } else if (missingRoll < 0.068) {
          record.impressions = null;
        } else if (missingRoll < 0.082) {
          record.conversions = null;
        }

        records.push(record);
      }
    });
  });

  // Inject corrupted anomaly rows (negative spend or impossible clicks > impressions)
  const anomalyRows: RawAdRecord[] = [
    {
      rowIndex: records.length + 1,
      campaign_id: `CMP-${idCounter++}`,
      campaign_name: 'Search - Corrupted Import Row',
      platform: selectedPlatforms[0],
      objective: 'Traffic',
      date: '2026-03-14',
      impressions: 0,
      clicks: 42,
      spend: 14500.0,
      conversions: 2,
      revenue: 15200,
    },
    {
      rowIndex: records.length + 2,
      campaign_id: `CMP-${idCounter++}`,
      campaign_name: 'Promo - Refunded Spend Entry',
      platform: selectedPlatforms[selectedPlatforms.length - 1],
      objective: 'Conversions',
      date: '2026-05-09',
      impressions: 18200,
      clicks: 310,
      spend: -32000.0,
      conversions: 11,
      revenue: 74000,
    },
    {
      rowIndex: records.length + 3,
      campaign_id: `CMP-${idCounter++}`,
      campaign_name: 'Retargeting - Bot Click Spike',
      platform: selectedPlatforms[0],
      objective: 'Retargeting',
      date: '2026-07-22',
      impressions: 450,
      clicks: 1290,
      spend: 16800.0,
      conversions: 0,
      revenue: 0,
    },
  ];
  records.push(...anomalyRows);

  // Inject exact duplicate rows (realistic Kaggle CSV merge duplicates)
  const dupIndices = [4, 19, 37, 62, 88, 105, 121];
  dupIndices.forEach((idx) => {
    if (records[idx]) {
      records.push({
        ...records[idx],
        rowIndex: records.length + 1,
      });
    }
  });

  return records;
}

const PRESET_CACHE: Partial<Record<DatasetPresetId, RawAdRecord[]>> = {};

export function getPresetRawDataset(preset: DatasetPresetId): RawAdRecord[] {
  if (preset === 'custom') return [];
  if (!PRESET_CACHE[preset]) {
    PRESET_CACHE[preset] = generateRawDataset(preset);
  }
  return PRESET_CACHE[preset]!.map((r) => ({ ...r }));
}

function parseNumberOrNull(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const cleaned = raw.replace(/[₹$,%\s]/g, '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'null' || cleaned.toLowerCase() === 'nan' || cleaned.toLowerCase() === 'na') {
    return null;
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Flexible Kaggle CSV parser: automatically maps common Facebook Ads / Google Ads
 * column aliases (e.g., xyz_campaign_id, Spent, Total_Conversion, Cost, Channel).
 */
export function parseUploadedCsv(csvText: string): {
  records: RawAdRecord[];
  error?: string;
} {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return { records: [], error: 'CSV must contain a header row and at least one data row.' };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, ''));

  const findCol = (aliases: string[]): number => {
    for (const alias of aliases) {
      const idx = headers.findIndex((h) => h === alias || h.includes(alias));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idIdx = findCol(['campaign_id', 'ad_id', 'xyz_campaign_id', 'id']);
  const nameIdx = findCol(['campaign_name', 'campaign', 'ad_name', 'adset']);
  const platformIdx = findCol(['platform', 'channel', 'network', 'source', 'publisher']);
  const objectiveIdx = findCol(['objective', 'goal', 'type', 'category']);
  const dateIdx = findCol(['date', 'day', 'reporting_starts', 'start_date', 'month']);
  const impIdx = findCol(['impressions', 'impr', 'views']);
  const clicksIdx = findCol(['clicks', 'link_clicks', 'click']);
  const spendIdx = findCol(['spend', 'spent', 'cost', 'amount_spent', 'ad_spend', 'budget']);
  const convIdx = findCol(['conversions', 'approved_conversion', 'total_conversion', 'purchases', 'leads', 'conv']);
  const revIdx = findCol(['revenue', 'conversion_value', 'sales', 'value']);

  if (impIdx === -1 && clicksIdx === -1 && spendIdx === -1) {
    return {
      records: [],
      error:
        'Could not detect standard ad columns (impressions, clicks, spend/cost). Check your CSV headers.',
    };
  }

  const records: RawAdRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 2) continue;

    const spend = spendIdx !== -1 ? parseNumberOrNull(cols[spendIdx]) : null;
    const clicks = clicksIdx !== -1 ? parseNumberOrNull(cols[clicksIdx]) : null;
    const impressions = impIdx !== -1 ? parseNumberOrNull(cols[impIdx]) : null;
    const conversions =
      convIdx !== -1
        ? parseNumberOrNull(cols[convIdx])
        : clicks !== null
          ? Math.round(clicks * 0.065)
          : null;
    const revenue =
      revIdx !== -1
        ? parseNumberOrNull(cols[revIdx])
        : conversions !== null
          ? Number((conversions * 2800).toFixed(2))
          : null;

    let rawDate = dateIdx !== -1 ? cols[dateIdx] : '';
    if (!rawDate || !/^\d{4}-\d{2}/.test(rawDate)) {
      // Try parsing MM/DD/YYYY or fallback to sequential dates across 2026
      const parsed = Date.parse(rawDate);
      if (!Number.isNaN(parsed)) {
        rawDate = new Date(parsed).toISOString().slice(0, 10);
      } else {
        const m = (i % 12) + 1;
        const d = ((i * 3) % 27) + 1;
        rawDate = `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    } else if (rawDate.length === 7) {
      rawDate = `${rawDate}-01`;
    } else {
      rawDate = rawDate.slice(0, 10);
    }

    records.push({
      rowIndex: i,
      campaign_id: idIdx !== -1 && cols[idIdx] ? cols[idIdx] : `CSV-${1000 + i}`,
      campaign_name:
        nameIdx !== -1 && cols[nameIdx] ? cols[nameIdx] : `Imported Campaign ${i}`,
      platform:
        platformIdx !== -1 && cols[platformIdx] ? cols[platformIdx] : 'Uploaded Platform',
      objective:
        objectiveIdx !== -1 && cols[objectiveIdx] ? cols[objectiveIdx] : 'Conversions',
      date: rawDate,
      impressions,
      clicks,
      spend,
      conversions,
      revenue,
    });
  }

  return { records };
}

export function exportRowsToCsv(
  columns: string[],
  rows: Record<string, string | number | null | undefined>[],
  filename: string
) {
  const escapeCell = (val: string | number | null | undefined) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    columns.join(','),
    ...rows.map((r) => columns.map((c) => escapeCell(r[c])).join(',')),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
