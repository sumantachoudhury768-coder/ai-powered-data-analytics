import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
  ShieldCheck,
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
import type { AdvisorAnalysis } from '../types/analytics';

interface AdvisorySectionsProps {
  analysis: AdvisorAnalysis;
  generatedAtIso: string | null;
}

export function AdvisorySections({
  analysis,
  generatedAtIso,
}: AdvisorySectionsProps) {
  const [expandedRanks, setExpandedRanks] = useState<Record<number, boolean>>({
    1: true,
    2: true,
  });

  const toggleRank = (rank: number) => {
    setExpandedRanks((prev) => ({ ...prev, [rank]: !prev[rank] }));
  };

  const chartData = analysis.rankedAlgorithms.map((alg) => ({
    name:
      alg.algorithmName.length > 26
        ? alg.algorithmName.slice(0, 24) + '…'
        : alg.algorithmName,
    fullName: alg.algorithmName,
    score: alg.suitabilityScore,
    family: alg.family,
    rank: alg.rank,
  }));

  return (
    <div className="space-y-12 pt-10 border-t border-slate-200">
      {/* Executive Summary & Target Suitability Assessment */}
      <section aria-labelledby="executive-summary-heading" className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 print-break-avoid">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 id="executive-summary-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Executive Advisory Summary
          </h2>
          {generatedAtIso && (
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Generated {new Date(generatedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>

        <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
          {analysis.executiveSummary}
        </p>

        <div className="pt-4 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-2">
            <h3 className="text-xs font-semibold text-slate-500">
              Dataset Readiness &amp; Target Assessment
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              {analysis.datasetSuitabilityNote}
            </p>
            {!analysis.hasReliableTarget && analysis.targetAssessment.noTargetExplanation && (
              <div className="mt-3 p-3.5 rounded-md bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">No reliable supervised target variable identified</p>
                  <p className="mt-0.5 leading-relaxed">
                    {analysis.targetAssessment.noTargetExplanation}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 space-y-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-500">
                Candidate Target Variables
              </h3>
              {analysis.targetAssessment.primaryTargetCandidates.length === 0 ? (
                <p className="mt-1 text-sm text-slate-600">
                  None — unsupervised discovery or exploratory statistical methods recommended.
                </p>
              ) : (
                <ul className="mt-1.5 space-y-2">
                  {analysis.targetAssessment.primaryTargetCandidates.map((cand, idx) => (
                    <li key={idx} className="text-sm text-slate-700">
                      <span className="font-mono font-semibold text-slate-900">{cand.column}</span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-blue-700 font-medium">{cand.taskType}</span>
                      <p className="text-xs text-slate-600 mt-0.5">{cand.rationale}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {analysis.targetAssessment.inputFeatureCandidates.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-500">
                  Candidate Input Features
                </h3>
                <p className="mt-1 font-mono text-xs text-slate-700 leading-relaxed">
                  {analysis.targetAssessment.inputFeatureCandidates.join(', ')}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Mandatory explicit methodology disclaimer */}
        <div className="pt-4 border-t border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
          <Info className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            <span className="font-semibold text-slate-800">Advisory Scope Notice: </span>
            {analysis.methodologyDisclaimer}
          </p>
        </div>
      </section>

      {/* SECTION 4: Business Objectives */}
      <section id="business-objectives" aria-labelledby="objectives-heading" className="scroll-mt-20 space-y-4">
        <div>
          <h2 id="objectives-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Business Objectives
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Analytical goals grounded directly in this dataset&apos;s schema, target structure, and sample size.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {analysis.businessObjectives.map((obj, idx) => (
            <article
              key={obj.id || idx}
              className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between space-y-4 print-break-avoid"
            >
              <div>
                <p className="text-xs text-slate-500">
                  <span>{obj.category}</span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span
                    className={
                      obj.feasibility === 'High'
                        ? 'text-emerald-700 font-semibold'
                        : obj.feasibility === 'Moderate'
                        ? 'text-amber-700 font-semibold'
                        : 'text-red-700 font-semibold'
                    }
                  >
                    {obj.feasibility} Feasibility
                  </span>
                </p>
                <h3 className="mt-1.5 text-base font-semibold text-slate-900">
                  {obj.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {obj.description}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                <p className="text-slate-600">
                  <span className="font-semibold text-slate-800">Target Variable: </span>
                  <span className="font-mono text-slate-900">{obj.targetVariable}</span>
                </p>
                <p className="text-slate-600">
                  <span className="font-semibold text-slate-800">Key Input Features: </span>
                  <span className="font-mono text-slate-700">
                    {obj.keyInputFeatures.join(', ')}
                  </span>
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* SECTION 5: Ranked Algorithm Recommendations */}
      <section id="ranked-algorithms" aria-labelledby="algorithms-heading" className="scroll-mt-20 space-y-5">
        <div>
          <h2 id="algorithms-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Ranked Algorithm Recommendations
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Methods ranked by computed suitability score (0–100) for your dataset&apos;s size, structure, and objectives.
          </p>
        </div>

        {/* Suitability score bar chart */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 print-break-avoid">
          <h3 className="text-sm font-semibold text-slate-900">Suitability Score Comparison</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Higher scores reflect stronger alignment with sample size, feature types, and business objective
          </p>
          <div className="mt-4 w-full" style={{ height: Math.max(200, chartData.length * 42) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 32, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={185}
                  tick={{ fontSize: 12, fill: '#0F172A' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown, _n, item) => [
                    `${String(value)} / 100 (${item?.payload?.family ?? ''})`,
                    item?.payload?.fullName ?? 'Suitability',
                  ]}
                  contentStyle={{ fontSize: '12px', borderRadius: '6px', borderColor: '#CBD5E1' }}
                />
                <Bar dataKey="score" radius={[0, 4, 4, 0]} maxBarSize={22}>
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.rank === 1 ? '#1D4ED8' : entry.score >= 75 ? '#2563EB' : '#64748B'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Ranked cards */}
        <div className="space-y-4">
          {analysis.rankedAlgorithms.map((alg) => {
            const isExpanded = Boolean(expandedRanks[alg.rank]);
            return (
              <article
                key={alg.rank}
                className="bg-white border border-slate-200 rounded-lg overflow-hidden print-break-avoid"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleRank(alg.rank)}
                  className="w-full px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">
                      <span className="font-mono font-semibold text-blue-700">Rank #{alg.rank}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span>{alg.family}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span>Objective: {alg.alignedObjective}</span>
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-slate-900">
                      {alg.algorithmName}
                    </h3>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="text-[11px] text-slate-500">Suitability</p>
                      <p className="font-mono tabular-nums text-base font-bold text-slate-900">
                        {alg.suitabilityScore}
                        <span className="text-xs font-normal text-slate-400">/100</span>
                      </p>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-5 pb-5 pt-4 border-t border-slate-200 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-xs font-semibold text-slate-500">Why It Fits This Dataset</p>
                        <p className="mt-1 text-slate-700 leading-relaxed">{alg.whyItFits}</p>
                      </div>
                      <div className="space-y-2 text-xs">
                        <div>
                          <p className="font-semibold text-slate-500">Target Variable</p>
                          <p className="mt-0.5 font-mono text-slate-900">{alg.targetVariable}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-slate-500">Input Features</p>
                          <p className="mt-0.5 font-mono text-slate-700 leading-relaxed">
                            {alg.inputFeatures.join(', ')}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pt-4 border-t border-slate-100 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900 mb-1.5">Key Assumptions</p>
                        <ul className="space-y-1 text-slate-600 list-disc pl-4">
                          {alg.assumptions.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900 mb-1.5">Preprocessing Requirements</p>
                        <ul className="space-y-1 text-slate-600 list-disc pl-4">
                          {alg.preprocessingRequirements.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900 mb-1.5">Expected Outputs</p>
                        <ul className="space-y-1 text-slate-600 list-disc pl-4">
                          {alg.expectedOutputs.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold text-emerald-800 mb-1.5">Strengths</p>
                        <ul className="space-y-1 text-slate-600 list-disc pl-4">
                          {alg.strengths.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="md:col-span-1 lg:col-span-2">
                        <p className="font-semibold text-amber-800 mb-1.5">Limitations</p>
                        <ul className="space-y-1 text-slate-600 list-disc pl-4">
                          {alg.limitations.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* SECTION 6: Best Algorithm by Objective */}
      <section id="best-by-objective" aria-labelledby="best-objective-heading" className="scroll-mt-20 space-y-4">
        <div>
          <h2 id="best-objective-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Best Algorithm by Objective
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Single top-recommended method per analytical objective with runner-up alternative.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Objective</th>
                  <th className="px-4 py-3">Recommended Best Method</th>
                  <th className="px-4 py-3 text-right">Score</th>
                  <th className="px-4 py-3">Runner-Up</th>
                  <th className="px-4 py-3">Selection Justification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {analysis.bestAlgorithmByObjective.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 align-top">
                    <td className="px-4 py-3.5 font-semibold text-slate-900">
                      {row.objectiveTitle}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-blue-700 whitespace-nowrap">
                      {row.bestAlgorithm}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {row.suitabilityScore}/100
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                      {row.runnerUp}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 leading-relaxed max-w-md">
                      {row.justification}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SECTION 7: Statistical Techniques */}
      <section id="statistical-techniques" aria-labelledby="stats-heading" className="scroll-mt-20 space-y-4">
        <div>
          <h2 id="stats-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Statistical Techniques
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Hypothesis tests, correlation checks, and diagnostic methods to run before or alongside modeling.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {analysis.statisticalTechniques.map((item, idx) => (
            <div key={idx} className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 print-break-avoid">
              <div className="lg:col-span-4">
                <h3 className="text-sm font-semibold text-slate-900">{item.technique}</h3>
                <p className="mt-1 font-mono text-xs text-slate-500">
                  Columns: {item.applicableColumns.join(', ')}
                </p>
              </div>
              <div className="lg:col-span-4">
                <p className="text-xs font-semibold text-slate-500">Purpose</p>
                <p className="mt-1 text-sm text-slate-700 leading-relaxed">{item.purpose}</p>
              </div>
              <div className="lg:col-span-4">
                <p className="text-xs font-semibold text-slate-500">Expected Insight</p>
                <p className="mt-1 text-sm text-slate-700 leading-relaxed">{item.expectedInsight}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 8: Business Applications */}
      <section id="business-applications" aria-labelledby="applications-heading" className="scroll-mt-20 space-y-4">
        <div>
          <h2 id="applications-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Business Applications
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            How findings translate into operational workflows and decision-making for venture stakeholders.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {analysis.businessApplications.map((app, idx) => (
            <article key={idx} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 print-break-avoid">
              <div>
                <p className="text-xs text-slate-500">Primary Stakeholder · {app.stakeholder}</p>
                <h3 className="mt-1 text-base font-semibold text-slate-900">{app.applicationTitle}</h3>
              </div>
              <div className="text-sm text-slate-600 space-y-2 leading-relaxed">
                <p>
                  <span className="font-semibold text-slate-800">Workflow Integration: </span>
                  {app.workflowIntegration}
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Measurable Impact: </span>
                  {app.measurableImpact}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* SECTION 9: Expected Outcomes */}
      <section id="expected-outcomes" aria-labelledby="outcomes-heading" className="scroll-mt-20 space-y-4">
        <div>
          <h2 id="outcomes-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Expected Outcomes
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Realistic target outcomes and KPIs to monitor once recommended pipelines are validated and deployed.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Expected Outcome</th>
                  <th className="px-4 py-3 whitespace-nowrap">Timeframe</th>
                  <th className="px-4 py-3">Metric to Track</th>
                  <th className="px-4 py-3">Confidence &amp; Dependency Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {analysis.expectedOutcomes.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 align-top">
                    <td className="px-4 py-3.5 font-medium text-slate-900">{item.outcome}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 whitespace-nowrap">{item.timeframe}</td>
                    <td className="px-4 py-3.5 text-slate-700">{item.metricToTrack}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 leading-relaxed">{item.confidenceNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SECTION 10: Limitations */}
      <section id="limitations" aria-labelledby="limitations-heading" className="scroll-mt-20 space-y-4">
        <div>
          <h2 id="limitations-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Limitations
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Methodological constraints, dataset risks, and mitigations to address prior to production modeling.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {analysis.limitations.map((lim, idx) => (
            <div key={idx} className="p-5 grid grid-cols-1 md:grid-cols-12 gap-4 print-break-avoid">
              <div className="md:col-span-3">
                <p className="text-sm font-semibold text-slate-900">{lim.category}</p>
              </div>
              <div className="md:col-span-5">
                <p className="text-xs font-semibold text-slate-500">Constraint</p>
                <p className="mt-1 text-sm text-slate-700 leading-relaxed">{lim.description}</p>
              </div>
              <div className="md:col-span-4">
                <p className="text-xs font-semibold text-slate-500">Recommended Mitigation</p>
                <p className="mt-1 text-sm text-slate-700 leading-relaxed">{lim.mitigation}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 11: Suggested Next Steps */}
      <section id="suggested-next-steps" aria-labelledby="next-steps-heading" className="scroll-mt-20 space-y-4">
        <div>
          <h2 id="next-steps-heading" className="text-xl font-bold tracking-tight text-slate-900">
            Suggested Next Steps
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Prioritized action plan from data hygiene to baseline validation and stakeholder rollout.
          </p>
        </div>

        <ol className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {analysis.suggestedNextSteps.map((step) => (
            <li key={step.stepNumber} className="p-5 flex flex-col sm:flex-row gap-4 print-break-avoid">
              <div className="flex items-center sm:items-start gap-3 sm:w-44 shrink-0">
                <span className="font-mono text-sm font-bold text-blue-700 tabular-nums">
                  {String(step.stepNumber).padStart(2, '0')}
                </span>
                <div className="text-xs">
                  <p
                    className={`font-semibold ${
                      step.priority === 'Immediate'
                        ? 'text-red-700'
                        : step.priority === 'Short-Term'
                        ? 'text-amber-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {step.priority}
                  </p>
                  <p className="text-slate-500 mt-0.5">{step.owner}</p>
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{step.action}</p>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">{step.detail}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="flex items-start gap-2.5 text-xs text-slate-500 pt-2">
          <ShieldCheck className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
          <p>{analysis.methodologyDisclaimer}</p>
        </div>
      </section>
    </div>
  );
}
