import { z } from 'zod';

export const columnTypeSchema = z.enum([
  'numeric',
  'integer',
  'categorical',
  'boolean',
  'date',
  'text',
  'identifier',
  'empty',
]);

export const numericStatsSchema = z.object({
  min: z.number(),
  max: z.number(),
  mean: z.number(),
  median: z.number(),
  stdDev: z.number(),
  q1: z.number(),
  q3: z.number(),
  iqr: z.number(),
  outlierCount: z.number().int().min(0),
  outlierPercent: z.number().min(0).max(100),
  zeroCount: z.number().int().min(0),
  negativeCount: z.number().int().min(0),
});

export const categoryFrequencySchema = z.object({
  value: z.string().max(120),
  count: z.number().int().min(0),
  percent: z.number().min(0).max(100),
});

export const dateStatsSchema = z.object({
  minDate: z.string().max(64),
  maxDate: z.string().max(64),
  spanDays: z.number().min(0),
  estimatedCadence: z.string().max(64),
});

export const compactColumnProfileSchema = z.object({
  name: z.string().min(1).max(160),
  inferredType: columnTypeSchema,
  nonNullCount: z.number().int().min(0),
  missingCount: z.number().int().min(0),
  missingPercent: z.number().min(0).max(100),
  uniqueCount: z.number().int().min(0),
  uniquePercent: z.number().min(0).max(100),
  isConstant: z.boolean(),
  isLikelyId: z.boolean(),
  isPotentialPii: z.boolean(),
  piiReason: z.string().max(120).optional(),
  numericStats: numericStatsSchema.optional(),
  topCategories: z.array(categoryFrequencySchema).max(12).optional(),
  dateStats: dateStatsSchema.optional(),
  sampleValues: z.array(z.string().max(80)).max(5),
  warnings: z.array(z.string().max(240)).max(10),
});

export const qualityIssueSchema = z.object({
  severity: z.enum(['high', 'medium', 'low']),
  title: z.string().max(160),
  detail: z.string().max(400),
});

export const compactProfileRequestSchema = z.object({
  fileName: z.string().min(1).max(200),
  fileFormat: z.enum(['csv', 'xlsx', 'xls']),
  sheetName: z.string().max(160).optional(),
  rowCount: z.number().int().min(0),
  profiledRowCount: z.number().int().min(0),
  wasTruncated: z.boolean(),
  columnCount: z.number().int().min(1).max(300),
  typeBreakdown: z.record(z.string(), z.number().int().min(0)),
  columns: z.array(compactColumnProfileSchema).min(1).max(300),
  quality: z.object({
    overallCompletenessPercent: z.number().min(0).max(100),
    totalCells: z.number().int().min(0),
    missingCells: z.number().int().min(0),
    duplicateRowCount: z.number().int().min(0),
    duplicateRowPercent: z.number().min(0).max(100),
    columnsWithMissingCount: z.number().int().min(0),
    columnsWithOutliersCount: z.number().int().min(0),
    constantColumnCount: z.number().int().min(0),
    highCardinalityColumns: z.array(z.string().max(160)).max(100),
    piiFlaggedColumns: z.array(z.string().max(160)).max(100),
    qualityIssues: z.array(qualityIssueSchema).max(30),
  }),
  anonymizedSampleRows: z.array(z.record(z.string(), z.string().max(80))).max(3),
});

