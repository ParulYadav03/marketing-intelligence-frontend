import {
  Briefcase,
  Check,
  Download,
  Lightbulb,
  Mail,
  Megaphone,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { exportRecommendations } from '../services/api';
import {
  getAppliedRecommendationIdsFromDb,
  saveRecommendationStateToDb,
} from '../services/supabaseDb';
import { isSupabaseConfigured } from '../services/supabase';

const filters = ['All', 'High', 'Medium', 'Low'];

const channelIcons = {
  Meta: Megaphone,
  Google: Search,
  Email: Mail,
  LinkedIn: Briefcase,
};

function priorityStyles(priority) {
  if (priority === 'High') return 'bg-red-100 text-red-700 border-red-200';
  if (priority === 'Medium') return 'bg-amber-100 text-amber-700 border-amber-200';
  return 'bg-gray-100 text-gray-600 border-gray-200';
}

const USER_ID = 'demo-user';
const APPLIED_CACHE_KEY = 'appliedRecommendations:demo-user';

function normalizeAppliedIds(payload) {
  const raw =
    payload?.applied_ids ??
    payload?.appliedIds ??
    payload?.ids ??
    payload?.data ??
    payload?.items ??
    payload;

  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === 'string' || typeof item === 'number') return String(item);
        return String(item?.recommendation_id ?? item?.id ?? item?.rec_id ?? '');
      })
      .filter(Boolean);
  }

  return [];
}

