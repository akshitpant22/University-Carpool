import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

function getInitials(name, email) {
  const src = (name || email || 'U').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export default function ProfileNotificationsPage({
  user,
  profile,
  notifications = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onDeleteNotification,
  onClearAllNotifications,
  onClickNotification,
  onNavigate,
  onLogout,
  onToast,
  focusSection
}) {
  const { refreshProfile, updatePassword } = useAuth();
  const notifRef = useRef(null);
  const reviewsRef = useRef(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPwd, setUpdatingPwd] = useState(false);
  const [pwdError, setPwdError] = useState('');

  const [form, setForm] = useState({
    phone_number: '',
    parent_contact_number: '',
    upi_id: '',
    dl_number: '',
    course: '',
    branch: '',
    year: '3',
    semester: '5'
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [reviews, setReviews] = useState([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  useEffect(() => {
    if (profile) {
      setForm({
        phone_number: profile.phone_number || '',
        parent_contact_number: profile.parent_contact_number || '',
        upi_id: profile.upi_id || '',
        dl_number: profile.dl_number || '',
        course: profile.course || 'B.Tech',
        branch: profile.branch || '',
        year: profile.year ? String(profile.year) : '3',
        semester: profile.semester ? String(profile.semester) : '5'
      });
    }
  }, [profile]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    setLoadingReviews(true);
    api.get(`/ratings/user/${user.id}`)
      .then((res) => {
        if (!cancelled && res.success) {
          setReviews(res.data?.ratings || []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingReviews(false);
      });
    return () => { cancelled = true; };
  }, [user?.id, profile?.composite_rating]);

  useEffect(() => {
    if (focusSection === 'notifications' && notifRef.current) {
      notifRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (focusSection === 'reviews' && reviewsRef.current) {
      reviewsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusSection]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaveError('');
    setSaving(true);
    try {
      await api.patch('/users/me', {
        phone_number: form.phone_number.trim() || null,
        parent_contact_number: form.parent_contact_number.trim() || null,
        upi_id: form.upi_id.trim(),
        dl_number: form.dl_number.trim().toUpperCase() || null,
        course: form.course.trim() || null,
        branch: form.branch.trim() || null,
        year: parseInt(form.year, 10) || 1,
        semester: parseInt(form.semester, 10) || 1
      });
      if (refreshProfile) await refreshProfile();
      onToast && onToast('Profile Updated', 'Profile, UPI ID & academic details saved.');
    } catch (err) {
      setSaveError(err.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwdError('');
    if (newPassword.length < 6) {
      setPwdError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('Passwords do not match.');
      return;
    }
    setUpdatingPwd(true);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      onToast && onToast('Password Updated', 'Your account password has been changed.');
    } catch (err) {
      setPwdError(err.message || 'Failed to update password.');
    } finally {
      setUpdatingPwd(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const isVerified = profile?.verification_status === 'verified';

  return (
    <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 lg:pb-10 flex flex-col gap-8">

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        <div className="lg:col-span-7 flex flex-col gap-6">
          <form
            onSubmit={handleSave}
            className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col gap-5"
          >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-12 h-12 rounded-full bg-primary-container text-on-primary-container inline-flex items-center justify-center font-headline text-headline-md">
                {getInitials(profile?.name, user?.email)}
              </span>
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">
                  {profile?.name || 'GEHU Student'}
                </h1>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {user?.email} • ID {profile?.student_id_number || '---'}
                </p>
              </div>
            </div>
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-md ${
              isVerified
                ? 'bg-success-container text-on-success-container'
                : 'bg-warning-container text-on-warning-container'
            }`}>
              {isVerified ? 'Verified' : 'Pending Review'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Phone Number</span>
              <input
                type="tel"
                value={form.phone_number}
                onChange={(e) => setForm((p) => ({ ...p, phone_number: e.target.value }))}
                placeholder="9876543210"
                className="rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Parent / Emergency Contact</span>
              <input
                type="tel"
                value={form.parent_contact_number}
                onChange={(e) => setForm((p) => ({ ...p, parent_contact_number: e.target.value }))}
                placeholder="9412011223"
                className="rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">UPI ID</span>
              <input
                type="text"
                value={form.upi_id}
                onChange={(e) => setForm((p) => ({ ...p, upi_id: e.target.value }))}
                placeholder="yourname@okicici"
                className="rounded-md border border-outline bg-surface px-3.5 py-2 font-mono text-mono-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Driving License (DL) Number</span>
              <input
                type="text"
                value={form.dl_number}
                onChange={(e) => setForm((p) => ({ ...p, dl_number: e.target.value.toUpperCase() }))}
                placeholder="UK0720220048192"
                className="rounded-md border border-outline bg-surface px-3.5 py-2 font-mono text-mono-sm uppercase focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Course</span>
              <input
                type="text"
                value={form.course}
                onChange={(e) => setForm((p) => ({ ...p, course: e.target.value }))}
                placeholder="B.Tech"
                className="rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Branch</span>
              <input
                type="text"
                value={form.branch}
                onChange={(e) => setForm((p) => ({ ...p, branch: e.target.value }))}
                placeholder="Computer Science (CSE)"
                className="rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Year</span>
              <select
                value={form.year}
                onChange={(e) => setForm((p) => ({ ...p, year: e.target.value }))}
                className="rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              >
                {[1, 2, 3, 4].map((y) => (
                  <option key={y} value={String(y)}>Year {y}</option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface">Semester</span>
              <select
                value={form.semester}
                onChange={(e) => setForm((p) => ({ ...p, semester: e.target.value }))}
                className="rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={String(s)}>Sem {s}</option>
                ))}
              </select>
            </label>
          </div>

          {saveError && (
            <p className="font-body text-body-sm text-error">{saveError}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline">
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="font-label text-label-md text-primary hover:underline"
            >
              Manage Student ID Card →
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>

          <form
            onSubmit={handlePasswordChange}
            className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col gap-4"
          >
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">Account Password</h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Update your Campus Carpool sign-in password anytime.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">New Password</span>
                <input
                  type="password"
                  minLength={6}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface">Confirm New Password</span>
                <input
                  type="password"
                  minLength={6}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>
            </div>
            {pwdError && <p className="font-body text-body-sm text-error">{pwdError}</p>}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={updatingPwd}
                className="px-4 py-2 rounded-md bg-surface border border-outline-strong hover:border-primary text-on-surface font-label text-label-md disabled:opacity-60"
              >
                {updatingPwd ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>

        <div ref={reviewsRef} className="lg:col-span-5 flex flex-col gap-4">
          <article className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col gap-4">
            <h2 className="font-headline text-headline-md text-on-surface">Trust &amp; Reliability</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-md bg-primary-container/40 border border-primary/20">
                <p className="font-body text-body-sm text-on-surface-variant">Composite Rating</p>
                <p className="font-headline text-headline-md text-on-primary-container tabular-nums">
                  {Number(profile?.composite_rating ?? 5.0).toFixed(1)} ★
                </p>
              </div>
              <div className="p-3 rounded-md bg-surface-subtle border border-outline">
                <p className="font-body text-body-sm text-on-surface-variant">Completed Rides</p>
                <p className="font-headline text-headline-md text-on-surface tabular-nums">
                  {profile?.completed_rides_count ?? 0}
                </p>
              </div>
              <div className="p-3 rounded-md bg-surface-subtle border border-outline">
                <p className="font-body text-body-sm text-on-surface-variant">No-Show Count</p>
                <p className="font-headline text-headline-md text-on-surface tabular-nums">
                  {profile?.no_show_count ?? 0}
                </p>
              </div>
              <div className="p-3 rounded-md bg-surface-subtle border border-outline">
                <p className="font-body text-body-sm text-on-surface-variant">Late Cancellations</p>
                <p className="font-headline text-headline-md text-on-surface tabular-nums">
                  {profile?.late_cancellation_count ?? 0}
                </p>
              </div>
            </div>
          </article>

          <article className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col gap-3">
            <h2 className="font-title text-title-md text-on-surface">Recent Peer Reviews</h2>
            {loadingReviews ? (
              <p className="font-body text-body-sm text-on-surface-variant">Loading reviews...</p>
            ) : reviews.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">
                No peer ratings yet. Complete a campus ride to build your review history.
              </p>
            ) : (
              reviews.slice(0, 5).map((rev) => (
                <div key={rev.id} className="p-3 rounded-md bg-surface-subtle border border-outline flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-md text-on-surface">{rev.rater_name}</span>
                    <span className="font-label text-label-md text-primary tabular-nums">{rev.stars}.0 ★</span>
                  </div>
                  {rev.comment && (
                    <p className="font-body text-body-sm text-on-surface-variant">&ldquo;{rev.comment}&rdquo;</p>
                  )}
                </div>
              ))
            )}
          </article>
        </div>
      </section>

      <section
        id="notifications"
        ref={notifRef}
        className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Notifications Inbox {unreadCount > 0 ? `(${unreadCount} unread)` : ''}
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Real-time ride requests, acceptances, chats, arrivals, and ratings.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && onMarkAllNotificationsRead && (
              <button
                type="button"
                onClick={onMarkAllNotificationsRead}
                className="px-3.5 py-1.5 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md"
              >
                Mark all read
              </button>
            )}
            {notifications.length > 0 && onClearAllNotifications && (
              <button
                type="button"
                onClick={onClearAllNotifications}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-md bg-error-container text-on-error-container hover:opacity-90 font-label text-label-md"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete_sweep</span>
                <span>Clear all</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {notifications.length === 0 ? (
            <div className="p-6 text-center rounded-md bg-surface-subtle border border-outline">
              <p className="font-body text-body-md text-on-surface-variant">No notifications yet.</p>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => onClickNotification && onClickNotification(n)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && onClickNotification) {
                    e.preventDefault();
                    onClickNotification(n);
                  }
                }}
                className={`p-3.5 rounded-md border flex items-start justify-between gap-3 cursor-pointer transition-colors duration-state-change ${
                  n.is_read
                    ? 'border-outline bg-surface-subtle hover:border-outline-strong'
                    : 'border-primary/30 bg-primary-container/30 hover:border-primary'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {!n.is_read && <span className="w-2 h-2 rounded-full bg-primary shrink-0" aria-hidden="true" />}
                    <p className="font-label text-label-md text-on-surface">{n.title}</p>
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                    {n.body} •{' '}
                    <span className="tabular-nums">
                      {new Date(n.created_at).toLocaleString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </p>
                  <p className="font-label text-label-sm text-primary mt-1">Click to open →</p>
                </div>

                <div
                  className="flex items-center gap-2.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!n.is_read ? (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationRead && onMarkNotificationRead(n.id)}
                      className="font-label text-label-sm text-primary hover:underline"
                    >
                      Mark read
                    </button>
                  ) : (
                    <span className="font-label text-label-sm text-on-surface-muted">Read</span>
                  )}
                  {onDeleteNotification && (
                    <button
                      type="button"
                      onClick={() => onDeleteNotification(n.id)}
                      aria-label={`Clear notification ${n.title}`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-outline bg-surface text-on-surface-variant hover:text-error hover:border-error/40 font-label text-label-sm"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">close</span>
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {onLogout && (
        <div className="lg:hidden">
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md bg-error-container text-on-error-container font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">logout</span>
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </main>
  );
}
