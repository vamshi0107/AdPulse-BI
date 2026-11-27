import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { CleanedAdRecord, RegressionConfig, RegressionResult } from '../types/adData';

interface PredictionLabViewProps {
  cleanedRows: CleanedAdRecord[];
  config: RegressionConfig;
  onChangeConfig: (next: RegressionConfig) => void;
  regression: RegressionResult;
}

export const PredictionLabView: React.FC<PredictionLabViewProps> = ({
  cleanedRows,
  config,
  onChangeConfig,
  regression,
}) => {
  const platforms = useMemo(
    () => Array.from(new Set(cleanedRows.map((r) => r.platform))).sort(),
    [cleanedRows]
  );

  // Simulator state initialized to realistic Indian campaign averages (INR)
  const [simSpend, setSimSpend] = useState<number>(100000);
  const [simImpressions, setSimImpressions] = useState<number>(400000);
  const [simPlatform, setSimPlatform] = useState<string>(platforms[0] ?? 'Google Ads');

  const activePlatform = platforms.includes(simPlatform)
    ? simPlatform
    : platforms[0] ?? 'Google Ads';

  const forecast = useMemo(() => {
    return regression.predict({
      spend: simSpend,
      impressions: simImpressions,
      platform: activePlatform,
    });
  }, [regression, simSpend, simImpressions, activePlatform]);

  const trainPoints = useMemo(
    () => regression.points.filter((p) => p.split === 'train'),
    [regression.points]
  );
  const testPoints = useMemo(
    () => regression.points.filter((p) => p.split === 'test'),
    [regression.points]
  );

  const maxAxisVal = useMemo(() => {
    if (regression.points.length === 0) return 1000;
    const maxVal = Math.max(
      ...regression.points.map((p) => Math.max(p.actual, p.predicted))
    );
    return Math.ceil(maxVal * 1.08);
  }, [regression.points]);

  const maxAbsBeta = useMemo(() => {
    if (regression.weights.length === 0) return 1;
    return Math.max(...regression.weights.map((w) => Math.abs(w.standardizedBeta)), 0.01);
  }, [regression.weights]);

  const targetTitle = config.target === 'clicks' ? 'Clicks' : 'Conversions';

  const projectedCtr =
    config.target === 'clicks' && simImpressions > 0
      ? ((forecast.predicted / simImpressions) * 100).toFixed(2)
      : null;
  const projectedUnitCost =
    forecast.predicted > 0 ? (simSpend / forecast.predicted).toFixed(2) : '0.00';

  const fitQualityLabel =
    regression.r2Test >= 0.85
      ? 'Strong linear predictive fit'
      : regression.r2Test >= 0.65
        ? 'Moderate-to-strong fit'
        : 'Moderate variance — enable platform features';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Linear Regression Forecast & Prediction Slide
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Scikit-learn style OLS regression predicting {config.target} from spend, impressions, and platform indicators.
          </p>
        </div>

        {/* Target Switch */}
        <div className="inline-flex self-start rounded-lg bg-slate-100 p-1 sm:self-auto">
          <button
            type="button"
            onClick={() => onChangeConfig({ ...config, target: 'clicks' })}
            className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              config.target === 'clicks'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Predict Clicks
          </button>
          <button
            type="button"
            onClick={() => onChangeConfig({ ...config, target: 'conversions' })}
            className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              config.target === 'conversions'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Predict Conversions
          </button>
        </div>
      </div>

      {/* Model Feature Controls */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/90 bg-white px-5 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center gap-5 text-xs font-medium">
          <span className="text-slate-500">Predictor Features:</span>
          <label className="inline-flex cursor-pointer items-center gap-2 text-slate-800">
            <input
              type="checkbox"
              checked={config.useSpend}
              onChange={(e) => onChangeConfig({ ...config, useSpend: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Spend (₹)</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 text-slate-800">
            <input
              type="checkbox"
              checked={config.useImpressions}
              onChange={(e) => onChangeConfig({ ...config, useImpressions: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Impressions</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 text-slate-800">
            <input
              type="checkbox"
              checked={config.includePlatformFeatures}
              onChange={(e) =>
                onChangeConfig({ ...config, includePlatformFeatures: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Platform One-Hot Encoding</span>
          </label>
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="test-split" className="whitespace-nowrap text-xs text-slate-600">
            Holdout Test Split:{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {Math.round(config.testSplitRatio * 100)}%
            </span>
          </label>
          <input
            id="test-split"
            type="range"
            min={15}
            max={35}
            step={5}
            value={Math.round(config.testSplitRatio * 100)}
            onChange={(e) =>
              onChangeConfig({ ...config, testSplitRatio: Number(e.target.value) / 100 })
            }
            className="bi-slider w-28"
          />
        </div>
      </section>

      {regression.error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          {regression.error}
        </div>
      ) : (
        <>
          {/* Model Evaluation Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-900 bg-[#0B1120] p-4 text-white shadow-[0_1px_2px_rgba(15,23,42,0.08)]">
              <p className="text-xs font-medium text-slate-300">Test R² Score</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-blue-400 tabular-nums">
                {regression.r2Test.toFixed(4)}
              </p>
              <p className="mt-1 text-xs text-slate-400">{fitQualityLabel}</p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <p className="text-xs font-medium text-slate-500">Train R² / Adjusted R²</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {regression.r2Train.toFixed(3)}{' '}
                <span className="text-sm font-normal text-slate-400">
                  / {regression.adjustedR2.toFixed(3)}
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {regression.trainCount} train · {regression.testCount} holdout rows
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <p className="text-xs font-medium text-slate-500">Test RMSE</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {regression.rmseTest.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Root mean squared error ({config.target})
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <p className="text-xs font-medium text-slate-500">Test MAE</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {regression.maeTest.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Mean absolute error ({config.target})
              </p>
            </div>
          </div>

          {/* Scatter Plot (7 cols) + Executive Forecast Simulator Slide (5 cols) */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Actual vs Predicted Plot */}
            <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:col-span-7">
              <div className="mb-3">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Actual vs. Predicted {targetTitle}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Alignment along the dashed 45° reference line indicates high predictive accuracy
                </p>
              </div>

              <div className="mb-4 overflow-x-auto whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-800">
                {regression.equationText}
              </div>

              <div className="h-[330px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 12, right: 16, bottom: 20, left: 6 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F6" />
                    <XAxis
                      type="number"
                      dataKey="actual"
                      name={`Actual ${targetTitle}`}
                      domain={[0, maxAxisVal]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      label={{
                        value: `Actual ${targetTitle}`,
                        position: 'insideBottom',
                        offset: -12,
                        fontSize: 11,
                        fill: '#475569',
                      }}
                    />
                    <YAxis
                      type="number"
                      dataKey="predicted"
                      name={`Predicted ${targetTitle}`}
                      domain={[0, maxAxisVal]}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      label={{
                        value: `Predicted ${targetTitle}`,
                        angle: -90,
                        position: 'insideLeft',
                        fontSize: 11,
                        fill: '#475569',
                      }}
                    />
                    <ZAxis range={[40, 40]} />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3' }}
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        border: '1px solid #1E293B',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                      itemStyle={{ color: '#F8FAFC' }}
                      formatter={(val, name) => [
                        Number(val ?? 0).toLocaleString('en-IN'),
                        String(name ?? ''),
                      ]}
                    />
                    <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: '12px' }} />
                    <ReferenceLine
                      segment={[
                        { x: 0, y: 0 },
                        { x: maxAxisVal, y: maxAxisVal },
                      ]}
                      stroke="#94A3B8"
                      strokeDasharray="5 5"
                      strokeWidth={1.5}
                    />
                    <Scatter
                      name="Training Set"
                      data={trainPoints}
                      fill="#94A3B8"
                      fillOpacity={0.5}
                    />
                    <Scatter
                      name="Holdout Test Set"
                      data={testPoints}
                      fill="#2563EB"
                      fillOpacity={0.92}
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Executive Budget Scenario Simulator Slide */}
            <section className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] xl:col-span-5">
              {/* Top Dark Forecast Readout */}
              <div className="bg-[#0B1120] p-5 text-white">
                <p className="text-xs font-medium text-slate-400">
                  Executive Forecast Readout · {activePlatform}
                </p>
                <div className="mt-2 flex items-baseline justify-between gap-3">
                  <div>
                    <span className="font-mono text-3xl font-bold tracking-tight text-white tabular-nums">
                      {forecast.predicted.toLocaleString('en-IN')}
                    </span>
                    <span className="ml-2 text-xs font-medium text-blue-400">
                      expected {config.target}
                    </span>
                  </div>
                </div>
                <p className="mt-1.5 font-mono text-xs text-slate-400 tabular-nums">
                  95% interval: {forecast.lowerBound.toLocaleString('en-IN')} –{' '}
                  {forecast.upperBound.toLocaleString('en-IN')}
                </p>

                <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-slate-800 pt-4 text-xs">
                  <div>
                    <dt className="text-slate-400">
                      {config.target === 'clicks' ? 'Projected CPC' : 'Projected CPA'}
                    </dt>
                    <dd className="mt-0.5 font-mono text-sm font-semibold text-white tabular-nums">
                      ₹
                      {Number(projectedUnitCost).toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">
                      {config.target === 'clicks' ? 'Projected CTR' : 'Projected CPM'}
                    </dt>
                    <dd className="mt-0.5 font-mono text-sm font-semibold text-emerald-400 tabular-nums">
                      {config.target === 'clicks'
                        ? `${projectedCtr}%`
                        : `₹${((simSpend / Math.max(1, simImpressions)) * 1000).toFixed(2)}`}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Interactive Controls */}
              <div className="flex-1 space-y-5 p-5">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="sim-spend" className="font-medium text-slate-700">
                      Planned Campaign Spend
                    </label>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      ₹{simSpend.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <input
                    id="sim-spend"
                    type="range"
                    min={10000}
                    max={500000}
                    step={5000}
                    value={simSpend}
                    onChange={(e) => setSimSpend(Number(e.target.value))}
                    className="bi-slider mt-2 w-full"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
                    <span>₹10k</span>
                    <span>₹2.5L</span>
                    <span>₹5.0L</span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="sim-imp" className="font-medium text-slate-700">
                      Expected Impressions
                    </label>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {simImpressions.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <input
                    id="sim-imp"
                    type="range"
                    min={25000}
                    max={2000000}
                    step={25000}
                    value={simImpressions}
                    onChange={(e) => setSimImpressions(Number(e.target.value))}
                    className="bi-slider mt-2 w-full"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
                    <span>25k</span>
                    <span>10L</span>
                    <span>20L</span>
                  </div>
                </div>

                <div>
                  <label htmlFor="sim-platform" className="block text-xs font-medium text-slate-700">
                    Target Ad Platform
                  </label>
                  <select
                    id="sim-platform"
                    value={activePlatform}
                    onChange={(e) => setSimPlatform(e.target.value)}
                    className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  >
                    {platforms.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>
          </div>

          {/* Learned Coefficients & Relative Importance Bars */}
          <section className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Learned Regression Coefficients
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Exact OLS weights (intercept = <span className="font-mono text-slate-700">{regression.intercept.toFixed(2)}</span>) with standardized feature impact
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 font-medium text-slate-500">
                    <th className="py-3 pl-5 pr-3">Feature</th>
                    <th className="px-3 py-3">Column Key</th>
                    <th className="px-3 py-3 text-right">Raw Coefficient (β)</th>
                    <th className="px-3 py-3 text-right">Standardized Beta</th>
                    <th className="w-44 py-3 pl-3 pr-5">Relative Weight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {regression.weights.map((w) => {
                    const barPct = Math.round((Math.abs(w.standardizedBeta) / maxAbsBeta) * 100);
                    return (
                      <tr key={w.name} className="hover:bg-slate-50">
                        <td className="py-3 pl-5 pr-3 font-medium text-slate-900">{w.label}</td>
                        <td className="px-3 py-3 font-mono text-slate-500">{w.name}</td>
                        <td className="px-3 py-3 text-right font-mono text-slate-900 tabular-nums">
                          {Math.abs(w.coefficient) < 0.01
                            ? w.coefficient.toFixed(6)
                            : w.coefficient.toFixed(4)}
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono font-semibold tabular-nums ${
                            w.standardizedBeta >= 0 ? 'text-blue-700' : 'text-amber-700'
                          }`}
                        >
                          {w.standardizedBeta >= 0 ? '+' : ''}
                          {w.standardizedBeta.toFixed(3)}
                        </td>
                        <td className="py-3 pl-3 pr-5">
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                w.standardizedBeta >= 0 ? 'bg-blue-600' : 'bg-amber-500'
                              }`}
                              style={{ width: `${Math.max(4, barPct)}%` }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