export default function RecommendationsSection({
  recommendations,
  summary,
  onStartOver,
  onBack,
}) {
  const [activeFilter, setActiveFilter] = useState('All');
  const [appliedIds, setAppliedIds] = useState(() => {
    try {
      const cached = localStorage.getItem(APPLIED_CACHE_KEY);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [applyError, setApplyError] = useState('');
  const [applyingIds, setApplyingIds] = useState([]);
  const [exporting, setExporting] = useState('');
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const loadApplied = async () => {
      if (!isSupabaseConfigured) {
        console.error(
          'Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars',
        );
        return;
      }

      try {
        const ids = await getAppliedRecommendationIdsFromDb(USER_ID);
        if (!cancelled) {
          const normalized = normalizeAppliedIds(ids);
          setAppliedIds(normalized);
          localStorage.setItem(APPLIED_CACHE_KEY, JSON.stringify(normalized));
        }
      } catch (error) {
        console.warn('Could not load applied recommendations from Supabase, using cache:', error);
        // Keep localStorage cache as backup.
      }
    };

    loadApplied();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    if (activeFilter === 'All') return recommendations;
    return recommendations.filter((item) => item.priority === activeFilter);
  }, [activeFilter, recommendations]);

  const highCount = summary?.high_count ?? 0;
  const estimatedImpact = summary?.estimated_impact ?? 'Not available';

  const cacheApplied = (recId) => {
    setAppliedIds((prev) => {
      const nextIds = [...new Set([...prev, recId])];
      localStorage.setItem(APPLIED_CACHE_KEY, JSON.stringify(nextIds));
      return nextIds;
    });
  };

  const handleApply = async (rec) => {
    const recId = String(rec.id ?? rec.recommendation_id ?? rec.title);
    if (appliedIds.includes(recId) || applyingIds.includes(recId)) return;

    setApplyError('');
    setApplyingIds((ids) => [...ids, recId]);

    try {
      if (!isSupabaseConfigured) {
        throw new Error(
          'Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars',
        );
      }

      await saveRecommendationStateToDb({
        userId: USER_ID,
        recommendationId: recId,
        status: 'applied',
        recommendation: rec,
      });

      cacheApplied(recId);
    } catch (error) {
      console.error('Apply failed:', error);
      // Show real error only when Supabase actually fails.
      setApplyError(error.message || 'Could not save recommendation to Supabase.');
    } finally {
      setApplyingIds((ids) => ids.filter((id) => id !== recId));
    }
  };

  const toFriendlyExportError = (error) => {
    const status = error?.response?.status;
    const message = String(error?.message || '').toLowerCase();

    if (!navigator.onLine || message.includes('network error') || message.includes('failed to fetch')) {
      return 'No internet connection. Please check your connection and try again.';
    }
    if (status === 404) {
      return 'Export service is not available right now. Please refresh and try again.';
    }
    if (status === 500) {
      return 'Something went wrong while exporting. Please try again in a moment.';
    }
    if (message.includes('no recommendations')) {
      return 'No recommendations to export yet. Please upload a file and run Analyze first.';
    }
    return 'Export failed, try again.';
  };

  const downloadCsv = (rows, filename) => {
    const headers = ['Title', 'Channel', 'Priority', 'Impact', 'Effort', 'Why (evidence from data)', 'Status', 'Applied_Date'];
    const escape = (value) => {
      const str = String(value ?? '');
      if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
      return str;
    };
    const csv = [headers.join(','), ...rows.map((row) => headers.map((h) => escape(row[h])).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleExport = async (status = 'all') => {
    setExportError('');
    setExporting(status);
    const date = new Date().toISOString().slice(0, 10);
    const filename = `marketing-recommendations-${date}.csv`;

    const buildLocalRows = () => {
      const rows = (recommendations || []).map((rec) => {
        const recId = String(rec.id ?? rec.recommendation_id ?? rec.title ?? '');
        const isApplied = appliedIds.includes(recId);
        return {
          Title: rec.title || '',
          Channel: rec.channel || '',
          Priority: rec.priority || '',
          Impact: rec.impact || '',
          Effort: rec.effort || '',
          'Why (evidence from data)': rec.reason || rec.why || '',
          Status: isApplied ? 'Applied' : 'Pending',
          Applied_Date: isApplied ? new Date().toISOString() : '',
        };
      });
      return status === 'applied' ? rows.filter((r) => r.Status === 'Applied') : rows;
    };

    try {
      // Prefer backend export, but fall back to local CSV from displayed recommendations.
      const response = await exportRecommendations({
        format: 'csv',
        status,
        userId: USER_ID,
      });

      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export backend failed, falling back to local CSV:', error);

      const localRows = buildLocalRows();
      if (localRows.length === 0) {
        // No local rows either: show friendly message (no raw technical error)
        if (status === 'applied') {
          setExportError('No applied recommendations to export yet. Apply a recommendation first.');
        } else {
          setExportError('No recommendations to export yet. Please upload a file and run Analyze first.');
        }
        return;
      }

      // Fallback succeeds: download locally, no scary error.
      downloadCsv(localRows, filename);
    } finally {
      setExporting('');
    }
  };

  return (
    <div className="fade-in space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-muted">Export</p>
          <p className="text-xs text-muted">Download recommendations as CSV for reporting.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => handleExport('all')}
            disabled={Boolean(exporting)}
          >
            <Download size={16} />
            {exporting === 'all' ? 'Exporting...' : 'Export CSV'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => handleExport('applied')}
            disabled={Boolean(exporting)}
          >
            <Download size={16} />
            {exporting === 'applied' ? 'Exporting...' : 'Export Applied Only'}
          </button>
        </div>
      </div>

      {exportError && (
        <div className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{exportError}</span>
            {exportError.toLowerCase().includes('upload a file') && (
              <button type="button" className="btn-secondary w-full sm:w-auto" onClick={onStartOver}>
                Upload File
              </button>
            )}
          </div>
        </div>
      )}

      <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Sparkles size={24} />
          </div>
          <div>
            <p className="text-sm font-medium text-muted">AI Action Plan</p>
            <h2 className="mt-1 text-xl font-bold text-text">
              {highCount} High Priority Action{highCount === 1 ? '' : 's'}
            </h2>
            <p className="mt-1 text-sm text-muted">
              Focus on these first for the biggest improvement.
            </p>
          </div>
        </div>
        <div className="rounded-2xl border border-success/20 bg-success/5 px-4 py-3">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted">Estimated Impact</p>
          <p className="mt-1 text-lg font-bold text-success">{estimatedImpact}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {filters.map((filter) => {
          const isActive = activeFilter === filter;
          return (
            <button
              key={filter}
              type="button"
              onClick={() => setActiveFilter(filter)}
              className={[
                'rounded-full border px-4 py-2 text-sm font-semibold transition-all duration-150',
                isActive
                  ? 'border-primary bg-primary text-white'
                  : 'border-border bg-white text-muted hover:border-primary/30 hover:text-text',
              ].join(' ')}
            >
              {filter}
            </button>
          );
        })}
      </div>

      {applyError && (
        <div className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">
          {applyError}
        </div>
      )}

      <div className="space-y-4">
        {filtered.map((item, index) => {
          const ChannelIcon = channelIcons[item.channel] || Megaphone;
          const recId = String(item.id ?? item.recommendation_id ?? item.title);
          const isApplied = appliedIds.includes(recId);

          return (
            <article
              key={item.id}
              className={[
                'card fade-in p-5 transition-all duration-200 hover:-translate-y-0.5',
                isApplied ? 'border-success/30 bg-success/5' : 'bg-white',
              ].join(' ')}
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex min-w-0 flex-1 gap-4">
                  <div className="flex flex-col items-center gap-3">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${priorityStyles(
                        item.priority,
                      )}`}
                    >
                      {item.priority}
                    </span>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-background text-primary border border-border">
                      <ChannelIcon size={18} />
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-text">{item.title}</h3>
                      <span className="rounded-md bg-background px-2 py-1 text-xs font-medium text-muted border border-border">
                        {item.channel}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-muted">{item.description}</p>
                    <p className="mt-3 flex items-start gap-2 text-sm text-text">
                      <Lightbulb size={16} className="mt-0.5 shrink-0 text-accent" />
                      <span>
                        <span className="font-semibold">Why? </span>
                        {item.reason}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-start gap-3 border-t border-border pt-4 lg:min-w-[180px] lg:items-end lg:border-t-0 lg:pt-0">
                  <div className="text-left lg:text-right">
                    <p className="inline-flex rounded-full bg-primary/8 px-3 py-1 text-sm font-semibold text-primary">
                      {item.impact}
                    </p>
                    <p className="mt-2 text-xs text-muted">
                      Effort: <span className="font-medium text-text">{item.effort}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleApply(item)}
                    disabled={isApplied || applyingIds.includes(recId)}
                    className={[
                      'inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all duration-150',
                      isApplied
                        ? 'border-success/30 bg-success/10 text-success'
                        : 'border-primary text-primary bg-white hover:bg-primary/5 hover:-translate-y-px hover:shadow-sm',
                    ].join(' ')}
                  >
                    {isApplied ? <Check size={16} /> : null}
                    {isApplied ? 'Applied ✓' : applyingIds.includes(recId) ? 'Applying...' : 'Apply'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
        <button type="button" className="btn-secondary w-full sm:w-auto" onClick={onBack}>
          Back to Insights
        </button>
        <button type="button" className="btn-primary w-full sm:w-auto" onClick={onStartOver}>
          <RotateCcw size={18} />
          New Upload / Clear
        </button>
      </div>
    </div>
  );
}
