import React, { useState } from 'react';
import { api } from '../services/api';
import LocationAutocomplete from '../components/LocationAutocomplete';

function getInitials(name) {
  const parts = String(name || 'CP').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(name || 'CP').slice(0, 2).toUpperCase();
}

function formatPostedAgo(iso) {
  if (!iso) return 'Recently posted';
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `Posted ${mins} min${mins > 1 ? 's' : ''} ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `Posted ${hrs} hr${hrs > 1 ? 's' : ''} ago`;
  const days = Math.round(hrs / 24);
  return `Posted ${days} day${days > 1 ? 's' : ''} ago`;
}

function formatDeparture(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

const REQUEST_STATUS_BADGE = {
  pending:             { label: 'Pending',             cls: 'bg-warning-container text-on-warning-container' },
  accepted:            { label: 'Accepted',            cls: 'bg-success-container text-on-success-container' },
  declined:            { label: 'Declined',            cls: 'bg-error-container text-on-error-container' },
  expired:             { label: 'Expired',             cls: 'bg-surface-container text-on-surface-variant' },
  cancelled_by_rider:  { label: 'Cancelled by you',    cls: 'bg-surface-container text-on-surface-variant' },
  cancelled_by_driver: { label: 'Cancelled by driver', cls: 'bg-error-container text-on-error-container' },
  no_show:             { label: 'No Show',             cls: 'bg-error-container text-on-error-container' }
};

export default function RiderPage({
  activeTab,
  onSelectTab,
  profile,
  myRequests = [],
  onRefreshRequests,
  onOpenSettlement,
  onOpenChat,
  onOpenLiveTrack,
  onToast
}) {

  const [commuteDirection, setCommuteDirection] = useState('to_campus');
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [maxDetourKm, setMaxDetourKm] = useState(1.5);
  const [isFlexibleTime, setIsFlexibleTime] = useState(true);
  const [departureTime, setDepartureTime] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const [timeWindowMinutes, setTimeWindowMinutes] = useState(120);
  const [genderPref, setGenderPref] = useState('no_preference');

  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchData, setSearchData] = useState(null);
  const [showExcluded, setShowExcluded] = useState(false);
  const [requestingId, setRequestingId] = useState(null);

  const [tripFilter, setTripFilter] = useState('all');

  const confirmedActiveTrip = myRequests.find(
    (r) => r.status === 'accepted' && (r.ride?.status === 'posted' || r.ride?.status === 'departed')
  );

  const activeRequestedRideIds = new Set(
    myRequests
      .filter((r) => r.status === 'pending' || r.status === 'accepted')
      .map((r) => r.ride_id)
  );

  const runSearch = async ({ overrideGenderPref, overrideFlexibleTime } = {}) => {
    const activeGenderPref = overrideGenderPref || genderPref;
    const activeFlexible = overrideFlexibleTime !== undefined ? overrideFlexibleTime : isFlexibleTime;
    setSearchError('');

    if (!selectedPlace) {
      setSearchError('Search and select a matching Dehradun landmark from the suggestions first.');
      return;
    }

    setSearching(true);
    setShowExcluded(false);
    try {
      const qs = new URLSearchParams({
        pickup_address_text: selectedPlace.name,
        pickup_lat: String(selectedPlace.lat),
        pickup_lng: String(selectedPlace.lng),
        max_detour_meters: String(Math.round(maxDetourKm * 1000)),
        gender_preference: activeGenderPref,
        rider_gender: profile?.gender || 'male',
        commute_direction: commuteDirection,
        flexible_time: activeFlexible ? 'true' : 'false'
      });

      if (!activeFlexible && departureTime) {
        qs.append('departure_time', new Date(departureTime).toISOString());
        qs.append('time_window_minutes', String(timeWindowMinutes));
      }

      const res = await api.get(`/rides/search?${qs.toString()}`);
      if (res.success && res.data) {
        setSearchData(res.data);
        onToast && onToast(
          'Search Updated',
          `Found ${res.data.total_matches} campus match${res.data.total_matches === 1 ? '' : 'es'} near ${selectedPlace.name}.`
        );
      }
    } catch (err) {
      setSearchError(err.message || 'Failed to search rides.');
    } finally {
      setSearching(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    runSearch();
  };

  const handleRequestSeat = async (ride) => {
    setRequestingId(ride.id);
    try {
      await api.post('/requests', { ride_id: ride.id });
      onToast && onToast('Seat Request Sent', `Requested a seat with ${ride.driver?.name || 'Driver'}.`);
      if (onRefreshRequests) await onRefreshRequests();
    } catch (err) {
      onToast && onToast('Request Failed', err.message || 'Unable to request seat.', 'error');
    } finally {
      setRequestingId(null);
    }
  };

  const results = searchData?.results || [];
  const excludedRides = searchData?.gender_excluded_rides || [];
  const excludedCount = searchData?.excluded_by_gender_count || 0;
  const displayedMatches = showExcluded ? excludedRides : results;

  const filteredTrips = myRequests.filter((rq) => {
    if (tripFilter === 'all') return true;
    if (tripFilter === 'pending') return rq.status === 'pending';
    if (tripFilter === 'accepted') return rq.status === 'accepted' && rq.ride?.status !== 'completed';
    if (tripFilter === 'completed') return rq.status === 'accepted' && rq.ride?.status === 'completed';
    return ['declined', 'expired', 'cancelled_by_rider', 'cancelled_by_driver', 'no_show'].includes(rq.status);
  });

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 flex flex-col gap-6">

      <div className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-md bg-surface-container border border-outline">
        <button
          type="button"
          onClick={() => onSelectTab('find')}
          className={`py-2 px-3 rounded-sm font-label text-label-md ${
            activeTab === 'find' ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-variant'
          }`}
        >
          Find a Ride
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('trips')}
          className={`py-2 px-3 rounded-sm font-label text-label-md ${
            activeTab === 'trips' ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-variant'
          }`}
        >
          My Requests ({myRequests.length})
        </button>
      </div>

      {confirmedActiveTrip && (
        <section
          aria-label="Confirmed campus ride"
          className="bg-primary-container border border-primary/25 rounded-lg p-card-pad-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <span className="w-11 h-11 rounded-full bg-primary text-on-primary inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                {confirmedActiveTrip.ride?.status === 'departed' ? 'near_me' : 'event_available'}
              </span>
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-success" aria-hidden="true" />
                <span className="font-label text-label-md text-on-primary-container">
                  {confirmedActiveTrip.ride?.status === 'departed'
                    ? (confirmedActiveTrip.arrived_at ? 'Driver Arrived at Pickup' : 'In Transit • Live GPS')
                    : 'Your Seat is Confirmed'}
                </span>
              </div>
              <p className="font-headline text-headline-md text-on-surface mt-0.5">
                {confirmedActiveTrip.ride?.origin_address_text || 'Campus Commute'}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant tabular-nums mt-0.5">
                Driver: <strong className="font-label text-on-surface">{confirmedActiveTrip.driver?.name || 'Campus Peer'}</strong> • {formatDeparture(confirmedActiveTrip.ride?.departure_time)} • {confirmedActiveTrip.ride?.price_per_seat > 0 ? `₹${confirmedActiveTrip.ride.price_per_seat} fuel share` : 'Free ride'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {confirmedActiveTrip.ride?.status === 'posted' && onOpenChat && (
              <button
                type="button"
                onClick={() => onOpenChat({
                  rideId: confirmedActiveTrip.ride_id,
                  partnerId: confirmedActiveTrip.ride.driver_id,
                  partnerName: confirmedActiveTrip.driver?.name,
                  rideLabel: confirmedActiveTrip.ride.origin_address_text
                })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chat_bubble</span>
                <span>Chat with Driver</span>
              </button>
            )}
            {confirmedActiveTrip.ride?.status === 'departed' && onOpenLiveTrack && (
              <button
                type="button"
                onClick={() => onOpenLiveTrack(confirmedActiveTrip)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">my_location</span>
                <span>Track Live</span>
              </button>
            )}
            {activeTab !== 'trips' && (
              <button
                type="button"
                onClick={() => onSelectTab('trips')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md"
              >
                <span>Open My Trips</span>
              </button>
            )}
          </div>
        </section>
      )}

      {activeTab === 'find' && (
        <section className="flex flex-col gap-6">
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">Find a Campus Ride</h1>
            <p className="font-body text-body-md text-on-surface-variant mt-0.5">
              Every match is anchored to GEHU Campus, Bell Road, Clement Town.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

            <form
              onSubmit={handleSearchSubmit}
              className="lg:col-span-5 bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col gap-5"
            >

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Commute Direction</span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-surface-container border border-outline">
                  {[
                    { id: 'to_campus', label: 'To GEHU' },
                    { id: 'from_campus', label: 'From GEHU' },
                    { id: 'all', label: 'All Routes' }
                  ].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setCommuteDirection(d.id)}
                      className={`py-2 px-2 rounded-sm font-label text-label-md transition-colors duration-state-change ${
                        commuteDirection === d.id
                          ? 'bg-surface text-on-surface shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <LocationAutocomplete
                label={commuteDirection === 'from_campus' ? 'Your Dropoff Landmark (Dehradun)' : 'Your Pickup Landmark (Dehradun)'}
                placeholder="Search Dehradun landmark, chowk, or road..."
                value={selectedPlace}
                onSelect={setSelectedPlace}
              />

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="detour-slider" className="font-label text-label-md text-on-surface">
                    Corridor Detour Tolerance
                  </label>
                  <span className="font-label text-label-md text-primary tabular-nums">
                    {maxDetourKm.toFixed(1)} km
                  </span>
                </div>
                <input
                  id="detour-slider"
                  type="range"
                  min="0.5"
                  max="3.0"
                  step="0.5"
                  value={maxDetourKm}
                  onChange={(e) => setMaxDetourKm(parseFloat(e.target.value))}
                  className="w-full accent-primary cursor-pointer"
                />
                <div className="flex justify-between font-body text-body-sm text-on-surface-variant">
                  <span>0.5 km (Strict)</span>
                  <span>1.5 km (Standard)</span>
                  <span>3.0 km (Max)</span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <label className="inline-flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFlexibleTime}
                    onChange={(e) => setIsFlexibleTime(e.target.checked)}
                    className="rounded-sm border-outline-strong text-primary focus:ring-primary"
                  />
                  <span className="font-label text-label-md text-on-surface">
                    Show all upcoming rides (Flexible timing)
                  </span>
                </label>
                {!isFlexibleTime && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="datetime-local"
                      value={departureTime}
                      onChange={(e) => setDepartureTime(e.target.value)}
                      required
                      className="w-full rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                    <select
                      aria-label="Departure time tolerance window"
                      value={timeWindowMinutes}
                      onChange={(e) => setTimeWindowMinutes(Number(e.target.value))}
                      className="w-full rounded-md border border-outline bg-surface px-3 py-2 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                    >
                      <option value={60}>Within ±1 hr</option>
                      <option value={120}>Within ±2 hrs</option>
                      <option value={180}>Within ±3 hrs</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Mutual Gender Safety Filter</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'no_preference', label: 'Any Gender' },
                    { id: 'same_gender_only', label: 'Same Gender Only' }
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md border cursor-pointer font-label text-label-md ${
                        genderPref === opt.id
                          ? 'border-primary bg-primary-container text-on-primary-container'
                          : 'border-outline bg-surface text-on-surface-variant'
                      }`}
                    >
                      <input
                        type="radio"
                        name="gender_filter"
                        value={opt.id}
                        checked={genderPref === opt.id}
                        onChange={() => setGenderPref(opt.id)}
                        className="sr-only"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Applies bidirectionally: both rider and driver preferences must match.
                </p>
              </div>

              {searchError && (
                <div className="rounded-md bg-error-container border border-error/20 p-3 text-on-error-container font-body text-body-sm">
                  {searchError}
                </div>
              )}

              <button
                type="submit"
                disabled={searching}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">search</span>
                <span>{searching ? 'Matching Rides...' : 'Find Matching Rides'}</span>
              </button>
            </form>

            <div className="lg:col-span-7 flex flex-col gap-4">
              {!searchData ? (
                <div className="bg-surface border border-outline rounded-lg p-8 text-center flex flex-col items-center gap-2">
                  <span className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center">
                    <span className="material-symbols-outlined text-[24px]" aria-hidden="true">commute</span>
                  </span>
                  <h2 className="font-title text-title-md text-on-surface mt-1">Search Dehradun Corridors</h2>
                  <p className="font-body text-body-md text-on-surface-variant max-w-md">
                    Type your Dehradun pickup or dropoff landmark on the left, choose an exact match from the map list, and discover verified GEHU riders &amp; drivers along your route.
                  </p>
                </div>
              ) : (
                <>

                  {excludedCount > 0 && (
                    <div className="bg-warning-container border border-warning/30 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span className="material-symbols-outlined text-[18px] text-on-warning-container mt-0.5" aria-hidden="true">shield</span>
                        <p className="font-body text-body-sm text-on-warning-container">
                          <strong className="font-label">{excludedCount} ride{excludedCount > 1 ? 's' : ''}</strong> excluded by mutual gender safety filtering.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {results.length === 0 && excludedRides.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowExcluded((prev) => !prev)}
                            className="px-2.5 py-1 rounded-sm bg-surface text-on-warning-container border border-warning/40 font-label text-label-md hover:bg-surface-subtle"
                          >
                            {showExcluded ? 'Hide Excluded' : 'View Excluded'}
                          </button>
                        )}
                        {genderPref === 'same_gender_only' && (
                          <button
                            type="button"
                            onClick={() => {
                              setGenderPref('no_preference');
                              runSearch({ overrideGenderPref: 'no_preference' });
                            }}
                            className="px-2.5 py-1 rounded-sm bg-surface text-on-surface border border-outline font-label text-label-md hover:bg-surface-subtle"
                          >
                            Adjust to Any Gender
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {displayedMatches.length === 0 ? (
                    <div className="bg-surface border border-outline rounded-lg p-8 text-center flex flex-col items-center gap-3">
                      <span className="material-symbols-outlined text-[32px] text-on-surface-muted" aria-hidden="true">directions_car</span>
                      <div>
                        <p className="font-title text-title-md text-on-surface">
                          {searchData.strict_time_applied
                            ? `No active rides matched within ±${Math.round((searchData.time_window_minutes || 120) / 60)} hr(s) of your selected time`
                            : `No active rides matched within ${maxDetourKm.toFixed(1)} km`}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant mt-1">
                          {searchData.strict_time_applied && searchData.other_times_count > 0
                            ? `${searchData.other_times_count} route-compatible ride${searchData.other_times_count > 1 ? 's' : ''} available at other upcoming times.`
                            : 'Try increasing your corridor detour tolerance up to 3.0 km or switching to All Routes.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {searchData.strict_time_applied && searchData.other_times_count > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsFlexibleTime(true);
                              runSearch({ overrideFlexibleTime: true });
                            }}
                            className="px-4 py-2 rounded-md bg-primary text-on-primary font-label text-label-md"
                          >
                            Show All Upcoming Times
                          </button>
                        )}
                        {maxDetourKm < 3.0 && (
                          <button
                            type="button"
                            onClick={() => setMaxDetourKm(3.0)}
                            className="px-4 py-2 rounded-md bg-primary-container text-on-primary-container font-label text-label-md"
                          >
                            Set Detour to 3.0 km
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    displayedMatches.map((ride, idx) => {
                      const isRequested = activeRequestedRideIds.has(ride.id);
                      const isOwn = Boolean(ride.is_own_ride);
                      const scorePct = Math.round((ride.final_score || 0) * 100);
                      const isTwoWheeler = ride.vehicle?.vehicle_type !== 'car';

                      return (
                        <article
                          key={ride.id}
                          className={`rounded-lg p-card-pad flex flex-col gap-4 border transition-colors duration-state-change ${
                            isOwn
                              ? 'bg-surface-subtle border-outline'
                              : 'bg-surface border-outline hover:border-outline-strong'
                          }`}
                        >
                          <header className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md tabular-nums ${
                                idx === 0 && !showExcluded
                                  ? 'bg-primary-container text-on-primary-container'
                                  : 'bg-surface-container text-on-surface'
                              }`}>
                                {showExcluded ? 'Excluded by Gender Filter' : `#${idx + 1} ${idx === 0 ? 'Best Match' : 'Match'}`}
                              </span>
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-md tabular-nums">
                                Score: {scorePct}% ({ride.match_quality})
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface font-label text-label-md">
                              {ride.commute_direction === 'from_campus' ? '← From GEHU Campus' : '→ To GEHU Campus'}
                            </span>
                          </header>

                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <span className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center font-label text-label-lg">
                                {getInitials(ride.driver?.name)}
                              </span>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <p className="font-title text-title-md text-on-surface">
                                    {ride.driver?.name || 'GEHU Peer'}
                                  </p>
                                  <span className="material-symbols-outlined text-[16px] text-primary" aria-label="Verified Student">
                                    verified
                                  </span>
                                </div>
                                <p className="font-body text-body-sm text-on-surface-variant">
                                  {ride.driver?.course || 'Student'}
                                  {ride.driver?.branch ? ` ${ride.driver.branch}` : ''} • {ride.driver?.completed_rides_count || 0} rides completed
                                </p>
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-subtle border border-outline font-label text-label-md text-on-surface tabular-nums">
                              {Number(ride.driver?.composite_rating ?? 5.0).toFixed(1)} ★
                            </span>
                          </div>

                          <div className="p-3 rounded-md bg-surface-subtle border border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <p className="font-label text-label-lg text-on-surface">
                                {ride.commute_direction === 'from_campus'
                                  ? ride.origin_address_text
                                  : `${ride.origin_address_text} → GEHU Campus`}
                              </p>
                              <p className="font-body text-body-sm text-primary font-label tabular-nums">
                                Detour: {ride.detour_distance_km || '0.0 km'} along route
                              </p>
                            </div>
                            <div className="sm:text-right">
                              <p className="font-label text-label-lg text-on-surface tabular-nums">
                                {formatDeparture(ride.departure_time)}
                              </p>
                              <p className="font-body text-body-sm text-on-surface-variant">
                                {formatPostedAgo(ride.posted_at)}
                              </p>
                            </div>
                          </div>

                          <footer className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <div className="flex items-center gap-2 text-on-surface-variant">
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                {isTwoWheeler ? 'two_wheeler' : 'directions_car'}
                              </span>
                              <span className="font-body text-body-md tabular-nums capitalize">
                                {ride.vehicle?.vehicle_type || 'car'} • {ride.vehicle?.vehicle_number || 'Campus'} • {ride.available_seats} seat{ride.available_seats > 1 ? 's' : ''} left
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-headline text-headline-md text-on-surface tabular-nums">
                                {ride.is_free ? 'Free' : `₹${ride.price_per_seat}`}
                                {!ride.is_free && <span className="font-body text-body-sm text-on-surface-variant"> / seat</span>}
                              </span>

                              {isOwn ? (
                                <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-surface-container text-on-surface font-label text-label-md">
                                  Your Offered Ride
                                </span>
                              ) : showExcluded ? (
                                <span className="inline-flex items-center px-3 py-1.5 rounded-md bg-warning-container text-on-warning-container font-label text-label-md">
                                  Gender Restricted
                                </span>
                              ) : isRequested ? (
                                <button
                                  type="button"
                                  disabled
                                  className="inline-flex items-center justify-center px-4 py-2 rounded-md bg-success-container text-on-success-container font-label text-label-lg cursor-default"
                                >
                                  Requested ✓
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={requestingId === ride.id}
                                  onClick={() => handleRequestSeat(ride)}
                                  className="inline-flex items-center justify-center px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
                                >
                                  {requestingId === ride.id ? 'Sending...' : 'Request Seat'}
                                </button>
                              )}
                            </div>
                          </footer>
                        </article>
                      );
                    })
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {activeTab === 'trips' && (
        <section className="flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="font-headline text-headline-lg text-on-surface">My Requests &amp; Trips</h1>
              <p className="font-body text-body-md text-on-surface-variant mt-0.5">
                Track live arrivals, pre-departure chats, and post-ride UPI settlements.
              </p>
            </div>
          </div>

          <div role="tablist" aria-label="Trip status filter" className="inline-flex flex-wrap items-center gap-1 p-1 rounded-md bg-surface-container border border-outline w-fit">
            {[
              { id: 'all', label: 'All' },
              { id: 'pending', label: 'Pending' },
              { id: 'accepted', label: 'Accepted' },
              { id: 'completed', label: 'Completed' },
              { id: 'past', label: 'Cancelled / Past' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tripFilter === t.id}
                onClick={() => setTripFilter(t.id)}
                className={`px-3.5 py-1.5 rounded-sm font-label text-label-md transition-colors duration-state-change ${
                  tripFilter === t.id
                    ? 'bg-surface text-on-surface shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {filteredTrips.length === 0 ? (
            <div className="bg-surface border border-outline rounded-lg p-8 text-center">
              <span className="material-symbols-outlined text-[32px] text-on-surface-muted" aria-hidden="true">confirmation_number</span>
              <p className="font-title text-title-md text-on-surface mt-2">No matching ride requests</p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                Search for campus commutes in Find a Ride to send up to 5 parallel seat requests.
              </p>
              <button
                type="button"
                onClick={() => onSelectTab('find')}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-on-primary font-label text-label-md"
              >
                <span>Find a Ride</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTrips.map((rq) => {
                const canChat = rq.status === 'accepted' && rq.ride?.status === 'posted';
                const canTrack = rq.status === 'accepted' && rq.ride?.status === 'departed';
                const isCompleted = rq.status === 'accepted' && rq.ride?.status === 'completed';

                let badge = REQUEST_STATUS_BADGE[rq.status] || { label: rq.status, cls: 'bg-surface-container text-on-surface-variant' };
                if (canTrack) {
                  badge = rq.arrived_at
                    ? { label: 'Driver Arrived', cls: 'bg-warning-container text-on-warning-container' }
                    : { label: 'In Transit', cls: 'bg-primary-container text-on-primary-container' };
                } else if (isCompleted) {
                  badge = { label: 'Completed', cls: 'bg-success-container text-on-success-container' };
                }

                return (
                  <article key={rq.id} className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-4">
                    <header className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-title text-title-md text-on-surface">
                          {rq.ride?.origin_address_text || 'Ride unavailable'}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant tabular-nums mt-0.5">
                          Driver: {rq.driver?.name || 'Campus Peer'} • {formatDeparture(rq.ride?.departure_time)}
                        </p>
                      </div>
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full font-label text-label-md shrink-0 ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </header>

                    {canTrack && rq.arrived_at && (
                      <div className="rounded-md bg-warning-container border border-warning/30 p-3 flex items-start gap-2">
                        <span className="material-symbols-outlined text-[18px] text-on-warning-container mt-0.5" aria-hidden="true">
                          notifications_active
                        </span>
                        <p className="font-body text-body-sm text-on-warning-container">
                          Your driver is waiting at the pickup point. Please head there now.
                        </p>
                      </div>
                    )}

                    {rq.status === 'no_show' && (
                      <div className="rounded-md bg-error-container border border-error/20 p-3 flex items-start gap-2">
                        <span className="material-symbols-outlined text-[18px] text-on-error-container mt-0.5" aria-hidden="true">warning</span>
                        <p className="font-body text-body-sm text-on-error-container">
                          Marked as No Show. Repeated no-shows reduce your campus reliability score.
                        </p>
                      </div>
                    )}

                    {canChat && (
                      <p className="font-body text-body-md text-on-surface-variant">
                        Seat confirmed. Coordinate exact pickup landmark with {rq.driver?.name || 'driver'} before departure.
                      </p>
                    )}

                    <footer className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline mt-auto">
                      <span className="font-label text-label-md text-on-surface-variant tabular-nums">
                        {rq.ride?.price_per_seat > 0 ? `₹${rq.ride.price_per_seat} fuel share` : 'Free favor ride'}
                      </span>

                      {canChat && (
                        <button
                          type="button"
                          onClick={() => onOpenChat && onOpenChat({
                            rideId: rq.ride_id,
                            partnerId: rq.ride.driver_id,
                            partnerName: rq.driver?.name,
                            rideLabel: rq.ride.origin_address_text
                          })}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label text-label-lg transition-colors duration-state-change"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chat_bubble</span>
                          <span>Chat with Driver</span>
                        </button>
                      )}

                      {canTrack && (
                        <button
                          type="button"
                          onClick={() => onOpenLiveTrack && onOpenLiveTrack(rq)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">my_location</span>
                          <span>Track Ride Live</span>
                        </button>
                      )}

                      {isCompleted && (
                        <button
                          type="button"
                          onClick={() => onOpenSettlement && onOpenSettlement(rq.ride_id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">qr_code_2</span>
                          <span>
                            {rq.ride?.price_per_seat > 0 ? 'Pay via UPI & Rate Driver' : 'Rate Driver'}
                          </span>
                        </button>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

    </main>
  );
}
