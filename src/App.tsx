import React, { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronRight,
  Database,
  FileCode2,
  Filter,
  Menu,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  CleaningConfig,
  DatasetPresetId,
  RawAdRecord,
  RegressionConfig,
} from './types/adData';
import {
  DATASET_PRESETS,
  getPresetRawDataset,
  parseUploadedCsv,
} from './data/datasets';
import {
  computeDashboardAggregates,
  DEFAULT_CLEANING_CONFIG,
  runEtlPipeline,
} from './engine/etl';
import { trainLinearRegression } from './engine/regression';
import { DashboardView } from './components/DashboardView';
import { EtlStudioView } from './components/EtlStudioView';
import { SqlWorkbenchView } from './components/SqlWorkbenchView';
import { PredictionLabView } from './components/PredictionLabView';
import { PortfolioExportView } from './components/PortfolioExportView';

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  section: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'dashboard',
    label: 'Overview',
    section: 'Executive Dashboard',
    subtitle: 'KPIs & channel trends',
    icon: BarChart3,
  },
  {
    id: 'etl',
    label: 'ETL & Cleaning',
    section: 'Pandas Pipeline',
    subtitle: 'CSV audit & features',
    icon: Filter,
  },
  {
    id: 'sql',
    label: 'SQL Workbench',
    section: 'MySQL Analytics',
    subtitle: 'Query ad_campaigns',
    icon: Database,
  },
  {
    id: 'ml',
    label: 'ML Predictions',
    section: 'Linear Regression',
    subtitle: 'R² fit & forecast slide',
    icon: TrendingUp,
  },
  {
    id: 'portfolio',
    label: 'GitHub Code Kit',
    section: 'Portfolio Export',
    subtitle: 'Python, SQL & README',
    icon: FileCode2,
  },
];

