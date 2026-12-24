import mammoth from 'mammoth';
import { extractTextFromPdf } from './gemini.ts';

export const MAX_EXTRACTED_CHARS = 75000;

export interface ParsedMaterialResult {
  fileType: 'pdf' | 'docx' | 'txt';
  extractedText: string;
  previewText: string;
  wordCount: number;
  truncated: boolean;
}

function normalizeText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function countWords(text: string): number {
  if (!text) return 0;
  return text.split(/\s+/).filter(Boolean).length;
}

export async function parseStudyFile(
  buffer: Buffer,
  originalName: string,
): Promise<ParsedMaterialResult> {
  const lower = originalName.toLowerCase();

  if (lower.endsWith('.pdf')) {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new Error('The uploaded file does not appear to be a valid PDF document.');
    }
    const rawText = await extractTextFromPdf(buffer, originalName);
    const cleaned = normalizeText(rawText);
    if (!cleaned || cleaned.length < 15) {
      throw new Error('No readable text could be extracted from this PDF.');
    }
    const truncated = cleaned.length > MAX_EXTRACTED_CHARS;
    const extractedText = truncated ? cleaned.slice(0, MAX_EXTRACTED_CHARS) : cleaned;
    return {
      fileType: 'pdf',
      extractedText,
      previewText: extractedText.slice(0, 320),
      wordCount: countWords(extractedText),
      truncated,
    };
  }

  if (lower.endsWith('.docx')) {
    const sig = buffer.subarray(0, 4);
    const isZip =
      sig.length >= 4 &&
      sig[0] === 0x50 &&
      sig[1] === 0x4b &&
      (sig[2] === 0x03 || sig[2] === 0x05) &&
      (sig[3] === 0x04 || sig[3] === 0x06);
    if (!isZip) {
      throw new Error('The uploaded file does not appear to be a valid DOCX document.');
    }
    const result = await mammoth.extractRawText({ buffer });
    const cleaned = normalizeText(result.value ?? '');
    if (!cleaned || cleaned.length < 15) {
      throw new Error('No readable text could be extracted from this DOCX file.');
    }
    const truncated = cleaned.length > MAX_EXTRACTED_CHARS;
    const extractedText = truncated ? cleaned.slice(0, MAX_EXTRACTED_CHARS) : cleaned;
    return {
      fileType: 'docx',
      extractedText,
      previewText: extractedText.slice(0, 320),
      wordCount: countWords(extractedText),
      truncated,
    };
  }

  if (lower.endsWith('.txt') || lower.endsWith('.md')) {
    const cleaned = normalizeText(buffer.toString('utf-8'));
    if (!cleaned || cleaned.length < 15) {
      throw new Error('The uploaded text file is empty or too short.');
    }
    const truncated = cleaned.length > MAX_EXTRACTED_CHARS;
    const extractedText = truncated ? cleaned.slice(0, MAX_EXTRACTED_CHARS) : cleaned;
    return {
      fileType: 'txt',
      extractedText,
      previewText: extractedText.slice(0, 320),
      wordCount: countWords(extractedText),
      truncated,
    };
  }

  throw new Error('Please upload a PDF (.pdf), Word (.docx), or text (.txt/.md) file.');
}
