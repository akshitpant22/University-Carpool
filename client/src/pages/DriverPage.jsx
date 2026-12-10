import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import LocationAutocomplete from '../components/LocationAutocomplete';
import PickupsModal from '../components/PickupsModal';

function formatDeparture(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getMinDateTime() {
  const now = new Date(Date.now() + 10 * 60 * 1000);
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

const RIDE_STATUS_BADGE = {
  posted:    { label: 'Posted',      cls: 'bg-primary-container text-on-primary-container' },
  departed:  { label: 'In Progress', cls: 'bg-accent-blue-container text-on-accent-blue-container' },
  completed: { label: 'Completed',   cls: 'bg-success-container text-on-success-container' },
  cancelled: { label: 'Cancelled',   cls: 'bg-error-container text-on-error-container' }
};

export default function DriverPage({
  activeTab,
  onSelectTab,
  profile,
  vehicles = [],
  incomingRequests = [],
  myRides = [],
  onRefreshVehicles,
  onRefreshIncoming,
  onRefreshRides,
  onRideDeparted,
  onOpenSettlement,
  onOpenChat,
  onNavigate,
  onToast
}) {
  const { refreshProfile } = useAuth();
  const isVerified = profile?.verification_status === 'verified';

  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [commuteDirection, setCommuteDirection] = useState('to_campus');
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [departureTime, setDepartureTime] = useState(getMinDateTime);
  const [availableSeats, setAvailableSeats] = useState(1);
  const [isFreeRide, setIsFreeRide] = useState(false);
  const [pricePerSeat, setPricePerSeat] = useState('35');
  const [genderPref, setGenderPref] = useState('no_preference');
  const [dlNumber, setDlNumber] = useState(profile?.dl_number || '');
  const [upiId, setUpiId] = useState(profile?.upi_id || '');
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState('');

  const [respondingId, setRespondingId] = useState(null);
  const [refreshingIncoming, setRefreshingIncoming] = useState(false);

  const [rideFilter, setRideFilter] = useState('posted');
  const [departingId, setDepartingId] = useState(null);
  const [completingId, setCompletingId] = useState(null);
  const [confirmCompleteId, setConfirmCompleteId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [pickupsRideId, setPickupsRideId] = useState(null);

  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [vehForm, setVehForm] = useState({ vehicle_type: 'car', vehicle_number: '', seat_capacity: 4 });
  const [savingVeh, setSavingVeh] = useState(false);
  const [vehError, setVehError] = useState('');
  const [editingVehicleId, setEditingVehicleId] = useState(null);
  const [editSeatVal, setEditSeatVal] = useState(4);

  useEffect(() => {
    if (profile?.dl_number) setDlNumber(profile.dl_number);
    if (profile?.upi_id) setUpiId(profile.upi_id);
  }, [profile?.dl_number, profile?.upi_id]);

  useEffect(() => {
    if (vehicles.length > 0 && !vehicles.some((v) => v.id === selectedVehicleId)) {
      setSelectedVehicleId(vehicles[0].id);
      setAvailableSeats(vehicles[0].seat_capacity);
    } else if (vehicles.length === 0) {
      setSelectedVehicleId('');
    }
  }, [vehicles]);

  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0] || null;

  const handleSelectVehicle = (v) => {
    setSelectedVehicleId(v.id);
    setAvailableSeats(v.seat_capacity);
  };

  const handlePublishRide = async (e) => {
    e.preventDefault();
    setPostError('');

    if (!isVerified) {
      setPostError('Your GEHU Student ID must be verified before offering a ride.');
      return;
    }

    const activeDl = (profile?.dl_number || dlNumber).trim();
    if (!activeDl) {
      setPostError('Driving License (DL) number is required before offering a ride.');
      return;
    }

    if (!selectedVehicle) {
      setPostError('Please add and select a vehicle first.');
      return;
    }

    if (!selectedPlace) {
      setPostError('Please search and choose a matching Dehradun landmark from the suggestions.');
      return;
    }

    setPosting(true);
    try {
      if (upiId.trim() && upiId.trim() !== (profile?.upi_id || '')) {
        await api.patch('/users/me', { upi_id: upiId.trim() });
      }

      const res = await api.post('/rides', {
        vehicle_id: selectedVehicle.id,
        commute_direction: commuteDirection,
        origin_address_text: selectedPlace.name,
        origin_lat: selectedPlace.lat,
        origin_lng: selectedPlace.lng,
        departure_time: new Date(departureTime).toISOString(),
        available_seats: parseInt(availableSeats, 10),
        price_per_seat: isFreeRide ? null : (pricePerSeat ? parseFloat(pricePerSeat) : null),
        gender_preference: genderPref,
        dl_number: activeDl
      });

      if (res.success) {
        if (refreshProfile) await refreshProfile();
        if (onRefreshRides) await onRefreshRides();
        onToast && onToast('Campus Ride Published', `Peers along ${selectedPlace.name} can now request seats.`);
        setSelectedPlace(null);
        setDepartureTime(getMinDateTime());
        onSelectTab('offered');
      }
    } catch (err) {
      setPostError(err.message || 'Failed to publish ride.');
    } finally {
      setPosting(false);
    }
  };

  const handleRespond = async (requestId, decision) => {
    const label = decision === 'accepted' ? 'accept' : 'decline';
    if (!window.confirm(`Are you sure you want to ${label} this ride request?`)) return;

    setRespondingId(requestId);
    try {
      await api.patch(`/requests/${requestId}/respond`, { decision });
      onToast && onToast(
        decision === 'accepted' ? 'Seat Accepted' : 'Request Declined',
        decision === 'accepted'
          ? 'Seat reserved and competing pending requests for this rider were automatically closed.'
          : 'Declined request — rider slot freed.'
      );
      if (onRefreshIncoming) await onRefreshIncoming();
      if (onRefreshRides) await onRefreshRides();
    } catch (err) {
      onToast && onToast('Action Failed', err.message || 'Unable to process request.', 'error');
    } finally {
      setRespondingId(null);
    }
  };

  const handleDepart = async (ride) => {
    if (!window.confirm('Start this ride now? Pending requests will expire, chat will close, and live GPS sharing will begin.')) {
      return;
    }
    setDepartingId(ride.id);
    try {
      await api.patch(`/rides/${ride.id}/depart`);
      onToast && onToast('Ride Started!', 'Live GPS sharing is now active with accepted passengers.');
      if (onRefreshRides) await onRefreshRides();
      if (onRefreshIncoming) await onRefreshIncoming();
      if (onRideDeparted) onRideDeparted(ride.id);
    } catch (err) {
      onToast && onToast('Unable to Start Ride', err.message || 'Failed to depart.', 'error');
    } finally {
      setDepartingId(null);
    }
  };

  const handleCancelRide = async (rideId) => {
    setCancellingId(rideId);
    try {
      await api.patch(`/rides/${rideId}/cancel`);
      onToast && onToast('Ride Cancelled', 'Affected riders have been notified.');
      if (onRefreshRides) await onRefreshRides();
      if (onRefreshIncoming) await onRefreshIncoming();
    } catch (err) {
      onToast && onToast('Cancellation Failed', err.message || 'Failed to cancel ride.', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const handleCompleteRide = async (ride) => {
    setCompletingId(ride.id);
    try {
      await api.patch(`/rides/${ride.id}/complete`);
      setConfirmCompleteId(null);
      onToast && onToast('Ride Completed', 'Passengers can settle via UPI & submit ratings.');
      if (onRefreshRides) await onRefreshRides();
      if (onRefreshIncoming) await onRefreshIncoming();
      if (refreshProfile) await refreshProfile();
      if ((ride.accepted_riders || []).length > 0 && onOpenSettlement) {
        onOpenSettlement(ride.id);
      }
    } catch (err) {
      onToast && onToast('Completion Failed', err.message || 'Failed to complete ride.', 'error');
    } finally {
      setCompletingId(null);
    }
  };

  const handleAddVehicle = async (e) => {
    e.preventDefault();
    setVehError('');
    setSavingVeh(true);
    try {
      await api.post('/vehicles', {
        vehicle_type: vehForm.vehicle_type,
        vehicle_number: vehForm.vehicle_number.trim().toUpperCase(),
        ...(vehForm.vehicle_type === 'car' ? { seat_capacity: Number(vehForm.seat_capacity) } : {})
      });
      setVehForm({ vehicle_type: 'car', vehicle_number: '', seat_capacity: 4 });
      setShowAddVehicle(false);
      onToast && onToast('Vehicle Added', 'Your vehicle is ready for campus rides.');
      if (onRefreshVehicles) await onRefreshVehicles();
    } catch (err) {
      setVehError(err.message || 'Failed to add vehicle.');
    } finally {
      setSavingVeh(false);
    }
  };

  const handleSaveEditSeats = async (veh) => {
    try {
      await api.patch(`/vehicles/${veh.id}`, { seat_capacity: Number(editSeatVal) });
      setEditingVehicleId(null);
      onToast && onToast('Seats Updated', `Updated capacity for ${veh.vehicle_number}.`);
      if (onRefreshVehicles) await onRefreshVehicles();
    } catch (err) {
      onToast && onToast('Update Failed', err.message || 'Unable to update vehicle.', 'error');
    }
  };

  const handleDeleteVehicle = async (veh) => {
    if (!window.confirm(`Delete vehicle ${veh.vehicle_number}?`)) return;
    try {
      await api.delete(`/vehicles/${veh.id}`);
      onToast && onToast('Vehicle Deleted', `${veh.vehicle_number} removed from your profile.`);
      if (onRefreshVehicles) await onRefreshVehicles();
    } catch (err) {
      onToast && onToast('Cannot Delete Vehicle', err.message || 'Vehicle may be linked to an active ride.', 'error');
    }
  };

  const activeDriverRides = myRides.filter((r) => r.status === 'posted' || r.status === 'departed');
  const activeDriverRide = activeDriverRides[0] || null;
  const activeRouteLabel = activeDriverRide
    ? (activeDriverRide.origin_address_text?.includes('→')
      ? activeDriverRide.origin_address_text
      : `${activeDriverRide.origin_address_text} → GEHU Campus`)
    : '';
  const activeAcceptedRiders = activeDriverRide?.accepted_riders || [];

  useEffect(() => {
    if (activeTab === 'offered') {
      const hasPosted = myRides.some((r) => r.status === 'posted');
      const hasDeparted = myRides.some((r) => r.status === 'departed');
      if (!hasPosted && hasDeparted && rideFilter === 'posted') {
        setRideFilter('departed');
      }
    }
  }, [activeTab, myRides.length]);

  const filteredRides = myRides.filter((r) => r.status === rideFilter);

  return (
    <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-36 flex flex-col gap-6">

      <div className="lg:hidden grid grid-cols-4 gap-1 p-1 rounded-md bg-surface-container border border-outline">
        {[
          { id: 'offer', label: 'Offer' },
          { id: 'incoming', label: `Queue (${incomingRequests.length})` },
          { id: 'offered', label: 'Rides' },
          { id: 'vehicles', label: 'Vehicles' }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onSelectTab(t.id)}
            className={`py-2 px-1 rounded-sm font-label text-label-sm ${
              activeTab === t.id ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-variant'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeDriverRide && activeTab !== 'vehicles' && (
        <section
          aria-label="Your current active ride"
          className={`rounded-lg border p-card-pad-lg flex flex-col gap-4 ${
            activeDriverRide.status === 'departed'
              ? 'bg-accent-blue-container border-accent-blue/25'
              : 'bg-primary-container/60 border-primary/25'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className={`w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 ${
                activeDriverRide.status === 'departed'
                  ? 'bg-accent-blue text-on-accent-blue'
                  : 'bg-primary text-on-primary'
              }`}>
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">directions_car</span>
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-block w-2 h-2 rounded-full bg-success" aria-hidden="true" />
                  <span className="font-label text-label-md text-on-surface">
                    {activeDriverRide.status === 'departed'
                      ? 'Your Current Ride • In Progress (Live GPS)'
                      : 'Your Current Active Ride • Accepting Requests'}
                  </span>
                </div>
                <h2 className="font-headline text-headline-md text-on-surface mt-0.5">{activeRouteLabel}</h2>
                <p className="font-body text-body-sm text-on-surface-variant tabular-nums mt-0.5 capitalize">
                  {formatDeparture(activeDriverRide.departure_time)} • {activeDriverRide.vehicles?.vehicle_type || 'car'} ({activeDriverRide.vehicles?.vehicle_number}) • {activeDriverRide.available_seats} seat{activeDriverRide.available_seats === 1 ? '' : 's'} left • {activeDriverRide.price_per_seat > 0 ? `₹${activeDriverRide.price_per_seat}/seat` : 'Free'}
                </p>
              </div>
            </div>

            <span className={`px-2.5 py-1 rounded-full font-label text-label-md shrink-0 w-fit ${
              (RIDE_STATUS_BADGE[activeDriverRide.status] || RIDE_STATUS_BADGE.posted).cls
            }`}>
              {(RIDE_STATUS_BADGE[activeDriverRide.status] || RIDE_STATUS_BADGE.posted).label}
            </span>
          </div>

          {activeDriverRide.status === 'posted' && activeAcceptedRiders.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-label text-label-md text-on-surface-variant">Confirmed Riders:</span>
              {activeAcceptedRiders.map((rider) => (
                <button
                  key={rider.request_id}
                  type="button"
                  onClick={() => onOpenChat && onOpenChat({
                    rideId: activeDriverRide.id,
                    partnerId: rider.rider_id,
                    partnerName: rider.name,
                    rideLabel: activeRouteLabel
                  })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface border border-outline text-on-surface hover:border-primary font-label text-label-md"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">chat_bubble</span>
                  <span>Chat with {rider.name}</span>
                </button>
              ))}
            </div>
          )}

          {activeDriverRides.length > 1 && (
            <div className="rounded-md bg-warning-container border border-warning/30 px-3 py-2 font-body text-body-sm text-on-warning-container">
              You have <strong className="font-label">{activeDriverRides.length} active rides</strong>. Complete or cancel all active rides below before offering a new one.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline/60">
            <div className="flex flex-wrap items-center gap-2">
              {incomingRequests.length > 0 && activeTab !== 'incoming' && (
                <button
                  type="button"
                  onClick={() => onSelectTab('incoming')}
                  className="px-3.5 py-2 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md"
                >
                  Review Queue ({incomingRequests.length})
                </button>
              )}
              <button
                type="button"
                disabled={cancellingId === activeDriverRide.id}
                onClick={() => handleCancelRide(activeDriverRide.id)}
                className="px-3.5 py-2 rounded-md bg-error-container text-on-error-container font-label text-label-md disabled:opacity-60"
              >
                {cancellingId === activeDriverRide.id ? 'Cancelling...' : 'Cancel Current Ride'}
              </button>
              {activeDriverRide.status === 'departed' && (
                <button
                  type="button"
                  onClick={() => setPickupsRideId(activeDriverRide.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">checklist</span>
                  <span>Pickups</span>
                </button>
              )}
            </div>

            {activeDriverRide.status === 'posted' && activeAcceptedRiders.length > 0 && (
              <button
                type="button"
                disabled={departingId === activeDriverRide.id}
                onClick={() => handleDepart(activeDriverRide)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">play_arrow</span>
                <span>{departingId === activeDriverRide.id ? 'Starting...' : "Start Ride (I'm Departing)"}</span>
              </button>
            )}

            {activeDriverRide.status === 'departed' && (
              confirmCompleteId === activeDriverRide.id ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={completingId === activeDriverRide.id}
                    onClick={() => handleCompleteRide(activeDriverRide)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-success text-on-success hover:bg-primary-hover font-label text-label-lg disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                    <span>{completingId === activeDriverRide.id ? 'Completing...' : 'Confirm Complete'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={completingId === activeDriverRide.id}
                    onClick={() => setConfirmCompleteId(null)}
                    className="px-3 py-2 rounded-md bg-surface border border-outline text-on-surface font-label text-label-md"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmCompleteId(activeDriverRide.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-success text-on-success hover:bg-primary-hover font-label text-label-lg"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                  <span>Complete Ride</span>
                </button>
              )
            )}
          </div>
        </section>
      )}

      {activeTab === 'offer' && (
        <section className="flex flex-col gap-6">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">Offer a Campus Ride</h1>
            <p className="font-body text-body-md text-on-surface-variant mt-0.5">
              Share empty seats along your route to or from GEHU Campus, Bell Road.
            </p>
          </div>

          {activeDriverRide ? (
            <div className="bg-surface border border-outline rounded-lg p-8 flex flex-col items-start gap-4">
              <div className="flex items-start gap-3">
                <span className="w-11 h-11 rounded-full bg-warning-container text-on-warning-container inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">lock</span>
                </span>
                <div>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    Finish or Cancel Your Current Ride First
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant mt-1">
                    You already have an active ride (<strong className="font-label text-on-surface">{activeRouteLabel}</strong>). Complete or cancel that ride before posting a new campus ride.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setRideFilter(activeDriverRide.status === 'departed' ? 'departed' : 'posted');
                    onSelectTab('offered');
                  }}
                  className="px-4 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
                >
                  Go to My Offered Rides
                </button>
                {incomingRequests.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('incoming')}
                    className="px-4 py-2.5 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md"
                  >
                    Incoming Queue ({incomingRequests.length})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {!isVerified && (
            <div className="bg-warning-container border border-warning/30 rounded-lg p-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="font-title text-title-md text-on-warning-container">Student ID Verification Required</p>
                <p className="font-body text-body-sm text-on-warning-container">
                  Only verified GEHU students can publish rides.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="px-4 py-2 rounded-md bg-warning text-on-warning font-label text-label-md shrink-0"
              >
                Verify Student ID
              </button>
            </div>
          )}

          {vehicles.length === 0 ? (
            <div className="bg-surface border border-outline rounded-lg p-8 text-center flex flex-col items-center gap-3">
              <span className="w-12 h-12 rounded-full bg-warning-container text-on-warning-container inline-flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">directions_car</span>
              </span>
              <h2 className="font-title text-title-md text-on-surface">Register a Vehicle First</h2>
              <p className="font-body text-body-md text-on-surface-variant max-w-md">
                Add your Car, Bike, or Scooty before offering a campus ride so seat capacity is derived accurately.
              </p>
              <button
                type="button"
                onClick={() => {
                  onSelectTab('vehicles');
                  setShowAddVehicle(true);
                }}
                className="px-5 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
              >
                + Register Vehicle Now
              </button>
            </div>
          ) : (
            <form
              onSubmit={handlePublishRide}
              className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col gap-6"
            >

              {!profile?.dl_number && (
                <label className="flex flex-col gap-1.5 p-3.5 rounded-md bg-accent-blue-container border border-accent-blue/20">
                  <span className="font-label text-label-md text-on-accent-blue-container">
                    Driving License (DL) Number *
                  </span>
                  <input
                    type="text"
                    required
                    value={dlNumber}
                    onChange={(e) => setDlNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. UK0720220048192"
                    className="w-full rounded-md border border-outline bg-surface px-3.5 py-2 font-mono text-mono-sm uppercase focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                  <span className="font-body text-body-sm text-on-accent-blue-container">
                    Saved once to your profile per GEHU carpool safety guidelines.
                  </span>
                </label>
              )}

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface">Select Vehicle</span>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTab('vehicles');
                      setShowAddVehicle(true);
                    }}
                    className="font-label text-label-md text-primary hover:underline"
                  >
                    + Add Vehicle
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {vehicles.map((v) => {
                    const isSel = selectedVehicle?.id === v.id;
                    const isTwo = v.vehicle_type !== 'car';
                    return (
                      <label
                        key={v.id}
                        className={`p-card-pad rounded-lg border cursor-pointer flex items-center justify-between gap-3 ${
                          isSel
                            ? 'border-primary bg-primary-container/40'
                            : 'border-outline bg-surface hover:border-outline-strong'
                        }`}
                      >
                        <input
                          type="radio"
                          name="vehicle"
                          checked={isSel}
                          onChange={() => handleSelectVehicle(v)}
                          className="sr-only"
                        />
                        <div className="flex items-center gap-3">
                          <span className={`w-10 h-10 rounded-md inline-flex items-center justify-center ${
                            isSel ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container text-on-surface'
                          }`}>
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                              {isTwo ? 'two_wheeler' : 'directions_car'}
                            </span>
                          </span>
                          <div>
                            <p className="font-title text-title-md text-on-surface capitalize">{v.vehicle_type}</p>
                            <p className="font-mono text-mono-sm text-on-surface-variant">{v.vehicle_number}</p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-surface-container text-on-surface font-label text-label-md tabular-nums">
                          Max {v.seat_capacity} seat{v.seat_capacity > 1 ? 's' : ''}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="font-label text-label-md text-on-surface">Commute Direction</span>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-md bg-surface-container border border-outline">
                  <button
                    type="button"
                    onClick={() => setCommuteDirection('to_campus')}
                    className={`py-2.5 px-3 rounded-sm font-label text-label-md ${
                      commuteDirection === 'to_campus'
                        ? 'bg-surface text-on-surface shadow-sm'
                        : 'text-on-surface-variant'
                    }`}
                  >
                    Towards GEHU Campus
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommuteDirection('from_campus')}
                    className={`py-2.5 px-3 rounded-sm font-label text-label-md ${
                      commuteDirection === 'from_campus'
                        ? 'bg-surface text-on-surface shadow-sm'
                        : 'text-on-surface-variant'
                    }`}
                  >
                    From GEHU Campus
                  </button>
                </div>
                <p className="font-body text-body-sm text-primary font-label">
                  {commuteDirection === 'to_campus'
                    ? 'Fixed destination: Graphic Era Hill University (GEHU), Bell Road, Clement Town'
                    : 'Fixed origin: Graphic Era Hill University (GEHU), Bell Road, Clement Town'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <LocationAutocomplete
                  iconName="location_on"
                  label={commuteDirection === 'to_campus' ? 'Origin Landmark (Dehradun)' : 'Dropoff Corridor Landmark (Dehradun)'}
                  placeholder="Search Dehradun landmark..."
                  value={selectedPlace}
                  onSelect={setSelectedPlace}
                />
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Departure Date &amp; Time</span>
                  <input
                    type="datetime-local"
                    required
                    min={getMinDateTime()}
                    value={departureTime}
                    onChange={(e) => setDepartureTime(e.target.value)}
                    className="w-full rounded-md border border-outline bg-surface px-3.5 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Available Seats</span>
                  <select
                    value={availableSeats}
                    onChange={(e) => setAvailableSeats(e.target.value)}
                    className="w-full rounded-md border border-outline bg-surface px-3.5 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  >
                    {Array.from({ length: selectedVehicle?.seat_capacity || 1 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n} seat{n > 1 ? 's' : ''}</option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-md text-on-surface">Fuel Share (₹ / seat)</span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isFreeRide}
                        onChange={(e) => setIsFreeRide(e.target.checked)}
                        className="rounded-sm border-outline-strong text-primary focus:ring-primary"
                      />
                      <span className="font-label text-label-sm text-on-surface-variant">Free Ride</span>
                    </label>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max="200"
                    step="5"
                    disabled={isFreeRide}
                    value={isFreeRide ? '0' : pricePerSeat}
                    onChange={(e) => setPricePerSeat(e.target.value)}
                    className="w-full rounded-md border border-outline bg-surface px-3.5 py-2.5 text-body-md text-on-surface tabular-nums disabled:bg-surface-container focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Mutual Gender Preference</span>
                  <select
                    value={genderPref}
                    onChange={(e) => setGenderPref(e.target.value)}
                    className="w-full rounded-md border border-outline bg-surface px-3.5 py-2.5 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  >
                    <option value="no_preference">No Preference</option>
                    <option value="same_gender_only">Same Gender Only</option>
                  </select>
                </label>
              </div>

              {!isFreeRide && (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">
                    UPI ID for Post-Ride Settlement (Optional)
                  </span>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourname@okicici"
                    className="w-full rounded-md border border-outline bg-surface px-3.5 py-2.5 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </label>
              )}

              {postError && (
                <div className="rounded-md bg-error-container border border-error/20 p-3 text-on-error-container font-body text-body-sm">
                  {postError}
                </div>
              )}

              <button
                type="submit"
                disabled={posting}
                className="w-full sm:w-fit inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">publish</span>
                <span>{posting ? 'Publishing...' : 'Publish Campus Ride'}</span>
              </button>
            </form>
          )}
            </>
          )}
        </section>
      )}

      {activeTab === 'incoming' && (
        <section className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface">Incoming Requests</h1>
              <p className="font-body text-body-md text-on-surface-variant mt-0.5">
                Atomic first-accept-wins: accepting immediately reserves the seat.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                setRefreshingIncoming(true);
                if (onRefreshIncoming) await onRefreshIncoming();
                setRefreshingIncoming(false);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md"
            >
              <span className={`material-symbols-outlined text-[18px] ${refreshingIncoming ? 'animate-spin' : ''}`} aria-hidden="true">
                refresh
              </span>
              <span>Refresh</span>
            </button>
          </div>

          {incomingRequests.length === 0 ? (
            <div className="bg-surface border border-outline rounded-lg p-8 text-center">
              <span className="material-symbols-outlined text-[32px] text-on-surface-muted" aria-hidden="true">inbox</span>
              <p className="font-title text-title-md text-on-surface mt-2">No pending rider requests</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                When GEHU students request seats on your posted rides, they will appear here in real time.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {incomingRequests.map((rq) => {
                const busy = respondingId === rq.id;
                const noShows = rq.rider?.no_show_count || 0;
                return (
                  <article
                    key={rq.id}
                    className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-title text-title-md text-on-surface">{rq.rider?.name || 'GEHU Student'}</h2>
                        <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface font-label text-label-md tabular-nums">
                          {Number(rq.rider?.composite_rating ?? 5.0).toFixed(1)} ★
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                          Verified
                        </span>
                        {noShows > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-error-container text-on-error-container font-label text-label-sm tabular-nums">
                            {noShows} No-Show{noShows > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-md text-on-surface-variant">
                        {rq.rider?.course || 'Student'}
                        {rq.rider?.branch ? ` • ${rq.rider.branch}` : ''}
                        {rq.rider?.year ? ` • Year ${rq.rider.year}` : ''} • {rq.ride?.origin_address_text || 'Campus Ride'}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                        {formatDeparture(rq.ride?.departure_time)} • {rq.ride?.available_seats ?? 0} seat{rq.ride?.available_seats === 1 ? '' : 's'} left
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRespond(rq.id, 'declined')}
                        className="px-4 py-2 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-lg disabled:opacity-60"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRespond(rq.id, 'accepted')}
                        className="px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg disabled:opacity-60"
                      >
                        {busy ? 'Processing...' : 'Accept Seat'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeTab === 'offered' && (
        <section className="flex flex-col gap-5">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">My Offered Rides</h1>
            <p className="font-body text-body-md text-on-surface-variant mt-0.5">
              Manage accepted passengers, pre-departure chats, and ride departures.
            </p>
          </div>

          <div role="tablist" aria-label="Offered rides filter" className="inline-flex flex-wrap items-center gap-1 p-1 rounded-md bg-surface-container border border-outline w-fit">
            {[
              { id: 'posted', label: 'Active / Posted' },
              { id: 'departed', label: 'In Progress' },
              { id: 'completed', label: 'Completed' },
              { id: 'cancelled', label: 'Cancelled' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={rideFilter === t.id}
                onClick={() => setRideFilter(t.id)}
                className={`px-3.5 py-1.5 rounded-sm font-label text-label-md ${
                  rideFilter === t.id ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {filteredRides.length === 0 ? (
            <div className="bg-surface border border-outline rounded-lg p-8 text-center">
              <span className="material-symbols-outlined text-[32px] text-on-surface-muted" aria-hidden="true">route</span>
              <p className="font-title text-title-md text-on-surface mt-2">No {rideFilter} rides</p>
              {rideFilter === 'posted' && (
                <button
                  type="button"
                  onClick={() => onSelectTab('offer')}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-on-primary font-label text-label-md"
                >
                  Offer a Ride
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {filteredRides.map((r) => {
                const badge = RIDE_STATUS_BADGE[r.status] || RIDE_STATUS_BADGE.posted;
                const acceptedRiders = r.accepted_riders || [];
                const isPast = new Date(r.departure_time) < new Date();
                const routeLabel = r.origin_address_text?.includes('→')
                  ? r.origin_address_text
                  : `${r.origin_address_text} → GEHU Campus`;

                return (
                  <article key={r.id} className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-4">
                    <header className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-title text-title-md text-on-surface">{routeLabel}</p>
                        <p className="font-body text-body-sm text-on-surface-variant tabular-nums mt-0.5 capitalize">
                          {formatDeparture(r.departure_time)} • {r.vehicles?.vehicle_type || 'car'} ({r.vehicles?.vehicle_number}) • {r.available_seats} seat{r.available_seats === 1 ? '' : 's'} remaining • {r.price_per_seat > 0 ? `₹${r.price_per_seat}/seat` : 'Free'}
                        </p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full font-label text-label-md shrink-0 ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </header>

                    {r.status === 'posted' && acceptedRiders.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-label text-label-md text-on-surface-variant">Accepted:</span>
                        {acceptedRiders.map((rider) => (
                          <button
                            key={rider.request_id}
                            type="button"
                            onClick={() => onOpenChat && onOpenChat({
                              rideId: r.id,
                              partnerId: rider.rider_id,
                              partnerName: rider.name,
                              rideLabel: routeLabel
                            })}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label text-label-md transition-colors duration-state-change"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">chat_bubble</span>
                            <span>Chat with {rider.name}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {r.status === 'departed' && (
                      <div className="flex flex-col gap-3">
                        <div className="rounded-md bg-accent-blue-container border border-accent-blue/20 p-3 font-body text-body-sm text-on-accent-blue-container">
                          Ride in progress — live GPS sharing is active for accepted passengers.
                        </div>
                        <footer className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={cancellingId === r.id}
                              onClick={() => handleCancelRide(r.id)}
                              className="px-4 py-2 rounded-md bg-error-container text-on-error-container font-label text-label-md disabled:opacity-60"
                            >
                              {cancellingId === r.id ? 'Cancelling...' : 'Cancel Ride'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPickupsRideId(r.id)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">checklist</span>
                              <span>Pickups</span>
                            </button>
                          </div>

                          {confirmCompleteId === r.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={completingId === r.id}
                                onClick={() => handleCompleteRide(r)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-success text-on-success hover:bg-primary-hover font-label text-label-lg disabled:opacity-60"
                              >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                                <span>{completingId === r.id ? 'Completing...' : 'Confirm Complete'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={completingId === r.id}
                                onClick={() => setConfirmCompleteId(null)}
                                className="px-3 py-2 rounded-md bg-surface border border-outline text-on-surface font-label text-label-md"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCompleteId(r.id)}
                              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-md bg-success text-on-success hover:bg-primary-hover font-label text-label-lg"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>
                              <span>Complete Ride</span>
                            </button>
                          )}
                        </footer>
                      </div>
                    )}

                    {r.status === 'posted' && (
                      <footer className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline">
                        <button
                          type="button"
                          disabled={cancellingId === r.id}
                          onClick={() => handleCancelRide(r.id)}
                          className="px-4 py-2 rounded-md bg-error-container text-on-error-container font-label text-label-lg disabled:opacity-60"
                        >
                          {cancellingId === r.id ? 'Cancelling...' : 'Cancel Ride'}
                        </button>

                        {acceptedRiders.length > 0 && (
                          <button
                            type="button"
                            disabled={departingId === r.id}
                            onClick={() => handleDepart(r)}
                            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg disabled:opacity-60"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">play_arrow</span>
                            <span>{departingId === r.id ? 'Starting...' : "Start Ride (I'm Departing)"}</span>
                          </button>
                        )}
                      </footer>
                    )}

                    {r.status === 'completed' && acceptedRiders.length > 0 && (
                      <footer className="pt-3 border-t border-outline flex justify-end">
                        <button
                          type="button"
                          onClick={() => onOpenSettlement && onOpenSettlement(r.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">star</span>
                          <span>Rate Passengers &amp; View Settlement</span>
                        </button>
                      </footer>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeTab === 'vehicles' && (
        <section className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface">My Vehicles</h1>
              <p className="font-body text-body-md text-on-surface-variant mt-0.5">
                Cars, bikes, and scooties registered to your driver profile.
              </p>
            </div>
            <button
              type="button"
              onClick={() => { setShowAddVehicle((prev) => !prev); setVehError(''); }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
              <span>{showAddVehicle ? 'Close Form' : 'Add Vehicle'}</span>
            </button>
          </div>

          {showAddVehicle && (
            <form
              onSubmit={handleAddVehicle}
              className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Vehicle Type</span>
                  <select
                    value={vehForm.vehicle_type}
                    onChange={(e) => {
                      const vt = e.target.value;
                      setVehForm((p) => ({
                        ...p,
                        vehicle_type: vt,
                        seat_capacity: vt === 'car' ? 4 : 1
                      }));
                    }}
                    className="rounded-md border border-outline bg-surface px-3 py-2 text-body-md"
                  >
                    <option value="car">Car</option>
                    <option value="bike">Bike</option>
                    <option value="scooty">Scooty</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Registration Number</span>
                  <input
                    type="text"
                    required
                    value={vehForm.vehicle_number}
                    onChange={(e) => setVehForm((p) => ({ ...p, vehicle_number: e.target.value.toUpperCase() }))}
                    placeholder="UK07 XX 1234"
                    className="rounded-md border border-outline bg-surface px-3 py-2 font-mono text-mono-sm uppercase"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface">Max Seats</span>
                  <input
                    type="number"
                    min="1"
                    max="8"
                    disabled={vehForm.vehicle_type !== 'car'}
                    value={vehForm.vehicle_type === 'car' ? vehForm.seat_capacity : 1}
                    onChange={(e) => setVehForm((p) => ({ ...p, seat_capacity: e.target.value }))}
                    className="rounded-md border border-outline bg-surface px-3 py-2 text-body-md tabular-nums disabled:bg-surface-container"
                  />
                </label>

                <button
                  type="submit"
                  disabled={savingVeh}
                  className="px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg disabled:opacity-60"
                >
                  {savingVeh ? 'Saving...' : 'Save Vehicle'}
                </button>
              </div>
              {vehError && (
                <p className="font-body text-body-sm text-error">{vehError}</p>
              )}
            </form>
          )}

          {vehicles.length === 0 ? (
            <div className="bg-surface border border-outline rounded-lg p-8 text-center">
              <span className="material-symbols-outlined text-[32px] text-on-surface-muted" aria-hidden="true">garage</span>
              <p className="font-title text-title-md text-on-surface mt-2">No vehicles registered yet</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                Click &ldquo;Add Vehicle&rdquo; above to register your car, bike, or scooty.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {vehicles.map((v) => {
                const isCar = v.vehicle_type === 'car';
                const isEditing = editingVehicleId === v.id;
                return (
                  <article key={v.id} className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-surface font-label text-label-sm capitalize">
                          {v.vehicle_type}
                        </span>
                        <h2 className="font-title text-title-md text-on-surface mt-1.5 font-mono">
                          {v.vehicle_number}
                        </h2>
                      </div>
                      <span className="font-label text-label-md text-primary tabular-nums">
                        {v.seat_capacity} seat{v.seat_capacity > 1 ? 's' : ''} max
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="flex items-center gap-2 pt-2 border-t border-outline">
                        <input
                          type="number"
                          min="1"
                          max="8"
                          value={editSeatVal}
                          onChange={(e) => setEditSeatVal(e.target.value)}
                          className="w-20 rounded-md border border-outline bg-surface px-2.5 py-1.5 text-body-md tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEditSeats(v)}
                          className="px-3 py-1.5 rounded-md bg-primary text-on-primary font-label text-label-md"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingVehicleId(null)}
                          className="px-3 py-1.5 rounded-md bg-surface border border-outline text-on-surface font-label text-label-md"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 pt-2 border-t border-outline">
                        {isCar ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingVehicleId(v.id);
                              setEditSeatVal(v.seat_capacity);
                            }}
                            className="px-3 py-1.5 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md"
                          >
                            Edit Seats
                          </button>
                        ) : (
                          <span className="font-body text-body-sm text-on-surface-muted mr-auto">
                            Fixed 1 pillion seat
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteVehicle(v)}
                          className="px-3 py-1.5 rounded-md bg-error-container text-on-error-container font-label text-label-md"
                        >
                          Delete Vehicle
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      <PickupsModal
        isOpen={Boolean(pickupsRideId)}
        onClose={() => setPickupsRideId(null)}
        rideId={pickupsRideId}
        onToast={onToast}
      />
    </main>
  );
}
