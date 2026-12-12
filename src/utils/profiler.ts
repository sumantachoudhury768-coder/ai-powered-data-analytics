import type {
  CategoryFrequency,
  ColumnInferredType,
  ColumnProfile,
  DataQualitySummary,
  DatasetProfile,
  DateStats,
  NumericStats,
  QualityIssue,
} from '../types/analytics';
import type { CompactProfilePayload } from './validation';

const MISSING_TOKENS = new Set([
  '',
  'na',
  'n/a',
  'null',
  'none',
  'nan',
  'undefined',
  '-',
  '--',
  'missing',
  'nil',
]);

const BOOLEAN_TOKENS = new Set([
  'true',
  'false',
  'yes',
  'no',
  'y',
  'n',
  '0',
  '1',
]);

const PII_NAME_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\b(e[-_]?mail|email_address)\b/i, reason: 'Email address column' },
  { pattern: /\b(phone|mobile|tel|telephone|cell)\b/i, reason: 'Phone number column' },
  { pattern: /\b(ssn|social_security|national_id|passport|tax_id|pan_number)\b/i, reason: 'Government identifier column' },
  { pattern: /\b(credit_card|card_number|cvv|iban|bank_account|routing_number)\b/i, reason: 'Financial account column' },
  { pattern: /\b(first_name|last_name|full_name|customer_name|employee_name|patient_name|contact_name)\b/i, reason: 'Personal name column' },
  { pattern: /\b(street|address|home_address|mailing_address|zip_code|postal_code|ip_address)\b/i, reason: 'Personal address or network identifier' },
  { pattern: /\b(dob|date_of_birth|birth_date)\b/i, reason: 'Date of birth column' },
];

const EMAIL_VALUE_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_VALUE_REGEX = /^(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}$/;
const SSN_VALUE_REGEX = /^\d{3}-\d{2}-\d{4}$/;

const MAX_PROFILE_ROWS = 50000;

export function isMissingValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'number') return Number.isNaN(value) || !Number.isFinite(value);
  if (value instanceof Date) return Number.isNaN(value.getTime());
  const str = String(value).trim();
  return MISSING_TOKENS.has(str.toLowerCase());
}

export function parseNumericValue(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'boolean' || value instanceof Date) return null;
  const raw = String(value).trim();
  if (!raw) return null;

  // Allow currency symbols, commas, and trailing percent signs
  let cleaned = raw.replace(/^[$€£¥₹]\s*/, '').replace(/,/g, '');
  const isParenNegative = /^\(.*\)$/.test(cleaned);
  if (isParenNegative) {
    cleaned = '-' + cleaned.slice(1, -1).replace(/^[$€£¥₹]\s*/, '');
  }
  if (cleaned.endsWith('%')) {
    cleaned = cleaned.slice(0, -1).trim();
  }
  if (!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function parseDateValue(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'number') {
    return null;
  }
  const raw = String(value).trim();
  if (raw.length < 6 || raw.length > 40) return null;

  // Support YYYY-MM monthly time-series strings (e.g. 2025-01)
  if (/^\d{4}-(?:0[1-9]|1[0-2])$/.test(raw)) {
    const dt = new Date(`${raw}-01T00:00:00Z`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // Require date-like separators or month names to avoid treating plain numbers as dates
  const hasDateShape =
    /^\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(raw) ||
    /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/.test(raw) ||
    /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s-]+\d{1,2},?[\s-]+\d{2,4}$/i.test(raw) ||
    /^\d{1,2}[\s-]+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s-]+\d{2,4}$/i.test(raw);
  if (!hasDateShape) return null;

  const timestamp = Date.parse(raw);
  if (Number.isNaN(timestamp)) return null;
  const date = new Date(timestamp);
  const year = date.getUTCFullYear();
  if (year < 1900 || year > 2150) return null;
  return date;
}

export function computeQuantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const index = (sorted.length - 1) * p;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

