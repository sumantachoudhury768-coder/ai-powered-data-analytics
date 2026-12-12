import { jsPDF } from 'jspdf';
import type { AdvisorAnalysis, DatasetProfile } from '../types/analytics';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sanitizePdfText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, ' -- ')
    .replace(/\u2013/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2260/g, '!=')
    .replace(/\u00D7/g, 'x')
    .replace(/\u03C7\u00B2|\u03C72/gi, 'Chi-squared')
    .replace(/\u03B1/g, 'alpha')
    .replace(/\u03B2/g, 'beta')
    .replace(/\u03C3/g, 'sigma')
    .replace(/\u03BC/g, 'mu')
    .replace(/\u00B2/g, '^2')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

export function exportAnalyticsPdfReport(
  profile: DatasetProfile,
  analysis: AdvisorAnalysis | null
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 16) {
      doc.addPage();
      y = 18;
    }
  };

  const addSectionHeading = (title: string) => {
    ensureSpace(14);
    y += 4;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(sanitizePdfText(title), margin, y);
    y += 6;
  };

  const addBodyParagraph = (text: string, fontSize = 9.5, color: [number, number, number] = [51, 65, 85]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(sanitizePdfText(text), contentWidth);
    for (const line of lines) {
      ensureSpace(5);
      doc.text(line, margin, y);
      y += 4.6;
    }
    y += 1.5;
  };

  const addBulletList = (items: string[], indent = 3) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    for (const item of items) {
      const lines = doc.splitTextToSize(sanitizePdfText(`-  ${item}`), contentWidth - indent);
      for (const line of lines) {
        ensureSpace(5);
        doc.text(line, margin + indent, y);
        y += 4.3;
      }
    }
    y += 1.5;
  };

  // Report Title Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text('AI-Powered Data Analytics Advisor', margin, y);
  y += 6.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  const subtitle = sanitizePdfText(
    `Dataset Advisory Report  |  ${profile.fileName}${
      profile.sheetName ? ` (Sheet: ${profile.sheetName})` : ''
    }  |  Generated ${new Date().toLocaleDateString()}`
  );
  doc.text(doc.splitTextToSize(subtitle, contentWidth), margin, y);
  y += 8;

  // 1. Dataset Overview
  addSectionHeading('1. Dataset Overview');
  const overviewLines = [
    `File: ${profile.fileName} (${profile.fileFormat.toUpperCase()}, ${formatFileSize(profile.fileSizeBytes)})`,
    `Dimensions: ${profile.rowCount.toLocaleString()} rows × ${profile.columnCount} columns${
      profile.wasTruncated ? ` (first ${profile.profiledRowCount.toLocaleString()} rows profiled)` : ''
    }`,
    `Completeness: ${profile.quality.overallCompletenessPercent}%  |  Missing Cells: ${profile.quality.missingCells.toLocaleString()}  |  Duplicate Rows: ${profile.quality.duplicateRowCount.toLocaleString()} (${profile.quality.duplicateRowPercent}%)`,
    `Columns with Outliers: ${profile.quality.columnsWithOutliersCount}  |  Constant Columns: ${profile.quality.constantColumnCount}  |  PII-Redacted Columns: ${profile.quality.piiFlaggedColumns.length}`,
  ];
  addBulletList(overviewLines, 0);

  // 2. Data Quality Findings
  addSectionHeading('2. Data Quality Report');
  if (profile.quality.qualityIssues.length === 0) {
    addBodyParagraph('No critical data quality anomalies were flagged during automated profiling.');
  } else {
    for (const issue of profile.quality.qualityIssues) {
      ensureSpace(10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(sanitizePdfText(`[${issue.severity.toUpperCase()}] ${issue.title}`), margin, y);
      y += 4.5;
      addBodyParagraph(issue.detail, 9);
    }
  }

  // 3. Column Analysis Summary
  addSectionHeading('3. Column Analysis');
  for (const col of profile.columns) {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      sanitizePdfText(
        `${col.name} -- ${col.inferredType} (${col.missingPercent}% missing, ${col.uniqueCount.toLocaleString()} unique)`
      ),
      margin,
      y
    );
    y += 4.5;

    let summary = '';
    if (col.numericStats) {
      const s = col.numericStats;
      summary = `Min: ${s.min}, Median: ${s.median}, Mean: ${s.mean}, Max: ${s.max}, Std Dev: ${s.stdDev}, Outliers (IQR): ${s.outlierCount} (${s.outlierPercent}%)`;
    } else if (col.dateStats) {
      const d = col.dateStats;
      summary = `Date Range: ${d.minDate} to ${d.maxDate} (${d.spanDays} days), Estimated Cadence: ${d.estimatedCadence}`;
    } else if (col.topCategories && col.topCategories.length > 0) {
      summary = `Top Values: ${col.topCategories
        .slice(0, 4)
        .map((c) => `${c.value} (${c.percent}%)`)
        .join(', ')}`;
    } else {
      summary = `Sample: ${col.sampleValues.join(', ') || 'None'}`;
    }
    addBodyParagraph(summary, 8.8);
  }

  if (analysis) {
    // 4. Executive Summary & Target Assessment
    addSectionHeading('4. Analytical Suitability & Executive Summary');
    addBodyParagraph(analysis.executiveSummary);
    addBodyParagraph(analysis.datasetSuitabilityNote);
    if (!analysis.hasReliableTarget && analysis.targetAssessment.noTargetExplanation) {
      addBodyParagraph(`Target Assessment Note: ${analysis.targetAssessment.noTargetExplanation}`);
    } else if (analysis.targetAssessment.primaryTargetCandidates.length > 0) {
      addBulletList(
        analysis.targetAssessment.primaryTargetCandidates.map(
          (t) => `Target Candidate "${t.column}" (${t.taskType}): ${t.rationale}`
        )
      );
    }

    // 5. Business Objectives
    addSectionHeading('5. Business Objectives');
    for (const obj of analysis.businessObjectives) {
      ensureSpace(14);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(
        sanitizePdfText(`${obj.title} [${obj.category} | Feasibility: ${obj.feasibility}]`),
        margin,
        y
      );
      y += 4.5;
      addBodyParagraph(
        `${obj.description} Target: ${obj.targetVariable}. Key inputs: ${obj.keyInputFeatures.join(', ')}.`,
        9
      );
    }

    // 6. Ranked Algorithm Recommendations
    addSectionHeading('6. Ranked Algorithm Recommendations');
    for (const alg of analysis.rankedAlgorithms) {
      ensureSpace(26);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(29, 78, 216);
      const algHeaderLines = doc.splitTextToSize(
        sanitizePdfText(
          `#${alg.rank}  ${alg.algorithmName} (${alg.family}) -- Suitability Score: ${alg.suitabilityScore}/100`
        ),
        contentWidth
      );
      for (const line of algHeaderLines) {
        ensureSpace(5);
        doc.text(line, margin, y);
        y += 4.8;
      }
      y += 0.5;
      addBodyParagraph(`Objective: ${alg.alignedObjective}  |  Target: ${alg.targetVariable}`, 9, [15, 23, 42]);
      addBodyParagraph(`Why it fits: ${alg.whyItFits}`, 9);
      addBodyParagraph(`Preprocessing: ${alg.preprocessingRequirements.join('; ')}`, 8.8);
      addBodyParagraph(`Assumptions: ${alg.assumptions.join('; ')}`, 8.8);
      addBodyParagraph(`Strengths: ${alg.strengths.join('; ')}`, 8.8);
      addBodyParagraph(`Limitations: ${alg.limitations.join('; ')}`, 8.8);
      addBodyParagraph(`Expected Outputs: ${alg.expectedOutputs.join('; ')}`, 8.8);
    }

    // 7. Best Algorithm by Objective
    addSectionHeading('7. Best Algorithm by Objective');
    addBulletList(
      analysis.bestAlgorithmByObjective.map(
        (b) =>
          `${b.objectiveTitle}: ${b.bestAlgorithm} (Score ${b.suitabilityScore}/100; Runner-up: ${b.runnerUp}) — ${b.justification}`
      )
    );

    // 8. Statistical Techniques
    addSectionHeading('8. Statistical Techniques');
    addBulletList(
      analysis.statisticalTechniques.map(
        (s) =>
          `${s.technique} [${s.applicableColumns.join(', ')}]: ${s.purpose} Expected insight: ${s.expectedInsight}`
      )
    );

    // 9. Business Applications
    addSectionHeading('9. Practical Business Applications');
    addBulletList(
      analysis.businessApplications.map(
        (b) =>
          `${b.applicationTitle} (${b.stakeholder}): ${b.workflowIntegration} Impact: ${b.measurableImpact}`
      )
    );

    // 10. Expected Outcomes
    addSectionHeading('10. Expected Outcomes');
    addBulletList(
      analysis.expectedOutcomes.map(
        (o) => `${o.outcome} (${o.timeframe}) — Track: ${o.metricToTrack}. ${o.confidenceNote}`
      )
    );

    // 11. Limitations & Suggested Next Steps
    addSectionHeading('11. Limitations & Suggested Next Steps');
    addBulletList(
      analysis.limitations.map(
        (l) => `Limitation (${l.category}): ${l.description} Mitigation: ${l.mitigation}`
      )
    );
    addBulletList(
      analysis.suggestedNextSteps.map(
        (s) => `Step ${s.stepNumber} [${s.priority} | ${s.owner}]: ${s.action} — ${s.detail}`
      )
    );

    // Methodology Disclaimer
    addSectionHeading('Methodology Note');
    addBodyParagraph(analysis.methodologyDisclaimer, 8.8, [71, 85, 105]);
  }

  // Page footer numbering
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `AI-Powered Data Analytics Advisor  —  Page ${p} of ${pageCount}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  const safeBase = profile.fileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`${safeBase}_analytics_advisor_report.pdf`);
}
