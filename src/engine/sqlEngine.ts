import { CleanedAdRecord, SqlQueryResult } from '../types/adData';

export interface SavedSqlQuery {
  id: string;
  title: string;
  category: string;
  description: string;
  sql: string;
}

export const SAVED_SQL_QUERIES: SavedSqlQuery[] = [
  {
    id: 'platform-spend-clicks',
    title: 'Spend vs. Clicks by Platform',
    category: 'Platform Efficiency',
    description: 'Aggregates spend, clicks, CTR, CPC, and blended ROAS across every ad channel.',
    sql: `SELECT
  platform,
  COUNT(campaign_id) AS campaigns,
  ROUND(SUM(spend), 2) AS total_spend,
  SUM(impressions) AS total_impressions,
  SUM(clicks) AS total_clicks,
  ROUND(SUM(clicks) / SUM(impressions) * 100, 2) AS ctr_pct,
  ROUND(SUM(spend) / SUM(clicks), 2) AS avg_cpc,
  ROUND(SUM(revenue) / SUM(spend), 2) AS roas
FROM ad_campaigns
GROUP BY platform
ORDER BY total_spend DESC;`,
  },
  {
    id: 'top-campaigns',
    title: 'Top 10 Performing Campaigns',
    category: 'Best Campaigns',
    description: 'Ranks individual campaigns by Return on Ad Spend (ROAS) with at least ₹50,000 in spend.',
    sql: `SELECT
  campaign_id,
  campaign_name,
  platform,
  month,
  ROUND(spend, 2) AS spend,
  clicks,
  conversions,
  ctr,
  cpc,
  roas
FROM ad_campaigns
WHERE spend >= 50000
ORDER BY roas DESC
LIMIT 10;`,
  },
  {
    id: 'monthly-trends',
    title: 'Monthly Performance Trends',
    category: 'Time Series',
    description: 'Tracks month-over-month ad spend, click volume, CTR, and CPA across the calendar year.',
    sql: `SELECT
  month,
  COUNT(campaign_id) AS active_campaigns,
  ROUND(SUM(spend), 2) AS monthly_spend,
  SUM(clicks) AS monthly_clicks,
  SUM(conversions) AS monthly_conversions,
  ROUND(SUM(clicks) / SUM(impressions) * 100, 2) AS ctr_pct,
  ROUND(SUM(spend) / SUM(clicks), 2) AS cpc
FROM ad_campaigns
GROUP BY month
ORDER BY month ASC;`,
  },
  {
    id: 'objective-funnel',
    title: 'Conversion Funnel by Objective',
    category: 'Funnel Analysis',
    description: 'Compares acquisition cost (CPA) and conversion rate (CVR) across campaign objectives.',
    sql: `SELECT
  objective,
  COUNT(campaign_id) AS campaigns,
  ROUND(SUM(spend), 2) AS total_spend,
  SUM(clicks) AS total_clicks,
  SUM(conversions) AS total_conversions,
  ROUND(SUM(conversions) / SUM(clicks) * 100, 2) AS cvr_pct,
  ROUND(SUM(spend) / SUM(conversions), 2) AS avg_cpa
FROM ad_campaigns
GROUP BY objective
ORDER BY avg_cpa ASC;`,
  },
  {
    id: 'underperforming-audit',
    title: 'Budget Waste Audit (Low CTR)',
    category: 'Optimization',
    description: 'Identifies high-spend campaigns (> ₹75,000) with CTR below 2.2% for immediate optimization.',
    sql: `SELECT
  campaign_id,
  campaign_name,
  platform,
  ROUND(spend, 2) AS spend,
  impressions,
  clicks,
  ctr,
  cpc,
  roas
FROM ad_campaigns
WHERE spend > 75000 AND ctr < 2.2
ORDER BY spend DESC
LIMIT 15;`,
  },
  {
    id: 'describe-schema',
    title: 'Inspect Table Schema (DESCRIBE)',
    category: 'MySQL Metadata',
    description: 'Displays the MySQL table columns, types, and engineered KPI definitions.',
    sql: `DESCRIBE ad_campaigns;`,
  },
];

