import React, { useRef, useState } from 'react';
import { FileText, Loader2, UploadCloud, X } from 'lucide-react';
import { apiGenerateNotes, apiParseFile } from '../lib/api.ts';
import { saveMaterial, saveNote } from '../lib/firestore.ts';
import { generateDocId, type StudyMaterial } from '../types/index.ts';

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onUploaded: (materialId: string) => void;
}

const MAX_BYTES = 12 * 1024 * 1024;

export function UploadModal({ open, onClose, onUploaded }: UploadModalProps) {
  const [tab, setTab] = useState<'file' | 'paste'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [autoNotes, setAutoNotes] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const resetForm = () => {
    setFile(null);
    setTitle('');
    setSubject('');
    setPastedText('');
    setAutoNotes(true);
    setSubmitting(false);
    setStatusLabel('');
    setError('');
  };

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

  const validateAndPickFile = (picked: File | null) => {
    setError('');
    if (!picked) return;
    const lower = picked.name.toLowerCase();
    if (
      !lower.endsWith('.pdf') &&
      !lower.endsWith('.docx') &&
      !lower.endsWith('.txt') &&
      !lower.endsWith('.md')
    ) {
      setError('Please select a PDF (.pdf), Word (.docx), or text (.txt/.md) file.');
      return;
    }
    if (picked.size > MAX_BYTES) {
      setError('File exceeds the 12 MB upload limit.');
      return;
    }
    setFile(picked);
    if (!title.trim()) {
      setTitle(picked.name.replace(/\.(pdf|docx|txt|md)$/i, '').replace(/[_-]+/g, ' ').trim());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const finalSubject = subject.trim() || 'General';
    let extractedText = '';
    let previewText = '';
    let wordCount = 0;
    let fileName = 'pasted-notes.txt';
    let fileType: StudyMaterial['fileType'] = 'paste';
    let fileSizeBytes = 0;
    let finalTitle = title.trim();

    if (tab === 'file') {
      if (!file) {
        setError('Please choose a PDF or DOCX file first.');
        return;
      }
      if (!finalTitle) {
        finalTitle = file.name.replace(/\.(pdf|docx|txt|md)$/i, '');
      }
    } else {
      const cleaned = pastedText.trim();
      if (cleaned.length < 30) {
        setError('Please paste at least 30 characters of study content.');
        return;
      }
      if (!finalTitle) {
        setError('Please enter a title for your study material.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (tab === 'file' && file) {
        setStatusLabel(
          file.name.toLowerCase().endsWith('.pdf')
            ? 'Extracting content from PDF with Gemini AI...'
            : 'Extracting text from DOCX document...',
        );
        const parsed = await apiParseFile(file);
        extractedText = parsed.extractedText;
        previewText = parsed.previewText;
        wordCount = parsed.wordCount;
        fileName = parsed.fileName;
        fileType = parsed.fileType;
        fileSizeBytes = parsed.fileSizeBytes;
      } else {
        const cleaned = pastedText.trim().slice(0, 75000);
        extractedText = cleaned;
        previewText = cleaned.slice(0, 320);
        wordCount = cleaned.split(/\s+/).filter(Boolean).length;
        fileName = `${finalTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.txt`;
        fileType = 'paste';
        fileSizeBytes = new Blob([cleaned]).size;
      }

      setStatusLabel('Saving material to your library...');
      const materialId = generateDocId('mat');
      await saveMaterial({
        id: materialId,
        title: finalTitle.slice(0, 200),
        subject: finalSubject.slice(0, 80),
        fileName,
        fileType,
        fileSizeBytes,
        wordCount,
        extractedText,
        previewText,
      });

      if (autoNotes) {
        setStatusLabel('Generating easy-to-understand notes & summary...');
        try {
          const generated = await apiGenerateNotes({
            title: finalTitle,
            subject: finalSubject,
            content: extractedText,
            depth: 'detailed',
          });
          await saveNote({
            id: generateDocId('note'),
            materialId,
            materialTitle: finalTitle,
            subject: finalSubject,
            depth: 'detailed',
            summary: generated.summary,
            sections: generated.sections,
            keyTerms: generated.keyTerms,
            examTips: generated.examTips,
          });
        } catch (noteErr) {
          console.warn('Auto notes generation skipped after upload:', noteErr);
        }
      }

      resetForm();
      onUploaded(materialId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed. Please try again.');
      setSubmitting(false);
      setStatusLabel('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-modal-title"
        className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 id="upload-modal-title" className="text-lg font-semibold text-slate-900">
            Add Study Material
          </h2>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Source Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('file')}
              disabled={submitting}
              className={`py-2 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                tab === 'file' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Upload PDF / DOCX
            </button>
            <button
              type="button"
              onClick={() => setTab('paste')}
              disabled={submitting}
              className={`py-2 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                tab === 'paste' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Paste Text Notes
            </button>
          </div>

          {tab === 'file' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                validateAndPickFile(e.dataTransfer.files?.[0] ?? null);
              }}
              onClick={() => !submitting && inputRef.current?.click()}
              className={`border border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer ${
                dragging
                  ? 'border-blue-500 bg-blue-50/60'
                  : 'border-slate-300 hover:border-indigo-400 bg-slate-50/60'
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md"
                className="hidden"
                onChange={(e) => validateAndPickFile(e.target.files?.[0] ?? null)}
              />
              {file ? (
                <div className="flex items-center justify-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="text-left min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{file.name}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {(file.size / 1024 / 1024).toFixed(2)} MB · Click to change
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-50 to-violet-50 text-indigo-600 flex items-center justify-center mx-auto mb-3">
                    <UploadCloud className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-medium text-slate-800">
                    Drop your PDF or DOCX here, or click to browse
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports .pdf, .docx, .txt, and .md up to 12 MB
                  </p>
                </>
              )}
            </div>
          ) : (
            <div>
              <label htmlFor="paste-content" className="block text-xs font-medium text-slate-700 mb-1.5">
                Lecture notes or textbook excerpt
              </label>
              <textarea
                id="paste-content"
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                rows={5}
                placeholder="Paste your chapter text, slides content, or lecture notes here..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600 resize-none"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mat-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                Title
              </label>
              <input
                id="mat-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Cell Respiration Lecture 4"
                maxLength={200}
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
            <div>
              <label htmlFor="mat-subject" className="block text-xs font-medium text-slate-700 mb-1.5">
                Subject
              </label>
              <input
                id="mat-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g., Biology, Calculus, History"
                maxLength={80}
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoNotes}
              onChange={(e) => setAutoNotes(e.target.checked)}
              disabled={submitting}
              className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-xs text-slate-600 leading-relaxed">
              Automatically generate easy-to-understand notes and summary right after upload
            </span>
          </label>

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {submitting && (
            <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center gap-2.5 text-xs text-indigo-800">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600 shrink-0" />
              <span>{statusLabel}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-violet-700 rounded-lg hover:from-blue-700 hover:to-violet-800 transition-all cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? 'Processing...' : 'Add to Study AI'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
