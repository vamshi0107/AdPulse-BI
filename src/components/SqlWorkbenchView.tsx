import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Play, RotateCcw } from 'lucide-react';
import { CleanedAdRecord, SqlQueryResult } from '../types/adData';
import { executeSql, SAVED_SQL_QUERIES, SavedSqlQuery } from '../engine/sqlEngine';
import { exportRowsToCsv } from '../data/datasets';

interface SqlWorkbenchViewProps {
  cleanedRows: CleanedAdRecord[];
}

export const SqlWorkbenchView: React.FC<SqlWorkbenchViewProps> = ({ cleanedRows }) => {
  const [selectedQueryId, setSelectedQueryId] = useState<string>(SAVED_SQL_QUERIES[0].id);
  const [sqlText, setSqlText] = useState<string>(SAVED_SQL_QUERIES[0].sql);
  const [result, setResult] = useState<SqlQueryResult>(() =>
    executeSql(SAVED_SQL_QUERIES[0].sql, cleanedRows)
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setResult(executeSql(sqlText, cleanedRows));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanedRows]);

  const handleSelectSaved = (q: SavedSqlQuery) => {
    setSelectedQueryId(q.id);
    setSqlText(q.sql);
    setResult(executeSql(q.sql, cleanedRows));
  };

  const handleRun = () => {
    setResult(executeSql(sqlText, cleanedRows));
  };

  const handleReset = () => {
    const match = SAVED_SQL_QUERIES.find((q) => q.id === selectedQueryId) ?? SAVED_SQL_QUERIES[0];
    setSqlText(match.sql);
    setResult(executeSql(match.sql, cleanedRows));
  };

  const handleCopySql = async () => {
    await navigator.clipboard.writeText(sqlText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleExportResult = () => {
    if (result.columns.length === 0 || result.rows.length === 0) return;
    exportRowsToCsv(result.columns, result.rows, `sql_${selectedQueryId}.csv`);
  };

  const formatCell = (val: string | number | null | undefined, colName: string) => {
    if (val === null || val === undefined) return 'NULL';
    if (typeof val === 'number') {
      const lower = colName.toLowerCase();
      if (lower.includes('spend') || lower.includes('cpc') || lower.includes('cpa') || lower.includes('revenue')) {
        return `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      }
      if (lower.includes('ctr') || lower.includes('cvr') || lower.includes('pct')) {
        return `${val.toFixed(2)}%`;
      }
      if (lower.includes('roas')) {
        return `${val.toFixed(2)}x`;
      }
      return val.toLocaleString('en-IN');
    }
    return String(val);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          MySQL Query Workbench
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Run live analytical SQL against the cleaned <span className="font-mono text-slate-800">ad_campaigns</span> table ({cleanedRows.length.toLocaleString('en-IN')} rows loaded).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Saved Analytical Queries Library */}
        <aside className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:col-span-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Analytical Query Library
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Select a MySQL template to load and execute
            </p>
          </div>

          <div className="mt-2 space-y-1">
            {SAVED_SQL_QUERIES.map((q) => {
              const active = q.id === selectedQueryId;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => handleSelectSaved(q)}
                  className={`block w-full rounded-lg p-3 text-left transition-colors ${
                    active ? 'bg-blue-50/80 text-blue-800' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${active ? 'text-blue-700' : 'text-slate-900'}`}>
                      {q.title}
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-400">{q.category}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {q.description}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        {/* SQL Editor + Output Grid */}
        <div className="space-y-6 xl:col-span-8">
          <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#0B1120] shadow-[0_2px_8px_rgba(15,23,42,0.12)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0F172A] px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="font-mono font-semibold text-slate-100">ad_campaigns</span>
                <span className="text-slate-600">·</span>
                <span>MySQL 8.0</span>
                <span className="hidden text-slate-600 sm:inline">·</span>
                <span className="hidden font-mono text-[11px] text-slate-500 sm:inline">
                  Ctrl/Cmd + Enter to run
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={handleRun}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-500"
                >
                  <Play className="h-3 w-3 fill-current" />
                  Run Query
                </button>
              </div>
            </div>

            <textarea
              value={sqlText}
              onChange={(e) => setSqlText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleRun();
                }
              }}
              spellCheck={false}
              rows={11}
              aria-label="SQL query editor"
              className="block w-full resize-y bg-[#0B1120] p-4 font-mono text-[13px] leading-relaxed text-slate-100 placeholder:text-slate-600 focus:outline-none"
            />
          </section>

          {/* Query Output Table */}
          <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div className="text-xs text-slate-600">
                {result.error ? (
                  <span className="font-semibold text-red-700">Query failed</span>
                ) : (
                  <>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {result.rows.length} {result.rows.length === 1 ? 'row' : 'rows'} returned
                    </span>
                    <span className="mx-2 text-slate-300">·</span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {result.executionTimeMs} ms
                    </span>
                  </>
                )}
              </div>

              {!result.error && result.rows.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportResult}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Result CSV
                </button>
              )}
            </div>

            {result.error ? (
              <div className="bg-red-50/60 p-5">
                <p className="font-mono text-xs text-red-700">{result.error}</p>
              </div>
            ) : result.rows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Query executed cleanly and returned 0 matching rows.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 font-mono text-slate-500">
                      {result.columns.map((col, idx) => {
                        const firstVal = result.rows[0]?.[col];
                        const isNumeric = typeof firstVal === 'number';
                        return (
                          <th
                            key={col}
                            className={`whitespace-nowrap py-3 ${
                              idx === 0
                                ? 'pl-5 pr-3'
                                : idx === result.columns.length - 1
                                  ? 'pl-3 pr-5'
                                  : 'px-3'
                            } ${isNumeric ? 'text-right' : 'text-left'}`}
                          >
                            {col}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50">
                        {result.columns.map((col, cIdx) => {
                          const val = row[col];
                          const isNumeric = typeof val === 'number';
                          return (
                            <td
                              key={col}
                              className={`whitespace-nowrap py-2.5 ${
                                cIdx === 0
                                  ? 'pl-5 pr-3 font-medium text-slate-900'
                                  : cIdx === result.columns.length - 1
                                    ? 'pl-3 pr-5'
                                    : 'px-3'
                              } ${
                                isNumeric
                                  ? 'text-right font-mono text-slate-800 tabular-nums'
                                  : 'text-slate-700'
                              }`}
                            >
                              {formatCell(val, col)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
