import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  buildCompactGeminiPayload,
  calculateNumericStats,
  isMissingValue,
  parseDateValue,
  parseNumericValue,
  profileDataset,
} from './profiler';
import {
  advisorAnalysisSchema,
  compactProfileRequestSchema,
  parseAndValidateAdvisorJson,
} from './validation';
import { generateSampleCsvContent } from './sampleData';
import {
  FileParseError,
  parseCsvText,
  parseUploadedFile,
  switchExcelWorksheet,
} from './fileParser';

test('isMissingValue detects nulls, empty strings, and standard NA tokens', () => {
  assert.equal(isMissingValue(null), true);
  assert.equal(isMissingValue(undefined), true);
  assert.equal(isMissingValue(''), true);
  assert.equal(isMissingValue(' N/A '), true);
  assert.equal(isMissingValue('NaN'), true);
  assert.equal(isMissingValue(0), false);
  assert.equal(isMissingValue('Active'), false);
});

test('parseNumericValue handles plain numbers, currencies, commas, and percentages', () => {
  assert.equal(parseNumericValue(42), 42);
  assert.equal(parseNumericValue('$1,250.50'), 1250.5);
  assert.equal(parseNumericValue('(300.25)'), -300.25);
  assert.equal(parseNumericValue('84.5%'), 84.5);
  assert.equal(parseNumericValue('not-a-number'), null);
});

test('parseDateValue parses ISO, YYYY-MM monthly, and DD-MMM-YYYY dates while rejecting integers', () => {
  const iso = parseDateValue('2025-04-12');
  assert.ok(iso instanceof Date);
  assert.equal(iso?.toISOString().slice(0, 10), '2025-04-12');

  const monthly = parseDateValue('2025-03');
  assert.ok(monthly instanceof Date);
  assert.equal(monthly?.toISOString().slice(0, 10), '2025-03-01');

  const hyphenMonth = parseDateValue('15-Jan-2025');
  assert.ok(hyphenMonth instanceof Date);

  assert.equal(parseDateValue('12345'), null);
  assert.equal(parseDateValue('hello'), null);
});

test('calculateNumericStats computes exact mean, median, stdDev, and IQR outliers', () => {
  const stats = calculateNumericStats([10, 12, 14, 15, 16, 18, 20, 100]);
  assert.equal(stats.min, 10);
  assert.equal(stats.max, 100);
  assert.equal(stats.median, 15.5);
  assert.equal(stats.mean, 25.625);
  assert.equal(stats.outlierCount, 1);
  assert.ok(stats.stdDev > 30);
});

test('profileDataset does not falsely classify amount_paid or valid as identifier columns', () => {
  const rows = [
    { order_id: 1001, amount_paid: 150, is_valid: 'Yes' },
    { order_id: 1002, amount_paid: 210, is_valid: 'Yes' },
    { order_id: 1003, amount_paid: 340, is_valid: 'No' },
    { order_id: 1004, amount_paid: 425, is_valid: 'Yes' },
    { order_id: 1005, amount_paid: 510, is_valid: 'No' },
    { order_id: 1006, amount_paid: 690, is_valid: 'Yes' },
  ];

  const profile = profileDataset({
    fileName: 'payments.csv',
    fileSizeBytes: 256,
    fileFormat: 'csv',
    headers: ['order_id', 'amount_paid', 'is_valid'],
    rows,
  });

  const orderId = profile.columns.find((c) => c.name === 'order_id')!;
  const amountPaid = profile.columns.find((c) => c.name === 'amount_paid')!;
  assert.equal(orderId.inferredType, 'identifier');
  assert.equal(orderId.isLikelyId, true);
  assert.equal(amountPaid.inferredType, 'integer');
  assert.equal(amountPaid.isLikelyId, false);
  assert.equal(amountPaid.numericStats?.mean, 387.5);
});

