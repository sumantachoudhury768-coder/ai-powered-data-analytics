import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { DatasetProfile } from '../types/analytics';
import { profileDataset } from './profiler';

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface ParsedWorkbookSession {
  fileName: string;
  fileSizeBytes: number;
  fileFormat: 'csv' | 'xlsx' | 'xls';
  availableSheets: string[];
  activeSheet: string;
  workbook?: XLSX.WorkBook;
  profile: DatasetProfile;
}

export class FileParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FileParseError';
  }
}

function getFileFormat(fileName: string): 'csv' | 'xlsx' | 'xls' | null {
  const lower = fileName.toLowerCase().trim();
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.xlsx')) return 'xlsx';
  if (lower.endsWith('.xls')) return 'xls';
  return null;
}

function extractSheetProfile(
  workbook: XLSX.WorkBook,
  sheetName: string,
  fileName: string,
  fileSizeBytes: number,
  fileFormat: 'xlsx' | 'xls'
): DatasetProfile {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new FileParseError(`Worksheet "${sheetName}" could not be found in this workbook.`);
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    blankrows: false,
    raw: true,
  });

  if (!matrix || matrix.length === 0) {
    throw new FileParseError(`Worksheet "${sheetName}" is empty. Select another sheet or upload a file with tabular data.`);
  }

  // Find the first non-empty header row
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 10); i++) {
    const row = matrix[i];
    if (Array.isArray(row) && row.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '')) {
      headerRowIdx = i;
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new FileParseError(`Worksheet "${sheetName}" does not contain a readable header row.`);
  }

  const rawHeaders = matrix[headerRowIdx] as unknown[];
  const maxCols = Math.max(
    rawHeaders.length,
    ...matrix.slice(headerRowIdx + 1, headerRowIdx + 100).map((r) => (Array.isArray(r) ? r.length : 0))
  );

  if (maxCols === 0) {
    throw new FileParseError(`Worksheet "${sheetName}" has no columns.`);
  }

  const seenHeaders = new Map<string, number>();
  const headers: string[] = [];
  for (let c = 0; c < maxCols; c++) {
    const val = rawHeaders[c];
    const baseLabel = val !== null && val !== undefined && String(val).trim() !== ''
      ? String(val).trim()
      : `Column_${c + 1}`;
    const count = seenHeaders.get(baseLabel) ?? 0;
    seenHeaders.set(baseLabel, count + 1);
    headers.push(count === 0 ? baseLabel : `${baseLabel}_${count + 1}`);
  }

  const dataRows: Record<string, unknown>[] = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const rowArr = matrix[r];
    if (!Array.isArray(rowArr)) continue;
    const hasAnyValue = rowArr.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '');
    if (!hasAnyValue) continue;
    const obj: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = c < rowArr.length ? rowArr[c] : null;
    }
    dataRows.push(obj);
  }

  if (dataRows.length === 0) {
    throw new FileParseError(`Worksheet "${sheetName}" has column headers but zero data rows.`);
  }

  return profileDataset({
    fileName,
    fileSizeBytes,
    fileFormat,
    sheetName,
    availableSheets: workbook.SheetNames,
    headers,
    rows: dataRows,
  });
}

export async function parseUploadedFile(file: File): Promise<ParsedWorkbookSession> {
  if (!file) {
    throw new FileParseError('No file selected.');
  }

  const format = getFileFormat(file.name);
  if (!format) {
    throw new FileParseError(
      `Unsupported file type for "${file.name}". Please upload a .csv, .xlsx, or .xls file.`
    );
  }

  if (file.size === 0) {
    throw new FileParseError(`"${file.name}" is empty (0 bytes). Please upload a file containing tabular data.`);
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new FileParseError(
      `"${file.name}" is ${mb} MB, which exceeds the 25 MB browser processing limit. Please trim or sample the file first.`
    );
  }

  if (format === 'csv') {
    const text = await file.text();
    return parseCsvText(text, file.name, file.size);
  }

  // Excel (.xlsx or .xls)
  const buffer = await file.arrayBuffer();
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch {
    throw new FileParseError(
      `Unable to read Excel file "${file.name}". The workbook may be corrupted, password-protected, or not a valid spreadsheet.`
    );
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new FileParseError(`Excel file "${file.name}" contains no worksheets.`);
  }

  // Find the first worksheet that contains valid tabular data
  let activeSheet = workbook.SheetNames[0];
  let profile: DatasetProfile | null = null;
  let firstError: Error | null = null;

  for (const sheetName of workbook.SheetNames) {
    try {
      profile = extractSheetProfile(workbook, sheetName, file.name, file.size, format);
      activeSheet = sheetName;
      break;
    } catch (err) {
      if (!firstError && err instanceof Error) {
        firstError = err;
      }
    }
  }

  if (!profile) {
    throw firstError ?? new FileParseError(`None of the worksheets in "${file.name}" contain readable tabular data.`);
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    fileFormat: format,
    availableSheets: workbook.SheetNames,
    activeSheet,
    workbook,
    profile,
  };
}

export function switchExcelWorksheet(
  session: ParsedWorkbookSession,
  sheetName: string
): ParsedWorkbookSession {
  if (!session.workbook || (session.fileFormat !== 'xlsx' && session.fileFormat !== 'xls')) {
    throw new FileParseError('Worksheet switching is only supported for Excel workbooks.');
  }
  const profile = extractSheetProfile(
    session.workbook,
    sheetName,
    session.fileName,
    session.fileSizeBytes,
    session.fileFormat
  );
  return {
    ...session,
    activeSheet: sheetName,
    profile,
  };
}

export function parseCsvText(
  text: string,
  fileName: string,
  fileSizeBytes: number
): ParsedWorkbookSession {
  if (!text || text.trim().length === 0) {
    throw new FileParseError(`"${fileName}" contains no text data.`);
  }

  if (text.includes('\u0000')) {
    throw new FileParseError(
      `"${fileName}" appears to contain binary data rather than plain-text CSV. Please upload a valid UTF-8 CSV or Excel workbook.`
    );
  }

  const result = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
  });

  const quoteErrors = result.errors.filter((err) => err.type === 'Quotes');
  const fatalErrors = result.errors.filter(
    (err) => err.type === 'Quotes' || err.type === 'Delimiter'
  );
  const headers = result.meta.fields?.filter((f) => f !== undefined) ?? [];

  if (headers.length === 0) {
    throw new FileParseError(
      `Could not detect column headers in "${fileName}". Ensure the first row contains comma-separated column names.`
    );
  }

  if (fatalErrors.length > 0 && result.data.length === 0) {
    throw new FileParseError(
      `Malformed CSV structure in "${fileName}": ${fatalErrors[0].message}`
    );
  }

  if (result.data.length === 0) {
    throw new FileParseError(`"${fileName}" contains column headers but no data rows.`);
  }

  if (quoteErrors.length > 0 && quoteErrors.length / result.data.length > 0.25) {
    throw new FileParseError(
      `Malformed CSV quoting detected across ${quoteErrors.length} row(s) in "${fileName}": ${quoteErrors[0].message}`
    );
  }

  const profile = profileDataset({
    fileName,
    fileSizeBytes,
    fileFormat: 'csv',
    availableSheets: [],
    headers,
    rows: result.data,
  });

  return {
    fileName,
    fileSizeBytes,
    fileFormat: 'csv',
    availableSheets: [],
    activeSheet: 'CSV',
    profile,
  };
}