const SCHEMA_ROWS: Record<string, string | number | null>[] = [
  { Field: 'campaign_id', Type: 'VARCHAR(32)', Null: 'NO', Key: 'PRI', Notes: 'Unique campaign identifier' },
  { Field: 'campaign_name', Type: 'VARCHAR(160)', Null: 'NO', Key: '', Notes: 'Campaign label' },
  { Field: 'platform', Type: 'VARCHAR(48)', Null: 'NO', Key: 'MUL', Notes: 'Standardized channel name' },
  { Field: 'objective', Type: 'VARCHAR(48)', Null: 'NO', Key: '', Notes: 'Campaign goal category' },
  { Field: 'date', Type: 'DATE', Null: 'NO', Key: 'MUL', Notes: 'Reporting date (YYYY-MM-DD)' },
  { Field: 'month', Type: 'CHAR(7)', Null: 'NO', Key: 'MUL', Notes: 'Derived YYYY-MM partition' },
  { Field: 'impressions', Type: 'INT UNSIGNED', Null: 'NO', Key: '', Notes: 'Ad views delivered' },
  { Field: 'clicks', Type: 'INT UNSIGNED', Null: 'NO', Key: '', Notes: 'Total ad clicks' },
  { Field: 'spend', Type: 'DECIMAL(12,2)', Null: 'NO', Key: '', Notes: 'Total ad spend (INR)' },
  { Field: 'conversions', Type: 'INT UNSIGNED', Null: 'NO', Key: '', Notes: 'Tracked conversion events' },
  { Field: 'revenue', Type: 'DECIMAL(12,2)', Null: 'NO', Key: '', Notes: 'Attributed conversion value (INR)' },
  { Field: 'ctr', Type: 'DECIMAL(6,2)', Null: 'NO', Key: '', Notes: 'Engineered: (clicks / impressions) * 100' },
  { Field: 'cpc', Type: 'DECIMAL(8,2)', Null: 'NO', Key: '', Notes: 'Engineered: spend / clicks' },
  { Field: 'cvr', Type: 'DECIMAL(6,2)', Null: 'NO', Key: '', Notes: 'Engineered: (conversions / clicks) * 100' },
  { Field: 'cpa', Type: 'DECIMAL(8,2)', Null: 'NO', Key: '', Notes: 'Engineered: spend / conversions' },
  { Field: 'roas', Type: 'DECIMAL(8,2)', Null: 'NO', Key: '', Notes: 'Engineered: revenue / spend' },
];

type RowObj = Record<string, string | number | null>;

function splitTopLevel(input: string, delimiter: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
    } else if (!inSingle && !inDouble) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);

      if (depth === 0 && input.slice(i, i + delimiter.length).toUpperCase() === delimiter.toUpperCase()) {
        // Ensure word boundary for keyword delimiters like AND/OR
        const isWordDelim = /^[A-Z]+$/i.test(delimiter);
        const beforeOk = !isWordDelim || i === 0 || /\s|\)/.test(input[i - 1]);
        const afterOk =
          !isWordDelim ||
          i + delimiter.length >= input.length ||
          /\s|\(/.test(input[i + delimiter.length]);
        if (beforeOk && afterOk) {
          parts.push(current.trim());
          current = '';
          i += delimiter.length - 1;
          continue;
        }
      }
      current += ch;
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function stripOuterParens(expr: string): string {
  const s = expr.trim();
  if (!s.startsWith('(') || !s.endsWith(')')) return s;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') depth--;
    if (depth === 0 && i < s.length - 1) return s;
  }
  return s.slice(1, -1).trim();
}