const BrandMark: React.FC = () => (
  <svg
    width="26"
    height="26"
    viewBox="0 0 28 28"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className="shrink-0"
  >
    <rect width="28" height="28" rx="7" fill="#2563EB" />
    <rect x="6.5" y="14.5" width="3.5" height="7" rx="1.2" fill="#BFDBFE" />
    <rect x="12.25" y="10.5" width="3.5" height="11" rx="1.2" fill="#FFFFFF" />
    <rect x="18" y="6.5" width="3.5" height="15" rx="1.2" fill="#60A5FA" />
  </svg>
);

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [activePreset, setActivePreset] = useState<DatasetPresetId>('multi-platform');
  const [customRawRows, setCustomRawRows] = useState<RawAdRecord[] | null>(null);
  const [customDatasetName, setCustomDatasetName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [cleaningConfig, setCleaningConfig] = useState<CleaningConfig>(DEFAULT_CLEANING_CONFIG);

  const [regressionConfig, setRegressionConfig] = useState<RegressionConfig>({
    target: 'clicks',
    useSpend: true,
    useImpressions: true,
    includePlatformFeatures: true,
    testSplitRatio: 0.2,
  });

  const headerFileInputRef = useRef<HTMLInputElement | null>(null);

  const rawRows = useMemo(() => {
    if (activePreset === 'custom' && customRawRows) return customRawRows;
    return getPresetRawDataset(activePreset);
  }, [activePreset, customRawRows]);

  const { cleanedRows, audit } = useMemo(
    () => runEtlPipeline(rawRows, cleaningConfig),
    [rawRows, cleaningConfig]
  );

  const { kpi, byPlatform } = useMemo(
    () => computeDashboardAggregates(cleanedRows),
    [cleanedRows]
  );

  const regression = useMemo(
    () => trainLinearRegression(cleanedRows, regressionConfig),
    [cleanedRows, regressionConfig]
  );

  const datasetDisplayName = useMemo(() => {
    if (activePreset === 'custom' && customDatasetName) return customDatasetName;
    return (
      DATASET_PRESETS.find((p) => p.id === activePreset)?.name ??
      'Multi-Platform Ad Campaigns'
    );
  }, [activePreset, customDatasetName]);

  const handleSelectPreset = (preset: DatasetPresetId) => {
    setUploadError(null);
    setActivePreset(preset);
  };

  const handleUploadCsvFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const parsed = parseUploadedCsv(text);
      if (parsed.error || parsed.records.length === 0) {
        setUploadError(parsed.error ?? 'Could not parse any rows from this CSV.');
        setActiveTab('etl');
        return;
      }
      setUploadError(null);
      setCustomRawRows(parsed.records);
      setCustomDatasetName(file.name);
      setActivePreset('custom');
      setActiveTab('etl');
    };
    reader.readAsText(file);
  };

  const activeNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const handleNavClick = (id: ActiveTab) => {
    setActiveTab(id);
    setMobileNavOpen(false);
  };

  const renderNavLinks = () => (
    <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Workspace navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavClick(item.id)}
            className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-all duration-150 ${
              active
                ? 'bg-slate-800/95 text-white shadow-xs'
                : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 transition-colors ${
                active ? 'text-blue-400' : 'text-slate-500 group-hover:text-slate-300'
              }`}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium leading-tight">{item.label}</div>
              <div
                className={`mt-0.5 truncate text-[11px] leading-tight ${
                  active ? 'text-slate-300' : 'text-slate-500 group-hover:text-slate-400'
                }`}
              >
                {item.subtitle}
              </div>
            </div>
            {active && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-blue-400" />}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F6FA] text-slate-900">
      {/* Executive Obsidian Sidebar (256px fixed on desktop) */}
      <aside className="hidden w-[256px] shrink-0 flex-col border-r border-slate-800 bg-[#0B1120] text-slate-100 lg:flex">
        <div className="flex h-15 items-center border-b border-slate-800/90 px-5">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="flex items-center gap-2.5 whitespace-nowrap focus-visible:outline-none"
          >
            <BrandMark />
            <span className="font-display text-[15px] font-bold tracking-tight text-white">
              AdPulse BI
            </span>
          </button>
        </div>

        {renderNavLinks()}

        {/* Active Dataset & Model Footer Summary */}
        <div className="border-t border-slate-800/90 p-4">
          <p className="text-[11px] font-medium text-slate-400">Active Dataset</p>
          <p
            className="mt-1 truncate text-xs font-medium text-slate-100"
            title={datasetDisplayName}
          >
            {datasetDisplayName}
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-800 pt-2.5 text-[11px]">
            <div>
              <span className="block text-slate-500">Clean Rows</span>
              <span className="font-mono font-semibold text-slate-200 tabular-nums">
                {audit.cleanedRowCount.toLocaleString('en-IN')}
              </span>
            </div>
            <div>
              <span className="block text-slate-500">Model R²</span>
              <span className="font-mono font-semibold text-blue-400 tabular-nums">
                {regression.r2Test.toFixed(3)}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-950/60 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            className="flex h-full w-64 flex-col bg-[#0B1120] text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-15 items-center justify-between border-b border-slate-800 px-5">
              <div className="flex items-center gap-2.5">
                <BrandMark />
                <span className="font-display text-[15px] font-bold tracking-tight text-white">
                  AdPulse BI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavLinks()}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb Trail left, 1 Primary Action right */}
        <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-6 border-b border-slate-200/90 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm text-slate-500">
              <span className="hidden truncate sm:inline">Ad Performance Studio</span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-slate-900">{activeNav.section}</span>
            </div>
          </div>

          <div className="shrink-0">
            <input
              ref={headerFileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  handleUploadCsvFile(f);
                  e.target.value = '';
                }
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => headerFileInputRef.current?.click()}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-600"
            >
              <Upload className="h-3.5 w-3.5" />
              Import Kaggle CSV
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          {activeTab === 'dashboard' && (
            <DashboardView
              cleanedRows={cleanedRows}
              onNavigateToPrediction={() => setActiveTab('ml')}
            />
          )}

          {activeTab === 'etl' && (
            <EtlStudioView
              activePreset={activePreset}
              customDatasetName={customDatasetName}
              onSelectPreset={handleSelectPreset}
              onUploadCsvFile={handleUploadCsvFile}
              uploadError={uploadError}
              cleaningConfig={cleaningConfig}
              onChangeConfig={setCleaningConfig}
              rawRows={rawRows}
              cleanedRows={cleanedRows}
              audit={audit}
            />
          )}

          {activeTab === 'sql' && <SqlWorkbenchView cleanedRows={cleanedRows} />}

          {activeTab === 'ml' && (
            <PredictionLabView
              cleanedRows={cleanedRows}
              config={regressionConfig}
              onChangeConfig={setRegressionConfig}
              regression={regression}
            />
          )}

          {activeTab === 'portfolio' && (
            <PortfolioExportView
              datasetName={datasetDisplayName}
              audit={audit}
              kpi={kpi}
              byPlatform={byPlatform}
              regression={regression}
            />
          )}
        </main>
      </div>
    </div>
  );
}
