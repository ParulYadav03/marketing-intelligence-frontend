import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import ErrorBanner from './ErrorBanner';
import { REQUIRED_MARKETING_COLUMNS } from '../utils/validation';

const MAX_FILE_SIZE = 5 * 1024 * 1024;

function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function UploadSection({
  selectedFile,
  error,
  fileInvalid = false,
  onFileSelect,
  onClear,
  onAnalyze,
  onError,
  loading = false,
  onUseSampleData,
}) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef(null);

  const validateAndSelect = (file) => {
    if (!file) return;

    const isCsv =
      file.name.toLowerCase().endsWith('.csv') ||
      file.type === 'text/csv' ||
      file.type === 'application/vnd.ms-excel';

    if (!isCsv) {
      onError?.('Please upload a CSV file only.');
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      onError?.('File is too large. Maximum allowed size is 5MB.');
      return;
    }

    onError?.('');
    onFileSelect?.(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    validateAndSelect(file);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsDragging(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[600px]">
      <div
        className={[
          'card p-6 sm:p-8 transition-all duration-200',
          isDragging
            ? 'scale-[1.02] border-primary bg-[#EEF6F2]'
            : 'bg-white',
        ].join(' ')}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragEnter={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <div className="flex flex-col items-center text-center">
          <div
            className={[
              'flex h-16 w-16 items-center justify-center rounded-full transition-colors duration-200',
              isDragging ? 'bg-primary text-white' : 'bg-primary/10 text-primary',
            ].join(' ')}
          >
            <Upload size={28} />
          </div>

          <h2 className="mt-5 text-2xl font-bold text-text">Upload your marketing data</h2>
          <p className="mt-2 max-w-md text-sm text-muted">
            We will analyze it and suggest what to do next
          </p>

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className={[
              'mt-6 flex w-full flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-8 text-center transition-all duration-200',
              isDragging
                ? 'border-primary bg-primary/5'
                : 'border-border bg-background/60 hover:border-primary/40 hover:bg-[#F3F5F2]',
            ].join(' ')}
            aria-label="Choose a CSV file to upload"
          >
            <p className="text-base font-semibold text-text">
              {isDragging ? 'Drop it here!' : 'Drag & drop your CSV file here'}
            </p>
            <p className="mt-2 text-sm text-muted">
              {isDragging ? 'Release to upload your file' : 'or click to browse from your computer'}
            </p>
          </button>

          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              validateAndSelect(file);
              event.target.value = '';
            }}
          />
        </div>

        <p className="mt-4 text-center text-xs text-muted">
          Required columns:{' '}
          {REQUIRED_MARKETING_COLUMNS.map(
            (column) => column.charAt(0).toUpperCase() + column.slice(1),
          ).join(', ')}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-sm text-muted">
          <span className="inline-flex items-center gap-2">
            <FileSpreadsheet size={15} className="text-primary" />
            CSV only
          </span>
          <span className="inline-flex items-center gap-2">
            <AlertCircle size={15} className="text-primary" />
            Max 5MB
          </span>
        </div>

        {selectedFile && (
          <div className={`mt-6 rounded-2xl border p-4 ${fileInvalid ? 'border-error/20 bg-error/5' : 'border-success/20 bg-success/5'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary border border-border">
                  <FileText size={20} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-text">{selectedFile.name}</p>
                  <p className="mt-1 text-xs text-muted">{formatFileSize(selectedFile.size)}</p>
                  {fileInvalid ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-error">
                      <AlertCircle size={14} />
                      Cannot analyze - Invalid marketing file
                    </p>
                  ) : (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-success">
                      <CheckCircle2 size={14} />
                      Ready to analyze
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClear}
                className="text-xs font-medium text-muted underline-offset-2 hover:text-text hover:underline"
              >
                Remove / Clear file
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-5 space-y-3">
            <ErrorBanner message={error} />
            {onUseSampleData && (
              <button
                type="button"
                className="btn-secondary w-full"
                onClick={onUseSampleData}
                disabled={loading}
              >
                Use Sample Data
              </button>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            className="btn-primary w-full sm:flex-1"
            onClick={onAnalyze}
            disabled={loading || !selectedFile || fileInvalid}
          >
            {loading ? 'Analyzing...' : 'Analyze Campaign Data'}
            {!loading && <ArrowRight size={18} />}
          </button>
        </div>
      </div>
    </div>
  );
}
