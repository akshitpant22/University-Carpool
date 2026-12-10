import React, { useState, useEffect } from 'react';
import { socket } from '../socket';

export default function LiveGpsDrawer({ isOpen, onClose, rideId, driverName, rideLabel, arrivedAt }) {
  const [location, setLocation] = useState(null);
  const [ended, setEnded] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [arrived, setArrived] = useState(false);

  useEffect(() => {
    if (!isOpen || !rideId) return;

    setLocation(null);
    setEnded('');
    setError('');
    setArrived(Boolean(arrivedAt));

    const join = () => socket.emit('join_ride_room', rideId);
    const onLocation = (loc) => {
      if (loc.rideId === rideId) setLocation({ ...loc, receivedAt: Date.now() });
    };
    const onCompleted = (d) => { if (d.rideId === rideId) setEnded('completed'); };
    const onCancelled = (d) => { if (d.rideId === rideId) setEnded('cancelled'); };
    const onArrived = (d) => { if (d.rideId === rideId) setArrived(true); };
    const onNoShow = (d) => { if (d.rideId === rideId) setEnded('no_show'); };
    const onRoomError = (d) => setError(d?.message || 'Unable to join live tracking.');

    socket.on('connect', join);
    socket.on('ride_location', onLocation);
    socket.on('ride_completed', onCompleted);
    socket.on('ride_cancelled', onCancelled);
    socket.on('driver_arrived', onArrived);
    socket.on('no_show_flagged', onNoShow);
    socket.on('room_error', onRoomError);

    if (socket.connected) join();

    const tick = setInterval(() => setNow(Date.now()), 1000);

    return () => {
      socket.off('connect', join);
      socket.off('ride_location', onLocation);
      socket.off('ride_completed', onCompleted);
      socket.off('ride_cancelled', onCancelled);
      socket.off('driver_arrived', onArrived);
      socket.off('no_show_flagged', onNoShow);
      socket.off('room_error', onRoomError);
      clearInterval(tick);
    };
  }, [isOpen, rideId, arrivedAt]);

  if (!isOpen) return null;

  const secondsAgo = location ? Math.max(0, Math.round((now - location.receivedAt) / 1000)) : null;
  const isLive = secondsAgo !== null && secondsAgo < 15 && !ended;
  const speedKmh = location?.speed != null ? Math.round(location.speed * 3.6) : null;

  return (
    <div className="fixed inset-0 z-50 bg-on-surface/40 flex justify-end" onClick={onClose}>
      <div
        className="w-full max-w-md bg-surface h-full flex flex-col border-l border-outline shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="p-4 border-b border-outline flex items-center justify-between gap-3">
          <div>
            <h2 className="font-title text-title-md text-on-surface">Live Ride Status</h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              {driverName || 'Driver'} • {rideLabel || 'Campus Commute'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close live status"
            className="w-9 h-9 rounded-full border border-outline flex items-center justify-center text-on-surface-variant hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </header>

        <div className="p-5 flex flex-col gap-4">
          {error && (
            <div className="rounded-md bg-error-container border border-error/20 p-3 flex items-start gap-2 text-on-error-container">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">error</span>
              <p className="font-body text-body-sm">{error}</p>
            </div>
          )}

          {arrived && !ended && (
            <div className="rounded-md bg-warning-container border border-warning/30 p-3.5 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-on-warning-container" aria-hidden="true">
                notifications_active
              </span>
              <p className="font-body text-body-md text-on-warning-container">
                {driverName || 'Your driver'} has arrived at your pickup point. Please head there now.
              </p>
            </div>
          )}

          {ended ? (
            <div className={`rounded-lg p-5 text-center border ${
              ended === 'completed'
                ? 'bg-success-container border-primary/20 text-on-success-container'
                : 'bg-error-container border-error/20 text-on-error-container'
            }`}>
              <span className="material-symbols-outlined text-[32px]" aria-hidden="true">
                {ended === 'completed' ? 'check_circle' : 'cancel'}
              </span>
              <p className="font-title text-title-md mt-2">
                {ended === 'completed'
                  ? 'Ride completed'
                  : ended === 'no_show'
                    ? 'Marked as no-show'
                    : 'Ride cancelled by driver'}
              </p>
              <p className="font-body text-body-sm mt-1">Live GPS relay has stopped.</p>
            </div>
          ) : !location ? (
            <div className="bg-surface-subtle border border-outline rounded-lg p-6 text-center">
              <span className="material-symbols-outlined text-[28px] text-primary" aria-hidden="true">my_location</span>
              <p className="font-body text-body-md text-on-surface-variant mt-2">
                Waiting for the driver&apos;s next GPS signal...
              </p>
              <p className="font-body text-body-sm text-on-surface-muted mt-1">
                Location is ephemeral and never saved to the database.
              </p>
            </div>
          ) : (
            <div className="bg-surface-subtle border border-outline rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-on-surface-variant">Signal Freshness</span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label text-label-md tabular-nums ${
                  isLive
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-warning-container text-on-warning-container'
                }`}>
                  {isLive ? `Live • ${secondsAgo}s ago` : `Delayed • ${secondsAgo}s ago`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-outline">
                <div>
                  <p className="font-body text-body-sm text-on-surface-variant">Coordinates</p>
                  <p className="font-mono text-mono-sm text-on-surface tabular-nums">
                    {Number(location.lat).toFixed(4)}° N, {Number(location.lng).toFixed(4)}° E
                  </p>
                </div>
                <div>
                  <p className="font-body text-body-sm text-on-surface-variant">Current Speed</p>
                  <p className="font-mono text-mono-sm text-on-surface tabular-nums">
                    {speedKmh !== null ? `${speedKmh} km/h` : 'Calculating'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
