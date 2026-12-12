import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ColumnInferredType, ColumnProfile, DatasetProfile } from '../types/analytics';

interface ProfileSectionsProps {
  profile: DatasetProfile;
  availableSheets: string[];
  activeSheet: string;
  onSelectSheet: (sheetName: string) => void;
  hasAnalysis: boolean;
  isAnalyzing: boolean;
  analysisError: string | null;
  onAnalyzeDataset: () => void;
}

const TYPE_LABELS: Record<ColumnInferredType, string> = {
  numeric: 'Numeric (Float)',
  integer: 'Integer',
  categorical: 'Categorical',
  boolean: 'Boolean',
  date: 'Date / Time',
  text: 'Free Text',
  identifier: 'Identifier',
  empty: 'Empty',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatNum(val: number): string {
  if (Math.abs(val) >= 10000) return val.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return val.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

export function ProfileSections({
  profile,
  availableSheets,
  activeSheet,
  onSelectSheet,
  hasAnalysis,
  isAnalyzing,
  analysisError,
  onAnalyzeDataset,
}: ProfileSectionsProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'numeric' | 'categorical' | 'date' | 'other'>('all');
  const [expandedCol, setExpandedCol] = useState<string | null>(
    profile.columns[0]?.name ?? null
  );
  const [showSamplePreview, setShowSamplePreview] = useState(false);

  const typeChartData = useMemo(() => {
    return (Object.entries(profile.typeBreakdown) as [ColumnInferredType, number][])
      .filter(([, count]) => count > 0)
      .map(([type, count]) => ({
        name: TYPE_LABELS[type],
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [profile.typeBreakdown]);

  const missingChartData = useMemo(() => {
    return profile.columns
      .filter((c) => c.missingCount > 0)
      .sort((a, b) => b.missingPercent - a.missingPercent)
      .slice(0, 10)
      .map((c) => ({
        name: c.name.length > 18 ? c.name.slice(0, 16) + '…' : c.name,
        fullName: c.name,
        missingPercent: c.missingPercent,
        missingCount: c.missingCount,
      }));
  }, [profile.columns]);

  const filteredColumns = useMemo(() => {
    return profile.columns.filter((col) => {
      const matchesSearch = col.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
      if (!matchesSearch) return false;
      if (typeFilter === 'all') return true;
      if (typeFilter === 'numeric') return col.inferredType === 'numeric' || col.inferredType === 'integer';
      if (typeFilter === 'categorical') return col.inferredType === 'categorical' || col.inferredType === 'boolean';
      if (typeFilter === 'date') return col.inferredType === 'date';
      return col.inferredType === 'text' || col.inferredType === 'identifier' || col.inferredType === 'empty';
    });
  }, [profile.columns, searchQuery, typeFilter]);

  const renderColumnSummaryText = (col: ColumnProfile): string => {
    if (col.numericStats) {
      return `Med ${formatNum(col.numericStats.median)} · Mean ${formatNum(col.numericStats.mean)} · Range ${formatNum(col.numericStats.min)}–${formatNum(col.numericStats.max)}`;
    }
    if (col.dateStats) {
      return `${col.dateStats.minDate} to ${col.dateStats.maxDate} (${col.dateStats.estimatedCadence})`;
    }
    if (col.topCategories && col.topCategories.length > 0) {
      const top = col.topCategories[0];
      return `Top: ${top.value} (${top.percent}%)`;
    }
    if (col.inferredType === 'empty') {
      return 'No non-null values';
    }
    return col.sampleValues.slice(0, 2).join(', ') || '—';
  };

  return (
    <div className="space-y-10">
      {/* Multi-sheet Excel selector bar */}
      {availableSheets.length > 1 && (
        <div className="no-print bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label htmlFor="worksheet-select" className="text-sm font-semibold text-slate-900 whitespace-nowrap">
              Excel Worksheet
            </label>
            <select
              id="worksheet-select"
              value={activeSheet}
              onChange={(e) => onSelectSheet(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {availableSheets.map((sheet) => (
                <option key={sheet} value={sheet}>
                  {sheet}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-slate-500">
            {availableSheets.length} sheets detected in workbook. Switching sheets immediately recalculates statistics.
          </p>
        </div>
      )}

      {/* SECTION 1: Dataset Overview */}
      <section id="dataset-overview" aria-labelledby="overview-heading" className="scroll-mt-20 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 id="overview-heading" className="text-xl font-bold tracking-tight text-slate-900">
              Dataset Overview
            </h2>
            <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              {profile.fileName} · {profile.fileFormat.toUpperCase()} · {formatFileSize(profile.fileSizeBytes)}
              {profile.sheetName ? ` · Sheet: ${profile.sheetName}` : ''}
              {profile.wasTruncated
                ? ` · First ${profile.profiledRowCount.toLocaleString()} of ${profile.rowCount.toLocaleString()} rows profiled`
                : ''}
            </p>
          </div>
        </div>

        {/* Single flat container with symmetrical 1px hairlines on mobile 2x2 and desktop 4x1 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
          <div className="bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Total Rows</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {profile.rowCount.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {profile.wasTruncated ? `${profile.profiledRowCount.toLocaleString()} profiled` : '100% profiled in code'}
            </p>
          </div>

          <div className="bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Total Columns</p>
            <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {profile.columnCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {(profile.typeBreakdown.numeric + profile.typeBreakdown.integer)} numeric ·{' '}
              {(profile.typeBreakdown.categorical + profile.typeBreakdown.boolean)} categorical ·{' '}
              {profile.typeBreakdown.date} date
            </p>
          </div>

          <div className="bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Data Completeness</p>
            <p
              className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
                profile.quality.overallCompletenessPercent >= 95
                  ? 'text-emerald-700'
                  : profile.quality.overallCompletenessPercent >= 85
                  ? 'text-amber-700'
                  : 'text-red-700'
              }`}
            >
              {profile.quality.overallCompletenessPercent}%
            </p>
            <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              {profile.quality.missingCells.toLocaleString()} missing cells
            </p>
          </div>

          <div className="bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Duplicate Rows</p>
            <p
              className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
                profile.quality.duplicateRowCount === 0 ? 'text-slate-900' : 'text-amber-700'
              }`}
            >
              {profile.quality.duplicateRowCount.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
              {profile.quality.duplicateRowPercent}% of profiled rows · {profile.quality.columnsWithOutliersCount} cols w/ outliers
            </p>
          </div>
        </div>

        {/* Analyze CTA banner (visible before analysis or while loading/error) */}
        {!hasAnalysis && (
          <div className="no-print bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-base font-semibold text-slate-900">
                {isAnalyzing
                  ? 'Generating tailored analytics recommendations...'
                  : 'Profile ready for AI-Powered Analytics Advisory'}
              </p>
              <p className="text-sm text-slate-600 max-w-2xl">
                {isAnalyzing
                  ? 'Sending only your compact, privacy-redacted dataset profile to our server-side Gemini advisor and validating the structured report.'
                  : 'Send this computed statistical profile to Gemini on the server to identify business objectives, target variables, ranked algorithms, statistical tests, and implementation steps.'}
              </p>
            </div>
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={onAnalyzeDataset}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-70 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Analyzing Dataset...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Analyze Dataset
                </>
              )}
            </button>
          </div>
        )}

        {analysisError && (
          <div
            role="alert"
            className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-lg bg-red-50 border border-red-200 text-red-900"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-sm">
                <p className="font-semibold">AI Analysis Request Failed</p>
                <p className="mt-0.5 text-red-800">{analysisError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onAnalyzeDataset}
              className="px-3.5 py-2 text-xs font-semibold text-red-900 bg-white border border-red-300 hover:bg-red-100 rounded-md whitespace-nowrap shrink-0"
            >
              Retry Analysis
            </button>
          </div>
        )}
      </section>

      {/* SECTION 2: Data Quality */}
      <section id="data-quality" aria-labelledby="quality-heading" className="scroll-mt-20 space-y-5">
        <div>
          <h2 id="quality-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Data Quality
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Automated checks for missingness, duplicate rows, IQR outliers, constant fields, and potential PII.
          </p>
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 print-break-avoid">
            <h3 className="text-sm font-semibold text-slate-900">Column Type Composition</h3>
            <p className="text-xs text-slate-500 mt-0.5">Count of columns by inferred statistical data type</p>
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={typeChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={108}
                    tick={{ fontSize: 12, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: unknown) => [`${String(value)} columns`, 'Count']}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '6px',
                      borderColor: '#CBD5E1',
                    }}
                  />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={24}>
                    {typeChartData.map((_, idx) => (
                      <Cell key={idx} fill={idx === 0 ? '#1D4ED8' : '#475569'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5 print-break-avoid">
            <h3 className="text-sm font-semibold text-slate-900">Missing Values by Column (%)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Top columns with null or standard missing tokens (NA, null, blank)
            </p>
            {missingChartData.length === 0 ? (
              <div className="mt-4 h-56 flex flex-col items-center justify-center text-center bg-slate-50 rounded-md border border-slate-200 px-4">
                <CheckCircle2 className="h-7 w-7 text-emerald-600" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-slate-900">Zero missing values detected</p>
                <p className="mt-1 text-xs text-slate-500">
                  Every profiled cell across all {profile.columnCount} columns contains a populated value.
                </p>
              </div>
            ) : (
              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={missingChartData}
                    margin={{ top: 8, right: 16, left: 0, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      angle={-20}
                      textAnchor="end"
                      interval={0}
                    />
                    <YAxis
                      unit="%"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(value: unknown, _name, item) => [
                        `${String(value)}% (${item?.payload?.missingCount ?? 0} rows)`,
                        item?.payload?.fullName ?? 'Missing',
                      ]}
                      contentStyle={{
                        fontSize: '12px',
                        borderRadius: '6px',
                        borderColor: '#CBD5E1',
                      }}
                    />
                    <Bar dataKey="missingPercent" fill="#D97706" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Quality Diagnostic Findings */}
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          <div className="px-5 py-3.5 flex items-center justify-between gap-4">
            <h3 className="text-sm font-semibold text-slate-900">Diagnostic Findings</h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {profile.quality.qualityIssues.length} item(s) flagged
            </span>
          </div>

          {profile.quality.qualityIssues.length === 0 ? (
            <div className="px-5 py-5 flex items-center gap-3 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>No structural data quality issues detected across completeness, duplicates, or outliers.</span>
            </div>
          ) : (
            profile.quality.qualityIssues.map((issue, idx) => (
              <div key={idx} className="px-5 py-4 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-5">
                <div className="w-24 shrink-0 flex items-center gap-1.5 text-xs font-semibold">
                  {issue.severity === 'high' ? (
                    <>
                      <AlertCircle className="h-3.5 w-3.5 text-red-600 shrink-0" aria-hidden="true" />
                      <span className="text-red-700">High</span>
                    </>
                  ) : issue.severity === 'medium' ? (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                      <span className="text-amber-700">Medium</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                      <span className="text-slate-600">Notice</span>
                    </>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">{issue.title}</p>
                  <p className="text-sm text-slate-600 mt-0.5 leading-relaxed">{issue.detail}</p>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Anonymized sample preview toggle */}
        <div className="no-print bg-white border border-slate-200 rounded-lg">
          <button
            type="button"
            aria-expanded={showSamplePreview}
            onClick={() => setShowSamplePreview((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors rounded-lg"
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Privacy-Redacted Sample Preview (3 rows max)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspect the exact anonymized sample sent alongside computed statistics during AI analysis.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 shrink-0">
              {showSamplePreview ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> Hide Preview
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Show Preview
                </>
              )}
            </span>
          </button>

          {showSamplePreview && profile.anonymizedSampleRows.length > 0 && (
            <div className="border-t border-slate-200 overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    {profile.columns.map((col) => (
                      <th key={col.name} className="px-3 py-2.5 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {col.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {profile.anonymizedSampleRows.map((row, rowIdx) => (
                    <tr key={rowIdx} className="hover:bg-slate-50">
                      {profile.columns.map((col) => (
                        <td key={col.name} className="px-3 py-2 font-mono text-slate-600 whitespace-nowrap">
                          {row[col.name] === '' ? <span className="text-slate-400 italic">missing</span> : row[col.name]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 3: Column Analysis */}
      <section id="column-analysis" aria-labelledby="columns-heading" className="scroll-mt-20 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 id="columns-heading" className="text-xl font-bold tracking-tight text-slate-900">
              Column Analysis
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Click any column row to inspect detailed distributions, quartiles, outliers, or category frequencies.
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="search"
                aria-label="Filter columns by name"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search columns..."
                className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none w-48"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {(
                [
                  ['all', 'All'],
                  ['numeric', 'Numeric'],
                  ['categorical', 'Categorical'],
                  ['date', 'Date'],
                  ['other', 'Other'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTypeFilter(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    typeFilter === key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Column</th>
                  <th className="px-4 py-3">Inferred Type</th>
                  <th className="px-4 py-3 text-right">Missing</th>
                  <th className="px-4 py-3 text-right">Unique</th>
                  <th className="px-4 py-3">Statistical Summary</th>
                  <th className="px-4 py-3 text-right">Outliers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredColumns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                      No columns match the current search or type filter.
                    </td>
                  </tr>
                ) : (
                  filteredColumns.map((col) => {
                    const isExpanded = expandedCol === col.name;
                    return (
                      <React.Fragment key={col.name}>
                        <tr className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() => setExpandedCol(isExpanded ? null : col.name)}
                              className="inline-flex items-center gap-2 text-left hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                              )}
                              <span className="font-mono text-xs sm:text-sm font-semibold">{col.name}</span>
                            </button>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                            {TYPE_LABELS[col.inferredType]}
                            {col.isPotentialPii ? ' · PII Redacted' : ''}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                            <span className={col.missingPercent >= 20 ? 'text-red-700 font-semibold' : col.missingCount > 0 ? 'text-amber-700' : 'text-slate-600'}>
                              {col.missingCount.toLocaleString()} ({col.missingPercent}%)
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                            {col.uniqueCount.toLocaleString()} ({col.uniquePercent}%)
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 font-mono tabular-nums max-w-xs truncate" title={renderColumnSummaryText(col)}>
                            {renderColumnSummaryText(col)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                            {col.numericStats ? (
                              <span className={col.numericStats.outlierCount > 0 ? 'text-amber-700 font-semibold' : 'text-slate-500'}>
                                {col.numericStats.outlierCount} ({col.numericStats.outlierPercent}%)
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-50/70">
                            <td colSpan={6} className="px-6 py-5">
                              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                                {/* Left details */}
                                <div className="lg:col-span-7 space-y-4">
                                  {col.numericStats && (
                                    <div>
                                      <p className="text-xs font-semibold text-slate-700 mb-2">
                                        Numeric Distribution Metrics
                                      </p>
                                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-white border border-slate-200 rounded-md p-3.5">
                                        {[
                                          ['Min', formatNum(col.numericStats.min)],
                                          ['Q1 (25%)', formatNum(col.numericStats.q1)],
                                          ['Median', formatNum(col.numericStats.median)],
                                          ['Mean', formatNum(col.numericStats.mean)],
                                          ['Q3 (75%)', formatNum(col.numericStats.q3)],
                                          ['Max', formatNum(col.numericStats.max)],
                                          ['Std Dev', formatNum(col.numericStats.stdDev)],
                                          ['IQR', formatNum(col.numericStats.iqr)],
                                          ['Zeros', col.numericStats.zeroCount.toLocaleString()],
                                          ['Negatives', col.numericStats.negativeCount.toLocaleString()],
                                        ].map(([label, val]) => (
                                          <div key={label}>
                                            <p className="text-[11px] text-slate-500">{label}</p>
                                            <p className="font-mono tabular-nums text-xs font-semibold text-slate-900 mt-0.5">
                                              {val}
                                            </p>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {col.topCategories && col.topCategories.length > 0 && (
                                    <div>
                                      <p className="text-xs font-semibold text-slate-700 mb-2">
                                        Top Category Frequency Distribution
                                      </p>
                                      <div className="h-44 bg-white border border-slate-200 rounded-md p-3">
                                        <ResponsiveContainer width="100%" height="100%">
                                          <BarChart
                                            data={col.topCategories.slice(0, 6)}
                                            layout="vertical"
                                            margin={{ top: 2, right: 20, left: 6, bottom: 2 }}
                                          >
                                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                                            <XAxis type="number" tick={{ fontSize: 11, fill: '#64748B' }} />
                                            <YAxis
                                              type="category"
                                              dataKey="value"
                                              width={110}
                                              tick={{ fontSize: 11, fill: '#334155' }}
                                              axisLine={false}
                                              tickLine={false}
                                            />
                                            <Tooltip
                                              formatter={(value: unknown, _n, item) => [
                                                `${String(value)} rows (${item?.payload?.percent ?? 0}%)`,
                                                'Frequency',
                                              ]}
                                              contentStyle={{ fontSize: '12px', borderRadius: '6px' }}
                                            />
                                            <Bar dataKey="count" fill="#2563EB" radius={[0, 4, 4, 0]} maxBarSize={18} />
                                          </BarChart>
                                        </ResponsiveContainer>
                                      </div>
                                    </div>
                                  )}

                                  {col.dateStats && (
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-md p-3.5">
                                      <div>
                                        <p className="text-[11px] text-slate-500">Earliest Date</p>
                                        <p className="font-mono text-xs font-semibold text-slate-900 mt-0.5">
                                          {col.dateStats.minDate}
                                        </p>
                                      </div>
                                      <div>
                                        <p className="text-[11px] text-slate-500">Latest Date</p>
                                        <p className="font-mono text-xs font-semibold text-slate-900 mt-0.5">
                                          {col.dateStats.maxDate}
                                        </p>
                                      </div>
                                      <div>
                                        <p className="text-[11px] text-slate-500">Time Span</p>
                                        <p className="font-mono text-xs font-semibold text-slate-900 mt-0.5">
                                          {col.dateStats.spanDays} days
                                        </p>
                                      </div>
                                      <div>
                                        <p className="text-[11px] text-slate-500">Estimated Cadence</p>
                                        <p className="text-xs font-semibold text-slate-900 mt-0.5">
                                          {col.dateStats.estimatedCadence}
                                        </p>
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* Right warnings & sample values */}
                                <div className="lg:col-span-5 space-y-3">
                                  <div>
                                    <p className="text-xs font-semibold text-slate-700">Sample Values</p>
                                    <p className="mt-1 font-mono text-xs text-slate-600 break-words">
                                      {col.sampleValues.length > 0 ? col.sampleValues.join(' · ') : 'None'}
                                    </p>
                                  </div>

                                  <div>
                                    <p className="text-xs font-semibold text-slate-700">Column Notes</p>
                                    {col.warnings.length === 0 ? (
                                      <p className="mt-1 text-xs text-emerald-700">
                                        No missingness, constant-value, or outlier flags on this column.
                                      </p>
                                    ) : (
                                      <ul className="mt-1 space-y-1 text-xs text-slate-600 list-disc pl-4">
                                        {col.warnings.map((w, idx) => (
                                          <li key={idx}>{w}</li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