test('profileDataset handles prototype-key columns safely and flags dirty values in numeric columns', () => {
  const rows = Array.from({ length: 12 }, (_, idx) => ({
    toString: idx === 11 ? 'TBD' : String((idx + 1) * 10),
    label: idx % 2 === 0 ? 'A' : 'B',
  }));

  const profile = profileDataset({
    fileName: 'edge.csv',
    fileSizeBytes: 128,
    fileFormat: 'csv',
    headers: ['toString', 'label'],
    rows,
  });

  const col = profile.columns.find((c) => c.name === 'toString')!;
  assert.equal(col.inferredType, 'integer');
  assert.equal(col.numericStats?.min, 10);
  assert.equal(col.numericStats?.max, 110);
  assert.ok(col.warnings.some((w) => w.includes('non-numeric text value')));
});

test('profileDataset accurately profiles types, missingness, duplicates, outliers, and PII masking', () => {
  const rows = [
    { id: 'U-1', email: 'alice@example.com', signup_date: '2025-01-01', segment: 'SMB', revenue: '100', active: 'Yes' },
    { id: 'U-2', email: 'bob@example.com', signup_date: '2025-01-08', segment: 'SMB', revenue: '110', active: 'Yes' },
    { id: 'U-3', email: 'carol@example.com', signup_date: '2025-01-15', segment: 'Enterprise', revenue: '120', active: 'No' },
    { id: 'U-4', email: 'dan@example.com', signup_date: '2025-01-22', segment: 'Enterprise', revenue: '130', active: 'No' },
    { id: 'U-5', email: 'eve@example.com', signup_date: '2025-01-29', segment: 'SMB', revenue: '140', active: 'Yes' },
    { id: 'U-6', email: 'frank@example.com', signup_date: '2025-02-05', segment: '', revenue: '9500', active: 'Yes' },
    { id: 'U-1', email: 'alice@example.com', signup_date: '2025-01-01', segment: 'SMB', revenue: '100', active: 'Yes' },
  ];

  const profile = profileDataset({
    fileName: 'customers.csv',
    fileSizeBytes: 512,
    fileFormat: 'csv',
    headers: ['id', 'email', 'signup_date', 'segment', 'revenue', 'active'],
    rows,
  });

  assert.equal(profile.rowCount, 7);
  assert.equal(profile.columnCount, 6);
  assert.equal(profile.quality.duplicateRowCount, 1);

  const emailCol = profile.columns.find((c) => c.name === 'email')!;
  assert.equal(emailCol.isPotentialPii, true);
  assert.ok(emailCol.sampleValues.every((v) => v.includes('REDACTED')));

  const compact = buildCompactGeminiPayload(profile);
  const parsed = compactProfileRequestSchema.safeParse(compact);
  assert.equal(parsed.success, true);
  assert.equal(JSON.stringify(compact).includes('alice@example.com'), false);
});

