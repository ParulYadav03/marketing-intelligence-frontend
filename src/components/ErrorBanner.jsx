import { AlertCircle } from 'lucide-react';

export default function ErrorBanner({ message = 'Something went wrong.' }) {
  return (
    <div
      className="flex items-start gap-3 rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error"
      role="alert"
    >
      <AlertCircle size={18} className="mt-0.5 shrink-0" />
      <p>{message}</p>
    </div>
  );
}
