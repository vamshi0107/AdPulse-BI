import React, { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { CleaningAudit, RegressionResult } from '../types/adData';
import { KpiSummary, PlatformAggregate } from '../engine/etl';
import { generatePortfolioFiles } from '../engine/portfolioGenerator';

interface PortfolioExportViewProps {
  datasetName: string;
  audit: CleaningAudit;
  kpi: KpiSummary;
  byPlatform: PlatformAggregate[];
  regression: RegressionResult;
}

type FileTab = 'readme' | 'etlPython' | 'mysqlSql' | 'modelPython';

const FILE_META: { id: FileTab; filename: string; role: string }[] = [
  { id: 'readme', filename: 'README.md', role: 'GitHub Portfolio Summary' },
  { id: 'etlPython', filename: 'etl_pipeline.py', role: 'Pandas + NumPy + MySQL ETL' },
  { id: 'mysqlSql', filename: 'schema_and_queries.sql', role: 'MySQL Schema & Queries' },
  { id: 'modelPython', filename: 'train_model.py', role: 'Scikit-learn Linear Regression' },
];

export const PortfolioExportView: React.FC<PortfolioExportViewProps> = ({
  datasetName,
  audit,
  kpi,
  byPlatform,
  regression,
}) => {
  const [activeFile, setActiveFile] = useState<FileTab>('readme');
  const [copiedFile, setCopiedFile] = useState<FileTab | null>(null);

  const files = useMemo(
    () =>
      generatePortfolioFiles({
        datasetName,
        audit,
        kpi,
        byPlatform,
        regression,
      }),
    [datasetName, audit, kpi, byPlatform, regression]
  );

  const activeMeta = FILE_META.find((f) => f.id === activeFile) ?? FILE_META[0];
  const activeContent = files[activeFile];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeContent);
    setCopiedFile(activeFile);
    setTimeout(() => setCopiedFile(null), 1600);
  };

  const handleDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadAll = () => {
    FILE_META.forEach((meta, idx) => {
      setTimeout(() => {
        handleDownload(meta.filename, files[meta.id]);
      }, idx * 140);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            GitHub Portfolio Code Kit
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Commit-ready Python, MySQL, Scikit-learn, and README files dynamically synced with your INR metrics and R² score.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadAll}
          className="inline-flex items-center gap-2 self-start whitespace-nowrap rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] transition-colors hover:bg-blue-600 sm:self-auto"
        >
          <Download className="h-3.5 w-3.5" />
          Download All 4 Files
        </button>
      </div>

      {/* Job Description Alignment Matrix */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Job Description Alignment Checklist
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Direct skill coverage demonstrated across the generated repository
          </p>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            [
              '01. SQL & MySQL Modeling',
              'Normalized ad_campaigns table with composite primary keys, indexes, and 5 analytical queries.',
            ],
            [
              '02. Python, Pandas & NumPy',
              `Automated ETL cleaning ${audit.rawRowCount} raw rows into ${audit.cleanedRowCount} clean records with CTR, CPC, and ROAS.`,
            ],
            [
              '03. Scikit-learn Regression',
              `OLS linear model predicting ${regression.target} with live Test R² = ${regression.r2Test.toFixed(4)} and RMSE validation.`,
            ],
            [
              '04. Power BI Storytelling',
              'KPI sparkline cards, dual-axis monthly trends, platform efficiency chart, and budget forecast slide.',
            ],
            [
              '05. Paid Media Domain Fit',
              'Google Ads, Facebook Ads, Instagram, LinkedIn, and TikTok funnel economics in Indian Rupees (₹).',
            ],
            [
              '06. Stakeholder Translation',
              'Plain-language executive takeaways translating SQL and ML outputs into clear budget actions.',
            ],
          ].map(([title, desc]) => (
            <div key={title}>
              <p className="text-sm font-semibold text-slate-900">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Dark Code Viewer */}
      <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0B1120] shadow-[0_2px_8px_rgba(15,23,42,0.12)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0F172A] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1">
            {FILE_META.map((f) => {
              const active = f.id === activeFile;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFile(f.id)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                    active
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                  }`}
                >
                  {f.filename}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-slate-400 md:inline">{activeMeta.role}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 hover:text-white"
            >
              {copiedFile === activeFile ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedFile === activeFile ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => handleDownload(activeMeta.filename, activeContent)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-500"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </button>
          </div>
        </div>

        <pre className="max-h-[560px] overflow-auto bg-[#0B1120] p-5 font-mono text-xs leading-relaxed text-slate-100">
          <code>{activeContent}</code>
        </pre>
      </section>
    </div>
  );
};
