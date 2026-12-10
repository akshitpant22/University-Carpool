import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

function StarPicker({ value, onChange, disabled }) {
  const [hovered, setHovered] = useState(0);
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => {
        const active = n <= (hovered || value);
        return (
          <button
            key={n}
            type="button"
            disabled={disabled}
            onMouseEnter={() => !disabled && setHovered(n)}
            onMouseLeave={() => !disabled && setHovered(0)}
            onClick={() => !disabled && onChange(n)}
            className="text-primary disabled:cursor-default p-0.5"
          >
            <span
              className="material-symbols-outlined text-[28px]"
              style={{
                fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0",
                color: active ? '#0F766E' : '#D6D3D1'
              }}
              aria-hidden="true"
            >
              star
            </span>
          </button>
        );
      })}
      {value > 0 && (
        <span className="font-label text-label-md text-on-surface-variant ml-2 tabular-nums">
          {value}/5
        </span>
      )}
    </div>
  );
}

export default function RideSettlementModal({ isOpen, onClose, rideId, onToast, onUpdated }) {
  const { user, refreshProfile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [riderStars, setRiderStars] = useState({});
  const [riderComments, setRiderComments] = useState({});
  const [submittingRiderId, setSubmittingRiderId] = useState(null);

  const [upiInput, setUpiInput] = useState('');
  const [savingUpi, setSavingUpi] = useState(false);

  const loadSettlement = async () => {
    if (!rideId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/rides/${rideId}/settlement`);
      if (res.success && res.data) {
        setData(res.data);
        setUpiInput(res.data.payment?.driver_upi_id || '');
        if (res.data.payment?.upi_uri) {
          const url = await QRCode.toDataURL(res.data.payment.upi_uri, {
            width: 180,
            margin: 1,
            color: { dark: '#18181B', light: '#FFFFFF' }
          });
          setQrDataUrl(url);
        } else {
          setQrDataUrl('');
        }
      }
    } catch (err) {
      setError(err.message || 'Unable to load settlement details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && rideId) {
      setComment('');
      setStars(5);
      loadSettlement();
    }
  }, [isOpen, rideId]);

  if (!isOpen || !rideId) return null;

  const isDriver = data?.ride?.driver_id === user?.id;
  const payment = data?.payment;

  const handleCopyUpi = async () => {
    if (!payment?.driver_upi_id) return;
    try {
      await navigator.clipboard.writeText(payment.driver_upi_id);
      onToast && onToast('UPI ID Copied', `Copied ${payment.driver_upi_id} to clipboard`);
    } catch {

    }
  };

  const handleRateDriver = async (e) => {
    e.preventDefault();
    if (!data?.ride?.driver_id) return;
    setSubmitting(true);
    setError('');
    try {
      await api.post('/ratings', {
        ride_id: rideId,
        ratee_id: data.ride.driver_id,
        stars,
        comment
      });
      onToast && onToast('Rating Submitted', 'Thank you! Driver reliability score updated.');
      await loadSettlement();
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.message || 'Failed to submit rating.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRatePassenger = async (riderId) => {
    const selectedStars = riderStars[riderId] || 5;
    const selectedComment = riderComments[riderId] || '';
    setSubmittingRiderId(riderId);
    setError('');
    try {
      await api.post('/ratings', {
        ride_id: rideId,
        ratee_id: riderId,
        stars: selectedStars,
        comment: selectedComment
      });
      onToast && onToast('Passenger Rating Saved', 'Rider score has been updated.');
      await loadSettlement();
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.message || 'Failed to submit passenger rating.');
    } finally {
      setSubmittingRiderId(null);
    }
  };

  const handleSaveDriverUpi = async (e) => {
    e.preventDefault();
    setSavingUpi(true);
    setError('');
    try {
      await api.patch('/users/me', { upi_id: upiInput.trim() });
      if (refreshProfile) await refreshProfile();
      onToast && onToast('UPI ID Saved', 'Your riders now see this UPI ID & QR.');
      await loadSettlement();
    } catch (err) {
      setError(err.message || 'Failed to save UPI ID.');
    } finally {
      setSavingUpi(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-surface border border-outline rounded-xl p-6 shadow-xl flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              {isDriver ? 'Ride Completed!' : 'Settle Fuel Share & Rate'}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              {data?.ride?.origin_address_text || 'Campus Commute'}
              {data?.driver?.name ? ` • ${data.driver.name}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-full border border-outline flex items-center justify-center text-on-surface-variant hover:text-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </header>

        {error && (
          <div className="rounded-md bg-error-container border border-error/20 p-3 flex items-start gap-2 text-on-error-container">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">error</span>
            <p className="font-body text-body-sm">{error}</p>
          </div>
        )}

        {loading && !data ? (
          <div className="py-10 text-center font-body text-body-md text-on-surface-variant">
            Loading settlement details...
          </div>
        ) : data ? (
          <>

            {payment?.is_free ? (
              <div className="bg-success-container border border-primary/20 rounded-lg p-4 text-center">
                <p className="font-title text-title-md text-on-success-container">Free Favor Ride (₹0)</p>
                <p className="font-body text-body-sm text-on-success-container mt-0.5">
                  No fuel share payment is due for this trip.
                </p>
              </div>
            ) : isDriver ? (
              <form onSubmit={handleSaveDriverUpi} className="bg-surface-subtle border border-outline rounded-lg p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface">Your UPI ID (shown to riders)</span>
                  <span className="font-label text-label-md text-primary tabular-nums">₹{payment?.amount} / seat</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={upiInput}
                    onChange={(e) => setUpiInput(e.target.value)}
                    placeholder="yourname@okicici"
                    className="flex-1 rounded-md border border-outline bg-surface px-3 py-2 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingUpi}
                    className="px-3.5 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                  >
                    {savingUpi ? 'Saving...' : 'Save UPI'}
                  </button>
                </div>
              </form>
            ) : payment?.driver_upi_id && payment?.upi_uri ? (
              <div className="bg-surface-subtle border border-outline rounded-lg p-4 flex flex-col items-center text-center gap-3">
                {qrDataUrl && (
                  <div className="w-40 h-40 bg-surface border border-outline rounded-md p-2 flex items-center justify-center">
                    <img src={qrDataUrl} alt="Driver UPI QR Code" className="w-full h-full object-contain" />
                  </div>
                )}
                <div>
                  <p className="font-headline text-headline-lg text-on-surface tabular-nums">₹{payment.amount}</p>
                  <p className="font-mono text-mono-sm text-on-surface-variant">{payment.driver_upi_id}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 w-full">
                  <button
                    type="button"
                    onClick={handleCopyUpi}
                    className="px-3.5 py-2 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-container font-label text-label-md"
                  >
                    Copy UPI ID
                  </button>
                  <a
                    href={payment.upi_uri}
                    className="px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                  >
                    Pay via UPI App
                  </a>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Or pay Cash directly off-app • Zero platform escrow
                </p>
              </div>
            ) : (
              <div className="bg-surface-subtle border border-outline rounded-lg p-4 text-center">
                <p className="font-headline text-headline-md text-on-surface tabular-nums">₹{payment?.amount} Fuel Share</p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  {payment?.driver_name || 'Your driver'} has not saved a UPI ID yet. Settle directly via Cash or ask for their UPI ID.
                </p>
              </div>
            )}

            {!isDriver ? (
              <div className="flex flex-col gap-3 pt-3 border-t border-outline">
                <p className="font-label text-label-lg text-on-surface">
                  Rate {data.driver?.name || 'Driver'}
                </p>

                {data.my_rating_for_driver ? (
                  <div className="rounded-md bg-primary-container border border-primary/20 p-3.5">
                    <p className="font-label text-label-md text-on-primary-container tabular-nums">
                      You rated {data.my_rating_for_driver.stars}.0 ★
                    </p>
                    {data.my_rating_for_driver.comment && (
                      <p className="font-body text-body-sm text-on-primary-container mt-1">
                        &ldquo;{data.my_rating_for_driver.comment}&rdquo;
                      </p>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleRateDriver} className="flex flex-col gap-3">
                    <StarPicker value={stars} onChange={setStars} disabled={submitting} />
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Optional feedback (e.g., punctual pickup near Ballupur)..."
                      className="w-full rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg disabled:opacity-60"
                    >
                      {submitting ? 'Submitting...' : 'Submit Rating'}
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-3 pt-3 border-t border-outline">
                <p className="font-label text-label-lg text-on-surface">Rate Accepted Passengers</p>
                {(data.riders_to_rate || []).length === 0 ? (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    No accepted passengers on this ride.
                  </p>
                ) : (
                  data.riders_to_rate.map((rider) => (
                    <div
                      key={rider.id}
                      className="p-3.5 rounded-lg border border-outline bg-surface-subtle flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-title text-title-md text-on-surface">{rider.name}</p>
                        <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                          {Number(rider.composite_rating ?? 5.0).toFixed(1)} ★
                        </span>
                      </div>

                      {rider.my_rating ? (
                        <p className="font-label text-label-md text-primary tabular-nums">
                          Rated {rider.my_rating.stars}.0 ★
                          {rider.my_rating.comment ? ` — "${rider.my_rating.comment}"` : ''}
                        </p>
                      ) : (
                        <>
                          <StarPicker
                            value={riderStars[rider.id] ?? 5}
                            onChange={(val) => setRiderStars((prev) => ({ ...prev, [rider.id]: val }))}
                            disabled={submittingRiderId === rider.id}
                          />
                          <input
                            type="text"
                            placeholder="Optional note..."
                            value={riderComments[rider.id] || ''}
                            onChange={(e) => setRiderComments((prev) => ({ ...prev, [rider.id]: e.target.value }))}
                            className="w-full rounded-md border border-outline bg-surface px-3 py-1.5 text-body-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={submittingRiderId === rider.id}
                            onClick={() => handleRatePassenger(rider.id)}
                            className="mt-1 px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md w-fit"
                          >
                            {submittingRiderId === rider.id ? 'Saving...' : 'Submit Rating'}
                          </button>
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
