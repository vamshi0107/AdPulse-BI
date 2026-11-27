import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Download,
  Search,
  X,
} from 'lucide-react';
import { CleanedAdRecord } from '../types/adData';
import { computeDashboardAggregates, formatMonthLabel } from '../engine/etl';
import { exportRowsToCsv } from '../data/datasets';

interface DashboardViewProps {
  cleanedRows: CleanedAdRecord[];
  onNavigateToPrediction: () => void;
}

type TrendMode = 'spend_clicks' | 'ctr_cpc' | 'conversions_roas';
type SortKey = 'spend' | 'impressions' | 'clicks' | 'ctr' | 'cpc' | 'conversions' | 'roas';

const PLATFORM_COLORS: Record<string, string> = {
  'Google Ads': '#2563EB',
  'Facebook Ads': '#0284C7',
  'Instagram Ads': '#E11D48',
  'LinkedIn Ads': '#0F766E',
  'TikTok Ads': '#475569',
};

function getPlatformColor(platform: string): string {
  return PLATFORM_COLORS[platform] ?? '#334155';
}

function formatCurrency(v: number): string {
  if (v >= 10_000_000) return `₹${(v / 10_000_000).toFixed(2)} Cr`;
  if (v >= 100_000) return `₹${(v / 100_000).toFixed(2)} L`;
  return `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatAxisInr(v: number): string {
  if (v >= 10_000_000) return `₹${(v / 10_000_000).toFixed(1)}Cr`;
  if (v >= 100_000) return `₹${(v / 100_000).toFixed(1)}L`;
  if (v >= 1_000) return `₹${(v / 1_000).toFixed(0)}k`;
  return `₹${v}`;
}

function formatCompact(v: number): string {
  if (v >= 10_000_000) return `${(v / 10_000_000).toFixed(2)} Cr`;
  if (v >= 100_000) return `${(v / 100_000).toFixed(2)} L`;
  return v.toLocaleString('en-IN');
}

const Sparkline: React.FC<{ data: number[]; color: string }> = ({ data, color }) => {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const width = 64;
  const height = 22;
  const points = data
    .map((val, idx) => {
      const x = (idx / (data.length - 1)) * width;
      const y = height - 3 - ((val - min) / range) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  cleanedRows,
  onNavigateToPrediction,
}) => {
  const [selectedPlatform, setSelectedPlatform] = useState<string>('All');
  const [selectedObjective, setSelectedObjective] = useState<string>('All');
  const [selectedMonth, setSelectedMonth] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [trendMode, setTrendMode] = useState<TrendMode>('spend_clicks');
  const [sortKey, setSortKey] = useState<SortKey>('roas');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [inspectedCampaign, setInspectedCampaign] = useState<CleanedAdRecord | null>(null);

  const platforms = useMemo(
    () => ['All', ...Array.from(new Set(cleanedRows.map((r) => r.platform))).sort()],
    [cleanedRows]
  );

  const objectives = useMemo(
    () => ['All', ...Array.from(new Set(cleanedRows.map((r) => r.objective))).sort()],
    [cleanedRows]
  );

  const months = useMemo(
    () => ['All', ...Array.from(new Set(cleanedRows.map((r) => r.month))).sort()],
    [cleanedRows]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cleanedRows.filter((r) => {
      if (selectedPlatform !== 'All' && r.platform !== selectedPlatform) return false;
      if (selectedObjective !== 'All' && r.objective !== selectedObjective) return false;
      if (selectedMonth !== 'All' && r.month !== selectedMonth) return false;
      if (
        q &&
        !r.campaign_name.toLowerCase().includes(q) &&
        !r.campaign_id.toLowerCase().includes(q) &&
        !r.platform.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [cleanedRows, selectedPlatform, selectedObjective, selectedMonth, searchQuery]);

  const { kpi, byPlatform, byMonth } = useMemo(
    () => computeDashboardAggregates(filteredRows),
    [filteredRows]
  );

  const sortedCampaigns = useMemo(() => {
    return [...filteredRows].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortAsc ? diff : -diff;
    });
  }, [filteredRows, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const resetFilters = () => {
    setSelectedPlatform('All');
    setSelectedObjective('All');
    setSelectedMonth('All');
    setSearchQuery('');
  };

  const hasActiveFilters =
    selectedPlatform !== 'All' ||
    selectedObjective !== 'All' ||
    selectedMonth !== 'All' ||
    searchQuery.trim().length > 0;

  const executiveSummary = useMemo(() => {
    if (filteredRows.length === 0) return null;
    const bestRoasChannel = [...byPlatform].sort((a, b) => b.roas - a.roas)[0];
    const lowestCpcChannel = [...byPlatform].sort((a, b) => a.cpc - b.cpc)[0];
    const topSpendChannel = byPlatform[0];
    const peakMonth = [...byMonth].sort((a, b) => b.clicks - a.clicks)[0];

    return {
      bestRoasChannel,
      lowestCpcChannel,
      topSpendChannel,
      peakMonth,
    };
  }, [filteredRows.length, byPlatform, byMonth]);

  const handleExportFiltered = () => {
    const cols = [
      'campaign_id',
      'campaign_name',
      'platform',
      'objective',
      'date',
      'impressions',
      'clicks',
      'spend',
      'conversions',
      'revenue',
      'ctr',
      'cpc',
      'cvr',
      'cpa',
      'roas',
    ];
    exportRowsToCsv(
      cols,
      sortedCampaigns.map((r) => ({ ...r })),
      'ad_performance_filtered_report.csv'
    );
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Filter Bar */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Executive Performance Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {kpi.campaignCount.toLocaleString('en-IN')} cleaned campaigns
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            {byMonth.length > 0
              ? `${byMonth[0].label} – ${byMonth[byMonth.length - 1].label}`
              : 'No active date range'}
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            {byPlatform.length} {byPlatform.length === 1 ? 'ad platform' : 'ad platforms'}
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            Currency: INR (₹)
          </p>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search campaign or ID..."
              aria-label="Search campaigns"
              className="h-9 w-48 rounded-lg border border-slate-200 bg-white pl-8.5 pr-3 text-xs text-slate-900 placeholder:text-slate-400 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <select
            value={selectedPlatform}
            onChange={(e) => setSelectedPlatform(e.target.value)}
            aria-label="Filter by platform"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          >
            {platforms.map((p) => (
              <option key={p} value={p}>
                {p === 'All' ? 'All Platforms' : p}
              </option>
            ))}
          </select>

          <select
            value={selectedObjective}
            onChange={(e) => setSelectedObjective(e.target.value)}
            aria-label="Filter by objective"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          >
            {objectives.map((o) => (
              <option key={o} value={o}>
                {o === 'All' ? 'All Objectives' : o}
              </option>
            ))}
          </select>

          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Filter by month"
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {m === 'All' ? 'All Months' : formatMonthLabel(m)}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="h-9 whitespace-nowrap rounded-lg px-3 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {filteredRows.length === 0 ? (
        <div className="rounded-xl border border-slate-200/90 bg-white p-12 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            No campaigns match these filters
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Clear your search query or broaden the platform and month filters to view analytics.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 inline-flex items-center rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        <>
          {/* Executive KPI Strip with Real Monthly Sparklines */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Total Spend</p>
                <Sparkline data={byMonth.map((m) => m.spend)} color="#2563EB" />
              </div>
              <p className="mt-2 font-mono text-[22px] font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatCurrency(kpi.totalSpend)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                {kpi.spendMomDelta !== null ? (
                  <span className={kpi.spendMomDelta >= 0 ? 'text-slate-700' : 'text-amber-700'}>
                    {kpi.spendMomDelta >= 0 ? '+' : ''}
                    {kpi.spendMomDelta}% vs prior mo
                  </span>
                ) : (
                  'Selected period'
                )}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Impressions</p>
                <Sparkline data={byMonth.map((m) => m.impressions)} color="#64748B" />
              </div>
              <p className="mt-2 font-mono text-[22px] font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatCompact(kpi.totalImpressions)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                CPM ₹{(kpi.totalImpressions > 0 ? (kpi.totalSpend / kpi.totalImpressions) * 1000 : 0).toFixed(2)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Total Clicks</p>
                <Sparkline data={byMonth.map((m) => m.clicks)} color="#0F172A" />
              </div>
              <p className="mt-2 font-mono text-[22px] font-semibold tracking-tight text-slate-900 tabular-nums">
                {formatCompact(kpi.totalClicks)}
              </p>
              <p className="mt-1.5 text-xs tabular-nums">
                {kpi.clicksMomDelta !== null ? (
                  <span className={kpi.clicksMomDelta >= 0 ? 'text-emerald-700 font-medium' : 'text-red-600 font-medium'}>
                    {kpi.clicksMomDelta >= 0 ? 'Up ' : 'Down '}
                    {Math.abs(kpi.clicksMomDelta)}% MoM
                  </span>
                ) : (
                  <span className="text-slate-500">Selected period</span>
                )}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Average CTR</p>
                <Sparkline data={byMonth.map((m) => m.ctr)} color="#0284C7" />
              </div>
              <p className="mt-2 font-mono text-[22px] font-semibold tracking-tight text-slate-900 tabular-nums">
                {kpi.avgCtr.toFixed(2)}%
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                Clicks ÷ Impressions
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Average CPC</p>
                <Sparkline data={byMonth.map((m) => m.cpc)} color="#D97706" />
              </div>
              <p className="mt-2 font-mono text-[22px] font-semibold tracking-tight text-slate-900 tabular-nums">
                ₹{kpi.avgCpc.toFixed(2)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                Spend ÷ Clicks
              </p>
            </div>

            <div className="rounded-xl border border-slate-900 bg-[#0B1120] p-4 text-white shadow-[0_1px_2px_rgba(15,23,42,0.08)]">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-medium text-slate-300">Blended ROAS</p>
                <Sparkline data={byMonth.map((m) => m.roas)} color="#60A5FA" />
              </div>
              <p className="mt-2 font-mono text-[22px] font-semibold tracking-tight text-white tabular-nums">
                {kpi.blendedRoas.toFixed(2)}x
              </p>
              <p className="mt-1.5 text-xs text-slate-400 tabular-nums">
                {formatCompact(kpi.totalConversions)} conv · ₹{Math.round(kpi.avgCpa).toLocaleString('en-IN')} CPA
              </p>
            </div>
          </div>

          {/* Primary Charts Grid: Monthly Trends (7 cols) + Platform Spend vs Clicks (5 cols) */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:col-span-7">
              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Monthly Performance Trends
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Dual-axis trajectory across {byMonth.length} reporting months
                  </p>
                </div>
                <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      ['spend_clicks', 'Spend & Clicks'],
                      ['ctr_cpc', 'CTR & CPC'],
                      ['conversions_roas', 'Conv. & ROAS'],
                    ] as [TrendMode, string][]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setTrendMode(mode)}
                      className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        trendMode === mode
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={byMonth} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                    <defs>
                      <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2563EB" stopOpacity={0.22} />
                        <stop offset="100%" stopColor="#2563EB" stopOpacity={0.01} />
                      </linearGradient>
                      <linearGradient id="convGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#16A34A" stopOpacity={0.2} />
                        <stop offset="100%" stopColor="#16A34A" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F6" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                      dy={6}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) =>
                        trendMode === 'spend_clicks'
                          ? formatAxisInr(Number(v))
                          : trendMode === 'ctr_cpc'
                            ? `${v}%`
                            : `${v}`
                      }
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) =>
                        trendMode === 'spend_clicks'
                          ? `${(v / 1000).toFixed(0)}k`
                          : trendMode === 'ctr_cpc'
                            ? `₹${v}`
                            : `${v}x`
                      }
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: '1px solid #1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.22)',
                      }}
                      labelStyle={{ color: '#94A3B8', marginBottom: '4px', fontWeight: 500 }}
                      itemStyle={{ color: '#F8FAFC', padding: '1px 0' }}
                      formatter={(value, name) => {
                        const num = Number(value ?? 0);
                        const label = String(name ?? '');
                        if (label === 'Ad Spend') return [`₹${num.toLocaleString('en-IN')}`, label];
                        if (label === 'Avg CTR') return [`${num}%`, label];
                        if (label === 'Avg CPC') return [`₹${num.toFixed(2)}`, label];
                        if (label === 'ROAS') return [`${num.toFixed(2)}x`, label];
                        return [num.toLocaleString('en-IN'), label];
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />

                    {trendMode === 'spend_clicks' && (
                      <>
                        <Area
                          yAxisId="left"
                          type="monotone"
                          dataKey="spend"
                          name="Ad Spend"
                          stroke="#2563EB"
                          strokeWidth={2.25}
                          fill="url(#spendGradient)"
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="clicks"
                          name="Clicks"
                          stroke="#0F172A"
                          strokeWidth={2.25}
                          dot={{ r: 3, fill: '#0F172A', strokeWidth: 0 }}
                          activeDot={{ r: 5, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 2 }}
                        />
                      </>
                    )}

                    {trendMode === 'ctr_cpc' && (
                      <>
                        <Line
                          yAxisId="left"
                          type="monotone"
                          dataKey="ctr"
                          name="Avg CTR"
                          stroke="#2563EB"
                          strokeWidth={2.25}
                          dot={{ r: 3, fill: '#2563EB', strokeWidth: 0 }}
                          activeDot={{ r: 5, stroke: '#FFFFFF', strokeWidth: 2 }}
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="cpc"
                          name="Avg CPC"
                          stroke="#D97706"
                          strokeWidth={2.25}
                          dot={{ r: 3, fill: '#D97706', strokeWidth: 0 }}
                          activeDot={{ r: 5, stroke: '#FFFFFF', strokeWidth: 2 }}
                        />
                      </>
                    )}

                    {trendMode === 'conversions_roas' && (
                      <>
                        <Area
                          yAxisId="left"
                          type="monotone"
                          dataKey="conversions"
                          name="Conversions"
                          stroke="#16A34A"
                          strokeWidth={2.25}
                          fill="url(#convGradient)"
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="roas"
                          name="ROAS"
                          stroke="#2563EB"
                          strokeWidth={2.25}
                          dot={{ r: 3, fill: '#2563EB', strokeWidth: 0 }}
                          activeDot={{ r: 5, stroke: '#FFFFFF', strokeWidth: 2 }}
                        />
                      </>
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Spend vs Clicks by Platform */}
            <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:col-span-5">
              <div className="mb-5">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Spend vs. Clicks by Platform
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Channel investment paired against delivered click volume
                </p>
              </div>

              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={byPlatform}
                    margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
                    barGap={6}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F6" vertical={false} />
                    <XAxis
                      dataKey="platform"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                      dy={6}
                      tickFormatter={(v: string) => v.replace(' Ads', '')}
                    />
                    <YAxis
                      yAxisId="spend"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatAxisInr(Number(v))}
                    />
                    <YAxis
                      yAxisId="clicks"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip
                      cursor={{ fill: '#F8FAFC' }}
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: '1px solid #1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.22)',
                      }}
                      labelStyle={{ color: '#94A3B8', marginBottom: '4px', fontWeight: 500 }}
                      itemStyle={{ color: '#F8FAFC', padding: '1px 0' }}
                      formatter={(value, name) => {
                        const num = Number(value ?? 0);
                        const label = String(name ?? '');
                        return label === 'Spend'
                          ? [`₹${num.toLocaleString('en-IN')}`, label]
                          : [num.toLocaleString('en-IN'), label];
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />
                    <Bar
                      yAxisId="spend"
                      dataKey="spend"
                      name="Spend"
                      fill="#2563EB"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={26}
                    >
                      {byPlatform.map((entry) => (
                        <Cell key={entry.platform} fill={getPlatformColor(entry.platform)} />
                      ))}
                    </Bar>
                    <Bar
                      yAxisId="clicks"
                      dataKey="clicks"
                      name="Clicks"
                      fill="#CBD5E1"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={26}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Channel Efficiency Breakdown (5 cols) + Client Business Translation (7 cols) */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Channel Share & Efficiency Breakdown */}
            <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Channel Mix & Efficiency
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Share of total spend paired with platform ROAS and CPC
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {byPlatform.map((ch) => {
                  const sharePct =
                    kpi.totalSpend > 0 ? Math.round((ch.spend / kpi.totalSpend) * 100) : 0;
                  const color = getPlatformColor(ch.platform);
                  return (
                    <div key={ch.platform}>
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 font-medium text-slate-900">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                            style={{ backgroundColor: color }}
                            aria-hidden="true"
                          />
                          <span>{ch.platform}</span>
                        </div>
                        <div className="flex items-center gap-3 font-mono tabular-nums">
                          <span className="text-slate-500">{sharePct}%</span>
                          <span className="text-slate-700">₹{ch.cpc.toFixed(2)} CPC</span>
                          <span className="font-semibold text-slate-900">
                            {ch.roas.toFixed(2)}x
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(4, sharePct)}%`, backgroundColor: color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Executive Client Summary */}
            {executiveSummary && (
              <section className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:col-span-7">
                <div>
                  <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="font-display text-base font-semibold text-slate-900">
                        Client Business Translation
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Executive takeaways synthesized for non-technical stakeholders
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onNavigateToPrediction}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-600"
                    >
                      Open Forecast Slide
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-4 divide-y divide-slate-100">
                    <div className="py-3 first:pt-0">
                      <p className="text-xs font-semibold text-slate-900">
                        01. Highest Return Channel
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">
                        <span className="font-semibold text-slate-900">
                          {executiveSummary.bestRoasChannel.platform}
                        </span>{' '}
                        led overall profitability at{' '}
                        <span className="font-mono font-semibold text-blue-700 tabular-nums">
                          {executiveSummary.bestRoasChannel.roas.toFixed(2)}x ROAS
                        </span>{' '}
                        and{' '}
                        <span className="font-mono font-medium text-slate-800 tabular-nums">
                          {executiveSummary.bestRoasChannel.ctr.toFixed(2)}% CTR
                        </span>{' '}
                        across {executiveSummary.bestRoasChannel.campaigns} campaigns.
                      </p>
                    </div>

                    <div className="py-3">
                      <p className="text-xs font-semibold text-slate-900">
                        02. Most Cost-Efficient Traffic
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">
                        <span className="font-semibold text-slate-900">
                          {executiveSummary.lowestCpcChannel.platform}
                        </span>{' '}
                        delivered clicks at the lowest unit cost (
                        <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                          ₹{executiveSummary.lowestCpcChannel.cpc.toFixed(2)} CPC
                        </span>
                        ), driving{' '}
                        <span className="font-mono font-medium text-slate-800 tabular-nums">
                          {executiveSummary.lowestCpcChannel.clicks.toLocaleString('en-IN')}
                        </span>{' '}
                        clicks on{' '}
                        <span className="font-mono font-medium text-slate-800 tabular-nums">
                          {formatCurrency(executiveSummary.lowestCpcChannel.spend)}
                        </span>{' '}
                        spend.
                      </p>
                    </div>

                    <div className="pt-3">
                      <p className="text-xs font-semibold text-slate-900">
                        03. Recommended Budget Action
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">
                        Peak traffic occurred in{' '}
                        <span className="font-semibold text-slate-900">
                          {executiveSummary.peakMonth.label}
                        </span>{' '}
                        (
                        <span className="font-mono font-medium text-slate-800 tabular-nums">
                          {executiveSummary.peakMonth.clicks.toLocaleString('en-IN')}
                        </span>{' '}
                        clicks). Shifting 10–15% of spend from sub-2.2% CTR placements into top{' '}
                        {executiveSummary.bestRoasChannel.platform} ad groups offers the clearest ROAS lift.
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </div>

          {/* High-Density Campaign Ledger */}
          <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Campaign Performance Ledger
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Showing top {Math.min(25, sortedCampaigns.length)} of{' '}
                  {sortedCampaigns.length.toLocaleString('en-IN')} campaigns · Select any row to inspect unit economics
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportFiltered}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="py-3 pl-5 pr-3">Campaign</th>
                    <th className="px-3 py-3">Platform</th>
                    <th className="px-3 py-3">Month</th>
                    {(
                      [
                        ['spend', 'Spend'],
                        ['impressions', 'Impressions'],
                        ['clicks', 'Clicks'],
                        ['ctr', 'CTR'],
                        ['cpc', 'CPC'],
                        ['conversions', 'Conv.'],
                        ['roas', 'ROAS'],
                      ] as [SortKey, string][]
                    ).map(([key, label]) => (
                      <th key={key} className="px-3 py-3 text-right last:pr-5">
                        <button
                          type="button"
                          onClick={() => handleSort(key)}
                          className="inline-flex items-center justify-end gap-1 font-medium text-slate-600 transition-colors hover:text-slate-900"
                        >
                          {label}
                          {sortKey === key ? (
                            sortAsc ? (
                              <ArrowUp className="h-3 w-3 text-blue-600" />
                            ) : (
                              <ArrowDown className="h-3 w-3 text-blue-600" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 text-slate-300" />
                          )}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedCampaigns.slice(0, 25).map((row) => (
                    <tr
                      key={`${row.campaign_id}-${row.date}`}
                      onClick={() => setInspectedCampaign(row)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/90"
                    >
                      <td className="py-3 pl-5 pr-3">
                        <div className="font-medium text-slate-900">{row.campaign_name}</div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          <span className="font-mono">{row.campaign_id}</span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span>{row.objective}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs font-medium text-slate-700">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-[2px]"
                            style={{ backgroundColor: getPlatformColor(row.platform) }}
                            aria-hidden="true"
                          />
                          <span>{row.platform}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-500 tabular-nums">
                        {row.month}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs font-medium text-slate-900 tabular-nums">
                        ₹{row.spend.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {row.impressions.toLocaleString('en-IN')}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs text-slate-900 tabular-nums">
                        {row.clicks.toLocaleString('en-IN')}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {row.ctr.toFixed(2)}%
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                        ₹{row.cpc.toFixed(2)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {row.conversions.toLocaleString('en-IN')}
                      </td>
                      <td
                        className={`whitespace-nowrap py-3 pl-3 pr-5 text-right font-mono text-xs font-semibold tabular-nums ${
                          row.roas >= 3
                            ? 'text-emerald-700'
                            : row.roas >= 1.5
                              ? 'text-slate-900'
                              : 'text-amber-700'
                        }`}
                      >
                        {row.roas.toFixed(2)}x
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Campaign Unit Economics Inspection Drawer */}
      {inspectedCampaign && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/45 backdrop-blur-[1px]"
          onClick={() => setInspectedCampaign(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0B1120] p-6 text-white">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-xs text-slate-400">
                    {inspectedCampaign.campaign_id} · {inspectedCampaign.date}
                  </p>
                  <h3 className="mt-1.5 font-display text-lg font-semibold text-white">
                    {inspectedCampaign.campaign_name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    {inspectedCampaign.platform} · {inspectedCampaign.objective}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedCampaign(null)}
                  aria-label="Close campaign detail"
                  className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-800 pt-4">
                <div>
                  <p className="text-xs text-slate-400">Ad Spend</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                    ₹{inspectedCampaign.spend.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Attributed Revenue</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
                    ₹{inspectedCampaign.revenue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <dl className="divide-y divide-slate-100 text-sm">
                {[
                  ['Impressions', inspectedCampaign.impressions.toLocaleString('en-IN')],
                  ['Clicks', inspectedCampaign.clicks.toLocaleString('en-IN')],
                  ['Click-Through Rate (CTR)', `${inspectedCampaign.ctr.toFixed(2)}%`],
                  ['Cost Per Click (CPC)', `₹${inspectedCampaign.cpc.toFixed(2)}`],
                  ['Conversions', inspectedCampaign.conversions.toLocaleString('en-IN')],
                  ['Conversion Rate (CVR)', `${inspectedCampaign.cvr.toFixed(2)}%`],
                  ['Cost Per Acquisition (CPA)', `₹${inspectedCampaign.cpa.toFixed(2)}`],
                  ['Return on Ad Spend (ROAS)', `${inspectedCampaign.roas.toFixed(2)}x`],
                ].map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between py-2.5">
                    <dt className="text-slate-600">{label}</dt>
                    <dd className="font-mono font-medium text-slate-900 tabular-nums">{val}</dd>
                  </div>
                ))}
              </dl>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700">
                <p className="font-semibold text-slate-900">Efficiency Assessment</p>
                <p className="mt-1">
                  {inspectedCampaign.roas >= 3
                    ? 'Outperforming benchmark. Strong candidate for 15–20% incremental daily budget expansion.'
                    : inspectedCampaign.roas >= 1.5
                      ? 'Profitable delivery. Test refreshed ad creative to raise CTR and lower CPC further.'
                      : 'Below target return. Audit audience overlap and landing page conversion friction.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