export function roundNumber(val: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export function calculateNumericStats(values: number[]): NumericStats {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const min = sorted[0];
  const max = sorted[n - 1];
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const median = computeQuantile(sorted, 0.5);
  const q1 = computeQuantile(sorted, 0.25);
  const q3 = computeQuantile(sorted, 0.75);
  const iqr = q3 - q1;

  // Sample standard deviation when n > 1, else 0
  const variance =
    n > 1
      ? sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1)
      : 0;
  const stdDev = Math.sqrt(variance);

  let outlierCount = 0;
  if (iqr > 0) {
    const lowerFence = q1 - 1.5 * iqr;
    const upperFence = q3 + 1.5 * iqr;
    for (const v of sorted) {
      if (v < lowerFence || v > upperFence) {
        outlierCount++;
      }
    }
  } else if (stdDev > 0 && n >= 10) {
    for (const v of sorted) {
      if (Math.abs((v - mean) / stdDev) > 3) {
        outlierCount++;
      }
    }
  }

  let zeroCount = 0;
  let negativeCount = 0;
  for (const v of sorted) {
    if (v === 0) zeroCount++;
    if (v < 0) negativeCount++;
  }

  return {
    min: roundNumber(min),
    max: roundNumber(max),
    mean: roundNumber(mean),
    median: roundNumber(median),
    stdDev: roundNumber(stdDev),
    q1: roundNumber(q1),
    q3: roundNumber(q3),
    iqr: roundNumber(iqr),
    outlierCount,
    outlierPercent: roundNumber((outlierCount / n) * 100, 2),
    zeroCount,
    negativeCount,
  };
}

function estimateDateCadence(timestamps: number[]): string {
  const uniqueSorted = Array.from(new Set(timestamps)).sort((a, b) => a - b);
  if (uniqueSorted.length < 3) return 'Irregular / Sparse';
  const diffsDays: number[] = [];
  for (let i = 1; i < uniqueSorted.length; i++) {
    diffsDays.push((uniqueSorted[i] - uniqueSorted[i - 1]) / (1000 * 60 * 60 * 24));
  }
  diffsDays.sort((a, b) => a - b);
  const medianDiff = computeQuantile(diffsDays, 0.5);
  if (medianDiff < 0.08) return 'Sub-hourly / High-frequency';
  if (medianDiff < 0.8) return 'Hourly / Intraday';
  if (medianDiff <= 1.5) return 'Daily';
  if (medianDiff >= 6 && medianDiff <= 8.5) return 'Weekly';
  if (medianDiff >= 26 && medianDiff <= 33) return 'Monthly';
  if (medianDiff >= 85 && medianDiff <= 96) return 'Quarterly';
  if (medianDiff >= 355 && medianDiff <= 375) return 'Annual';
  return `Irregular (~${roundNumber(medianDiff, 1)} days median step)`;
}

function detectPii(colName: string, nonNullStrings: string[]): { isPii: boolean; reason?: string } {
  const normalizedName = colName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  for (const rule of PII_NAME_PATTERNS) {
    if (rule.pattern.test(normalizedName) || rule.pattern.test(colName)) {
      return { isPii: true, reason: rule.reason };
    }
  }

  const probe = nonNullStrings.slice(0, 100);
  if (probe.length === 0) return { isPii: false };

  let emailHits = 0;
  let phoneHits = 0;
  let ssnHits = 0;
  for (const val of probe) {
    if (EMAIL_VALUE_REGEX.test(val)) emailHits++;
    else if (SSN_VALUE_REGEX.test(val)) ssnHits++;
    else if (PHONE_VALUE_REGEX.test(val)) phoneHits++;
  }

  if (emailHits / probe.length >= 0.4) {
    return { isPii: true, reason: 'Email pattern detected in values' };
  }
  if (ssnHits / probe.length >= 0.3) {
    return { isPii: true, reason: 'SSN-like identifier detected in values' };
  }
  if (phoneHits / probe.length >= 0.4) {
    return { isPii: true, reason: 'Phone number pattern detected in values' };
  }

  return { isPii: false };
}

function sanitizeSampleString(value: string, isPii: boolean, colIndex: number): string {
  if (isPii) {
    return `[REDACTED_COL_${colIndex + 1}]`;
  }
  const clean = value.replace(/[\r\n\t]+/g, ' ').trim();
  if (clean.length > 48) {
    return clean.slice(0, 45) + '...';
  }
  return clean;
}

export interface ProfileInputOptions {
  fileName: string;
  fileSizeBytes: number;
  fileFormat: 'csv' | 'xlsx' | 'xls';
  sheetName?: string;
  availableSheets?: string[];
  headers: string[];
  rows: Record<string, unknown>[];
}

