import React from 'react';

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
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

export default function HomePage({
  user,
  profile,
  myRequests = [],
  incomingRequests = [],
  myRides = [],
  onNavigate,
  onOpenChat,
  onOpenLiveTrack,
  onToast
}) {
  const firstName = profile?.name ? profile.name.split(' ')[0] : (user?.email?.split('@')[0] || 'Student');
  const isVerified = profile?.verification_status === 'verified';
  const trustScore = Number(profile?.composite_rating ?? 5.0).toFixed(1);
  const completedCount = profile?.completed_rides_count ?? 0;
  const noShowCount = profile?.no_show_count ?? 0;

  const activePendingCount = myRequests.filter((r) => r.status === 'pending').length;

  const activeRiderTrip = myRequests.find(
    (r) => r.status === 'accepted' && (r.ride?.status === 'posted' || r.ride?.status === 'departed')
  );

  const activeDriverRide = myRides.find(
    (r) => r.status === 'posted' || r.status === 'departed'
  );

  const handleOfferClick = () => {
    if (!isVerified) {
      onToast && onToast('ID Verification Required', 'Please upload your GEHU Student ID card before offering a ride.', 'warning');
      onNavigate('auth');
      return;
    }
    if (activeDriverRide) {
      onNavigate('driver', 'offered');
      return;
    }
    onNavigate('driver', 'offer');
  };

  return (
    <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 lg:pb-10 flex flex-col gap-6">

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            {getGreeting()}, {firstName}
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-0.5">
            {profile?.course || 'GEHU Student'}
            {profile?.branch ? ` • ${profile.branch}` : ''}
            {profile?.semester ? ` • Semester ${profile.semester}` : ''} • Ready for your campus commute
          </p>
        </div>
      </div>

      {!isVerified && (
        <div className={`rounded-lg p-card-pad flex flex-col sm:flex-row sm:items-center justify-between gap-4 border ${
          profile?.verification_status === 'rejected'
            ? 'bg-error-container border-error/25'
            : 'bg-warning-container border-warning/30'
        }`}>
          <div className="flex items-start gap-3">
            <span className={`material-symbols-outlined text-[22px] mt-0.5 ${
              profile?.verification_status === 'rejected' ? 'text-on-error-container' : 'text-on-warning-container'
            }`} aria-hidden="true">badge</span>
            <div>
              <h2 className={`font-title text-title-md ${
                profile?.verification_status === 'rejected' ? 'text-on-error-container' : 'text-on-warning-container'
              }`}>
                {profile?.verification_status === 'rejected'
                  ? 'Student ID Verification Declined'
                  : profile?.id_card_image_url
                    ? 'Student ID Verification Under Review'
                    : 'Student ID Verification Required'}
              </h2>
              <p className={`font-body text-body-md ${
                profile?.verification_status === 'rejected' ? 'text-on-error-container' : 'text-on-warning-container'
              }`}>
                {profile?.verification_status === 'rejected'
                  ? 'Please upload a clearer photo of your GEHU Student ID card to re-submit for approval.'
                  : profile?.id_card_image_url
                    ? 'Your GEHU ID card is under review. You can browse rides while Offer a Ride unlocks upon approval.'
                    : 'Upload your GEHU ID card to unlock Offer a Ride and build peer trust.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md font-label text-label-lg shrink-0 ${
              profile?.verification_status === 'rejected'
                ? 'bg-error text-on-error'
                : 'bg-warning text-on-warning'
            }`}
          >
            <span>
              {profile?.verification_status === 'rejected'
                ? 'Re-upload ID Card'
                : profile?.id_card_image_url
                  ? 'View ID Status'
                  : 'Upload ID Card'}
            </span>
          </button>
        </div>
      )}

      {activeRiderTrip && (
        <section
          aria-label="Confirmed rider trip"
          className="bg-primary-container border border-primary/25 rounded-lg p-card-pad-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <span className="w-11 h-11 rounded-full bg-primary text-on-primary inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                {activeRiderTrip.ride?.status === 'departed' ? 'near_me' : 'event_available'}
              </span>
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-success" aria-hidden="true" />
                <span className="font-label text-label-md text-on-primary-container">
                  {activeRiderTrip.ride?.status === 'departed'
                    ? (activeRiderTrip.arrived_at ? 'Driver Arrived at Pickup' : 'Active Trip • Live Tracking')
                    : 'Confirmed Campus Ride • Seat Reserved'}
                </span>
              </div>
              <p className="font-headline text-headline-md text-on-surface mt-0.5">
                {activeRiderTrip.ride?.origin_address_text || 'Campus Commute'}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant tabular-nums mt-0.5">
                Driver: <strong className="font-label text-on-surface">{activeRiderTrip.driver?.name || 'Campus Peer'}</strong> • {formatDeparture(activeRiderTrip.ride?.departure_time)} • {activeRiderTrip.ride?.price_per_seat > 0 ? `₹${activeRiderTrip.ride.price_per_seat} fuel share` : 'Free ride'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeRiderTrip.ride?.status === 'posted' && onOpenChat && (
              <button
                type="button"
                onClick={() => onOpenChat({
                  rideId: activeRiderTrip.ride_id,
                  partnerId: activeRiderTrip.ride.driver_id,
                  partnerName: activeRiderTrip.driver?.name,
                  rideLabel: activeRiderTrip.ride.origin_address_text
                })}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chat_bubble</span>
                <span>Chat with Driver</span>
              </button>
            )}
            {activeRiderTrip.ride?.status === 'departed' && (
              <button
                type="button"
                onClick={() => onOpenLiveTrack ? onOpenLiveTrack(activeRiderTrip) : onNavigate('rider', 'trips')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">my_location</span>
                <span>Track Live</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('rider', 'trips')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md"
            >
              <span>Trip Details</span>
            </button>
          </div>
        </section>
      )}

      {activeDriverRide && (
        <section
          aria-label="Current active offered ride"
          className="bg-accent-blue-container border border-accent-blue/25 rounded-lg p-card-pad-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <span className="w-11 h-11 rounded-full bg-accent-blue text-on-accent-blue inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">directions_car</span>
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-success" aria-hidden="true" />
                <span className="font-label text-label-md text-on-accent-blue-container">
                  {activeDriverRide.status === 'departed'
                    ? 'Your Offered Ride is Live • Sharing GPS'
                    : 'Your Current Offered Ride • Active'}
                </span>
              </div>
              <p className="font-headline text-headline-md text-on-surface mt-0.5">
                {activeDriverRide.origin_address_text?.includes('→')
                  ? activeDriverRide.origin_address_text
                  : `${activeDriverRide.origin_address_text} → GEHU Campus`}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant tabular-nums mt-0.5">
                {formatDeparture(activeDriverRide.departure_time)} • {(activeDriverRide.accepted_riders || []).length} accepted rider{(activeDriverRide.accepted_riders || []).length === 1 ? '' : 's'} • {activeDriverRide.available_seats} seat{activeDriverRide.available_seats === 1 ? '' : 's'} left
                {incomingRequests.length > 0 ? ` • ${incomingRequests.length} incoming request${incomingRequests.length > 1 ? 's' : ''}` : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {incomingRequests.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('driver', 'incoming')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md"
              >
                <span>Queue ({incomingRequests.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('driver', 'offered')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-accent-blue text-on-accent-blue font-label text-label-lg"
            >
              <span>Manage Ride</span>
            </button>
          </div>
        </section>
      )}

      <section aria-label="Primary actions" className="grid grid-cols-1 md:grid-cols-2 gap-5">

        <article className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col justify-between gap-6 hover:border-primary transition-colors duration-state-change">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-md mb-3">
                Rider
              </span>
              <h2 className="font-headline text-headline-md text-on-surface">Need a Ride?</h2>
              <p className="font-body text-body-md text-on-surface-variant mt-1.5">
                Search verified GEHU peers commuting to or from campus along your Dehradun landmark corridor.
              </p>
            </div>
            <span className="w-12 h-12 rounded-md bg-primary-container text-on-primary-container inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">hail</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('rider', 'find')}
            className="w-full sm:w-fit inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg transition-colors duration-state-change"
          >
            <span>Find a Ride</span>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
          </button>
        </article>

        <article className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col justify-between gap-6 hover:border-primary transition-colors duration-state-change">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface font-label text-label-md mb-3">
                Driver
              </span>
              <h2 className="font-headline text-headline-md text-on-surface">Driving to/from Campus?</h2>
              <p className="font-body text-body-md text-on-surface-variant mt-1.5">
                Offer spare seats on your car, bike, or scooty and split fuel costs via direct peer-to-peer UPI.
              </p>
            </div>
            <span className="w-12 h-12 rounded-md bg-surface-container text-on-surface inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">directions_car</span>
            </span>
          </div>
          <button
            type="button"
            onClick={handleOfferClick}
            className="w-full sm:w-fit inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-surface text-on-surface border border-outline-strong hover:border-primary hover:bg-surface-subtle font-label text-label-lg transition-colors duration-state-change"
          >
            <span>{activeDriverRide ? 'Manage Active Ride' : 'Offer a Ride'}</span>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
          </button>
        </article>
      </section>

      <section aria-label="Quick summary metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <article className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">Your Trust Score</span>
            <span className="w-7 h-7 rounded-md bg-primary-container text-on-primary-container inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">star</span>
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">{trustScore} ★</p>
          <span className="font-body text-body-sm text-on-surface-variant">2-layer campus reliability</span>
        </article>

        <article className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">Completed Rides</span>
            <span className="w-7 h-7 rounded-md bg-surface-container text-on-surface inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">check_circle</span>
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">{completedCount}</p>
          <span className="font-body text-body-sm text-on-surface-variant">{noShowCount} no-shows recorded</span>
        </article>

        <article className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">Active Requests</span>
            <span className="w-7 h-7 rounded-md bg-surface-container text-on-surface inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">pending_actions</span>
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">{activePendingCount} / 5</p>
          <button
            type="button"
            onClick={() => onNavigate('rider', 'trips')}
            className="font-label text-label-md text-primary hover:underline text-left w-fit"
          >
            View requests →
          </button>
        </article>

        <article className="bg-surface border border-outline rounded-lg p-card-pad flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface-variant">Pending Driver Requests</span>
            <span className="w-7 h-7 rounded-md bg-warning-container text-on-warning-container inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">inbox</span>
            </span>
          </div>
          <p className="font-headline text-headline-lg text-on-surface tabular-nums">{incomingRequests.length}</p>
          <button
            type="button"
            onClick={() => onNavigate('driver', 'incoming')}
            className="font-label text-label-md text-primary hover:underline text-left w-fit"
          >
            Review queue →
          </button>
        </article>
      </section>
    </main>
  );
}
