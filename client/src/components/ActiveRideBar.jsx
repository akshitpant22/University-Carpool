import React, { useState } from 'react';
import { api } from '../services/api';
import useDriverLocationSharing from '../hooks/useDriverLocationSharing';
import PickupsModal from './PickupsModal';

const STATUS_BADGE = {
  waiting:     { label: 'Getting GPS...', dot: 'bg-warning', cls: 'bg-warning-container text-on-warning-container' },
  sharing:     { label: 'Sharing GPS',    dot: 'bg-success', cls: 'bg-success-container text-on-success-container' },
  offline:     { label: 'Reconnecting GPS', dot: 'bg-warning', cls: 'bg-warning-container text-on-warning-container' },
  denied:      { label: 'GPS Blocked',    dot: 'bg-error',   cls: 'bg-error-container text-on-error-container' },
  unsupported: { label: 'No GPS Support', dot: 'bg-error',   cls: 'bg-error-container text-on-error-container' },
  error:       { label: 'GPS Weak',       dot: 'bg-warning', cls: 'bg-warning-container text-on-warning-container' }
};

export default function ActiveRideBar({ activeRide, onCompleted, onToast }) {
  const rideId = activeRide?.id || null;
  const { status } = useDriverLocationSharing(rideId);
  const [completing, setCompleting] = useState(false);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [pickupsOpen, setPickupsOpen] = useState(false);

  if (!rideId) return null;

  const badge = STATUS_BADGE[status] || STATUS_BADGE.waiting;
  const riderCount = (activeRide?.accepted_riders || []).length;

  const handleComplete = async () => {
    setCompleting(true);
    try {
      await api.patch(`/rides/${rideId}/complete`);
      setConfirmComplete(false);
      setPickupsOpen(false);
      onToast && onToast('Ride Completed', 'Passengers can now settle via UPI & submit ratings.');
      onCompleted && onCompleted(rideId);
    } catch (err) {
      onToast && onToast('Completion Failed', err.message || 'Failed to complete ride.', 'error');
    } finally {
      setCompleting(false);
    }
  };

  return (
    <>
      <div className="fixed bottom-16 lg:bottom-0 inset-x-0 lg:left-60 z-20 bg-surface border-t border-outline shadow-lg px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-label-md shrink-0 ${badge.cls}`}>
            <span className={`w-2 h-2 rounded-full ${badge.dot}`} aria-hidden="true" />
            <span>{badge.label}</span>
          </span>
          <p className="font-label text-label-md text-on-surface truncate hidden sm:block">
            {activeRide.origin_address_text || 'Active Ride'} • {riderCount} rider{riderCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPickupsOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">checklist</span>
            <span>Pickups</span>
          </button>

          {confirmComplete ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleComplete}
                disabled={completing}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-success text-on-success hover:bg-primary-hover font-label text-label-lg disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                <span>{completing ? 'Completing...' : 'Confirm Complete'}</span>
              </button>
              <button
                type="button"
                disabled={completing}
                onClick={() => setConfirmComplete(false)}
                className="px-3 py-2 rounded-md bg-surface border border-outline text-on-surface font-label text-label-md"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmComplete(true)}
              disabled={completing}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-md bg-success text-on-success hover:bg-primary-hover font-label text-label-lg disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
              <span>Complete Ride</span>
            </button>
          )}
        </div>
      </div>

      <PickupsModal
        isOpen={pickupsOpen}
        onClose={() => setPickupsOpen(false)}
        rideId={rideId}
        onToast={onToast}
      />
    </>
  );
}