function evalScalarOrAgg(exprRaw: string, groupRows: RowObj[], singleRow?: RowObj): string | number | null {
  const expr = stripOuterParens(exprRaw.trim());

  // String literal
  if (
    (expr.startsWith("'") && expr.endsWith("'")) ||
    (expr.startsWith('"') && expr.endsWith('"'))
  ) {
    return expr.slice(1, -1);
  }

  // Numeric literal
  if (/^-?\d+(\.\d+)?$/.test(expr)) {
    return Number(expr);
  }

  // Handle binary + and - at top level (left-to-right, scan from right)
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = expr.length - 1; i >= 0; i--) {
    const ch = expr[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === ')') depth++;
      else if (ch === '(') depth--;
      else if (depth === 0 && (ch === '+' || ch === '-') && i > 0) {
        const prev = expr.slice(0, i).trim();
        if (prev.length > 0 && !/[+\-*/(]$/.test(prev)) {
          const left = Number(evalScalarOrAgg(prev, groupRows, singleRow) ?? 0);
          const right = Number(evalScalarOrAgg(expr.slice(i + 1), groupRows, singleRow) ?? 0);
          return ch === '+' ? left + right : left - right;
        }
      }
    }
  }

  // Handle binary * and / at top level (scan from right)
  depth = 0;
  inSingle = false;
  inDouble = false;
  for (let i = expr.length - 1; i >= 0; i--) {
    const ch = expr[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === ')') depth++;
      else if (ch === '(') depth--;
      else if (depth === 0 && (ch === '*' || ch === '/')) {
        const left = Number(evalScalarOrAgg(expr.slice(0, i), groupRows, singleRow) ?? 0);
        const right = Number(evalScalarOrAgg(expr.slice(i + 1), groupRows, singleRow) ?? 0);
        if (ch === '*') return left * right;
        return right === 0 ? 0 : left / right;
      }
    }
  }

  // Function calls: SUM, AVG, COUNT, MIN, MAX, ROUND, NULLIF, COALESCE, UPPER, LOWER, DATE_FORMAT
  const fnMatch = expr.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([\s\S]*)\)$/);
  if (fnMatch) {
    const fnName = fnMatch[1].toUpperCase();
    const argsStr = fnMatch[2].trim();
    const args = splitTopLevel(argsStr, ',');

    if (fnName === 'COUNT') {
      if (argsStr === '*') return groupRows.length;
      const distinctMatch = argsStr.match(/^DISTINCT\s+(.+)$/i);
      if (distinctMatch) {
        const col = distinctMatch[1].trim();
        const set = new Set(groupRows.map((r) => r[col]).filter((v) => v !== null && v !== undefined));
        return set.size;
      }
      return groupRows.filter((r) => evalScalarOrAgg(args[0], [r], r) !== null).length;
    }

    if (fnName === 'SUM' || fnName === 'AVG' || fnName === 'MIN' || fnName === 'MAX') {
      const vals = groupRows
        .map((r) => Number(evalScalarOrAgg(args[0], [r], r)))
        .filter((n) => Number.isFinite(n));
      if (vals.length === 0) return 0;
      if (fnName === 'SUM') return vals.reduce((a, b) => a + b, 0);
      if (fnName === 'AVG') return vals.reduce((a, b) => a + b, 0) / vals.length;
      if (fnName === 'MIN') return Math.min(...vals);
      if (fnName === 'MAX') return Math.max(...vals);
    }

    if (fnName === 'ROUND') {
      const val = Number(evalScalarOrAgg(args[0], groupRows, singleRow) ?? 0);
      const decimals = args[1] !== undefined ? Number(evalScalarOrAgg(args[1], groupRows, singleRow) ?? 0) : 0;
      const factor = Math.pow(10, decimals);
      return Math.round(val * factor) / factor;
    }

    if (fnName === 'NULLIF') {
      const a = evalScalarOrAgg(args[0], groupRows, singleRow);
      const b = evalScalarOrAgg(args[1], groupRows, singleRow);
      return a === b ? null : a;
    }

    if (fnName === 'COALESCE') {
      for (const a of args) {
        const v = evalScalarOrAgg(a, groupRows, singleRow);
        if (v !== null && v !== undefined) return v;
      }
      return null;
    }

    if (fnName === 'UPPER') {
      return String(evalScalarOrAgg(args[0], groupRows, singleRow) ?? '').toUpperCase();
    }

    if (fnName === 'LOWER') {
      return String(evalScalarOrAgg(args[0], groupRows, singleRow) ?? '').toLowerCase();
    }

    if (fnName === 'DATE_FORMAT') {
      const rawDate = String(evalScalarOrAgg(args[0], groupRows, singleRow) ?? '');
      const fmt = String(evalScalarOrAgg(args[1], groupRows, singleRow) ?? '%Y-%m');
      if (fmt.includes('%Y-%m')) return rawDate.slice(0, 7);
      if (fmt.includes('%Y')) return rawDate.slice(0, 4);
      return rawDate;
    }
  }

  // Direct column reference
  const row = singleRow ?? groupRows[0];
  if (row) {
    const cleanKey = expr.replace(/`/g, '').trim();
    if (cleanKey in row) return row[cleanKey];
    const lowerKey = cleanKey.toLowerCase();
    const matched = Object.keys(row).find((k) => k.toLowerCase() === lowerKey);
    if (matched) return row[matched];
  }

  return null;
}

function evalCondition(condRaw: string, groupRows: RowObj[], singleRow?: RowObj): boolean {
  const cond = stripOuterParens(condRaw.trim());
  if (!cond) return true;

  // Split by OR first (lower precedence)
  const orParts = splitTopLevel(cond, 'OR');
  if (orParts.length > 1) {
    return orParts.some((part) => evalCondition(part, groupRows, singleRow));
  }

  // Split by AND
  const andParts = splitTopLevel(cond, 'AND');
  if (andParts.length > 1) {
    return andParts.every((part) => evalCondition(part, groupRows, singleRow));
  }

  // IN (...)
  const inMatch = cond.match(/^(.+?)\s+(NOT\s+)?IN\s*\(([\s\S]+)\)$/i);
  if (inMatch) {
    const lhs = evalScalarOrAgg(inMatch[1], groupRows, singleRow);
    const negated = Boolean(inMatch[2]);
    const list = splitTopLevel(inMatch[3], ',').map((item) =>
      evalScalarOrAgg(item, groupRows, singleRow)
    );
    const found = list.some((v) => String(v).toLowerCase() === String(lhs).toLowerCase());
    return negated ? !found : found;
  }

  // LIKE
  const likeMatch = cond.match(/^(.+?)\s+(NOT\s+)?LIKE\s+(.+)$/i);
  if (likeMatch) {
    const lhs = String(evalScalarOrAgg(likeMatch[1], groupRows, singleRow) ?? '');
    const negated = Boolean(likeMatch[2]);
    const pattern = String(evalScalarOrAgg(likeMatch[3], groupRows, singleRow) ?? '');
    const regexStr =
      '^' +
      pattern
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/%/g, '.*')
        .replace(/_/g, '.') +
      '$';
    const matched = new RegExp(regexStr, 'i').test(lhs);
    return negated ? !matched : matched;
  }

  // Comparison operators
  const compMatch = cond.match(/^(.+?)\s*(>=|<=|!=|<>|=|>|<)\s*(.+)$/);
  if (compMatch) {
    const lhs = evalScalarOrAgg(compMatch[1], groupRows, singleRow);
    const op = compMatch[2];
    const rhs = evalScalarOrAgg(compMatch[3], groupRows, singleRow);

    const numL = typeof lhs === 'number' ? lhs : Number(lhs);
    const numR = typeof rhs === 'number' ? rhs : Number(rhs);
    const bothNum =
      lhs !== null &&
      rhs !== null &&
      lhs !== '' &&
      rhs !== '' &&
      Number.isFinite(numL) &&
      Number.isFinite(numR);

    if (bothNum) {
      if (op === '=') return numL === numR;
      if (op === '!=' || op === '<>') return numL !== numR;
      if (op === '>') return numL > numR;
      if (op === '<') return numL < numR;
      if (op === '>=') return numL >= numR;
      if (op === '<=') return numL <= numR;
    } else {
      const strL = String(lhs ?? '').toLowerCase();
      const strR = String(rhs ?? '').toLowerCase();
      if (op === '=') return strL === strR;
      if (op === '!=' || op === '<>') return strL !== strR;
      if (op === '>') return strL > strR;
      if (op === '<') return strL < strR;
      if (op === '>=') return strL >= strR;
      if (op === '<=') return strL <= strR;
    }
  }

  return true;
}

export function executeSql(rawSql: string, data: CleanedAdRecord[]): SqlQueryResult {
  const start = performance.now();

  try {
    // Strip comments and trailing semicolon
    const cleaned = rawSql
      .replace(/--.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .trim()
      .replace(/;+$/, '')
      .trim();

    if (!cleaned) {
      return {
        columns: [],
        rows: [],
        executionTimeMs: Number((performance.now() - start).toFixed(2)),
        error: 'Enter a SQL query to run against the ad_campaigns table.',
      };
    }

    // Handle DESCRIBE / SHOW COLUMNS
    if (/^(DESCRIBE|DESC)\s+ad_campaigns$/i.test(cleaned) || /^SHOW\s+COLUMNS\s+FROM\s+ad_campaigns$/i.test(cleaned)) {
      return {
        columns: ['Field', 'Type', 'Null', 'Key', 'Notes'],
        rows: SCHEMA_ROWS,
        executionTimeMs: Number((performance.now() - start).toFixed(2)),
      };
    }

    // Parse SELECT statement clauses
    const normalized = cleaned.replace(/\s+/g, ' ');
    const selectMatch = normalized.match(
      /^SELECT\s+([\s\S]+?)\s+FROM\s+([a-zA-Z0-9_`]+)(?:\s+WHERE\s+([\s\S]+?))?(?:\s+GROUP\s+BY\s+([\s\S]+?))?(?:\s+HAVING\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([\s\S]+?))?(?:\s+LIMIT\s+(\d+))?$/i
    );

    if (!selectMatch) {
      return {
        columns: [],
        rows: [],
        executionTimeMs: Number((performance.now() - start).toFixed(2)),
        error:
          'Syntax error: Use standard SELECT ... FROM ad_campaigns [WHERE ...] [GROUP BY ...] [HAVING ...] [ORDER BY ...] [LIMIT n] syntax.',
      };
    }

    const selectClause = selectMatch[1].trim();
    const tableName = selectMatch[2].replace(/`/g, '').toLowerCase();
    const whereClause = selectMatch[3]?.trim();
    const groupByClause = selectMatch[4]?.trim();
    const havingClause = selectMatch[5]?.trim();
    const orderByClause = selectMatch[6]?.trim();
    const limitVal = selectMatch[7] ? Number(selectMatch[7]) : undefined;

    if (tableName !== 'ad_campaigns') {
      return {
        columns: [],
        rows: [],
        executionTimeMs: Number((performance.now() - start).toFixed(2)),
        error: `Unknown table "${tableName}". Available MySQL table in this workspace: ad_campaigns.`,
      };
    }

    const sourceRows: RowObj[] = data.map((r) => ({ ...r }));

    // 1. WHERE filter
    const filteredRows = whereClause
      ? sourceRows.filter((row) => evalCondition(whereClause, [row], row))
      : sourceRows;

    // 2. Determine SELECT projections
    const allCols =
      data.length > 0
        ? Object.keys(data[0])
        : ['campaign_id', 'campaign_name', 'platform', 'month', 'spend', 'impressions', 'clicks', 'ctr', 'cpc', 'roas'];

    const selectItemsRaw =
      selectClause === '*'
        ? allCols
        : splitTopLevel(selectClause, ',');

    const projections = selectItemsRaw.map((item) => {
      const aliasMatch = item.match(/^([\s\S]+?)\s+AS\s+([a-zA-Z_][a-zA-Z0-9_]*)$/i);
      if (aliasMatch) {
        return { expr: aliasMatch[1].trim(), alias: aliasMatch[2].trim() };
      }
      return { expr: item.trim(), alias: item.trim() };
    });

    const hasAggregateFn = projections.some((p) =>
      /\b(SUM|AVG|COUNT|MIN|MAX)\s*\(/i.test(p.expr)
    );

    // 3. GROUP BY
    let resultRows: RowObj[] = [];
    if (groupByClause || hasAggregateFn) {
      const groupKeys = groupByClause
        ? splitTopLevel(groupByClause, ',').map((k) => k.trim())
        : [];

      const groups = new Map<string, RowObj[]>();
      if (groupKeys.length === 0) {
        groups.set('__ALL__', filteredRows);
      } else {
        for (const row of filteredRows) {
          const key = groupKeys
            .map((k) => String(evalScalarOrAgg(k, [row], row) ?? 'NULL'))
            .join('||');
          const arr = groups.get(key) ?? [];
          arr.push(row);
          groups.set(key, arr);
        }
      }

      for (const [, gRows] of groups.entries()) {
        if (gRows.length === 0 && groupKeys.length > 0) continue;
        const projected: RowObj = {};
        for (const p of projections) {
          const val = evalScalarOrAgg(p.expr, gRows);
          projected[p.alias] =
            typeof val === 'number' && !Number.isInteger(val)
              ? Number(val.toFixed(4))
              : val;
        }
        // Check HAVING against projected + aggregate expressions
        if (havingClause) {
          const pass = evalCondition(havingClause, gRows, projected);
          if (!pass) continue;
        }
        resultRows.push(projected);
      }
    } else {
      resultRows = filteredRows.map((row) => {
        const projected: RowObj = {};
        for (const p of projections) {
          const val = evalScalarOrAgg(p.expr, [row], row);
          projected[p.alias] =
            typeof val === 'number' && !Number.isInteger(val)
              ? Number(val.toFixed(4))
              : val;
        }
        return projected;
      });
    }

    // 4. ORDER BY
    if (orderByClause) {
      const orderTerms = splitTopLevel(orderByClause, ',').map((term) => {
        const m = term.match(/^(.+?)(?:\s+(ASC|DESC))?$/i);
        return {
          col: m ? m[1].trim() : term.trim(),
          dir: m && m[2]?.toUpperCase() === 'DESC' ? -1 : 1,
        };
      });

      resultRows.sort((a, b) => {
        for (const t of orderTerms) {
          const va = a[t.col] ?? evalScalarOrAgg(t.col, [a], a);
          const vb = b[t.col] ?? evalScalarOrAgg(t.col, [b], b);
          if (va === vb) continue;
          if (va === null || va === undefined) return 1;
          if (vb === null || vb === undefined) return -1;
          if (typeof va === 'number' && typeof vb === 'number') {
            return (va - vb) * t.dir;
          }
          return String(va).localeCompare(String(vb)) * t.dir;
        }
        return 0;
      });
    }

    // 5. LIMIT
    if (limitVal !== undefined && Number.isFinite(limitVal)) {
      resultRows = resultRows.slice(0, limitVal);
    }

    const columns = projections.map((p) => p.alias);
    return {
      columns,
      rows: resultRows,
      executionTimeMs: Number((performance.now() - start).toFixed(2)),
    };
  } catch (err) {
    return {
      columns: [],
      rows: [],
      executionTimeMs: Number((performance.now() - start).toFixed(2)),
      error: err instanceof Error ? err.message : 'Unable to execute SQL query.',
    };
  }
}
