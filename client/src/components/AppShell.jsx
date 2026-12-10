import React from 'react';

function getInitials(name, email) {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function AppShell({
  activePage,
  riderTab,
  driverTab,
  onNavigate,
  onSelectRiderTab,
  onSelectDriverTab,
  user,
  profile,
  unreadCount = 0,
  incomingCount = 0,
  tripsCount = 0,
  onLogout,
  children
}) {
  const isVerified = profile?.verification_status === 'verified';
  const isRejected = profile?.verification_status === 'rejected';
  const isAdmin = profile?.role === 'admin';
  const firstName = profile?.name ? profile.name.split(' ')[0] : (user?.email?.split('@')[0] || 'Student');
  const initials = getInitials(profile?.name, user?.email);

  const sliderTransform =
    activePage === 'home'
      ? 'translateX(0%)'
      : activePage === 'rider'
        ? 'translateX(100%)'
        : 'translateX(200%)';

  const showSlider = activePage === 'home' || activePage === 'rider' || activePage === 'driver';

  const navBtnClass = (active) =>
    active
      ? 'flex items-center justify-between px-3 py-2.5 rounded-md bg-primary-container text-on-primary-container font-label text-label-lg text-left transition-colors duration-state-change'
      : 'flex items-center justify-between px-3 py-2.5 rounded-md text-on-surface-variant hover:bg-surface-subtle hover:text-on-surface font-label text-label-lg text-left transition-colors duration-state-change';

  return (
    <div className="bg-surface-canvas text-on-surface font-body min-h-screen flex flex-col">

      <header className="sticky top-0 z-30 bg-surface border-b border-outline px-4 lg:px-6 h-16 flex items-center justify-between gap-4">

        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-3 shrink-0 text-left"
        >
          <span className="w-9 h-9 rounded-md bg-primary text-on-primary inline-flex items-center justify-center">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">commute</span>
          </span>
          <div className="hidden sm:block">
            <p className="font-title text-title-md text-on-surface leading-tight">Campus Carpool</p>
            <p className="font-body text-body-sm text-on-surface-variant">GEHU Dehradun</p>
          </div>
        </button>

        <nav aria-label="Workspace mode" className="relative inline-grid grid-cols-3 p-1 rounded-full bg-surface-container border border-outline">
          {showSlider && (
            <div
              className="absolute top-1 bottom-1 left-1 w-[calc(33.333%-4px)] rounded-full bg-surface shadow-sm transition-transform duration-surface-enter ease-surface-enter"
              style={{ transform: sliderTransform }}
            />
          )}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-md transition-colors duration-state-change ${
              activePage === 'home' ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">home</span>
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('rider', 'find')}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-md transition-colors duration-state-change ${
              activePage === 'rider' ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">hail</span>
            <span>Rider Mode</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('driver', 'offer')}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-md transition-colors duration-state-change ${
              activePage === 'driver' ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">directions_car</span>
            <span>Driver Mode</span>
          </button>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-label text-label-md transition-colors duration-state-change ${
                activePage === 'admin'
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-primary-container text-on-primary-container border-primary/20 hover:bg-primary hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">admin_panel_settings</span>
              <span className="hidden sm:inline">Admin</span>
            </button>
          )}
          {isVerified ? (
            <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">verified</span>
              <span className="font-label text-label-md">Verified Student</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className={`hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-full hover:opacity-90 ${
                isRejected
                  ? 'bg-error-container text-on-error-container'
                  : 'bg-warning-container text-on-warning-container'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                {isRejected ? 'error' : 'schedule'}
              </span>
              <span className="font-label text-label-md">
                {isRejected
                  ? 'ID Rejected — Re-upload'
                  : profile?.id_card_image_url
                    ? 'ID Pending Review'
                    : 'Verify Student ID'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('profile', 'notifications')}
            aria-label={`Notifications (${unreadCount} unread)`}
            className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-outline text-on-surface-variant hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">notifications</span>
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-primary text-on-primary font-label text-label-sm tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className={`inline-flex items-center gap-2 pl-1.5 pr-1.5 sm:pr-3 py-1 rounded-full border transition-colors duration-state-change ${
              activePage === 'profile'
                ? 'bg-primary-container border-primary/20'
                : 'bg-surface border-outline hover:bg-surface-subtle'
            }`}
          >
            <span
              className={`w-7 h-7 rounded-full inline-flex items-center justify-center font-label text-label-md ${
                activePage === 'profile'
                  ? 'bg-primary text-on-primary'
                  : 'bg-primary-container text-on-primary-container'
              }`}
            >
              {initials}
            </span>
            <span className={`hidden sm:inline font-label text-label-md ${activePage === 'profile' ? 'text-on-primary-container' : 'text-on-surface'}`}>
              {firstName}
            </span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex">
        <aside className="hidden lg:flex flex-col justify-between w-60 shrink-0 bg-surface border-r border-outline p-4">
          <nav aria-label="Sidebar navigation" className="flex flex-col gap-6">

            {activePage === 'rider' && (
              <div className="flex flex-col gap-1">
                <p className="font-label text-label-sm text-on-surface-muted px-3 uppercase tracking-wider mb-1">Rider Mode</p>
                <button
                  type="button"
                  onClick={() => onSelectRiderTab('find')}
                  className={navBtnClass(riderTab === 'find')}
                >
                  <span className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">search</span>
                    <span>Find a Ride</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectRiderTab('trips')}
                  className={navBtnClass(riderTab === 'trips')}
                >
                  <span className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">confirmation_number</span>
                    <span>My Requests &amp; Trips</span>
                  </span>
                  {tripsCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-surface-container text-on-surface font-label text-label-sm tabular-nums">
                      {tripsCount}
                    </span>
                  )}
                </button>
              </div>
            )}

            {activePage === 'driver' && (
              <div className="flex flex-col gap-1">
                <p className="font-label text-label-sm text-on-surface-muted px-3 uppercase tracking-wider mb-1">Driver Mode</p>
                <button
                  type="button"
                  onClick={() => onSelectDriverTab('offer')}
                  className={navBtnClass(driverTab === 'offer')}
                >
                  <span className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add_circle</span>
                    <span>Offer a Ride</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDriverTab('incoming')}
                  className={navBtnClass(driverTab === 'incoming')}
                >
                  <span className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">inbox</span>
                    <span>Incoming Requests</span>
                  </span>
                  {incomingCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-on-primary font-label text-label-sm tabular-nums">
                      {incomingCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDriverTab('offered')}
                  className={navBtnClass(driverTab === 'offered')}
                >
                  <span className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">route</span>
                    <span>My Offered Rides</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDriverTab('vehicles')}
                  className={navBtnClass(driverTab === 'vehicles')}
                >
                  <span className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">garage</span>
                    <span>My Vehicles</span>
                  </span>
                </button>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <p className="font-label text-label-sm text-on-surface-muted px-3 uppercase tracking-wider mb-1">
                {activePage === 'rider' || activePage === 'driver' ? 'Shared' : 'Workspace'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className={navBtnClass(activePage === 'home')}
              >
                <span className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">home</span>
                  <span>Home</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('profile', 'notifications')}
                className={navBtnClass(false)}
              >
                <span className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">notifications</span>
                  <span>Notifications</span>
                </span>
                {unreadCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-on-primary font-label text-label-sm tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className={navBtnClass(activePage === 'profile')}
              >
                <span className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">person</span>
                  <span>Profile &amp; Vehicle</span>
                </span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className={navBtnClass(activePage === 'admin')}
                >
                  <span className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">admin_panel_settings</span>
                    <span>Admin Portal</span>
                  </span>
                </button>
              )}
            </div>

            {(activePage === 'home' || activePage === 'profile') && (
              <div className="flex flex-col gap-1">
                <p className="font-label text-label-sm text-on-surface-muted px-3 uppercase tracking-wider mb-1">Quick Switch</p>
                <button
                  type="button"
                  onClick={() => onNavigate('rider', 'find')}
                  className={navBtnClass(false)}
                >
                  <span className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">search</span>
                    <span>Find a Ride</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('driver', 'offer')}
                  className={navBtnClass(false)}
                >
                  <span className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add_circle</span>
                    <span>Offer a Ride</span>
                  </span>
                </button>
              </div>
            )}
          </nav>

          <div className="flex flex-col gap-3 mt-6">
            {activePage === 'driver' && (
              <div className="p-3 rounded-md bg-surface-subtle border border-outline flex flex-col gap-1">
                <p className="font-label text-label-md text-on-surface">
                  {profile?.dl_number ? 'DL On Profile' : 'DL Required to Post'}
                </p>
                <p className="font-mono text-mono-sm text-on-surface-variant">
                  {profile?.dl_number || 'Add DL in Offer Ride'}
                </p>
              </div>
            )}

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="flex items-center gap-2 px-3 py-2.5 rounded-md bg-error-container text-on-error-container font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">logout</span>
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col">
          {children}
        </div>
      </div>

      <nav aria-label="Mobile navigation" className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-outline h-16 px-2 grid grid-cols-4 items-center">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`flex flex-col items-center justify-center gap-0.5 ${activePage === 'home' ? 'text-primary' : 'text-on-surface-variant'}`}
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">home</span>
          <span className="font-label text-label-sm">Home</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('rider', 'find')}
          className={`flex flex-col items-center justify-center gap-0.5 ${activePage === 'rider' ? 'text-primary' : 'text-on-surface-variant'}`}
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">hail</span>
          <span className="font-label text-label-sm">Rider</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('driver', 'offer')}
          className={`flex flex-col items-center justify-center gap-0.5 ${activePage === 'driver' ? 'text-primary' : 'text-on-surface-variant'}`}
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">directions_car</span>
          <span className="font-label text-label-sm">Driver</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className={`flex flex-col items-center justify-center gap-0.5 ${activePage === 'profile' ? 'text-primary' : 'text-on-surface-variant'}`}
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">person</span>
          <span className="font-label text-label-sm">Profile</span>
        </button>
      </nav>
    </div>
  );
}
