import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  compactProfileRequestSchema,
  parseAndValidateAdvisorJson,
} from './src/utils/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_NAME = 'gemini-4-hydrogen';

const ADVISOR_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    executiveSummary: {
      type: Type.STRING,
      description: 'Concise 2-4 sentence executive summary of what analytical value this dataset supports.',
    },
    datasetSuitabilityNote: {
      type: Type.STRING,
      description: 'Direct assessment of sample size, data quality readiness, target availability, and explicit confirmation that no models were trained or evaluated.',
    },
    hasReliableTarget: {
      type: Type.BOOLEAN,
      description: 'True only if the dataset contains at least one plausible target variable and sufficient rows for supervised modeling.',
    },
    targetAssessment: {
      type: Type.OBJECT,
      properties: {
        primaryTargetCandidates: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              column: { type: Type.STRING },
              taskType: { type: Type.STRING },
              rationale: { type: Type.STRING },
            },
            required: ['column', 'taskType', 'rationale'],
          },
        },
        inputFeatureCandidates: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        noTargetExplanation: {
          type: Type.STRING,
          description: 'Populated clearly whenever no reliable supervised target variable or sufficient data exists.',
        },
      },
      required: ['primaryTargetCandidates', 'inputFeatureCandidates'],
    },
    businessObjectives: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          category: { type: Type.STRING },
          description: { type: Type.STRING },
          targetVariable: { type: Type.STRING },
          keyInputFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
          feasibility: { type: Type.STRING, enum: ['High', 'Moderate', 'Low'] },
        },
        required: [
          'id',
          'title',
          'category',
          'description',
          'targetVariable',
          'keyInputFeatures',
          'feasibility',
        ],
      },
    },
    rankedAlgorithms: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          rank: { type: Type.INTEGER },
          algorithmName: {
            type: Type.STRING,
            description: 'Concise algorithm name only (2-5 words, e.g. "Regularized Logistic Regression" or "Isolation Forest"). Do NOT append the objective or target variable.',
          },
          family: {
            type: Type.STRING,
            description: 'Short analytical paradigm only (1-3 words, e.g. "Classification", "Regression", "Clustering", "Anomaly Detection", "Time-Series").',
          },
          alignedObjective: {
            type: Type.STRING,
            description: 'Concise title of the matching business objective.',
          },
          suitabilityScore: { type: Type.NUMBER },
          targetVariable: { type: Type.STRING },
          inputFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
          whyItFits: { type: Type.STRING },
          assumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
          preprocessingRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          limitations: { type: Type.ARRAY, items: { type: Type.STRING } },
          expectedOutputs: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'rank',
          'algorithmName',
          'family',
          'alignedObjective',
          'suitabilityScore',
          'targetVariable',
          'inputFeatures',
          'whyItFits',
          'assumptions',
          'preprocessingRequirements',
          'strengths',
          'limitations',
          'expectedOutputs',
        ],
      },
    },
    bestAlgorithmByObjective: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          objectiveTitle: { type: Type.STRING },
          bestAlgorithm: { type: Type.STRING },
          suitabilityScore: { type: Type.NUMBER },
          justification: { type: Type.STRING },
          runnerUp: { type: Type.STRING },
        },
        required: [
          'objectiveTitle',
          'bestAlgorithm',
          'suitabilityScore',
          'justification',
          'runnerUp',
        ],
      },
    },
    statisticalTechniques: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          technique: { type: Type.STRING },
          purpose: { type: Type.STRING },
          applicableColumns: { type: Type.ARRAY, items: { type: Type.STRING } },
          expectedInsight: { type: Type.STRING },
        },
        required: ['technique', 'purpose', 'applicableColumns', 'expectedInsight'],
      },
    },
    businessApplications: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          applicationTitle: { type: Type.STRING },
          stakeholder: { type: Type.STRING },
          workflowIntegration: { type: Type.STRING },
          measurableImpact: { type: Type.STRING },
        },
        required: ['applicationTitle', 'stakeholder', 'workflowIntegration', 'measurableImpact'],
      },
    },
    expectedOutcomes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          outcome: { type: Type.STRING },
          timeframe: { type: Type.STRING },
          metricToTrack: { type: Type.STRING },
          confidenceNote: { type: Type.STRING },
        },
        required: ['outcome', 'timeframe', 'metricToTrack', 'confidenceNote'],
      },
    },
    limitations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          description: { type: Type.STRING },
          mitigation: { type: Type.STRING },
        },
        required: ['category', 'description', 'mitigation'],
      },
    },
    suggestedNextSteps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepNumber: { type: Type.INTEGER },
          action: { type: Type.STRING },
          owner: { type: Type.STRING },
          priority: { type: Type.STRING, enum: ['Immediate', 'Short-Term', 'Medium-Term'] },
          detail: { type: Type.STRING },
        },
        required: ['stepNumber', 'action', 'owner', 'priority', 'detail'],
      },
    },
    methodologyDisclaimer: {
      type: Type.STRING,
      description: 'Explicit statement that this report is an analytical recommendation based on profiled dataset metadata and that no machine learning models were trained or evaluated.',
    },
  },
  required: [
    'executiveSummary',
    'datasetSuitabilityNote',
    'hasReliableTarget',
    'targetAssessment',
    'businessObjectives',
    'rankedAlgorithms',
    'bestAlgorithmByObjective',
    'statisticalTechniques',
    'businessApplications',
    'expectedOutcomes',
    'limitations',
    'suggestedNextSteps',
    'methodologyDisclaimer',
  ],
};

