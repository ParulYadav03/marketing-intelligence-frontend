import { AlertCircle, ArrowRight, CheckCircle2, FileText, LoaderCircle, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import ErrorBanner from './ErrorBanner';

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
  fileParsing = false,
  marketSelected = false,
  onUseSampleData,
}) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef(null);

  const validateAndSelect = (file) => {
    if (!file) return;
    const isCsv = file.name.toLowerCase().endsWith('.csv') || file.type === 'text/csv' || file.type === 'application/vnd.ms-excel';
    if (!isCsv) { onError?.('Please upload a CSV file only.'); return; }
    if (file.size > MAX_FILE_SIZE) { onError?.('File is too large. Maximum allowed size is 5MB.'); return; }
    onError?.('');
    onFileSelect?.(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    validateAndSelect(event.dataTransfer.files?.[0]);
  };
  const handleDragOver = (event) => { event.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (event) => {
    event.preventDefault();
    if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#E8E5DF] bg-white p-5 pb-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[#B9975B]">02 • UPLOAD OR SELECT SYNTHETIC DATASET</p>
          </div>
          {onUseSampleData && (
            <button
              type="button"
              onClick={onUseSampleData}
              disabled={loading || fileParsing || !marketSelected}
              title={!marketSelected ? 'Select a target market first' : undefined}
              className="inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white px-3 text-xs font-medium text-[#3A3A3A] hover:bg-[#FAF9F6] disabled:opacity-60"
            >
              <FileText size={16} className="text-[#6B7280]" />
              Use Sample Synthetic Dataset
            </button>
          )}
        </div>

        <div
          className={`mt-3.5 flex min-h-[137px] items-center justify-center rounded-xl border border-dashed px-6 text-center transition-colors ${isDragging ? 'border-[#1E3A2F] bg-[#F3F7F5]' : 'border-[#D9D7D2] bg-[#FCFCFA]'}`}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragEnter={handleDragOver}
          onDragLeave={handleDragLeave}
        >
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mx-auto flex w-full max-w-2xl flex-col items-center"
            aria-label="Choose a CSV file to upload"
          >
            <div className={`flex h-12 w-12 items-center justify-center rounded-full border border-[#1E3A2F]/25 ${isDragging ? 'bg-[#1E3A2F] text-white' : 'bg-[#F2F1ED] text-[#1E3A2F]'}`}>
              <Upload size={21} />
            </div>
            <p className="mt-2.5 text-[14px] font-medium text-[#303431]">
              {isDragging ? 'Drop it here!' : 'Drag & drop your synthetic campaign CSV here,'}
              {!isDragging && <span className="text-[#2F5E4D]"> or browse files</span>}
            </p>
            <p className="mt-1 text-[10px] leading-4 text-[#666862]">
              Required columns: Date, Campaign, Channel, Spend, Revenue, Clicks, Conversions, Impressions • CSV only (Max 5MB)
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

        {selectedFile && (
          <div className="mt-4 rounded-lg border border-[#DCE8DF] bg-[#F7FAF8] px-3.5 pt-2 pb-2.5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white border border-[#E6E4DF] text-[#6B7280]">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-medium text-[#2B2B2B]">
                    {selectedFile.name} <span className="text-[11px] text-[#8A8F96] font-normal">({formatFileSize(selectedFile.size)})</span>
                  </p>
                  {fileParsing ? (
                    <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#777B75]">
                      <LoaderCircle size={15} className="animate-spin" />
                      Validating CSV...
                    </p>
                  ) : fileInvalid ? (
                    <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C2413A]">
                      <AlertCircle size={15} />
                      Invalid file, missing required marketing columns
                    </p>
                  ) : (
                    <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#3E8B63]">
                      <CheckCircle2 size={15} />
                      Validated &amp; Ready to Analyze
                    </p>
                  )}
                </div>
              </div>
              <button type="button" onClick={onClear} className="text-xs font-medium text-[#8A8F96] hover:text-[#1C1C1C]">
                Remove
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 space-y-3">
            <ErrorBanner message={error} />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {!marketSelected && (
          <p className="text-[11px] text-[#777B75]">Select a target market before continuing.</p>
        )}
        <button
          type="button"
          className="ml-auto inline-flex h-9 items-center gap-2 rounded-lg bg-[#1E3A2F] px-3 text-[11.5px] font-semibold text-white shadow-[0_2px_8px_rgba(30,58,47,0.18)] hover:bg-[#25483A] disabled:opacity-60 disabled:cursor-not-allowed"
          onClick={onAnalyze}
          disabled={loading || fileParsing || !marketSelected || !selectedFile || fileInvalid}
        >
          {loading ? (
            <>
              <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
              Analyzing...
            </>
          ) : fileParsing ? (
            <>
              <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
              Validating CSV...
            </>
          ) : (
            'Analyze Campaign Performance'
          )}
          {!loading && !fileParsing && <ArrowRight size={18} />}
        </button>
      </div>
    </div>
  );
}
