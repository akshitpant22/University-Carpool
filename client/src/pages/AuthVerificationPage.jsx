import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

function getInitials(name, email) {
  const src = (name || email || 'GE').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export default function AuthVerificationPage({ onNavigate, onToast }) {
  const {
    user,
    profile,
    passwordRecoveryMode,
    login,
    signup,
    updatePassword,
    clearPasswordRecovery,
    uploadIdCard,
    logout
  } = useAuth();

  const [authTab, setAuthTab] = useState('signin');
  const [recoverTab, setRecoverTab] = useState('password');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadingId, setUploadingId] = useState(false);
  const [error, setError] = useState('');
  const [recoveryInfo, setRecoveryInfo] = useState(null);

  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [resetEmail, setResetEmail] = useState('');
  const [findForm, setFindForm] = useState({ student_id_number: '', phone_number: '', send_reset: false });
  const [newPwdForm, setNewPwdForm] = useState({ password: '', confirm: '' });

  const [signupForm, setSignupForm] = useState({
    name: '',
    email: '',
    password: '',
    gender: 'male',
    student_id_number: '',
    course: 'B.Tech',
    branch: 'Computer Science (CSE)',
    year: '3',
    semester: '5',
    phone_number: '',
    parent_contact_number: ''
  });

  const verificationStatus = profile?.verification_status || 'pending';
  const hasUploadedId = Boolean(profile?.id_card_image_url);
  const idState = !user
    ? 'required'
    : verificationStatus === 'verified'
      ? 'verified'
      : verificationStatus === 'rejected'
        ? 'rejected'
        : hasUploadedId
          ? 'review'
          : 'required';

  const signupEmailInvalid =
    signupForm.email.trim().length > 0 &&
    !signupForm.email.trim().toLowerCase().endsWith('@gehu.ac.in');

  const switchAuthTab = (tab) => {
    setAuthTab(tab);
    setError('');
    setRecoveryInfo(null);
    setShowPassword(false);
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(loginForm.email.trim(), loginForm.password);
      onToast && onToast('Signed in successfully', `Welcome back to Campus Carpool (${loginForm.email.trim()})`);
      onNavigate('home');
    } catch (err) {
      setError(err.message || 'Invalid institutional email or password.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = signupForm.email.trim().toLowerCase();
    if (!trimmedEmail.endsWith('@gehu.ac.in')) {
      setError('Registration is restricted to verified @gehu.ac.in email addresses.');
      return;
    }

    setLoading(true);
    try {
      await signup({
        ...signupForm,
        email: trimmedEmail
      });
      onToast && onToast('Account created!', 'Welcome to Campus Carpool. You can upload your GEHU ID card from the dashboard anytime.');
    } catch (err) {
      setError(err.message || 'Failed to create account.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setError('');
    setRecoveryInfo(null);
    const email = resetEmail.trim().toLowerCase();
    if (!email.endsWith('@gehu.ac.in')) {
      setError('Enter a valid @gehu.ac.in institutional email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', {
        email,
        redirect_to: window.location.origin
      });
      setRecoveryInfo({
        title: 'Reset Link Sent',
        message: res.data?.message || `Password reset instructions have been sent to ${email}.`
      });
    } catch (err) {
      setError(err.message || 'Unable to send password reset email.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecoverEmail = async (e) => {
    e.preventDefault();
    setError('');
    setRecoveryInfo(null);
    setLoading(true);
    try {
      const res = await api.post('/auth/recover-email', {
        student_id_number: findForm.student_id_number.trim(),
        phone_number: findForm.phone_number.trim(),
        send_reset: findForm.send_reset,
        redirect_to: window.location.origin
      });
      if (res.success && res.data) {
        setRecoveryInfo({
          title: `Account Found (${res.data.first_name})`,
          maskedEmail: res.data.masked_email,
          message: res.data.message
        });
      }
    } catch (err) {
      setError(err.message || 'No matching student account found for those details.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompletePasswordReset = async (e) => {
    e.preventDefault();
    setError('');
    if (newPwdForm.password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPwdForm.password !== newPwdForm.confirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await updatePassword(newPwdForm.password);
      setNewPwdForm({ password: '', confirm: '' });
      onToast && onToast('Password Reset Complete', 'You can now continue with your new password.');
      onNavigate('home');
    } catch (err) {
      setError(err.message || 'Failed to update password.');
    } finally {
      setLoading(false);
    }
  };

  const handleIdFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    if (!user) {
      setError('Please sign in first before uploading your ID card.');
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/jpg'].includes(file.type)) {
      setError('Please select a JPG or PNG image of your student ID card.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('ID card file must be under 5 MB.');
      return;
    }

    setUploadingId(true);
    try {
      await uploadIdCard(file);
      onToast && onToast('Student ID Uploaded', 'Sent securely to campus administration for review.');
    } catch (err) {
      setError(err.message || 'Failed to upload Student ID card.');
    } finally {
      setUploadingId(false);
      e.target.value = '';
    }
  };

  if (!user || passwordRecoveryMode) {
    const cardWidth = authTab === 'signup' && !passwordRecoveryMode ? 'max-w-2xl' : 'max-w-[440px]';

    const inputCls =
      'w-full rounded-md border border-outline bg-surface-subtle px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-muted focus:bg-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors duration-state-change';

    const inputWithIconCls =
      'w-full rounded-md border border-outline bg-surface-subtle pl-10 pr-10 py-2.5 text-body-md text-on-surface placeholder:text-on-surface-muted focus:bg-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-colors duration-state-change';

    return (
      <div className="bg-on-primary-container text-on-primary font-body antialiased min-h-screen relative overflow-x-hidden flex flex-col">

        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-on-primary-container via-primary-hover to-primary"
          aria-hidden="true"
        />
        <div className="pointer-events-none absolute inset-0 dot-grid-bg opacity-70" aria-hidden="true" />

        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="animate-portal-float-slow absolute -top-24 -left-20 w-80 h-80 rounded-full bg-primary-container/10 blur-3xl" />
          <div className="animate-portal-float-reverse absolute bottom-12 -right-20 w-96 h-96 rounded-full bg-primary-container/10 blur-3xl" />
        </div>

        <svg
          className="pointer-events-none absolute top-16 left-0 w-full h-44 opacity-25"
          viewBox="0 0 1440 180"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M-40 40 C 300 115, 680 15, 1080 90 C 1250 120, 1380 95, 1480 60"
            stroke="#E8F3F0"
            strokeWidth="1.5"
            strokeDasharray="6 11"
            strokeLinecap="round"
            className="animate-route-dash-slow"
          />
          <g className="animate-route-dot-upper" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
            <circle cx="520" cy="64" r="9" fill="#E8F3F0" fillOpacity="0.2" />
            <circle cx="520" cy="64" r="4" fill="#E8F3F0" />
          </g>
        </svg>

        <svg
          className="pointer-events-none absolute bottom-0 left-0 w-full h-60 opacity-40"
          viewBox="0 0 1440 220"
          fill="none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M-40 190 C 320 110, 620 215, 980 145 C 1180 105, 1320 65, 1480 30"
            stroke="#E8F3F0"
            strokeWidth="2"
            strokeDasharray="7 10"
            strokeLinecap="round"
            className="animate-route-dash"
          />
          <path
            d="M-40 210 C 380 155, 760 225, 1140 165 C 1280 142, 1390 110, 1480 85"
            stroke="#E8F3F0"
            strokeWidth="1.25"
            strokeDasharray="4 12"
            strokeOpacity="0.55"
            strokeLinecap="round"
            className="animate-route-dash-slow"
          />

          <g className="animate-waypoint-pulse" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
            <circle cx="280" cy="148" r="7" stroke="#E8F3F0" strokeWidth="1.2" fill="none" />
          </g>
          <circle cx="280" cy="148" r="3" fill="#E8F3F0" fillOpacity="0.7" />
          <g className="animate-waypoint-pulse" style={{ transformBox: 'fill-box', transformOrigin: 'center', animationDelay: '1.1s' }}>
            <circle cx="1160" cy="108" r="8" stroke="#E8F3F0" strokeWidth="1.2" fill="none" />
          </g>
          <circle cx="1160" cy="108" r="3.5" fill="#E8F3F0" fillOpacity="0.8" />

          <g className="animate-route-dot" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
            <circle cx="720" cy="176" r="10" fill="#E8F3F0" fillOpacity="0.22" />
            <circle cx="720" cy="176" r="4.5" fill="#E8F3F0" />
          </g>
          <g className="animate-route-dot" style={{ transformBox: 'fill-box', transformOrigin: 'center', animationDelay: '1.6s' }}>
            <circle cx="980" cy="145" r="8" fill="#E8F3F0" fillOpacity="0.18" />
            <circle cx="980" cy="145" r="3.5" fill="#E8F3F0" />
          </g>
        </svg>

        <header className="relative z-10 w-full border-b border-on-primary/10 bg-on-primary-container/60">
          <div className="max-w-6xl mx-auto px-4 sm:px-page-margin h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-md bg-primary text-on-primary inline-flex items-center justify-center border border-on-primary/15 shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">directions_car</span>
              </span>
              <div className="min-w-0">
                <p className="font-title text-title-md text-on-primary leading-tight">Campus Carpool</p>
                <p className="font-body text-body-sm text-primary-container leading-tight">GEHU Dehradun</p>
              </div>
            </div>
          </div>
        </header>

        <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-page-margin py-8 sm:py-12 flex flex-col items-center justify-center gap-6">

          <div className="text-center flex flex-col items-center animate-heading-enter max-w-md">
            <h1 className="font-display text-display-lg-mobile sm:text-display-lg text-on-primary text-balance">
              {passwordRecoveryMode
                ? 'Set New Password'
                : authTab === 'signin'
                  ? 'Student Login'
                  : authTab === 'signup'
                    ? 'Create Account'
                    : 'Account Recovery'}
            </h1>
          </div>

          <section className={`w-full transition-all duration-surface-enter ease-surface-enter animate-card-enter ${cardWidth}`}>
            <article className="bg-surface text-on-surface border border-outline rounded-xl p-card-pad-lg shadow-xl flex flex-col gap-5">

              {passwordRecoveryMode ? (
                <form className="flex flex-col gap-4" onSubmit={handleCompletePasswordReset}>
                  {error && (
                    <div className="rounded-md bg-error-container border border-error/25 p-3.5 flex items-start gap-2.5 text-on-error-container">
                      <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">error</span>
                      <p className="font-body text-body-md">{error}</p>
                    </div>
                  )}

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">New Password</span>
                    <div className="relative flex items-center">
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3.5 pointer-events-none">
                        lock
                      </span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPwdForm.password}
                        onChange={(e) => setNewPwdForm((p) => ({ ...p, password: e.target.value }))}
                        placeholder="Min. 6 characters"
                        className={inputWithIconCls}
                      />
                    </div>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">Confirm New Password</span>
                    <div className="relative flex items-center">
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3.5 pointer-events-none">
                        lock
                      </span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPwdForm.confirm}
                        onChange={(e) => setNewPwdForm((p) => ({ ...p, confirm: e.target.value }))}
                        placeholder="Re-enter password"
                        className={inputWithIconCls}
                      />
                    </div>
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="group mt-1 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-primary text-on-primary hover:bg-primary-hover active:scale-[0.99] transition-all duration-state-change ease-state-change shadow-sm disabled:opacity-60"
                  >
                    <span className="font-label text-label-lg">{loading ? 'Updating...' : 'Save New Password'}</span>
                    <span className="material-symbols-outlined text-[18px] transition-transform duration-state-change group-hover:translate-x-0.5" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { clearPasswordRecovery(); onNavigate('home'); }}
                    className="font-label text-label-md text-on-surface-variant hover:text-primary transition-colors"
                  >
                    Skip &amp; Continue
                  </button>
                </form>
              ) : authTab === 'recover' ? (

                <div className="flex flex-col gap-5 animate-portal-slide-right">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => switchAuthTab('signin')}
                      className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:text-primary-hover transition-colors duration-state-change"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
                      <span>Back to Sign In</span>
                    </button>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Recovery method"
                    className="relative grid grid-cols-2 p-1 rounded-lg bg-surface-container border border-outline"
                  >
                    <div
                      className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-md bg-primary shadow-sm transition-transform duration-surface-enter ease-surface-enter"
                      style={{ transform: recoverTab === 'password' ? 'translateX(0%)' : 'translateX(100%)' }}
                    />
                    <button
                      type="button"
                      role="tab"
                      aria-selected={recoverTab === 'password'}
                      onClick={() => { setRecoverTab('password'); setError(''); setRecoveryInfo(null); }}
                      className={`relative z-10 py-2 px-3 rounded-md font-label text-label-md transition-colors duration-state-change ${
                        recoverTab === 'password' ? 'text-on-primary' : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Reset Password
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={recoverTab === 'email'}
                      onClick={() => { setRecoverTab('email'); setError(''); setRecoveryInfo(null); }}
                      className={`relative z-10 py-2 px-3 rounded-md font-label text-label-md transition-colors duration-state-change ${
                        recoverTab === 'email' ? 'text-on-primary' : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Forgot Email / Details
                    </button>
                  </div>

                  {error && (
                    <div className="rounded-md bg-error-container border border-error/25 p-3.5 flex items-start gap-2.5 text-on-error-container">
                      <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">error</span>
                      <p className="font-body text-body-md">{error}</p>
                    </div>
                  )}

                  {recoveryInfo && (
                    <div className="rounded-md bg-primary-container border border-primary/20 px-3.5 py-3 flex flex-col gap-1.5">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-[16px] text-primary shrink-0" aria-hidden="true">check_circle</span>
                        <p className="font-label text-label-md text-on-primary-container">{recoveryInfo.title}</p>
                      </div>
                      {recoveryInfo.maskedEmail && (
                        <p className="font-mono text-mono-sm text-on-primary-container bg-surface px-2.5 py-1.5 rounded border border-outline w-fit">
                          {recoveryInfo.maskedEmail}
                        </p>
                      )}
                      <p className="font-body text-body-sm text-on-primary-container">{recoveryInfo.message}</p>
                    </div>
                  )}

                  {recoverTab === 'password' ? (
                    <form key="rec-pwd" className="flex flex-col gap-4 animate-portal-slide-left" onSubmit={handleForgotPassword}>
                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-md text-on-surface">Institutional Email</span>
                        <div className="relative flex items-center">
                          <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3.5 pointer-events-none">
                            mail
                          </span>
                          <input
                            type="email"
                            required
                            value={resetEmail}
                            onChange={(e) => setResetEmail(e.target.value)}
                            placeholder="name@gehu.ac.in"
                            className={inputWithIconCls}
                          />
                        </div>
                      </label>
                      <button
                        type="submit"
                        disabled={loading}
                        className="group w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-primary text-on-primary hover:bg-primary-hover active:scale-[0.99] transition-all duration-state-change ease-state-change shadow-sm disabled:opacity-60"
                      >
                        <span className="font-label text-label-lg">{loading ? 'Sending...' : 'Send Password Reset Link'}</span>
                        <span className="material-symbols-outlined text-[18px] transition-transform duration-state-change group-hover:translate-x-0.5" aria-hidden="true">
                          arrow_forward
                        </span>
                      </button>
                    </form>
                  ) : (
                    <form key="rec-email" className="flex flex-col gap-4 animate-portal-slide-right" onSubmit={handleRecoverEmail}>
                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-md text-on-surface">GEHU Student ID Number</span>
                        <input
                          type="text"
                          required
                          value={findForm.student_id_number}
                          onChange={(e) => setFindForm((p) => ({ ...p, student_id_number: e.target.value }))}
                          placeholder="e.g., 2218492"
                          className={`${inputCls} tabular-nums`}
                        />
                      </label>

                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-md text-on-surface">Registered Phone Number</span>
                        <input
                          type="tel"
                          required
                          value={findForm.phone_number}
                          onChange={(e) => setFindForm((p) => ({ ...p, phone_number: e.target.value }))}
                          placeholder="10-digit mobile number"
                          className={`${inputCls} tabular-nums`}
                        />
                      </label>

                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={findForm.send_reset}
                          onChange={(e) => setFindForm((p) => ({ ...p, send_reset: e.target.checked }))}
                          className="rounded-sm border-outline-strong text-primary focus:ring-primary"
                        />
                        <span className="font-body text-body-sm text-on-surface-variant">
                          Also email me a password reset link if matched
                        </span>
                      </label>

                      <button
                        type="submit"
                        disabled={loading}
                        className="group w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-primary text-on-primary hover:bg-primary-hover active:scale-[0.99] transition-all duration-state-change ease-state-change shadow-sm disabled:opacity-60"
                      >
                        <span className="font-label text-label-lg">{loading ? 'Looking Up...' : 'Recover Account Details'}</span>
                        <span className="material-symbols-outlined text-[18px] transition-transform duration-state-change group-hover:translate-x-0.5" aria-hidden="true">
                          arrow_forward
                        </span>
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <>

                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="relative grid grid-cols-2 p-1 rounded-lg bg-surface-container border border-outline"
                  >
                    <div
                      className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-md bg-primary shadow-sm transition-transform duration-surface-enter ease-surface-enter"
                      style={{ transform: authTab === 'signin' ? 'translateX(0%)' : 'translateX(100%)' }}
                    />
                    <button
                      role="tab"
                      type="button"
                      aria-selected={authTab === 'signin'}
                      onClick={() => switchAuthTab('signin')}
                      className={`relative z-10 py-2 px-3 rounded-md font-label text-label-lg transition-colors duration-state-change ${
                        authTab === 'signin' ? 'text-on-primary' : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      role="tab"
                      type="button"
                      aria-selected={authTab === 'signup'}
                      onClick={() => switchAuthTab('signup')}
                      className={`relative z-10 py-2 px-3 rounded-md font-label text-label-lg transition-colors duration-state-change ${
                        authTab === 'signup' ? 'text-on-primary' : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>

                  {error && (
                    <div className="rounded-md bg-error-container border border-error/25 p-3.5 flex items-start gap-2.5 text-on-error-container">
                      <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">error</span>
                      <p className="font-body text-body-md">{error}</p>
                    </div>
                  )}

                  {authTab === 'signin' ? (
                    <form key="signin-panel" onSubmit={handleSignIn} className="flex flex-col gap-4 animate-portal-slide-left">
                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-md text-on-surface">Institutional Email</span>
                        <div className="relative flex items-center">
                          <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3.5 pointer-events-none">
                            mail
                          </span>
                          <input
                            type="email"
                            required
                            value={loginForm.email}
                            onChange={(e) => setLoginForm((p) => ({ ...p, email: e.target.value }))}
                            placeholder="name@gehu.ac.in"
                            className={inputWithIconCls}
                          />
                        </div>
                      </label>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="signin-password" className="font-label text-label-md text-on-surface">
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => switchAuthTab('recover')}
                            className="font-label text-label-md text-primary hover:text-primary-hover transition-colors duration-state-change"
                          >
                            Forgot login details?
                          </button>
                        </div>
                        <div className="relative flex items-center">
                          <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3.5 pointer-events-none">
                            lock
                          </span>
                          <input
                            id="signin-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={loginForm.password}
                            onChange={(e) => setLoginForm((p) => ({ ...p, password: e.target.value }))}
                            placeholder="Enter your password"
                            className={inputWithIconCls}
                          />
                          <button
                            type="button"
                            aria-label="Toggle password visibility"
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="absolute right-3 text-on-surface-muted hover:text-on-surface transition-colors duration-state-change"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              {showPassword ? 'visibility_off' : 'visibility'}
                            </span>
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="group mt-1 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-primary text-on-primary hover:bg-primary-hover active:scale-[0.99] transition-all duration-state-change ease-state-change shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
                      >
                        <span className="font-label text-label-lg">{loading ? 'Signing In...' : 'Sign In'}</span>
                        <span className="material-symbols-outlined text-[18px] transition-transform duration-state-change group-hover:translate-x-0.5" aria-hidden="true">
                          arrow_forward
                        </span>
                      </button>
                    </form>
                  ) : (
                    <form key="signup-panel" onSubmit={handleSignUp} className="flex flex-col gap-3.5 animate-portal-slide-right">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <label className="flex flex-col gap-1.5">
                          <span className="font-label text-label-md text-on-surface">Full Name</span>
                          <div className="relative flex items-center">
                            <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3.5 pointer-events-none">
                              person
                            </span>
                            <input
                              type="text"
                              required
                              value={signupForm.name}
                              onChange={(e) => setSignupForm((p) => ({ ...p, name: e.target.value }))}
                              placeholder="e.g., Ananya Sharma"
                              className={inputWithIconCls}
                            />
                          </div>
                        </label>

                        <label className="flex flex-col gap-1.5">
                          <span className="font-label text-label-md text-on-surface">Institutional Email</span>
                          <div className="relative flex items-center">
                            <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3.5 pointer-events-none">
                              mail
                            </span>
                            <input
                              type="email"
                              required
                              value={signupForm.email}
                              onChange={(e) => setSignupForm((p) => ({ ...p, email: e.target.value }))}
                              placeholder="name@gehu.ac.in"
                              className={inputWithIconCls}
                            />
                          </div>
                          {signupEmailInvalid && (
                            <span className="font-body text-body-sm text-error">Must be a valid @gehu.ac.in email</span>
                          )}
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <label className="flex flex-col gap-1.5">
                          <span className="font-label text-label-md text-on-surface">Create Password</span>
                          <div className="relative flex items-center">
                            <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-on-surface-muted absolute left-3.5 pointer-events-none">
                              lock
                            </span>
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              minLength={6}
                              value={signupForm.password}
                              onChange={(e) => setSignupForm((p) => ({ ...p, password: e.target.value }))}
                              placeholder="Minimum 6 characters"
                              className={inputWithIconCls}
                            />
                            <button
                              type="button"
                              aria-label="Toggle password visibility"
                              onClick={() => setShowPassword((prev) => !prev)}
                              className="absolute right-3 text-on-surface-muted hover:text-on-surface transition-colors duration-state-change"
                            >
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                {showPassword ? 'visibility_off' : 'visibility'}
                              </span>
                            </button>
                          </div>
                        </label>

                        <div className="flex flex-col gap-1.5">
                          <span className="font-label text-label-md text-on-surface">Gender (Safety Filter)</span>
                          <div className="grid grid-cols-2 gap-2">
                            {['female', 'male'].map((g) => (
                              <label
                                key={g}
                                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-md border cursor-pointer capitalize font-label text-label-md transition-colors duration-state-change ${
                                  signupForm.gender === g
                                    ? 'border-primary bg-primary-container text-on-primary-container'
                                    : 'border-outline bg-surface-subtle text-on-surface-variant hover:border-outline-strong'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="gender"
                                  value={g}
                                  checked={signupForm.gender === g}
                                  onChange={() => setSignupForm((p) => ({ ...p, gender: g }))}
                                  className="sr-only"
                                />
                                <span>{g}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        <label className="flex flex-col gap-1.5">
                          <span className="font-label text-label-md text-on-surface">Student ID Number</span>
                          <input
                            type="text"
                            required
                            value={signupForm.student_id_number}
                            onChange={(e) => setSignupForm((p) => ({ ...p, student_id_number: e.target.value }))}
                            placeholder="2218492"
                            className={`${inputCls} tabular-nums`}
                          />
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-label text-label-md text-on-surface">Course</span>
                          <select
                            value={signupForm.course}
                            onChange={(e) => setSignupForm((p) => ({ ...p, course: e.target.value }))}
                            className={inputCls}
                          >
                            <option value="B.Tech">B.Tech</option>
                            <option value="BCA">BCA</option>
                            <option value="BBA">BBA</option>
                            <option value="MBA">MBA</option>
                            <option value="M.Tech">M.Tech</option>
                            <option value="Faculty">Faculty</option>
                          </select>
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-label text-label-md text-on-surface">Branch</span>
                          <input
                            type="text"
                            required
                            value={signupForm.branch}
                            onChange={(e) => setSignupForm((p) => ({ ...p, branch: e.target.value }))}
                            placeholder="CSE / AI & ML"
                            className={inputCls}
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                        <label className="flex flex-col gap-1.5">
                          <span className="font-label text-label-md text-on-surface">Year</span>
                          <select
                            value={signupForm.year}
                            onChange={(e) => setSignupForm((p) => ({ ...p, year: e.target.value }))}
                            className={inputCls}
                          >
                            <option value="1">1st Year</option>
                            <option value="2">2nd Year</option>
                            <option value="3">3rd Year</option>
                            <option value="4">4th Year</option>
                          </select>
                        </label>
                        <label className="flex flex-col gap-1.5">
                          <span className="font-label text-label-md text-on-surface">Semester</span>
                          <select
                            value={signupForm.semester}
                            onChange={(e) => setSignupForm((p) => ({ ...p, semester: e.target.value }))}
                            className={inputCls}
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                              <option key={s} value={String(s)}>Sem {s}</option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1.5 sm:col-span-2">
                          <span className="font-label text-label-md text-on-surface">Phone Number</span>
                          <input
                            type="tel"
                            required
                            value={signupForm.phone_number}
                            onChange={(e) => setSignupForm((p) => ({ ...p, phone_number: e.target.value }))}
                            placeholder="9876543210"
                            className={`${inputCls} tabular-nums`}
                          />
                        </label>
                      </div>

                      <label className="flex flex-col gap-1.5">
                        <span className="font-label text-label-md text-on-surface">Parent / Emergency Contact</span>
                        <input
                          type="tel"
                          required
                          value={signupForm.parent_contact_number}
                          onChange={(e) => setSignupForm((p) => ({ ...p, parent_contact_number: e.target.value }))}
                          placeholder="9412011223"
                          className={`${inputCls} tabular-nums`}
                        />
                      </label>

                      <button
                        type="submit"
                        disabled={loading}
                        className="group mt-1 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-primary text-on-primary hover:bg-primary-hover active:scale-[0.99] transition-all duration-state-change ease-state-change shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
                      >
                        <span className="font-label text-label-lg">{loading ? 'Creating Account...' : 'Create Student Account'}</span>
                        <span className="material-symbols-outlined text-[18px] transition-transform duration-state-change group-hover:translate-x-0.5" aria-hidden="true">
                          arrow_forward
                        </span>
                      </button>
                    </form>
                  )}
                </>
              )}
            </article>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="bg-surface-canvas text-on-surface font-body min-h-screen flex flex-col">
      <header className="bg-surface border-b border-outline px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-md bg-primary text-on-primary inline-flex items-center justify-center">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">commute</span>
          </span>
          <div>
            <p className="font-title text-title-md text-on-surface leading-tight">Campus Carpool</p>
            <p className="font-body text-body-sm text-on-surface-variant">GEHU Dehradun • Student ID Verification</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle font-label text-label-md"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
            <span>Back to Dashboard</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-5">
        {error && (
          <div className="rounded-md bg-error-container border border-error/25 p-3.5 flex items-start gap-2.5 text-on-error-container">
            <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">error</span>
            <p className="font-body text-body-md">{error}</p>
          </div>
        )}

        <article className="bg-surface border border-outline rounded-lg p-card-pad-lg flex flex-col gap-5 shadow-sm">
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-md bg-primary-container text-on-primary-container inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">verified_user</span>
              </span>
              <div>
                <h1 className="font-headline text-headline-md text-on-surface">GEHU ID Verification</h1>
                <p className="font-body text-body-sm text-on-surface-variant">Institutional @gehu.ac.in trust check</p>
              </div>
            </div>

            {idState === 'verified' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container shrink-0 whitespace-nowrap">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">verified</span>
                <span className="font-label text-label-md">Verified</span>
              </span>
            ) : idState === 'rejected' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container shrink-0 whitespace-nowrap">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">error</span>
                <span className="font-label text-label-md">Rejected</span>
              </span>
            ) : idState === 'review' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container shrink-0 whitespace-nowrap">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">schedule</span>
                <span className="font-label text-label-md">Under Review</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container shrink-0 whitespace-nowrap">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">upload_file</span>
                <span className="font-label text-label-md">Upload Needed</span>
              </span>
            )}
          </header>

          <div className="rounded-lg border border-primary/25 bg-primary-container/50 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-full bg-primary text-on-primary inline-flex items-center justify-center font-headline text-title-md">
                {getInitials(profile?.name, user.email)}
              </span>
              <div>
                <p className="font-title text-title-md text-on-surface">
                  {profile?.name || user.email.split('@')[0]}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {profile?.course || 'Student'}
                  {profile?.branch ? ` ${profile.branch}` : ''}
                  {profile?.semester ? ` • Sem ${profile.semester}` : ''}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-md bg-surface border border-outline font-mono text-mono-sm text-on-surface tabular-nums">
              ID {profile?.student_id_number || '-------'}
            </span>
          </div>

          {idState === 'verified' && (
            <div className="rounded-md bg-success-container border border-primary/20 p-3 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[18px] text-on-success-container mt-0.5" aria-hidden="true">verified</span>
              <div>
                <p className="font-label text-label-md text-on-success-container">GEHU Student ID Verified</p>
                <p className="font-body text-body-sm text-on-success-container">Full Rider and Driver access unlocked across Dehradun corridors.</p>
              </div>
            </div>
          )}

          {idState === 'rejected' && (
            <div className="rounded-md bg-error-container border border-error/25 p-3 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[18px] text-on-error-container mt-0.5" aria-hidden="true">error</span>
              <div>
                <p className="font-label text-label-md text-on-error-container">Student ID Declined by Admin</p>
                <p className="font-body text-body-sm text-on-error-container">Please upload a clearer photo of your GEHU Student ID card below to re-submit.</p>
              </div>
            </div>
          )}

          {idState === 'review' && (
            <div className="rounded-md bg-warning-container border border-warning/30 p-3 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[18px] text-on-warning-container mt-0.5" aria-hidden="true">hourglass_top</span>
              <div>
                <p className="font-label text-label-md text-on-warning-container">ID Card Under Review</p>
                <p className="font-body text-body-sm text-on-warning-container">Campus administration will verify your ID shortly.</p>
              </div>
            </div>
          )}

          {idState === 'required' && (
            <div className="rounded-md bg-warning-container border border-warning/30 p-3 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[18px] text-on-warning-container mt-0.5" aria-hidden="true">badge</span>
              <div>
                <p className="font-label text-label-md text-on-warning-container">Action Required: Upload Student ID</p>
                <p className="font-body text-body-sm text-on-warning-container">Upload a clear photo of your GEHU ID card below to unlock offering rides and requesting seats.</p>
              </div>
            </div>
          )}

          <label className="border border-dashed rounded-md p-5 flex flex-col items-center justify-center text-center gap-1.5 border-outline-strong bg-surface-subtle cursor-pointer hover:border-primary hover:bg-primary-container/20 transition-colors duration-state-change">
            <span className="w-10 h-10 rounded-full bg-surface-container text-on-surface-variant inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {uploadingId ? 'progress_activity' : 'upload_file'}
              </span>
            </span>
            <p className="font-label text-label-lg text-on-surface">
              {uploadingId ? 'Uploading ID Card...' : 'Upload or Update ID Card'}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">
              JPG or PNG, max 5 MB • Private campus storage
            </p>
            <input
              type="file"
              accept="image/jpeg,image/png"
              disabled={uploadingId}
              onChange={handleIdFileChange}
              className="sr-only"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline">
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-error-container text-on-error-container font-label text-label-md"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
              <span>Sign Out</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-lg"
            >
              <span>Go to Home Dashboard</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
            </button>
          </div>
        </article>
      </main>
    </div>
  );
}
