import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  Play,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { downloadSampleCsv } from '../utils/sampleData';

interface UploadWorkspaceProps {
  onFileSelected: (file: File) => Promise<void>;
  onLoadSampleDataset: () => void;
  isParsing: boolean;
  parseError: string | null;
}

export function UploadWorkspace({
  onFileSelected,
  onLoadSampleDataset,
  isParsing,
  parseError,
}: UploadWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await onFileSelected(file);
    }
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await onFileSelected(file);
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero intro */}
      <div className="max-w-3xl">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
          Turn raw spreadsheets into structured analytics roadmaps
        </h1>
        <p className="mt-2 text-base text-slate-600 leading-relaxed">
          Upload any CSV or Excel workbook to compute exact statistical profiles, inspect data
          quality diagnostics, and generate evidence-based modeling and business recommendations.
        </p>
      </div>

      {/* Main 12-column workspace split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Upload & Sample Actions (7 cols) */}
        <section
          aria-labelledby="upload-heading"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6"
        >
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 id="upload-heading" className="text-lg font-semibold text-slate-900">
                Upload Dataset
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Supports CSV, Excel (.xlsx, .xls) with multi-sheet selection up to 25 MB.
              </p>
            </div>
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-lg px-6 py-10 text-center transition-colors ${
              isDragOver
                ? 'border-blue-600 bg-blue-50/50'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <UploadCloud className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-slate-900">
              Drag and drop your CSV or Excel file here
            </p>
            <p className="mt-1 text-xs text-slate-500">
              All statistical profiling runs directly in code before AI analysis
            </p>

            <input
              ref={fileInputRef}
              id="dataset-file-input"
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleInputChange}
              className="sr-only"
            />

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={isParsing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                {isParsing ? 'Profiling Dataset...' : 'Select CSV or Excel File'}
              </button>

              <button
                type="button"
                disabled={isParsing}
                onClick={onLoadSampleDataset}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 text-blue-700" aria-hidden="true" />
                Load Sample Dataset
              </button>
            </div>
          </div>

          {parseError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-3 p-4 rounded-md bg-red-50 border border-red-200 text-red-900"
            >
              <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-sm">
                <p className="font-semibold">File could not be processed</p>
                <p className="mt-0.5 text-red-800">{parseError}</p>
              </div>
            </div>
          )}

          {/* Sample CSV download bar */}
          <div className="mt-6 pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-900">
                Need a ready-to-use dataset?
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Download our 183-row SaaS retention sample CSV with realistic missing values, duplicates, and revenue outliers.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadSampleCsv}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download Sample CSV
            </button>
          </div>
        </section>

        {/* How to Use & Privacy Panel (5 cols) */}
        <section
          aria-labelledby="how-to-use-heading"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-6"
        >
          <div>
            <h2 id="how-to-use-heading" className="text-lg font-semibold text-slate-900">
              How to Use
            </h2>
            <ol className="mt-4 space-y-4">
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-blue-700 pt-0.5 shrink-0">
                  01
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">Upload a CSV or Excel file</p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Drop a tabular file or load the sample dataset. If an Excel workbook has multiple
                    tabs, pick any worksheet to profile.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-blue-700 pt-0.5 shrink-0">
                  02
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">Inspect computed statistics</p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Review exact row counts, data types, missingness, duplicate rows, numeric
                    distributions, categorical frequencies, and IQR outliers.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-blue-700 pt-0.5 shrink-0">
                  03
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">Run AI Analytics Advisory</p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Click Analyze Dataset to send only the compact, redacted profile to our server-side
                    Gemini advisor for tailored objectives and ranked algorithm recommendations.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs font-semibold text-blue-700 pt-0.5 shrink-0">
                  04
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">Export your executive report</p>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Download a formatted PDF report or print directly for project presentations and
                    stakeholder reviews.
                  </p>
                </div>
              </li>
            </ol>
          </div>

          <div className="pt-5 border-t border-slate-200">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs text-slate-600 leading-relaxed">
                <p className="font-semibold text-slate-900">Privacy &amp; Advisory Scope</p>
                <p className="mt-1">
                  Full raw datasets and detected personal records (emails, phone numbers, names,
                  IDs) are never sent to Gemini. Recommendations guide methodology selection and
                  preprocessing; no machine learning models are trained or evaluated.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
