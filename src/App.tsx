import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Menu,
  Printer,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type { AdvisorAnalysis } from './types/analytics';
import {
  FileParseError,
  parseCsvText,
  parseUploadedFile,
  switchExcelWorksheet,
  type ParsedWorkbookSession,
} from './utils/fileParser';
import { buildCompactGeminiPayload } from './utils/profiler';
import { generateSampleCsvContent, SAMPLE_CSV_FILENAME } from './utils/sampleData';
import { exportAnalyticsPdfReport } from './utils/pdfReport';
import { DASHBOARD_SECTIONS, Sidebar } from './components/Sidebar';
import { UploadWorkspace } from './components/UploadWorkspace';
import { ProfileSections } from './components/ProfileSections';
import { AdvisorySections } from './components/AdvisorySections';

export default function App() {
  const [session, setSession] = useState<ParsedWorkbookSession | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<AdvisorAnalysis | null>(null);
  const [analysisGeneratedAt, setAnalysisGeneratedAt] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<string>('dataset-overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const analyzeAbortRef = useRef<AbortController | null>(null);

  const abortInFlightAnalysis = useCallback(() => {
    if (analyzeAbortRef.current) {
      analyzeAbortRef.current.abort();
      analyzeAbortRef.current = null;
    }
    setIsAnalyzing(false);
  }, []);

  useEffect(() => {
    return () => {
      analyzeAbortRef.current?.abort();
    };
  }, []);

  const handleFileSelected = useCallback(async (file: File) => {
    abortInFlightAnalysis();
    setIsParsing(true);
    setParseError(null);
    setAnalysis(null);
    setAnalysisError(null);
    setAnalysisGeneratedAt(null);

    try {
      const parsed = await parseUploadedFile(file);
      setSession(parsed);
      setActiveSection('dataset-overview');
    } catch (err) {
      if (err instanceof FileParseError) {
        setParseError(err.message);
      } else {
        setParseError(
          'An unexpected error occurred while reading this file. Ensure it is a valid CSV or Excel workbook.'
        );
      }
      setSession(null);
    } finally {
      setIsParsing(false);
    }
  }, [abortInFlightAnalysis]);

  const handleLoadSampleDataset = useCallback(() => {
    abortInFlightAnalysis();
    setIsParsing(true);
    setParseError(null);
    setAnalysis(null);
    setAnalysisError(null);
    setAnalysisGeneratedAt(null);

    try {
      const csvText = generateSampleCsvContent();
      const parsed = parseCsvText(csvText, SAMPLE_CSV_FILENAME, csvText.length);
      setSession(parsed);
      setActiveSection('dataset-overview');
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Unable to load the sample dataset.'
      );
    } finally {
      setIsParsing(false);
    }
  }, [abortInFlightAnalysis]);

  const handleSelectSheet = useCallback(
    (sheetName: string) => {
      if (!session) return;
      abortInFlightAnalysis();
      setParseError(null);
      setAnalysis(null);
      setAnalysisError(null);
      setAnalysisGeneratedAt(null);
      try {
        const updated = switchExcelWorksheet(session, sheetName);
        setSession(updated);
      } catch (err) {
        setParseError(
          err instanceof Error
            ? err.message
            : `Unable to profile worksheet "${sheetName}".`
        );
      }
    },
    [session, abortInFlightAnalysis]
  );

  const handleAnalyzeDataset = useCallback(async () => {
    if (!session) return;
    abortInFlightAnalysis();

    const controller = new AbortController();
    analyzeAbortRef.current = controller;

    setIsAnalyzing(true);
    setAnalysisError(null);

    try {
      const compactPayload = buildCompactGeminiPayload(session.profile);
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(compactPayload),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => null)) as {
        analysis?: AdvisorAnalysis;
        generatedAtIso?: string;
        error?: string;
      } | null;

      if (controller.signal.aborted) return;

      if (!response.ok || !data?.analysis) {
        throw new Error(
          data?.error ||
            `Analysis request failed with status ${response.status}. Please try again.`
        );
      }

      setAnalysis(data.analysis);
      setAnalysisGeneratedAt(data.generatedAtIso ?? new Date().toISOString());
      setActiveSection('business-objectives');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setAnalysisError(
        err instanceof Error
          ? err.message
          : 'Unable to reach the analytics server. Please check your connection and retry.'
      );
    } finally {
      if (analyzeAbortRef.current === controller) {
        analyzeAbortRef.current = null;
        setIsAnalyzing(false);
      }
    }
  }, [session, abortInFlightAnalysis]);

  const handleResetToUpload = useCallback(() => {
    abortInFlightAnalysis();
    setSession(null);
    setParseError(null);
    setAnalysis(null);
    setAnalysisError(null);
    setAnalysisGeneratedAt(null);
    setActiveSection('dataset-overview');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [abortInFlightAnalysis]);

  const handleDownloadPdf = useCallback(() => {
    if (!session) return;
    exportAnalyticsPdfReport(session.profile, analysis);
  }, [session, analysis]);

  const handlePrintReport = useCallback(() => {
    window.print();
  }, []);

  // Track active section while scrolling
  useEffect(() => {
    if (!session) return;
    const ids = DASHBOARD_SECTIONS.map((s) => s.id);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: 0 }
    );

    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [session, analysis]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        hasDataset={Boolean(session)}
        hasAnalysis={Boolean(analysis)}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onResetToUpload={handleResetToUpload}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        datasetSummary={
          session
            ? {
                fileName: session.fileName,
                rowCount: session.profile.rowCount,
                columnCount: session.profile.columnCount,
                sheetName: session.availableSheets.length > 0 ? session.activeSheet : undefined,
              }
            : undefined
        }
      />

      <div className="lg:pl-64 print-full-width flex flex-col min-h-screen">
        {/* Top Workspace Header */}
        <header className="no-print sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0 flex-1">
              <span className="lg:hidden font-semibold text-slate-900 truncate">
                Analytics Advisor
              </span>
              <span className="hidden lg:inline font-semibold text-slate-900 whitespace-nowrap shrink-0">
                {session ? 'Workspace' : 'AI-Powered Data Analytics Advisor'}
              </span>
              {session && (
                <>
                  <span className="text-slate-300 hidden lg:inline" aria-hidden="true">
                    /
                  </span>
                  <span className="text-slate-600 font-mono text-xs truncate hidden lg:inline max-w-[320px]">
                    {session.fileName}
                    {session.availableSheets.length > 1 ? ` · ${session.activeSheet}` : ''}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {session && (
              <>
                <button
                  type="button"
                  onClick={handleResetToUpload}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Upload Another</span>
                  <span className="sm:hidden">New</span>
                </button>

                {!analysis ? (
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={handleAnalyzeDataset}
                    className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-70 rounded-md transition-colors whitespace-nowrap shrink-0"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Analyzing...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Analyze Dataset</span>
                        <span className="sm:hidden">Analyze</span>
                      </>
                    )}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handlePrintReport}
                      className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                      Print View
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Download Report</span>
                      <span className="sm:hidden">PDF</span>
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {!session ? (
            <UploadWorkspace
              onFileSelected={handleFileSelected}
              onLoadSampleDataset={handleLoadSampleDataset}
              isParsing={isParsing}
              parseError={parseError}
            />
          ) : (
            <div className="space-y-10">
              {parseError && (
                <div
                  role="alert"
                  className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900 flex items-start justify-between gap-3"
                >
                  <span>{parseError}</span>
                  <button
                    type="button"
                    aria-label="Dismiss error"
                    onClick={() => setParseError(null)}
                    className="p-1 text-red-700 hover:text-red-900 rounded shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <ProfileSections
                key={`${session.fileName}:${session.activeSheet}:${session.profile.profiledAtIso}`}
                profile={session.profile}
                availableSheets={session.availableSheets}
                activeSheet={session.activeSheet}
                onSelectSheet={handleSelectSheet}
                hasAnalysis={Boolean(analysis)}
                isAnalyzing={isAnalyzing}
                analysisError={analysisError}
                onAnalyzeDataset={handleAnalyzeDataset}
              />

              {/* Skeleton while Gemini analysis is loading */}
              {isAnalyzing && !analysis && (
                <section
                  aria-label="Loading AI recommendations"
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 animate-pulse"
                >
                  <div className="h-6 w-64 bg-slate-200 rounded" />
                  <div className="space-y-2.5">
                    <div className="h-4 w-full bg-slate-100 rounded" />
                    <div className="h-4 w-5/6 bg-slate-100 rounded" />
                    <div className="h-4 w-4/6 bg-slate-100 rounded" />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
                    <div className="h-32 bg-slate-100 rounded-md" />
                    <div className="h-32 bg-slate-100 rounded-md" />
                  </div>
                </section>
              )}

              {analysis && (
                <AdvisorySections
                  key={analysisGeneratedAt ?? 'analysis'}
                  analysis={analysis}
                  generatedAtIso={analysisGeneratedAt}
                />
              )}
            </div>
          )}
        </main>

        <footer className="no-print border-t border-slate-200 bg-white px-6 py-4 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>AI-Powered Data Analytics Advisor · Entrepreneurship &amp; Innovation Project</span>
          <span>Deterministic statistical profiling · Server-side Gemini advisory</span>
        </footer>
      </div>
    </div>
  );
}
