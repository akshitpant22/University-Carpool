import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

function formatDateTime(iso) {
  if (!iso) return '---';
  return new Date(iso).toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

const VERIF_BADGE = {
  pending:  { label: 'Pending Review', cls: 'bg-warning-container text-on-warning-container' },
  verified: { label: 'Verified',       cls: 'bg-success-container text-on-success-container' },
  rejected: { label: 'Rejected',       cls: 'bg-error-container text-on-error-container' }
};

export default function AdminPage({ onToast, onProfileRefresh }) {
  const [adminTab, setAdminTab] = useState('queue');
  const [statusFilter, setStatusFilter] = useState('pending');

  const [queueUsers, setQueueUsers] = useState([]);
  const [summary, setSummary] = useState({
    pending_count: 0,
    verified_count: 0,
    rejected_count: 0,
    incidents_count: 0
  });
  const [loadingQueue, setLoadingQueue] = useState(true);

  const [selectedDetail, setSelectedDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [acting, setActing] = useState(false);

  const [incidents, setIncidents] = useState([]);
  const [loadingIncidents, setLoadingIncidents] = useState(false);
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [loadingDirectory, setLoadingDirectory] = useState(false);

  const loadQueue = useCallback(async (filter = statusFilter) => {
    setLoadingQueue(true);
    try {
      const res = await api.get(`/admin/verifications/pending?status=${encodeURIComponent(filter)}`);
      if (res.success && res.data) {
        setQueueUsers(res.data.users || []);
        if (res.data.summary) setSummary(res.data.summary);
      }
    } catch (err) {
      onToast && onToast('Admin Queue Error', err.message || 'Failed to load verification queue.', 'error');
    } finally {
      setLoadingQueue(false);
    }
  }, [statusFilter, onToast]);

  const loadIncidents = useCallback(async () => {
    setLoadingIncidents(true);
    try {
      const res = await api.get('/admin/incidents');
      if (res.success) setIncidents(res.data?.incidents || []);
    } catch (err) {
      onToast && onToast('Incidents Load Failed', err.message || 'Failed to load incidents.', 'error');
    } finally {
      setLoadingIncidents(false);
    }
  }, [onToast]);

  const loadDirectory = useCallback(async (q = directoryQuery) => {
    setLoadingDirectory(true);
    try {
      const res = await api.get(`/admin/users?q=${encodeURIComponent(q.trim())}`);
      if (res.success) setDirectoryUsers(res.data?.users || []);
    } catch (err) {
      onToast && onToast('Directory Load Failed', err.message || 'Failed to load directory.', 'error');
    } finally {
      setLoadingDirectory(false);
    }
  }, [directoryQuery, onToast]);

  useEffect(() => {
    if (adminTab === 'queue') loadQueue(statusFilter);
    else if (adminTab === 'incidents') loadIncidents();
    else if (adminTab === 'users') loadDirectory('');
  }, [adminTab, statusFilter]);

  const handleInspectUser = async (userId) => {
    setLoadingDetail(true);
    setRejectReason('');
    try {
      const res = await api.get(`/admin/verifications/${userId}`);
      if (res.success && res.data) {
        setSelectedDetail(res.data);
      }
    } catch (err) {
      onToast && onToast('Unable to Load ID', err.message || 'Failed to fetch signed ID card preview.', 'error');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleApprove = async (userId) => {
    setActing(true);
    try {
      const res = await api.patch(`/admin/verifications/${userId}/approve`, {});
      onToast && onToast('Student Verified', res.data?.message || 'Student ID approved.');
      setSelectedDetail(null);
      await loadQueue(statusFilter);
      if (onProfileRefresh) onProfileRefresh();
    } catch (err) {
      onToast && onToast('Approval Failed', err.message || 'Unable to approve verification.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleReject = async (userId) => {
    setActing(true);
    try {
      const res = await api.patch(`/admin/verifications/${userId}/reject`, {
        reason: rejectReason.trim()
      });
      onToast && onToast('Verification Rejected', res.data?.message || 'Student notified to re-upload ID.', 'warning');
      setSelectedDetail(null);
      setRejectReason('');
      await loadQueue(statusFilter);
      if (onProfileRefresh) onProfileRefresh();
    } catch (err) {
      onToast && onToast('Rejection Failed', err.message || 'Unable to reject verification.', 'error');
    } finally {
      setActing(false);
    }
  };

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 lg:pb-10 flex flex-col gap-6">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">admin_panel_settings</span>
              <span>Admin Portal</span>
            </span>
          </div>
          <h1 className="font-headline text-headline-lg text-on-surface mt-1">
            Campus Verification &amp; Safety Oversight
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-0.5">
            Review GEHU student ID cards with short-lived signed URLs, inspect incident logs, and oversee trust scores.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (adminTab === 'queue') loadQueue(statusFilter);
            else if (adminTab === 'incidents') loadIncidents();
            else loadDirectory(directoryQuery);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md w-fit"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">refresh</span>
          <span>Refresh</span>
        </button>
      </div>

      <section aria-label="Admin overview metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">Pending ID Reviews</span>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">{summary.pending_count}</p>
        </article>
        <article className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">Verified Students</span>
          <p className="font-headline text-headline-lg text-primary tabular-nums">{summary.verified_count}</p>
        </article>
        <article className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">Rejected IDs</span>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">{summary.rejected_count}</p>
        </article>
        <article className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-1">
          <span className="font-label text-label-md text-on-surface-variant">Logged Incidents</span>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">{summary.incidents_count}</p>
        </article>
      </section>

      <div role="tablist" aria-label="Admin views" className="inline-flex flex-wrap items-center gap-1 p-1 rounded-md bg-surface-container border border-outline w-fit">
        {[
          { id: 'queue', label: `Verification Queue (${summary.pending_count})` },
          { id: 'incidents', label: `Incident Logs (${summary.incidents_count})` },
          { id: 'users', label: 'User Directory' }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={adminTab === t.id}
            onClick={() => setAdminTab(t.id)}
            className={`px-4 py-2 rounded-sm font-label text-label-md transition-colors duration-state-change ${
              adminTab === t.id
                ? 'bg-surface text-on-surface shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {adminTab === 'queue' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

          <div className="lg:col-span-6 flex flex-col gap-4">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-md bg-surface-container border border-outline w-fit">
              {[
                { id: 'pending', label: 'Pending' },
                { id: 'rejected', label: 'Rejected' },
                { id: 'verified', label: 'Verified' },
                { id: 'all', label: 'All' }
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(s.id);
                    setSelectedDetail(null);
                  }}
                  className={`px-3 py-1.5 rounded-sm font-label text-label-md ${
                    statusFilter === s.id
                      ? 'bg-surface text-on-surface shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {loadingQueue ? (
              <div className="bg-surface border border-outline rounded-lg p-6 text-center font-body text-body-md text-on-surface-variant">
                Loading verification queue...
              </div>
            ) : queueUsers.length === 0 ? (
              <div className="bg-surface border border-outline rounded-lg p-8 text-center">
                <span className="material-symbols-outlined text-[32px] text-on-surface-muted" aria-hidden="true">task_alt</span>
                <p className="font-title text-title-md text-on-surface mt-2">
                  No {statusFilter === 'all' ? '' : statusFilter} students in queue
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  New student signups and ID card uploads appear here automatically.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {queueUsers.map((u) => {
                  const badge = VERIF_BADGE[u.verification_status] || VERIF_BADGE.pending;
                  const isSelected = selectedDetail?.user?.id === u.id;
                  return (
                    <article
                      key={u.id}
                      className={`bg-surface border rounded-lg p-card-pad flex items-center justify-between gap-3 transition-colors duration-state-change ${
                        isSelected ? 'border-primary ring-1 ring-primary' : 'border-outline hover:border-outline-strong'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-title text-title-md text-on-surface truncate">{u.name}</h2>
                          <span className={`px-2 py-0.5 rounded-full font-label text-label-sm ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-on-surface-variant truncate mt-0.5">
                          {u.email} • ID <span className="font-mono">{u.student_id_number}</span>
                        </p>
                        <p className="font-body text-body-sm text-on-surface-muted mt-0.5">
                          {u.id_card_image_url ? 'ID card uploaded' : 'No ID image uploaded yet'} • Joined {formatDateTime(u.created_at)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleInspectUser(u.id)}
                        className="px-3.5 py-2 rounded-md bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label text-label-md shrink-0 transition-colors duration-state-change"
                      >
                        Review
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-6">
            {loadingDetail ? (
              <div className="bg-surface border border-outline rounded-lg p-8 text-center font-body text-body-md text-on-surface-variant">
                Generating short-lived signed ID preview...
              </div>
            ) : !selectedDetail ? (
              <div className="bg-surface border border-outline rounded-lg p-8 text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[32px] text-on-surface-muted" aria-hidden="true">badge</span>
                <p className="font-title text-title-md text-on-surface">Select a Student to Review</p>
                <p className="font-body text-body-sm text-on-surface-variant max-w-sm">
                  Click Review on any entry to generate a 5-minute signed preview URL for their private GEHU ID card and approve or reject access.
                </p>
              </div>
            ) : (
              <article className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col gap-5">
                <header className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface">{selectedDetail.user.name}</h2>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      {selectedDetail.user.email} • Roll/ID <span className="font-mono">{selectedDetail.user.student_id_number}</span>
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full font-label text-label-md ${
                    (VERIF_BADGE[selectedDetail.user.verification_status] || VERIF_BADGE.pending).cls
                  }`}>
                    {(VERIF_BADGE[selectedDetail.user.verification_status] || VERIF_BADGE.pending).label}
                  </span>
                </header>

                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-md bg-surface-subtle border border-outline font-body text-body-sm">
                  <div>
                    <span className="text-on-surface-muted block">Academic</span>
                    <span className="font-label text-on-surface">
                      {selectedDetail.user.course || '---'} {selectedDetail.user.branch || ''} (Yr {selectedDetail.user.year || '-'})
                    </span>
                  </div>
                  <div>
                    <span className="text-on-surface-muted block">Phone / Parent</span>
                    <span className="font-label text-on-surface tabular-nums">
                      {selectedDetail.user.phone_number || '---'} / {selectedDetail.user.parent_contact_number || '---'}
                    </span>
                  </div>
                </div>

                <div className="rounded-md border border-outline bg-surface-subtle p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-md text-on-surface">Student ID Card Image</span>
                    {selectedDetail.signed_id_card_url && (
                      <span className="font-body text-body-sm text-primary">5-min signed URL</span>
                    )}
                  </div>
                  {selectedDetail.signed_id_card_url ? (
                    <a
                      href={selectedDetail.signed_id_card_url}
                      target="_blank"
                      rel="noreferrer"
                      className="block rounded-md overflow-hidden border border-outline bg-surface"
                    >
                      <img
                        src={selectedDetail.signed_id_card_url}
                        alt={`Student ID card for ${selectedDetail.user.name}`}
                        className="w-full max-h-72 object-contain bg-surface"
                      />
                    </a>
                  ) : (
                    <div className="p-6 text-center rounded-md border border-dashed border-outline-strong text-body-sm text-on-surface-variant">
                      Student has not uploaded an ID card image yet. You can still approve manually or wait for upload.
                    </div>
                  )}
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">
                    Rejection Reason (Optional — sent to student if rejected)
                  </span>
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="e.g. Photo blurry or ID number unreadable"
                    className="rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-outline">
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => handleReject(selectedDetail.user.id)}
                    className="px-4 py-2.5 rounded-md bg-error-container text-on-error-container font-label text-label-lg disabled:opacity-60"
                  >
                    {acting ? 'Working...' : 'Reject ID'}
                  </button>
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => handleApprove(selectedDetail.user.id)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">verified</span>
                    <span>{acting ? 'Working...' : 'Approve & Verify'}</span>
                  </button>
                </div>
              </article>
            )}
          </div>
        </section>
      )}

      {adminTab === 'incidents' && (
        <section className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">Safety &amp; Reliability Incident Logs</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Immutable ledger of no-shows and cancellations recorded automatically across rides.
            </p>
          </div>
          {loadingIncidents ? (
            <p className="font-body text-body-md text-on-surface-variant">Loading incident logs...</p>
          ) : incidents.length === 0 ? (
            <div className="p-6 text-center rounded-md bg-surface-subtle border border-outline">
              <p className="font-body text-body-md text-on-surface-variant">No incidents logged yet.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {incidents.map((inc) => (
                <div
                  key={inc.id}
                  className="p-3.5 rounded-md bg-surface-subtle border border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label text-label-sm uppercase">
                        {String(inc.incident_type || 'incident').replace(/_/g, ' ')}
                      </span>
                      <span className="font-title text-title-md text-on-surface">
                        {inc.user?.name || 'User'} ({inc.user?.student_id_number || '---'})
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                      Stage: {String(inc.stage || '---').replace(/_/g, ' ')}
                      {inc.ride?.origin_address_text ? ` • Route: ${inc.ride.origin_address_text}` : ''}
                      {inc.notes ? ` • ${inc.notes}` : ''}
                    </p>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <p className="font-body text-body-sm text-on-surface-muted tabular-nums">{formatDateTime(inc.created_at)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {adminTab === 'users' && (
        <section className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col gap-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadDirectory(directoryQuery);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={directoryQuery}
              onChange={(e) => setDirectoryQuery(e.target.value)}
              placeholder="Search by name, email, or student ID..."
              className="flex-1 rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
            >
              Search Directory
            </button>
          </form>

          {loadingDirectory ? (
            <p className="font-body text-body-md text-on-surface-variant">Loading users...</p>
          ) : directoryUsers.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">No users matched your search.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {directoryUsers.map((u) => {
                const badge = VERIF_BADGE[u.verification_status] || VERIF_BADGE.pending;
                return (
                  <div key={u.id} className="p-3.5 rounded-md bg-surface-subtle border border-outline flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-title-md text-on-surface">{u.name}</span>
                      <div className="flex items-center gap-1.5">
                        {u.role === 'admin' && (
                          <span className="px-2 py-0.5 rounded-full bg-primary text-on-primary font-label text-label-sm">Admin</span>
                        )}
                        <span className={`px-2 py-0.5 rounded-full font-label text-label-sm ${badge.cls}`}>{badge.label}</span>
                      </div>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">{u.email} • {u.student_id_number}</p>
                    <p className="font-body text-body-sm text-on-surface-muted tabular-nums">
                      Rating: {Number(u.composite_rating ?? 5.0).toFixed(1)} ★ • Completed: {u.completed_rides_count ?? 0} • No-shows: {u.no_show_count ?? 0}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
