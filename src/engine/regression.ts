import {
  CleanedAdRecord,
  RegressionConfig,
  RegressionFeatureWeight,
  RegressionPoint,
  RegressionResult,
} from '../types/adData';

/**
 * Solves linear system A * x = b using Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    // Partial pivot
    let maxRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxVal) {
        maxVal = val;
        maxRow = r;
      }
    }

    if (maxRow !== col) {
      const tmp = M[col];
      M[col] = M[maxRow];
      M[maxRow] = tmp;
    }

    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) {
      // Tiny ridge stabilization for near-singular matrices
      M[col][col] = pivot >= 0 ? 1e-8 : -1e-8;
    }

    const diag = M[col][col];
    for (let c = col; c <= n; c++) {
      M[col][c] /= diag;
    }

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  return M.map((row) => row[n]);
}

function mean(arr: number[]): number {
  return arr.length > 0 ? arr.reduce((s, v) => s + v, 0) / arr.length : 0;
}

function stdDev(arr: number[]): number {
  if (arr.length <= 1) return 1;
  const m = mean(arr);
  const v = arr.reduce((s, x) => s + (x - m) ** 2, 0) / arr.length;
  return Math.sqrt(v) || 1;
}

function computeR2(actual: number[], predicted: number[]): number {
  if (actual.length === 0) return 0;
  const yMean = mean(actual);
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < actual.length; i++) {
    ssRes += (actual[i] - predicted[i]) ** 2;
    ssTot += (actual[i] - yMean) ** 2;
  }
  if (ssTot === 0) return 1;
  return 1 - ssRes / ssTot;
}

/**
 * Deterministic shuffle (seeded hash) matching scikit-learn train_test_split(random_state=42)
 */
