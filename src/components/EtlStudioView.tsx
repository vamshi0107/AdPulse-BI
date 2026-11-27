import React, { useRef, useState } from 'react';
import { ArrowRight, Download, Upload } from 'lucide-react';
import {
  CleanedAdRecord,
  CleaningAudit,
  CleaningConfig,
  DatasetPresetId,
  RawAdRecord,
} from '../types/adData';
import { DATASET_PRESETS, exportRowsToCsv } from '../data/datasets';

interface EtlStudioViewProps {
  activePreset: DatasetPresetId;
  customDatasetName: string | null;
  onSelectPreset: (preset: DatasetPresetId) => void;
  onUploadCsvFile: (file: File) => void;
  uploadError: string | null;
  cleaningConfig: CleaningConfig;
  onChangeConfig: (next: CleaningConfig) => void;
  rawRows: RawAdRecord[];
  cleanedRows: CleanedAdRecord[];
  audit: CleaningAudit;
}

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${
      checked ? 'bg-blue-600' : 'bg-slate-300'
    }`}
  >
    <span
      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform duration-150 ${
        checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
      }`}
    />
  </button>
);

export const EtlStudioView: React.FC<EtlStudioViewProps> = ({
  activePreset,
  customDatasetName,
  onSelectPreset,
  onUploadCsvFile,
  uploadError,
  cleaningConfig,
  onChangeConfig,
  rawRows,
  cleanedRows,
  audit,
}) => {
  const [tableMode, setTableMode] = useState<'cleaned' | 'raw' | 'audit'>('cleaned');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadCsvFile(file);
      e.target.value = '';
    }
  };

  const handleDownloadCleaned = () => {
    const cols = [
      'campaign_id',
      'campaign_name',
      'platform',
      'objective',
      'date',
      'month',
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
      cleanedRows.map((r) => ({ ...r })),
      'cleaned_ad_campaigns.csv'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            ETL & Data Cleaning Studio
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Extract raw Kaggle CSV exports, apply Pandas-style cleaning rules, compute CTR and CPC, and load into MySQL.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Kaggle CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadCleaned}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] transition-colors hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            Download Cleaned CSV
          </button>
        </div>
      </div>

      {uploadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {uploadError}
        </div>
      )}

      {/* Visual 3-Stage ETL Flow Summary */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:grid-cols-3 md:divide-x md:divide-y-0">
        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Stage 01 · Extract CSV</span>
            <ArrowRight className="hidden h-3.5 w-3.5 text-slate-300 md:block" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {audit.rawRowCount.toLocaleString('en-IN')}{' '}
            <span className="font-sans text-xs font-normal text-slate-500">raw rows</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Source ingested with nulls, duplicates & raw channel labels
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Stage 02 · Pandas Transform</span>
            <ArrowRight className="hidden h-3.5 w-3.5 text-slate-300 md:block" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {audit.issues.length}{' '}
            <span className="font-sans text-xs font-normal text-slate-500">actions applied</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {audit.duplicatesRemoved} deduped · {audit.missingValuesHandled} nulls · {audit.anomaliesRemoved} anomalies
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Stage 03 · Load to MySQL</span>
            <span className="font-mono font-semibold text-emerald-700 tabular-nums">
              {audit.retentionRate}% retained
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {audit.cleanedRowCount.toLocaleString('en-IN')}{' '}
            <span className="font-sans text-xs font-normal text-slate-500">clean rows</span>
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${Math.min(100, audit.retentionRate)}%` }}
            />
          </div>
        </div>
      </section>

      {/* Dataset Source Selection + Cleaning Pipeline Controls */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Source Dataset Picker */}
        <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:col-span-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            01. Extract Source Dataset
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Choose a realistic Kaggle-format dataset or upload your own CSV file.
          </p>

          <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
            {DATASET_PRESETS.map((preset) => {
              const selected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  className={`flex w-full items-start justify-between gap-3 py-3.5 text-left transition-colors ${
                    selected ? 'text-blue-700' : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <div>
                    <p className={`text-sm font-semibold ${selected ? 'text-blue-700' : 'text-slate-900'}`}>
                      {preset.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{preset.sourceLabel}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {preset.description}
                    </p>
                  </div>
                  <span
                    className={`mt-1 shrink-0 font-mono text-xs font-semibold ${
                      selected ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  >
                    {selected ? 'Active' : 'Use'}
                  </span>
                </button>
              );
            })}

            {activePreset === 'custom' && customDatasetName && (
              <div className="py-3.5">
                <p className="text-sm font-semibold text-blue-700">
                  Uploaded File: {customDatasetName}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Custom CSV · {rawRows.length.toLocaleString('en-IN')} parsed rows
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Pandas Transform Controls with Sleek Switches */}
        <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:col-span-7">
          <h2 className="font-display text-base font-semibold text-slate-900">
            02. Pandas Transformation & Feature Engineering
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Toggle cleaning rules below to update the MySQL table, charts, and regression model live.
          </p>

          <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
            <div className="flex items-start justify-between gap-4 py-3.5">
              <div>
                <p className="text-sm font-medium text-slate-900">Deduplicate Campaign Rows</p>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  df.drop_duplicates(subset=[&apos;campaign_id&apos;, &apos;date&apos;, &apos;campaign_name&apos;])
                </p>
              </div>
              <ToggleSwitch
                checked={cleaningConfig.removeDuplicates}
                onChange={(next) => onChangeConfig({ ...cleaningConfig, removeDuplicates: next })}
                label="Deduplicate campaign rows"
              />
            </div>

            <div className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">Missing Value Strategy</p>
                <p className="mt-0.5 break-all font-mono text-xs text-slate-500">
                  {cleaningConfig.missingValueStrategy === 'median'
                    ? 'df[num_cols].fillna(df[num_cols].median())'
                    : 'df.dropna(subset=num_cols)'}
                </p>
              </div>
              <div className="inline-flex shrink-0 self-start rounded-lg bg-slate-100 p-1 sm:self-auto">
                <button
                  type="button"
                  onClick={() =>
                    onChangeConfig({ ...cleaningConfig, missingValueStrategy: 'median' })
                  }
                  className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    cleaningConfig.missingValueStrategy === 'median'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Median Impute
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeConfig({ ...cleaningConfig, missingValueStrategy: 'drop' })
                  }
                  className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    cleaningConfig.missingValueStrategy === 'drop'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Drop Null Rows
                </button>
              </div>
            </div>

            <div className="flex items-start justify-between gap-4 py-3.5">
              <div>
                <p className="text-sm font-medium text-slate-900">Standardize Platform Naming</p>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  Normalize &quot;FB Ads&quot;, &quot;google_ads&quot;, &quot;IG_Ads&quot; → canonical channel names
                </p>
              </div>
              <ToggleSwitch
                checked={cleaningConfig.standardizePlatforms}
                onChange={(next) =>
                  onChangeConfig({ ...cleaningConfig, standardizePlatforms: next })
                }
                label="Standardize platform naming"
              />
            </div>

            <div className="flex items-start justify-between gap-4 py-3.5">
              <div>
                <p className="text-sm font-medium text-slate-900">Filter Corrupted Anomalies</p>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  Remove spend &lt; 0, impressions &lt;= 0, or clicks &gt; impressions
                </p>
              </div>
              <ToggleSwitch
                checked={cleaningConfig.filterAnomalies}
                onChange={(next) => onChangeConfig({ ...cleaningConfig, filterAnomalies: next })}
                label="Filter corrupted anomalies"
              />
            </div>

            <div className="flex items-start justify-between gap-4 py-3.5">
              <div>
                <p className="text-sm font-medium text-slate-900">Compute Derived Marketing KPIs</p>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  CTR = clicks / impressions · CPC = spend / clicks · CVR · CPA · ROAS
                </p>
              </div>
              <ToggleSwitch
                checked={cleaningConfig.computeDerivedMetrics}
                onChange={(next) =>
                  onChangeConfig({ ...cleaningConfig, computeDerivedMetrics: next })
                }
                label="Compute derived marketing KPIs"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Table Preview & Audit Log */}
      <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              03. Table Preview & Data Quality Audit
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Inspect cleaned rows loaded into <span className="font-mono text-slate-700">ad_campaigns</span> vs. raw extracted records
            </p>
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTableMode('cleaned')}
              className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                tableMode === 'cleaned'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cleaned Table ({cleanedRows.length})
            </button>
            <button
              type="button"
              onClick={() => setTableMode('raw')}
              className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                tableMode === 'raw'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Raw CSV ({rawRows.length})
            </button>
            <button
              type="button"
              onClick={() => setTableMode('audit')}
              className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                tableMode === 'audit'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cleaning Log ({audit.issues.length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {tableMode === 'cleaned' && (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3">campaign_id</th>
                  <th className="px-3 py-3">campaign_name</th>
                  <th className="px-3 py-3">platform</th>
                  <th className="px-3 py-3">date</th>
                  <th className="px-3 py-3 text-right">impressions</th>
                  <th className="px-3 py-3 text-right">clicks</th>
                  <th className="px-3 py-3 text-right">spend (₹)</th>
                  <th className="px-3 py-3 text-right">ctr (%)</th>
                  <th className="px-3 py-3 text-right">cpc (₹)</th>
                  <th className="py-3 pl-3 pr-5 text-right">roas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {cleanedRows.slice(0, 20).map((row) => (
                  <tr key={`${row.campaign_id}-${row.date}`} className="hover:bg-slate-50">
                    <td className="py-2.5 pl-5 pr-3 text-slate-600">{row.campaign_id}</td>
                    <td className="px-3 py-2.5 font-sans font-medium text-slate-900">
                      {row.campaign_name}
                    </td>
                    <td className="px-3 py-2.5 font-sans text-slate-700">{row.platform}</td>
                    <td className="px-3 py-2.5 text-slate-500">{row.date}</td>
                    <td className="px-3 py-2.5 text-right text-slate-700">
                      {row.impressions.toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-900">
                      {row.clicks.toLocaleString('en-IN')}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-900">
                      ₹{row.spend.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2.5 text-right text-blue-700">{row.ctr.toFixed(2)}%</td>
                    <td className="px-3 py-2.5 text-right text-slate-700">₹{row.cpc.toFixed(2)}</td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-semibold text-emerald-700">
                      {row.roas.toFixed(2)}x
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tableMode === 'raw' && (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3">row</th>
                  <th className="px-3 py-3">campaign_id</th>
                  <th className="px-3 py-3">platform (raw)</th>
                  <th className="px-3 py-3">date</th>
                  <th className="px-3 py-3 text-right">impressions</th>
                  <th className="px-3 py-3 text-right">clicks</th>
                  <th className="px-3 py-3 text-right">spend (₹)</th>
                  <th className="py-3 pl-3 pr-5 text-right">conversions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {rawRows.slice(0, 25).map((row) => (
                  <tr key={`${row.rowIndex}-${row.campaign_id}`} className="hover:bg-slate-50">
                    <td className="py-2.5 pl-5 pr-3 text-slate-400">#{row.rowIndex}</td>
                    <td className="px-3 py-2.5 text-slate-700">{row.campaign_id}</td>
                    <td className="px-3 py-2.5 font-sans text-slate-800">{row.platform}</td>
                    <td className="px-3 py-2.5 text-slate-500">{row.date}</td>
                    <td className="px-3 py-2.5 text-right">
                      {row.impressions === null ? (
                        <span className="font-semibold text-amber-700">NULL</span>
                      ) : row.impressions <= 0 ? (
                        <span className="font-semibold text-red-600">{row.impressions}</span>
                      ) : (
                        row.impressions.toLocaleString('en-IN')
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {row.clicks === null ? (
                        <span className="font-semibold text-amber-700">NULL</span>
                      ) : (
                        row.clicks.toLocaleString('en-IN')
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {row.spend === null ? (
                        <span className="font-semibold text-amber-700">NULL</span>
                      ) : row.spend < 0 ? (
                        <span className="font-semibold text-red-600">
                          ₹{row.spend.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      ) : (
                        `₹${row.spend.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                      )}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right">
                      {row.conversions === null ? (
                        <span className="font-semibold text-amber-700">NULL</span>
                      ) : (
                        row.conversions
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {tableMode === 'audit' && (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3">Raw Row</th>
                  <th className="px-3 py-3">Campaign ID</th>
                  <th className="px-3 py-3">Action</th>
                  <th className="py-3 pl-3 pr-5">Transformation Applied</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {audit.issues.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      No anomalies or transformations triggered under current cleaning configuration.
                    </td>
                  </tr>
                ) : (
                  audit.issues.slice(0, 40).map((issue, idx) => (
                    <tr key={`${issue.rowIndex}-${idx}`} className="hover:bg-slate-50">
                      <td className="py-2.5 pl-5 pr-3 font-mono text-slate-400 tabular-nums">
                        #{issue.rowIndex}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-800">{issue.campaign_id}</td>
                      <td
                        className={`px-3 py-2.5 font-semibold ${
                          issue.action === 'Removed'
                            ? 'text-red-700'
                            : issue.action === 'Imputed'
                              ? 'text-amber-700'
                              : 'text-blue-700'
                        }`}
                      >
                        {issue.action}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-slate-700">{issue.reason}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
};