const SYSTEM_INSTRUCTION = `You are a Principal Data Scientist and Business Analytics Advisor reviewing a computed statistical profile of a user-uploaded dataset for an Entrepreneurship and Innovation analytics project.

Rules you must follow strictly:
1. Ground every single observation, target candidate, feature name, preprocessing requirement, and statistical test in the ACTUAL column names, data types, row count, missingness percentages, duplicate counts, outlier counts, date ranges, and cardinality shown in the dataset profile. Never invent column names that are not present.
2. Do NOT restrict recommendations to a fixed canned list of algorithms. Evaluate the full breadth of analytical paradigms — regression, classification, clustering/segmentation, time-series forecasting, anomaly detection, association/basket analysis, dimensionality reduction, survival/cohort modeling, or non-parametric statistical analysis — and recommend ONLY the methods genuinely justified by this dataset's schema, data types, and sample size.
3. Rank recommended algorithms from highest to lowest suitabilityScore (0 to 100) with realistic differentiation. Select the single best method for each identified business objective in bestAlgorithmByObjective.
4. If the dataset has NO reliable supervised target variable, OR too few rows (e.g., <30 rows), OR severe missingness/constant columns that make supervised ML unreliable, set hasReliableTarget to false, explain why clearly in targetAssessment.noTargetExplanation and datasetSuitabilityNote, and focus recommendations on exploratory statistics, unsupervised discovery, anomaly detection, or data collection rather than forcing unwarranted supervised models.
5. NEVER claim, imply, or fabricate that any model was trained, fitted, cross-validated, or evaluated (never report fake accuracy, RMSE, AUC, R-squared, or p-values). Always include a clear methodologyDisclaimer confirming that recommendations are derived solely from dataset profiling and no ML models were trained or evaluated.
6. Keep prose crisp, actionable, executive-ready, and free of filler. Return strictly valid JSON conforming to the provided schema.`;

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function callGeminiWithRetry(
  ai: GoogleGenAI,
  profileJson: string,
  maxAttempts = 3
): Promise<string> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Analyze this computed, privacy-redacted dataset profile and produce a comprehensive, tailored Data Analytics Advisory JSON report.\n\nDataset Profile:\n${profileJson}`,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: ADVISOR_RESPONSE_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MEDIUM,
          },
        },
      });
      const text = response.text;
      if (!text || text.trim().length === 0) {
        throw new Error('EMPTY_GEMINI_RESPONSE');
      }
      return text.trim();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : undefined;
      const isTransient = status === 429 || status === 500 || status === 503 || status === 504;
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = 600 * 2 ** (attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function classifyGeminiError(err: unknown): { statusCode: number; message: string } {
  if (err instanceof Error && err.message === 'MISSING_GEMINI_API_KEY') {
    return {
      statusCode: 503,
      message:
        'The server-side GEMINI_API_KEY is not configured. Please verify your API key in Settings > Secrets and try again.',
    };
  }
  const errObj = err as { status?: number; message?: string };
  const status = errObj?.status;
  const msg = String(errObj?.message ?? '');

  if (status === 400 && /API_KEY_INVALID/i.test(msg)) {
    return {
      statusCode: 400,
      message: 'The configured Gemini API key appears invalid. Please check Settings > Secrets.',
    };
  }
  if (status === 403 || /PERMISSION_DENIED/i.test(msg)) {
    return {
      statusCode: 403,
      message: 'Access denied by Gemini API. Please check your API key permissions in Settings > Secrets.',
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
    return {
      statusCode: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and retry, or check your quota in Settings > Secrets.',
    };
  }
  return {
    statusCode: 502,
    message: 'Unable to complete AI analysis right now. Please try again in a few moments.',
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // Return structured JSON errors for malformed request JSON or oversized payloads
  app.use(
    (
      err: { type?: string; status?: number; message?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large') {
        res.status(413).json({
          error: 'Dataset profile payload exceeds the 512 KB limit. Only compact profiles should be transmitted.',
        });
        return;
      }
      if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
        res.status(400).json({
          error: 'Invalid JSON request body.',
        });
        return;
      }
      next(err);
    }
  );

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      model: MODEL_NAME,
      apiKeyConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  app.post('/api/analyze', async (req, res) => {
    const parsedRequest = compactProfileRequestSchema.safeParse(req.body);
    if (!parsedRequest.success) {
      res.status(400).json({
        error: 'Invalid dataset profile payload.',
        details: parsedRequest.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = createGeminiClient();
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.statusCode).json({ error: classified.message });
      return;
    }

    try {
      const compactProfileJson = JSON.stringify(parsedRequest.data);
      let validationResult: ReturnType<typeof parseAndValidateAdvisorJson> | null = null;

      // Attempt up to 2 generations if Gemini returns malformed or schema-invalid JSON
      for (let genAttempt = 1; genAttempt <= 2; genAttempt++) {
        const rawText = await callGeminiWithRetry(ai, compactProfileJson);
        validationResult = parseAndValidateAdvisorJson(rawText);
        if (validationResult.ok) {
          break;
        }
        console.warn(
          `Gemini output validation attempt ${genAttempt} failed (${validationResult.reason}):`,
          validationResult.details
        );
      }

      if (!validationResult || !validationResult.ok) {
        const msg =
          validationResult?.reason === 'invalid_json'
            ? 'The AI returned a malformed JSON response. Please retry the analysis.'
            : 'The AI response did not match the expected advisory structure. Please retry.';
        res.status(502).json({ error: msg });
        return;
      }

      res.json({
        analysis: validationResult.data,
        modelUsed: MODEL_NAME,
        generatedAtIso: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Gemini /api/analyze error:', err);
      const classified = classifyGeminiError(err);
      res.status(classified.statusCode).json({ error: classified.message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`AI-Powered Data Analytics Advisor listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
