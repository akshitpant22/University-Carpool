import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const SUGGESTED_WAIT_MIN = 5;

function hintFor(waitedMin) {
  if (waitedMin < 2) return 'Give your rider a minute to reach you.';
  if (waitedMin < SUGGESTED_WAIT_MIN) return 'Riders often need a few minutes. Consider waiting a little longer.';
  return `Waited ${waitedMin} min. You may flag a no-show if rider is absent.`;
}

export default function PickupsModal({ isOpen, onClose, rideId, onToast }) {
  const [pickups, setPickups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [skewMs, setSkewMs] = useState(0);
  const [, setTick] = useState(0);

  const load = useCallback(async (showSpinner = false) => {
    if (!rideId) return;
    if (showSpinner) setLoading(true);
    try {
      const res = await api.get(`/requests/pickups?ride_id=${rideId}`);
      setPickups(res.data?.pickups || []);
      if (res.data?.server_time) {
        setSkewMs(new Date(res.data.server_time).getTime() - Date.now());
      }
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to load pickups.');
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [rideId]);

  useEffect(() => {
    if (!isOpen) return;
    load(true);
    const t = setInterval(() => setTick((n) => n + 1), 15000);
    return () => clearInterval(t);
  }, [isOpen, load]);

  if (!isOpen) return null;

  const waitedSeconds = (arrivedAt) =>
    Math.max(0, Math.round((Date.now() + skewMs - new Date(arrivedAt).getTime()) / 1000));

  const handleArrived = async (p) => {
    setBusyId(p.request_id);
    setError('');
    try {
      await api.patch(`/requests/${p.request_id}/arrived`);
      onToast && onToast('Arrival Sent', `Arrival alert sent to ${p.name}.`);
      await load();
    } catch (err) {
      setError(err.message || 'Failed to mark arrival.');
    } finally {
      setBusyId(null);
    }
  };

  const handleNoShow = async (p) => {
    const waitedMin = Math.floor(waitedSeconds(p.arrived_at) / 60);
    const tooEarly = waitedMin < SUGGESTED_WAIT_MIN;
    const msg =
      `Mark ${p.name} as a no-show?\n\n` +
      (tooEarly ? `You have only waited about ${waitedMin} min (we suggest ${SUGGESTED_WAIT_MIN}).\n\n` : '') +
      'This cannot be undone and lowers their reliability rating.';

    if (!window.confirm(msg)) return;

    setBusyId(p.request_id);
    setError('');
    try {
      await api.patch(`/requests/${p.request_id}/no-show`);
      onToast && onToast('No-Show Recorded', `Flagged No-Show for ${p.name}.`, 'warning');
      await load();
    } catch (err) {
      setError(err.message || 'Failed to flag no-show.');
      await load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[88vh] overflow-y-auto bg-surface border border-outline rounded-xl p-6 shadow-xl flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">Pickups Checklist</h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Mark arrival at each rider&apos;s pickup landmark.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full border border-outline flex items-center justify-center text-on-surface-variant hover:text-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </header>

        {error && (
          <div className="rounded-md bg-error-container border border-error/20 p-3 text-on-error-container font-body text-body-sm">
            {error}
          </div>
        )}

        {loading && pickups.length === 0 ? (
          <p className="font-body text-body-md text-on-surface-variant text-center py-6">Loading passengers...</p>
        ) : pickups.length === 0 ? (
          <p className="font-body text-body-md text-on-surface-variant text-center py-6">No accepted passengers on this ride.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {pickups.map((p) => {
              const arrived = Boolean(p.arrived_at);
              const secs = arrived ? waitedSeconds(p.arrived_at) : 0;
              const mins = Math.floor(secs / 60);
              const remSecs = secs % 60;
              const busy = busyId === p.request_id;

              return (
                <div
                  key={p.request_id}
                  className="p-3.5 rounded-lg border border-outline bg-surface-subtle flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-title text-title-md text-on-surface">{p.name}</p>
                      {p.status === 'no_show' ? (
                        <p className="font-body text-body-sm text-on-error-container">Flagged as No-Show</p>
                      ) : arrived ? (
                        <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                          Arrived • Waiting {mins}m {remSecs}s
                        </p>
                      ) : (
                        <p className="font-body text-body-sm text-on-surface-variant">En route to pickup point</p>
                      )}
                    </div>

                    {p.status === 'no_show' ? (
                      <span className="px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-sm">
                        No-Show
                      </span>
                    ) : !arrived ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleArrived(p)}
                        className="px-3 py-1.5 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md shrink-0 disabled:opacity-60"
                      >
                        {busy ? 'Saving...' : "I've Arrived at Pickup"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleNoShow(p)}
                        className="px-3 py-1.5 rounded-md bg-error-container text-on-error-container font-label text-label-md shrink-0 disabled:opacity-60"
                      >
                        Flag No-Show
                      </button>
                    )}
                  </div>

                  {p.status !== 'no_show' && arrived && (
                    <p className="font-body text-body-sm text-on-surface-muted">{hintFor(mins)}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
