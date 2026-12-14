'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { apiGet, apiPost } from '@/lib/api';

type Fit = 'EXCELLENT' | 'GOOD' | 'STRETCH' | 'LOW';
type TrackStatus = 'NEW' | 'SAVED' | 'APPLIED' | 'DISMISSED';

type Job = {
  id: string;
  firm: string;
  source: string;
  title: string;
  location: string;
  url: string;
  postedAt?: string | null;
  score: number;
  fit: Fit;
  matchedSkills: string[];
  gapSkills: string[];
  reasons: string[];
  hasDescription: boolean;
  status: TrackStatus;
};

type ListResponse = {
  items: Job[];
  total: number;
  page: number;
  pageCount: number;
  fitCounts: Record<Fit, number>;
  lastRefreshedAt: string | null;
};

type RefreshStatus = {
  running: boolean;
  message: string | null;
  error: string | null;
  sources: Array<{ source: string; found: number; errors: string[] }>;
};

type Profile = {
  name: string;
  headline: string;
  experienceYears: number;
  skills: Array<{ name: string; core: boolean }>;
};

const FIT_CLASS: Record<Fit, string> = {
  EXCELLENT: 'status-completed',
  GOOD: 'status-running',
  STRETCH: 'status-partial',
  LOW: 'status-default',
};

const FIT_CARDS: Array<{ fit: Fit; label: string }> = [
  { fit: 'EXCELLENT', label: 'Excellent fit (75+)' },
  { fit: 'GOOD', label: 'Good fit (60–74)' },
  { fit: 'STRETCH', label: 'Stretch (45–59)' },
  { fit: 'LOW', label: 'Low fit' },
];

const POLL_MS = 3000;