export function profileDataset(options: ProfileInputOptions): DatasetProfile {
  const {
    fileName,
    fileSizeBytes,
    fileFormat,
    sheetName,
    availableSheets = [],
    headers,
    rows,
  } = options;

  const cleanHeaders = headers
    .map((h, i) => {
      const trimmed = String(h ?? '').trim();
      return trimmed.length > 0 ? trimmed : `Column_${i + 1}`;
    });

  // Deduplicate identical header names safely
  const seenHeaderCounts = new Map<string, number>();
  const uniqueHeaders = cleanHeaders.map((h) => {
    const count = seenHeaderCounts.get(h) ?? 0;
    seenHeaderCounts.set(h, count + 1);
    return count === 0 ? h : `${h}_${count + 1}`;
  });

  const totalRowCount = rows.length;
  const wasTruncated = totalRowCount > MAX_PROFILE_ROWS;
  const workingRows = wasTruncated ? rows.slice(0, MAX_PROFILE_ROWS) : rows;
  const profiledRowCount = workingRows.length;
  const columnCount = uniqueHeaders.length;

  const getRowCell = (row: Record<string, unknown>, uniqueKey: string, originalKey: string): unknown => {
    if (Object.prototype.hasOwnProperty.call(row, uniqueKey)) return row[uniqueKey];
    if (Object.prototype.hasOwnProperty.call(row, originalKey)) return row[originalKey];
    return undefined;
  };

  // Duplicate row detection via canonical row signature
  const seenRowSignatures = new Set<string>();
  let duplicateRowCount = 0;
  for (const row of workingRows) {
    const sig = uniqueHeaders
      .map((h, idx) => {
        const raw = getRowCell(row, h, cleanHeaders[idx]);
        if (isMissingValue(raw)) return '∅';
        if (raw instanceof Date) return raw.toISOString();
        return String(raw).trim();
      })
      .join('\u001f');
    if (seenRowSignatures.has(sig)) {
      duplicateRowCount++;
    } else {
      seenRowSignatures.add(sig);
    }
  }

  const typeBreakdown: Record<ColumnInferredType, number> = {
    numeric: 0,
    integer: 0,
    categorical: 0,
    boolean: 0,
    date: 0,
    text: 0,
    identifier: 0,
    empty: 0,
  };

  let totalMissingCells = 0;
  const columns: ColumnProfile[] = [];

  for (let colIdx = 0; colIdx < uniqueHeaders.length; colIdx++) {
    const header = uniqueHeaders[colIdx];
    const originalHeader = cleanHeaders[colIdx];
    const nonNullRaw: unknown[] = [];
    const nonNullStrings: string[] = [];
    let missingCount = 0;

    for (const row of workingRows) {
      const val = getRowCell(row, header, originalHeader);
      if (isMissingValue(val)) {
        missingCount++;
      } else {
        nonNullRaw.push(val);
        nonNullStrings.push(
          val instanceof Date ? val.toISOString().slice(0, 10) : String(val).trim()
        );
      }
    }

    totalMissingCells += missingCount;
    const nonNullCount = nonNullRaw.length;
    const missingPercent =
      profiledRowCount > 0 ? roundNumber((missingCount / profiledRowCount) * 100, 2) : 0;

    const freqMap = new Map<string, number>();
    for (const s of nonNullStrings) {
      freqMap.set(s, (freqMap.get(s) ?? 0) + 1);
    }
    const uniqueCount = freqMap.size;
    const uniquePercent =
      nonNullCount > 0 ? roundNumber((uniqueCount / nonNullCount) * 100, 2) : 0;
    const isConstant = nonNullCount > 0 && uniqueCount === 1;

    const piiCheck = detectPii(header, nonNullStrings);
    const normalizedHeaderForId = header.trim().replace(/[\s-]+/g, '_');
    const idNameHint =
      /(?:^id$|_id$|^(?:order|customer|user|account|record|invoice|transaction|product|employee|patient|member|session|ticket|client|item)id$|uuid|guid|account_no|record_num|invoice_no)/i.test(
        normalizedHeaderForId
      ) || /[a-z]Id$/.test(header.trim());

    let inferredType: ColumnInferredType = 'empty';
    let numericStats: NumericStats | undefined;
    let topCategories: CategoryFrequency[] | undefined;
    let dateStats: DateStats | undefined;
    let isLikelyId = false;
    let dirtyNumericCount = 0;

    if (nonNullCount === 0) {
      inferredType = 'empty';
    } else {
      // Test boolean
      const booleanMatches = nonNullStrings.filter((s) =>
        BOOLEAN_TOKENS.has(s.toLowerCase())
      ).length;
      const isBooleanSet =
        uniqueCount <= 2 && booleanMatches === nonNullCount;

      // Test numeric
      const parsedNumbers: number[] = [];
      let allIntegers = true;
      for (const raw of nonNullRaw) {
        const num = parseNumericValue(raw);
        if (num !== null) {
          parsedNumbers.push(num);
          if (!Number.isInteger(num)) allIntegers = false;
        }
      }
      const numericRatio = parsedNumbers.length / nonNullCount;

      // Test dates
      const parsedDates: Date[] = [];
      for (const raw of nonNullRaw) {
        const d = parseDateValue(raw);
        if (d !== null) parsedDates.push(d);
      }
      const dateRatio = parsedDates.length / nonNullCount;

      const avgTextLength =
        nonNullStrings.reduce((acc, s) => acc + s.length, 0) / nonNullCount;

      if (isBooleanSet && uniqueCount <= 2 && !idNameHint) {
        inferredType = 'boolean';
      } else if (dateRatio >= 0.85) {
        inferredType = 'date';
      } else if (numericRatio >= 0.9) {
        const looksSequentialId =
          idNameHint &&
          allIntegers &&
          nonNullCount >= 5 &&
          uniquePercent >= 95;
        if (looksSequentialId) {
          inferredType = 'identifier';
          isLikelyId = true;
        } else {
          inferredType = allIntegers ? 'integer' : 'numeric';
        }
      } else if (
        (idNameHint && uniquePercent >= 85 && nonNullCount >= 5) ||
        (uniquePercent >= 98 && nonNullCount >= 20 && avgTextLength <= 36 && !nonNullStrings.some((s) => s.includes(' ')))
      ) {
        inferredType = 'identifier';
        isLikelyId = true;
      } else if (
        uniqueCount <= 30 ||
        (uniquePercent <= 25 && avgTextLength <= 40)
      ) {
        inferredType = 'categorical';
      } else {
        inferredType = 'text';
      }

      // Compute type-specific statistics
      if (inferredType === 'numeric' || inferredType === 'integer') {
        numericStats = calculateNumericStats(parsedNumbers);
        dirtyNumericCount = nonNullCount - parsedNumbers.length;
      }

      if (
        inferredType === 'categorical' ||
        inferredType === 'boolean' ||
        (inferredType === 'text' && uniqueCount <= 50)
      ) {
        const sortedEntries = Array.from(freqMap.entries()).sort((a, b) => b[1] - a[1]);
        topCategories = sortedEntries.slice(0, 10).map(([val, count]) => ({
          value: sanitizeSampleString(val, piiCheck.isPii, colIdx),
          count,
          percent: roundNumber((count / nonNullCount) * 100, 2),
        }));
      }

      if (inferredType === 'date' && parsedDates.length > 0) {
        const timestamps = parsedDates.map((d) => d.getTime());
        const minTs = Math.min(...timestamps);
        const maxTs = Math.max(...timestamps);
        const spanDays = roundNumber((maxTs - minTs) / (1000 * 60 * 60 * 24), 1);
        dateStats = {
          minDate: new Date(minTs).toISOString().slice(0, 10),
          maxDate: new Date(maxTs).toISOString().slice(0, 10),
          spanDays,
          estimatedCadence: estimateDateCadence(timestamps),
        };
      }
    }

    typeBreakdown[inferredType]++;

    const warnings: string[] = [];
    if (inferredType === 'empty') {
      warnings.push('Column contains no valid values.');
    }
    if (missingPercent >= 30) {
      warnings.push(`High missingness (${missingPercent}%). Consider dropping or careful imputation.`);
    } else if (missingPercent > 0) {
      warnings.push(`${missingCount} missing value(s) (${missingPercent}%).`);
    }
    if (isConstant) {
      warnings.push('Constant value across all non-null rows; carries zero predictive variance.');
    }
    if (numericStats && numericStats.outlierCount > 0) {
      warnings.push(
        `${numericStats.outlierCount} potential IQR outlier(s) detected (${numericStats.outlierPercent}%).`
      );
    }
    if (dirtyNumericCount > 0) {
      warnings.push(
        `${dirtyNumericCount} non-numeric text value(s) detected and excluded from numeric stats.`
      );
    }
    if (piiCheck.isPii) {
      warnings.push(`Potential PII (${piiCheck.reason}); masked before AI advisory.`);
    }
    if (isLikelyId) {
      warnings.push('Likely unique record identifier; exclude from modeling features.');
    }

    const sampleValues = Array.from(freqMap.keys())
      .slice(0, 4)
      .map((v) => sanitizeSampleString(v, piiCheck.isPii, colIdx));

    columns.push({
      name: header,
      inferredType,
      nonNullCount,
      missingCount,
      missingPercent,
      uniqueCount,
      uniquePercent,
      isConstant,
      isLikelyId,
      isPotentialPii: piiCheck.isPii,
      piiReason: piiCheck.reason,
      numericStats,
      topCategories,
      dateStats,
      sampleValues,
      warnings,
    });
  }

  const totalCells = profiledRowCount * columnCount;
  const overallCompletenessPercent =
    totalCells > 0 ? roundNumber(((totalCells - totalMissingCells) / totalCells) * 100, 2) : 0;
  const duplicateRowPercent =
    profiledRowCount > 0 ? roundNumber((duplicateRowCount / profiledRowCount) * 100, 2) : 0;

  const columnsWithMissingCount = columns.filter((c) => c.missingCount > 0).length;
  const columnsWithOutliersCount = columns.filter(
    (c) => (c.numericStats?.outlierCount ?? 0) > 0
  ).length;
  const constantColumnCount = columns.filter((c) => c.isConstant).length;
  const highCardinalityColumns = columns
    .filter((c) => c.inferredType === 'categorical' && c.uniqueCount > 20)
    .map((c) => c.name);
  const piiFlaggedColumns = columns.filter((c) => c.isPotentialPii).map((c) => c.name);

  const qualityIssues: QualityIssue[] = [];
  if (profiledRowCount < 30) {
    qualityIssues.push({
      severity: 'high',
      title: 'Very small sample size',
      detail: `Only ${profiledRowCount} row(s) detected. Most predictive machine learning models require significantly more observations to generalize reliably.`,
    });
  } else if (profiledRowCount < 100) {
    qualityIssues.push({
      severity: 'medium',
      title: 'Limited observation count',
      detail: `${profiledRowCount} rows may suffice for exploratory statistics or regularized linear models, but deep or high-variance models risk overfitting.`,
    });
  }

  if (overallCompletenessPercent < 85) {
    qualityIssues.push({
      severity: 'high',
      title: 'Substantial missing data',
      detail: `Dataset completeness is ${overallCompletenessPercent}% (${totalMissingCells.toLocaleString()} missing cells across ${columnsWithMissingCount} columns).`,
    });
  } else if (columnsWithMissingCount > 0) {
    qualityIssues.push({
      severity: 'low',
      title: 'Missing values present',
      detail: `${columnsWithMissingCount} column(s) contain missing values (${totalMissingCells.toLocaleString()} cells total). Explicit imputation or missingness indicators are advised.`,
    });
  }

  if (duplicateRowCount > 0) {
    qualityIssues.push({
      severity: duplicateRowPercent >= 5 ? 'high' : 'medium',
      title: 'Duplicate records detected',
      detail: `${duplicateRowCount.toLocaleString()} exact duplicate row(s) (${duplicateRowPercent}%) could bias metrics or leak across train/validation splits.`,
    });
  }

  if (columnsWithOutliersCount > 0) {
    qualityIssues.push({
      severity: 'medium',
      title: 'Statistical outliers identified',
      detail: `${columnsWithOutliersCount} numeric column(s) exhibit IQR outliers. Inspect for data entry errors vs. genuine extreme business events.`,
    });
  }

  if (constantColumnCount > 0) {
    qualityIssues.push({
      severity: 'low',
      title: 'Zero-variance columns',
      detail: `${constantColumnCount} column(s) contain only a single constant value and should be removed prior to modeling.`,
    });
  }

  if (piiFlaggedColumns.length > 0) {
    qualityIssues.push({
      severity: 'medium',
      title: 'Sensitive personal fields redacted',
      detail: `Detected potential PII in ${piiFlaggedColumns.join(', ')}. Raw values are masked and never transmitted to Gemini.`,
    });
  }

  if (wasTruncated) {
    qualityIssues.push({
      severity: 'low',
      title: 'Large dataset profiled on first 50,000 rows',
      detail: `The uploaded file contains ${totalRowCount.toLocaleString()} rows; statistics were computed on the first ${MAX_PROFILE_ROWS.toLocaleString()} rows for responsive browser performance.`,
    });
  }

  // Build small anonymized sample (max 3 rows, PII redacted, non-PII string values truncated)
  const anonymizedSampleRows: Record<string, string>[] = workingRows
    .slice(0, 3)
    .map((row) => {
      const safeRow: Record<string, string> = {};
      columns.forEach((col, colIdx) => {
        const origHeader = cleanHeaders[colIdx];
        const raw = getRowCell(row, col.name, origHeader);
        if (isMissingValue(raw)) {
          safeRow[col.name] = '';
        } else if (col.isPotentialPii || col.isLikelyId) {
          safeRow[col.name] = `[MASKED_${col.inferredType.toUpperCase()}]`;
        } else {
          const str = raw instanceof Date ? raw.toISOString().slice(0, 10) : String(raw);
          safeRow[col.name] = sanitizeSampleString(str, false, colIdx);
        }
      });
      return safeRow;
    });

  const quality: DataQualitySummary = {
    overallCompletenessPercent,
    totalCells,
    missingCells: totalMissingCells,
    duplicateRowCount,
    duplicateRowPercent,
    columnsWithMissingCount,
    columnsWithOutliersCount,
    constantColumnCount,
    highCardinalityColumns,
    piiFlaggedColumns,
    qualityIssues,
  };

  return {
    fileName,
    fileSizeBytes,
    fileFormat,
    sheetName,
    availableSheets,
    rowCount: totalRowCount,
    profiledRowCount,
    wasTruncated,
    columnCount,
    typeBreakdown,
    columns,
    quality,
    anonymizedSampleRows,
    profiledAtIso: new Date().toISOString(),
  };
}