test('multi-sheet Excel workbook with empty leading sheet and duplicate column names parses cleanly', async () => {
  const wb = XLSX.utils.book_new();
  const emptySheet = XLSX.utils.aoa_to_sheet([]);
  const dataSheet = XLSX.utils.aoa_to_sheet([
    ['Region', 'Sales', 'Sales'],
    ['North', 100, 200],
    ['South', 150, 250],
    ['North', 100, 200],
  ]);
  const secondDataSheet = XLSX.utils.aoa_to_sheet([
    ['Month', 'Units'],
    ['2025-01', 45],
    ['2025-02', 52],
    ['2025-03', 61],
  ]);

  XLSX.utils.book_append_sheet(wb, emptySheet, 'Cover_Empty');
  XLSX.utils.book_append_sheet(wb, dataSheet, 'Regional_Sales');
  XLSX.utils.book_append_sheet(wb, secondDataSheet, 'Monthly_Units');

  const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const fakeFile = new File([bytes], 'multi_sheet.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const session = await parseUploadedFile(fakeFile);
  // Should auto-skip the empty Cover_Empty sheet and land on Regional_Sales
  assert.equal(session.activeSheet, 'Regional_Sales');
  assert.deepEqual(session.availableSheets, ['Cover_Empty', 'Regional_Sales', 'Monthly_Units']);
  assert.equal(session.profile.columnCount, 3);
  assert.equal(session.profile.quality.duplicateRowCount, 1);

  const sales1 = session.profile.columns.find((c) => c.name === 'Sales')!;
  const sales2 = session.profile.columns.find((c) => c.name === 'Sales_2')!;
  assert.equal(sales1.numericStats?.min, 100);
  assert.equal(sales2.numericStats?.min, 200);

  // Switch to Monthly_Units and confirm YYYY-MM detected as date
  const switched = switchExcelWorksheet(session, 'Monthly_Units');
  assert.equal(switched.activeSheet, 'Monthly_Units');
  const monthCol = switched.profile.columns.find((c) => c.name === 'Month')!;
  assert.equal(monthCol.inferredType, 'date');
  assert.equal(monthCol.dateStats?.estimatedCadence, 'Monthly');
});

test('parseCsvText rejects binary files and empty files with FileParseError', () => {
  assert.throws(() => parseCsvText('', 'empty.csv', 0), FileParseError);
  assert.throws(
    () => parseCsvText('col1,col2\n\u0000\u0001binary\u0000,data', 'fake.csv', 64),
    FileParseError
  );
});

test('sample CSV parses cleanly and passes compact profile validation', () => {
  const csv = generateSampleCsvContent();
  const session = parseCsvText(csv, 'sample.csv', csv.length);
  assert.equal(session.profile.rowCount, 183);
  assert.equal(session.profile.columnCount, 13);
  assert.equal(session.profile.quality.duplicateRowCount, 3);
  const mrr = session.profile.columns.find((c) => c.name === 'monthly_recurring_revenue_usd');
  assert.ok((mrr?.numericStats?.outlierCount ?? 0) >= 4);
  const compact = buildCompactGeminiPayload(session.profile);
  assert.equal(compactProfileRequestSchema.safeParse(compact).success, true);
});

test('parseAndValidateAdvisorJson handles markdown fences, fractional scores, invalid JSON, and schema mismatches', () => {
  const validPayload = {
    executiveSummary: 'Dataset is well-suited for binary churn classification and revenue segmentation.',
    datasetSuitabilityNote: 'Sufficient sample size (183 rows) for baseline linear and tree-based models; no models were trained or evaluated.',
    hasReliableTarget: true,
    targetAssessment: {
      primaryTargetCandidates: [
        { column: 'churned_90d', taskType: 'Binary Classification', rationale: 'Explicit 90-day churn flag with two classes.' },
      ],
      inputFeatureCandidates: ['monthly_recurring_revenue_usd', 'active_users_30d', 'support_tickets_90d'],
    },
    businessObjectives: [
      {
        id: 'obj-1',
        title: 'Predict 90-Day Account Churn',
        category: 'Classification',
        description: 'Identify accounts likely to churn within 90 days for proactive retention.',
        targetVariable: 'churned_90d',
        keyInputFeatures: ['support_tickets_90d', 'onboarding_completion_pct', 'contract_months'],
        feasibility: 'High',
      },
    ],
    rankedAlgorithms: [
      {
        rank: 2,
        algorithmName: 'Random Forest',
        family: 'Classification',
        alignedObjective: 'Predict 90-Day Account Churn',
        suitabilityScore: 0.81, // fractional score should normalize to 81
        targetVariable: 'churned_90d',
        inputFeatures: ['support_tickets_90d'],
        whyItFits: 'Handles non-linear interactions.',
        assumptions: ['IID observations'],
        preprocessingRequirements: ['Deduplicate rows'],
        strengths: ['Handles interactions'],
        limitations: ['Less interpretable than logistic regression'],
        expectedOutputs: ['Churn probabilities'],
      },
      {
        rank: 1,
        algorithmName: 'Regularized Logistic Regression',
        family: 'Classification',
        alignedObjective: 'Predict 90-Day Account Churn',
        suitabilityScore: 89,
        targetVariable: 'churned_90d',
        inputFeatures: ['support_tickets_90d', 'onboarding_completion_pct', 'contract_months'],
        whyItFits: 'Interpretable probabilities and low overfitting risk at 183 observations.',
        assumptions: ['Linear log-odds relationship'],
        preprocessingRequirements: ['Impute missing onboarding_completion_pct'],
        strengths: ['Transparent coefficients'],
        limitations: ['Linear decision boundary'],
        expectedOutputs: ['Churn probability score per account'],
      },
    ],
    bestAlgorithmByObjective: [
      {
        objectiveTitle: 'Predict 90-Day Account Churn',
        bestAlgorithm: 'Regularized Logistic Regression',
        suitabilityScore: 0.89,
        justification: 'Best bias-variance trade-off for 183 rows.',
        runnerUp: 'Random Forest',
      },
    ],
    statisticalTechniques: [
      {
        technique: 'Mann-Whitney U Test',
        purpose: 'Compare support tickets between churned and retained cohorts.',
        applicableColumns: ['support_tickets_90d', 'churned_90d'],
        expectedInsight: 'Quantifies whether ticket load differs across churn outcomes.',
      },
    ],
    businessApplications: [
      {
        applicationTitle: 'Customer Success Early Warning Queue',
        stakeholder: 'VP of Customer Success',
        workflowIntegration: 'Weekly CRM risk review prioritized by predicted churn drivers.',
        measurableImpact: 'Focus retention outreach on highest-risk monthly accounts.',
      },
    ],
    expectedOutcomes: [
      {
        outcome: 'Earlier identification of at-risk accounts',
        timeframe: '30-60 days post-pilot',
        metricToTrack: '90-day logo retention rate',
        confidenceNote: 'Dependent on validating the model on future out-of-time cohorts.',
      },
    ],
    limitations: [
      {
        category: 'Sample Size',
        description: '183 observations limit deep subgroup modeling.',
        mitigation: 'Use cross-validation and collect additional quarterly cohorts.',
      },
    ],
    suggestedNextSteps: [
      {
        stepNumber: 1,
        action: 'Deduplicate exact duplicate records',
        owner: 'Data Analyst',
        priority: 'Immediate',
        detail: 'Remove 3 duplicate rows.',
      },
    ],
    methodologyDisclaimer: 'This advisory report is derived solely from computed dataset profile statistics. No machine learning models were trained, validated, or evaluated.',
  };

  assert.equal(advisorAnalysisSchema.safeParse({
    ...validPayload,
    rankedAlgorithms: validPayload.rankedAlgorithms.map((a) => ({ ...a, suitabilityScore: 85 })),
    bestAlgorithmByObjective: validPayload.bestAlgorithmByObjective.map((b) => ({ ...b, suitabilityScore: 89 })),
  }).success, true);

  // Markdown-fenced JSON + fractional scores + sorting
  const fencedResult = parseAndValidateAdvisorJson('```json\n' + JSON.stringify(validPayload) + '\n```');
  assert.equal(fencedResult.ok, true);
  if (fencedResult.ok) {
    assert.equal(fencedResult.data.rankedAlgorithms[0].algorithmName, 'Regularized Logistic Regression');
    assert.equal(fencedResult.data.rankedAlgorithms[0].rank, 1);
    assert.equal(fencedResult.data.rankedAlgorithms[1].suitabilityScore, 81);
    assert.equal(fencedResult.data.bestAlgorithmByObjective[0].suitabilityScore, 89);
  }

  // Malformed JSON
  const badJson = parseAndValidateAdvisorJson('{not valid json');
  assert.equal(badJson.ok, false);
  if (!badJson.ok) assert.equal(badJson.reason, 'invalid_json');

  // Valid JSON but missing required fields
  const badSchema = parseAndValidateAdvisorJson(JSON.stringify({ executiveSummary: 'too short' }));
  assert.equal(badSchema.ok, false);
  if (!badSchema.ok) assert.equal(badSchema.reason, 'schema_mismatch');
});