export const advisorAnalysisSchema = z.object({
  executiveSummary: z.string().min(10),
  datasetSuitabilityNote: z.string().min(10),
  hasReliableTarget: z.boolean(),
  targetAssessment: z.object({
    primaryTargetCandidates: z.array(
      z.object({
        column: z.string(),
        taskType: z.string(),
        rationale: z.string(),
      })
    ),
    inputFeatureCandidates: z.array(z.string()),
    noTargetExplanation: z.string().optional(),
  }),
  businessObjectives: z.array(
    z.object({
      id: z.string(),
      title: z.string().min(2),
      category: z.string(),
      description: z.string(),
      targetVariable: z.string(),
      keyInputFeatures: z.array(z.string()),
      feasibility: z.enum(['High', 'Moderate', 'Low']),
    })
  ).min(1),
  rankedAlgorithms: z.array(
    z.object({
      rank: z.number().int().min(1),
      algorithmName: z.string().min(2),
      family: z.string(),
      alignedObjective: z.string(),
      suitabilityScore: z.number().min(0).max(100),
      targetVariable: z.string(),
      inputFeatures: z.array(z.string()),
      whyItFits: z.string(),
      assumptions: z.array(z.string()),
      preprocessingRequirements: z.array(z.string()),
      strengths: z.array(z.string()),
      limitations: z.array(z.string()),
      expectedOutputs: z.array(z.string()),
    })
  ).min(1),
  bestAlgorithmByObjective: z.array(
    z.object({
      objectiveTitle: z.string(),
      bestAlgorithm: z.string(),
      suitabilityScore: z.number().min(0).max(100),
      justification: z.string(),
      runnerUp: z.string(),
    })
  ).min(1),
  statisticalTechniques: z.array(
    z.object({
      technique: z.string(),
      purpose: z.string(),
      applicableColumns: z.array(z.string()),
      expectedInsight: z.string(),
    })
  ).min(1),
  businessApplications: z.array(
    z.object({
      applicationTitle: z.string(),
      stakeholder: z.string(),
      workflowIntegration: z.string(),
      measurableImpact: z.string(),
    })
  ).min(1),
  expectedOutcomes: z.array(
    z.object({
      outcome: z.string(),
      timeframe: z.string(),
      metricToTrack: z.string(),
      confidenceNote: z.string(),
    })
  ).min(1),
  limitations: z.array(
    z.object({
      category: z.string(),
      description: z.string(),
      mitigation: z.string(),
    })
  ).min(1),
  suggestedNextSteps: z.array(
    z.object({
      stepNumber: z.number().int().min(1),
      action: z.string(),
      owner: z.string(),
      priority: z.enum(['Immediate', 'Short-Term', 'Medium-Term']),
      detail: z.string(),
    })
  ).min(1),
  methodologyDisclaimer: z.string().min(10),
});

export type CompactProfilePayload = z.infer<typeof compactProfileRequestSchema>;
export type ValidatedAdvisorAnalysis = z.infer<typeof advisorAnalysisSchema>;

function normalizeSuitabilityScore(val: unknown): unknown {
  if (typeof val !== 'number' || !Number.isFinite(val)) return val;
  // Normalize 0..1 fractional scores (e.g. 0.87 -> 87) if a model emits probabilities
  const scaled = val > 0 && val <= 1 ? val * 100 : val;
  return Math.round(Math.min(100, Math.max(0, scaled)));
}

export function stripJsonCodeFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function parseAndValidateAdvisorJson(
  rawText: string
):
  | { ok: true; data: ValidatedAdvisorAnalysis }
  | { ok: false; reason: 'invalid_json' | 'schema_mismatch'; details: string[] } {
  const cleaned = stripJsonCodeFences(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      ok: false,
      reason: 'invalid_json',
      details: [err instanceof Error ? err.message : 'Unable to parse JSON'],
    };
  }

  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.rankedAlgorithms)) {
      obj.rankedAlgorithms = obj.rankedAlgorithms.map((item) => {
        if (item && typeof item === 'object') {
          const alg = item as Record<string, unknown>;
          return {
            ...alg,
            suitabilityScore: normalizeSuitabilityScore(alg.suitabilityScore),
          };
        }
        return item;
      });
    }
    if (Array.isArray(obj.bestAlgorithmByObjective)) {
      obj.bestAlgorithmByObjective = obj.bestAlgorithmByObjective.map((item) => {
        if (item && typeof item === 'object') {
          const best = item as Record<string, unknown>;
          return {
            ...best,
            suitabilityScore: normalizeSuitabilityScore(best.suitabilityScore),
          };
        }
        return item;
      });
    }
  }

  const validated = advisorAnalysisSchema.safeParse(parsed);
  if (!validated.success) {
    return {
      ok: false,
      reason: 'schema_mismatch',
      details: validated.error.issues
        .slice(0, 5)
        .map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }

  const sortedAlgorithms = [...validated.data.rankedAlgorithms]
    .sort((a, b) => b.suitabilityScore - a.suitabilityScore)
    .map((alg, idx) => ({ ...alg, rank: idx + 1 }));

  return {
    ok: true,
    data: {
      ...validated.data,
      rankedAlgorithms: sortedAlgorithms,
    },
  };
}