export function buildCompactGeminiPayload(profile: DatasetProfile): CompactProfilePayload {
  return {
    fileName: profile.fileName,
    fileFormat: profile.fileFormat,
    sheetName: profile.sheetName,
    rowCount: profile.rowCount,
    profiledRowCount: profile.profiledRowCount,
    wasTruncated: profile.wasTruncated,
    columnCount: profile.columnCount,
    typeBreakdown: { ...profile.typeBreakdown },
    columns: profile.columns.slice(0, 150).map((col) => ({
      name: col.name,
      inferredType: col.inferredType,
      nonNullCount: col.nonNullCount,
      missingCount: col.missingCount,
      missingPercent: col.missingPercent,
      uniqueCount: col.uniqueCount,
      uniquePercent: col.uniquePercent,
      isConstant: col.isConstant,
      isLikelyId: col.isLikelyId,
      isPotentialPii: col.isPotentialPii,
      piiReason: col.piiReason,
      numericStats: col.numericStats,
      topCategories: col.topCategories?.slice(0, 8),
      dateStats: col.dateStats,
      sampleValues: col.isPotentialPii || col.isLikelyId ? ['[MASKED]'] : col.sampleValues.slice(0, 3),
      warnings: col.warnings.slice(0, 5),
    })),
    quality: {
      overallCompletenessPercent: profile.quality.overallCompletenessPercent,
      totalCells: profile.quality.totalCells,
      missingCells: profile.quality.missingCells,
      duplicateRowCount: profile.quality.duplicateRowCount,
      duplicateRowPercent: profile.quality.duplicateRowPercent,
      columnsWithMissingCount: profile.quality.columnsWithMissingCount,
      columnsWithOutliersCount: profile.quality.columnsWithOutliersCount,
      constantColumnCount: profile.quality.constantColumnCount,
      highCardinalityColumns: profile.quality.highCardinalityColumns.slice(0, 40),
      piiFlaggedColumns: profile.quality.piiFlaggedColumns.slice(0, 40),
      qualityIssues: profile.quality.qualityIssues.slice(0, 15),
    },
    anonymizedSampleRows: profile.anonymizedSampleRows.slice(0, 3),
  };
}