export default function Big4JobsPage() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [refresh, setRefresh] = useState<RefreshStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [firm, setFirm] = useState('');
  const [fit, setFit] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const wasRunning = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '25' });
      if (q) params.set('q', q);
      if (firm) params.set('firm', firm);
      if (fit) params.set('fit', fit);
      if (status) params.set('status', status);
      setData(await apiGet<ListResponse>(`/career-jobs?${params}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load jobs');
    } finally {
      setLoading(false);
    }
    // `q` is applied on Enter / Apply, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, firm, fit, status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    apiGet<Profile>('/career-jobs/profile').then(setProfile).catch(() => undefined);
    apiGet<RefreshStatus>('/career-jobs/status').then(setRefresh).catch(() => undefined);
  }, []);

  // While a refresh runs, poll its progress and reload the list when it finishes.
  useEffect(() => {
    if (!refresh?.running) {
      if (wasRunning.current) {
        wasRunning.current = false;
        void load();
      }
      return;
    }
    wasRunning.current = true;
    const timer = setTimeout(() => {
      apiGet<RefreshStatus>('/career-jobs/status').then(setRefresh).catch(() => undefined);
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [refresh, load]);

  async function startRefresh() {
    try {
      setRefresh(await apiPost<RefreshStatus>('/career-jobs/refresh'));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start refresh');
    }
  }

  async function track(job: Job, next: TrackStatus) {
    try {
      await apiPost(`/career-jobs/${job.id}/status`, { status: next });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update job');
    }
  }

  function applyFilters() {
    if (page === 1) void load();
    else setPage(1);
  }

  const running = Boolean(refresh?.running);
  const failedSources = refresh?.sources.filter((s) => s.errors.length) ?? [];

  return (
    <div className="page-stack">
      <PageHeader
        title="MNC Jobs"
        description="Open roles at India's top 500 companies, ranked against your resume. Job boards fill in where a career site cannot be read."
        actions={
          <button className="btn" type="button" onClick={() => void startRefresh()} disabled={running}>
            {running ? 'Searching…' : 'Find latest jobs'}
          </button>
        }
      />

      {error ? <p className="error">{error}</p> : null}
      {refresh?.error ? <p className="error">Refresh failed: {refresh.error}</p> : null}

      {profile ? (
        <div className="panel">
          <h2 className="panel__title">
            Matching for {profile.name} · {profile.experienceYears} yrs experience
          </h2>
          <p className="panel__subtitle">{profile.headline}</p>
          <div className="chips" style={{ marginTop: '0.75rem' }}>
            {profile.skills.map((s) => (
              <span key={s.name} className={`chip${s.core ? ' chip--core' : ''}`}>
                {s.name}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {running || refresh?.message ? (
        <p className="muted" role="status">
          {running ? 'Searching career sites (can take 5–10 minutes): ' : 'Last refresh: '}
          {refresh?.message}
          {failedSources.length
            ? ` — ${failedSources.map((s) => `${s.source}: ${s.errors[0]}`).join('; ')}`
            : ''}
        </p>
      ) : null}

      <div className="grid">
        {FIT_CARDS.map((card) => (
          <div className="card" key={card.fit}>
            <div className="label">{card.label}</div>
            <div className="value">{data?.fitCounts[card.fit] ?? '—'}</div>
          </div>
        ))}
      </div>

      <div className="panel">
        <div className="toolbar">
          <input
            placeholder="Search title, city or skill…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && applyFilters()}
          />
          <select
            aria-label="Firm"
            value={firm}
            onChange={(e) => {
              setFirm(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All firms</option>
            <option>Deloitte</option>
            <option>PwC</option>
            <option>EY</option>
            <option>KPMG</option>
          </select>
          <select
            aria-label="Fit"
            value={fit}
            onChange={(e) => {
              setFit(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Any fit</option>
            <option value="EXCELLENT">Excellent</option>
            <option value="GOOD">Good</option>
            <option value="STRETCH">Stretch</option>
            <option value="LOW">Low</option>
          </select>
          <select
            aria-label="Tracking status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All except dismissed</option>
            <option value="NEW">New</option>
            <option value="SAVED">Saved</option>
            <option value="APPLIED">Applied</option>
            <option value="DISMISSED">Dismissed</option>
          </select>
          <button className="btn ghost" type="button" onClick={applyFilters}>
            Apply
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Match</th>
                <th>Role</th>
                <th>Location</th>
                <th>Posted</th>
                <th>Skills</th>
                <th>Track</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr>
                  <td colSpan={6} className="empty-state">Loading jobs…</td>
                </tr>
              ) : data?.items.length ? (
                data.items.map((job) => (
                  <tr key={job.id}>
                    <td>
                      <div className="job-score">{job.score}</div>
                      <span className={`status-badge ${FIT_CLASS[job.fit]}`}>{job.fit}</span>
                    </td>
                    <td className="job-role">
                      <a href={job.url} target="_blank" rel="noreferrer" className="link-btn">
                        {job.title}
                      </a>
                      <div className="job-meta">{job.source}</div>
                      <div className="job-meta">
                        {job.reasons.join(' · ')}
                        {job.hasDescription ? '' : ' · scored on title only'}
                      </div>
                    </td>
                    <td>{job.location || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{job.postedAt ?? '—'}</td>
                    <td>
                      <div className="chips">
                        {job.matchedSkills.map((s) => (
                          <span key={s} className="chip chip--core">{s}</span>
                        ))}
                        {job.gapSkills.map((s) => (
                          <span key={s} className="chip chip--gap" title="Asked for, not on your resume">
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <select
                        aria-label={`Tracking status for ${job.title}`}
                        value={job.status}
                        onChange={(e) => void track(job, e.target.value as TrackStatus)}
                      >
                        <option value="NEW">New</option>
                        <option value="SAVED">Saved</option>
                        <option value="APPLIED">Applied</option>
                        <option value="DISMISSED">Dismissed</option>
                      </select>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty-state">
                    {data?.lastRefreshedAt
                      ? 'No jobs match these filters.'
                      : 'No jobs yet. Click “Find latest jobs” to search MNC career sites.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="row" style={{ marginTop: '1rem', justifyContent: 'space-between' }}>
          <span className="muted">
            {data ? `${data.total} jobs` : ''}
            {data?.lastRefreshedAt
              ? ` · refreshed ${new Date(data.lastRefreshedAt).toLocaleString()}`
              : ''}
          </span>
          {data && data.pageCount > 1 ? (
            <div className="row">
              <button
                className="btn ghost"
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <span className="muted">
                Page {data.page} of {data.pageCount}
              </span>
              <button
                className="btn ghost"
                type="button"
                disabled={page >= data.pageCount}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
