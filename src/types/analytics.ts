export type ColumnInferredType =
  | 'numeric'
  | 'integer'
  | 'categorical'
  | 'boolean'
  | 'date'
  | 'text'
  | 'identifier'
  | 'empty';

export interface NumericStats {
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
  q1: number;
  q3: number;
  iqr: number;
  outlierCount: number;
  outlierPercent: number;
  zeroCount: number;
  negativeCount: number;
}

export interface CategoryFrequency {
  value: string;
  count: number;
  percent: number;
}

export interface DateStats {
  minDate: string;
  maxDate: string;
  spanDays: number;
  estimatedCadence: string;
}

export interface ColumnProfile {
  name: string;
  inferredType: ColumnInferredType;
  nonNullCount: number;
  missingCount: number;
  missingPercent: number;
  uniqueCount: number;
  uniquePercent: number;
  isConstant: boolean;
  isLikelyId: boolean;
  isPotentialPii: boolean;
  piiReason?: string;
  numericStats?: NumericStats;
  topCategories?: CategoryFrequency[];
  dateStats?: DateStats;
  sampleValues: string[];
  warnings: string[];
}

export interface QualityIssue {
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
}

export interface DataQualitySummary {
  overallCompletenessPercent: number;
  totalCells: number;
  missingCells: number;
  duplicateRowCount: number;
  duplicateRowPercent: number;
  columnsWithMissingCount: number;
  columnsWithOutliersCount: number;
  constantColumnCount: number;
  highCardinalityColumns: string[];
  piiFlaggedColumns: string[];
  qualityIssues: QualityIssue[];
}

export interface DatasetProfile {
  fileName: string;
  fileSizeBytes: number;
  fileFormat: 'csv' | 'xlsx' | 'xls';
  sheetName?: string;
  availableSheets: string[];
  rowCount: number;
  profiledRowCount: number;
  wasTruncated: boolean;
  columnCount: number;
  typeBreakdown: Record<ColumnInferredType, number>;
  columns: ColumnProfile[];
  quality: DataQualitySummary;
  anonymizedSampleRows: Record<string, string>[];
  profiledAtIso: string;
}

export interface TargetCandidate {
  column: string;
  taskType: string;
  rationale: string;
}

export interface BusinessObjective {
  id: string;
  title: string;
  category: string;
  description: string;
  targetVariable: string;
  keyInputFeatures: string[];
  feasibility: 'High' | 'Moderate' | 'Low';
}

export interface AlgorithmRecommendation {
  rank: number;
  algorithmName: string;
  family: string;
  alignedObjective: string;
  suitabilityScore: number;
  targetVariable: string;
  inputFeatures: string[];
  whyItFits: string;
  assumptions: string[];
  preprocessingRequirements: string[];
  strengths: string[];
  limitations: string[];
  expectedOutputs: string[];
}

export interface BestAlgorithmChoice {
  objectiveTitle: string;
  bestAlgorithm: string;
  suitabilityScore: number;
  justification: string;
  runnerUp: string;
}

export interface StatisticalTechnique {
  technique: string;
  purpose: string;
  applicableColumns: string[];
  expectedInsight: string;
}

export interface BusinessApplication {
  applicationTitle: string;
  stakeholder: string;
  workflowIntegration: string;
  measurableImpact: string;
}

export interface ExpectedOutcome {
  outcome: string;
  timeframe: string;
  metricToTrack: string;
  confidenceNote: string;
}

export interface AnalysisLimitation {
  category: string;
  description: string;
  mitigation: string;
}

export interface NextStep {
  stepNumber: number;
  action: string;
  owner: string;
  priority: 'Immediate' | 'Short-Term' | 'Medium-Term';
  detail: string;
}

export interface AdvisorAnalysis {
  executiveSummary: string;
  datasetSuitabilityNote: string;
  hasReliableTarget: boolean;
  targetAssessment: {
    primaryTargetCandidates: TargetCandidate[];
    inputFeatureCandidates: string[];
    noTargetExplanation?: string;
  };
  businessObjectives: BusinessObjective[];
  rankedAlgorithms: AlgorithmRecommendation[];
  bestAlgorithmByObjective: BestAlgorithmChoice[];
  statisticalTechniques: StatisticalTechnique[];
  businessApplications: BusinessApplication[];
  expectedOutcomes: ExpectedOutcome[];
  limitations: AnalysisLimitation[];
  suggestedNextSteps: NextStep[];
  methodologyDisclaimer: string;
}