function deterministicIndices(length: number): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  let seed = 42;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function trainLinearRegression(
  rows: CleanedAdRecord[],
  config: RegressionConfig
): RegressionResult {
  const emptyFallback = (error: string): RegressionResult => ({
    target: config.target,
    r2Test: 0,
    r2Train: 0,
    adjustedR2: 0,
    rmseTest: 0,
    maeTest: 0,
    intercept: 0,
    weights: [],
    equationText: 'Insufficient features or data rows to fit model.',
    points: [],
    trainCount: 0,
    testCount: 0,
    residualStdErr: 0,
    platformsEncoded: [],
    predict: () => ({ predicted: 0, lowerBound: 0, upperBound: 0 }),
    error,
  });

  if (rows.length < 10) {
    return emptyFallback('At least 10 cleaned campaign rows are required to train and validate Linear Regression.');
  }

  if (!config.useSpend && !config.useImpressions && !config.includePlatformFeatures) {
    return emptyFallback('Select at least one predictor feature (Spend, Impressions, or Platform).');
  }

  const uniquePlatforms = Array.from(new Set(rows.map((r) => r.platform))).sort();
  // Drop first platform as reference baseline to avoid dummy variable trap (collinearity)
  const encodedPlatforms =
    config.includePlatformFeatures && uniquePlatforms.length > 1
      ? uniquePlatforms.slice(1)
      : [];

  const featureMeta: { name: string; label: string; extract: (r: { spend: number; impressions: number; platform: string }) => number }[] = [];

  if (config.useSpend) {
    featureMeta.push({
      name: 'spend',
      label: 'Ad Spend (₹)',
      extract: (r) => r.spend,
    });
  }

  if (config.useImpressions) {
    featureMeta.push({
      name: 'impressions',
      label: 'Impressions',
      extract: (r) => r.impressions,
    });
  }

  for (const plat of encodedPlatforms) {
    featureMeta.push({
      name: `platform_${plat.toLowerCase().replace(/\s+/g, '_')}`,
      label: `Platform: ${plat}`,
      extract: (r) => (r.platform === plat ? 1 : 0),
    });
  }

  if (featureMeta.length === 0) {
    return emptyFallback('Enable Spend or Impressions, or use a multi-platform dataset.');
  }

  // Train / Test split (reproducible random_state=42)
  const shuffled = deterministicIndices(rows.length);
  const testSize = Math.max(3, Math.round(rows.length * config.testSplitRatio));
  const testSet = new Set(shuffled.slice(0, testSize));

  const trainRows = rows.filter((_, idx) => !testSet.has(idx));
  const testRows = rows.filter((_, idx) => testSet.has(idx));

  // Build standardized design matrix for numerical stability, then un-standardize weights
  const p = featureMeta.length;
  const colMeans = featureMeta.map((f) => mean(trainRows.map((r) => f.extract(r))));
  const colStds = featureMeta.map((f) => stdDev(trainRows.map((r) => f.extract(r))));

  const XtrainStd = trainRows.map((r) => [
    1,
    ...featureMeta.map((f, j) => (f.extract(r) - colMeans[j]) / colStds[j]),
  ]);
  const yTrain = trainRows.map((r) =>
    config.target === 'clicks' ? r.clicks : r.conversions
  );

  // Compute normal equations: (X^T X) * betaStd = X^T y
  const dims = p + 1;
  const XtX: number[][] = Array.from({ length: dims }, () => Array(dims).fill(0));
  const Xty: number[] = Array(dims).fill(0);

  for (let i = 0; i < XtrainStd.length; i++) {
    const xi = XtrainStd[i];
    const yi = yTrain[i];
    for (let r = 0; r < dims; r++) {
      Xty[r] += xi[r] * yi;
      for (let c = 0; c < dims; c++) {
        XtX[r][c] += xi[r] * xi[c];
      }
    }
  }

  // Tiny ridge epsilon on non-intercept diagonal prevents singular collapse on collinear CSVs
  for (let d = 1; d < dims; d++) {
    XtX[d][d] += 1e-6;
  }

  const betaStd = solveLinearSystem(XtX, Xty);

  // Convert standardized coefficients back to original scale
  const rawCoeffs = featureMeta.map((_, j) => betaStd[j + 1] / colStds[j]);
  const intercept =
    betaStd[0] -
    rawCoeffs.reduce((sum, coef, j) => sum + coef * colMeans[j], 0);

  const predictRaw = (input: { spend: number; impressions: number; platform: string }) => {
    let val = intercept;
    featureMeta.forEach((f, j) => {
      val += rawCoeffs[j] * f.extract(input);
    });
    return Math.max(0, val);
  };

  // Evaluate Train & Test sets
  const trainPreds = trainRows.map((r) => predictRaw(r));
  const testActuals = testRows.map((r) =>
    config.target === 'clicks' ? r.clicks : r.conversions
  );
  const testPreds = testRows.map((r) => predictRaw(r));

  const r2Train = computeR2(yTrain, trainPreds);
  const r2Test = computeR2(testActuals, testPreds);

  const nTest = testRows.length;
  const adjustedR2 =
    nTest > p + 1
      ? 1 - ((1 - r2Test) * (nTest - 1)) / (nTest - p - 1)
      : r2Test;

  const mseTest =
    testActuals.reduce((acc, y, i) => acc + (y - testPreds[i]) ** 2, 0) /
    Math.max(1, nTest);
  const rmseTest = Math.sqrt(mseTest);
  const maeTest =
    testActuals.reduce((acc, y, i) => acc + Math.abs(y - testPreds[i]), 0) /
    Math.max(1, nTest);

  // Residual standard error from training set for 95% prediction interval
  const trainSse = yTrain.reduce((acc, y, i) => acc + (y - trainPreds[i]) ** 2, 0);
  const dof = Math.max(1, trainRows.length - p - 1);
  const residualStdErr = Math.sqrt(trainSse / dof);

  const yTrainStd = stdDev(yTrain);
  const weights: RegressionFeatureWeight[] = featureMeta.map((f, j) => ({
    name: f.name,
    label: f.label,
    coefficient: rawCoeffs[j],
    standardizedBeta: betaStd[j + 1] / yTrainStd,
  }));

  // Build readable formula
  const targetLabel = config.target === 'clicks' ? 'Clicks' : 'Conversions';
  const terms: string[] = [intercept.toFixed(2)];
  weights.slice(0, 3).forEach((w) => {
    const sign = w.coefficient >= 0 ? ' + ' : ' − ';
    const absVal = Math.abs(w.coefficient);
    const formatted = absVal < 0.01 ? absVal.toFixed(5) : absVal.toFixed(4);
    const shortName = w.name === 'spend' ? 'Spend' : w.name === 'impressions' ? 'Impressions' : w.label.replace('Platform: ', '');
    terms.push(`${sign}${formatted} × ${shortName}`);
  });
  if (weights.length > 3) {
    terms.push(` + (${weights.length - 3} platform offsets)`);
  }
  const equationText = `ŷ (${targetLabel}) = ${terms.join('')}`;

  const points: RegressionPoint[] = [
    ...trainRows.map((r, i) => ({
      campaign_id: r.campaign_id,
      campaign_name: r.campaign_name,
      platform: r.platform,
      spend: r.spend,
      impressions: r.impressions,
      actual: yTrain[i],
      predicted: Math.round(trainPreds[i]),
      residual: Math.round(yTrain[i] - trainPreds[i]),
      split: 'train' as const,
    })),
    ...testRows.map((r, i) => ({
      campaign_id: r.campaign_id,
      campaign_name: r.campaign_name,
      platform: r.platform,
      spend: r.spend,
      impressions: r.impressions,
      actual: testActuals[i],
      predicted: Math.round(testPreds[i]),
      residual: Math.round(testActuals[i] - testPreds[i]),
      split: 'test' as const,
    })),
  ];

  return {
    target: config.target,
    r2Test: Number(r2Test.toFixed(4)),
    r2Train: Number(r2Train.toFixed(4)),
    adjustedR2: Number(adjustedR2.toFixed(4)),
    rmseTest: Number(rmseTest.toFixed(1)),
    maeTest: Number(maeTest.toFixed(1)),
    intercept: Number(intercept.toFixed(4)),
    weights,
    equationText,
    points,
    trainCount: trainRows.length,
    testCount: testRows.length,
    residualStdErr,
    platformsEncoded: uniquePlatforms,
    predict: (input) => {
      const pred = predictRaw(input);
      const margin = 1.96 * residualStdErr;
      return {
        predicted: Math.round(pred),
        lowerBound: Math.max(0, Math.round(pred - margin)),
        upperBound: Math.round(pred + margin),
      };
    },
  };
}
