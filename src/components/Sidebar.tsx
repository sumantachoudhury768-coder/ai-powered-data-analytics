import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Compass,
  FileSpreadsheet,
  Layers,
  ShieldAlert,
  SlidersHorizontal,
  Table2,
  Target,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';

export interface NavSectionItem {
  id: string;
  label: string;
  group: 'profile' | 'advisory';
}

export const DASHBOARD_SECTIONS: NavSectionItem[] = [
  { id: 'dataset-overview', label: 'Dataset Overview', group: 'profile' },
  { id: 'data-quality', label: 'Data Quality', group: 'profile' },
  { id: 'column-analysis', label: 'Column Analysis', group: 'profile' },
  { id: 'business-objectives', label: 'Business Objectives', group: 'advisory' },
  { id: 'ranked-algorithms', label: 'Ranked Algorithms', group: 'advisory' },
  { id: 'best-by-objective', label: 'Best by Objective', group: 'advisory' },
  { id: 'statistical-techniques', label: 'Statistical Techniques', group: 'advisory' },
  { id: 'business-applications', label: 'Business Applications', group: 'advisory' },
  { id: 'expected-outcomes', label: 'Expected Outcomes', group: 'advisory' },
  { id: 'limitations', label: 'Limitations', group: 'advisory' },
  { id: 'suggested-next-steps', label: 'Suggested Next Steps', group: 'advisory' },
];

const SECTION_ICONS: Record<string, typeof BarChart3> = {
  'dataset-overview': FileSpreadsheet,
  'data-quality': CheckCircle2,
  'column-analysis': Table2,
  'business-objectives': Target,
  'ranked-algorithms': BarChart3,
  'best-by-objective': Compass,
  'statistical-techniques': SlidersHorizontal,
  'business-applications': Layers,
  'expected-outcomes': TrendingUp,
  'limitations': ShieldAlert,
  'suggested-next-steps': ClipboardList,
};

interface SidebarProps {
  hasDataset: boolean;
  hasAnalysis: boolean;
  activeSection: string;
  onSelectSection: (sectionId: string) => void;
  onResetToUpload: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  datasetSummary?: {
    fileName: string;
    rowCount: number;
    columnCount: number;
    sheetName?: string;
  };
}

export function Sidebar({
  hasDataset,
  hasAnalysis,
  activeSection,
  onSelectSection,
  onResetToUpload,
  mobileOpen,
  onCloseMobile,
  datasetSummary,
}: SidebarProps) {
  const profileItems = DASHBOARD_SECTIONS.filter((s) => s.group === 'profile');
  const advisoryItems = DASHBOARD_SECTIONS.filter((s) => s.group === 'advisory');

  const handleNavClick = (id: string) => {
    onSelectSection(id);
    onCloseMobile();
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200">
        <button
          type="button"
          onClick={() => {
            onResetToUpload();
            onCloseMobile();
          }}
          className="text-left text-sm font-bold tracking-tight text-slate-900 hover:text-blue-700 transition-colors whitespace-nowrap"
        >
          Data Analytics Advisor
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Dashboard sections" className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <button
            type="button"
            onClick={() => {
              onResetToUpload();
              onCloseMobile();
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-md transition-colors text-left ${
              !hasDataset
                ? 'bg-blue-50 text-blue-700 font-semibold'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
            }`}
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span className="truncate">Upload &amp; Guide</span>
          </button>
        </div>

        <div>
          <p className="px-3 mb-2 text-xs font-medium text-slate-400">
            Dataset Profile
          </p>
          <ul className="space-y-0.5">
            {profileItems.map((item) => {
              const Icon = SECTION_ICONS[item.id];
              const disabled = !hasDataset;
              const isActive = hasDataset && activeSection === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-md transition-colors text-left ${
                      disabled
                        ? 'text-slate-300 cursor-not-allowed'
                        : isActive
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <p className="px-3 mb-2 text-xs font-medium text-slate-400">
            AI Recommendations
          </p>
          <ul className="space-y-0.5">
            {advisoryItems.map((item) => {
              const Icon = SECTION_ICONS[item.id];
              const disabled = !hasAnalysis;
              const isActive = hasAnalysis && activeSection === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-md transition-colors text-left ${
                      disabled
                        ? 'text-slate-300 cursor-not-allowed'
                        : isActive
                        ? 'bg-blue-50 text-blue-700 font-semibold'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      {datasetSummary && (
        <div className="border-t border-slate-200 px-4 py-3 bg-slate-50/70">
          <p className="text-xs font-medium text-slate-900 truncate" title={datasetSummary.fileName}>
            {datasetSummary.fileName}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums truncate">
            {datasetSummary.rowCount.toLocaleString()} rows · {datasetSummary.columnCount} cols
            {datasetSummary.sheetName ? ` · ${datasetSummary.sheetName}` : ''}
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 shadow-xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
