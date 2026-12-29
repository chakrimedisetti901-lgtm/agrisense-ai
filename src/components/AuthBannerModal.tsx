import React, { useState } from 'react';
import { Loader2, LogOut, Sprout, X } from 'lucide-react';
import { PROFILE_UNITS, SOIL_TYPES, UI_LANGUAGE_CODES } from '@shared/constants';
import type { Profile } from '@shared/schemas';
import { api, ApiClientError } from '@/lib/api';
import { useToast } from './ToastContext';

interface AuthBannerModalProps {
  open: boolean;
  onClose: () => void;
  profile: Profile | null;
  onAuthenticated: () => Promise<void>;
}

const LANG_LABELS: Record<(typeof UI_LANGUAGE_CODES)[number], string> = {
  en: 'English',
  te: 'Telugu (తెలుగు)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  kn: 'Kannada (ಕನ್ನಡ)',
  mr: 'Marathi (मराठी)',
};

export function AuthBannerModal({ open, onClose, profile, onAuthenticated }: AuthBannerModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showResend, setShowResend] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [locationName, setLocationName] = useState(profile?.location_name || 'Hyderabad, Telangana');
  const [farmSize, setFarmSize] = useState(String(profile?.farm_size ?? 2));
  const [unit, setUnit] = useState<'acres' | 'hectares'>(profile?.default_unit ?? 'acres');
  const [soilType, setSoilType] = useState(profile?.primary_soil_type ?? 'Loamy');
  const [language, setLanguage] = useState<Profile['preferred_language']>(profile?.preferred_language ?? 'en');
  const { notify } = useToast();

  if (!open) return null;

  async function handleGuest() {
    setBusy(true);
    setError(null);
    try {
      await api.continueGuest();
      await onAuthenticated();
      notify('Continuing in Guest Demo mode.', 'info');
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to start guest demo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try {
      await api.logout();
      await onAuthenticated();
      notify('Signed out. Switched back to Guest Demo workspace.', 'info');
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') {
        await api.login({ email, password });
        notify('Welcome back to AgriSense AI!', 'success');
      } else {
        const reg = await api.register({
          full_name: fullName,
          email,
          password,
          location_name: locationName,
          latitude: profile?.latitude ?? 17.385,
          longitude: profile?.longitude ?? 78.4867,
          default_unit: unit,
          preferred_language: language,
          primary_soil_type: soilType,
          farm_size: Math.max(0.1, Number(farmSize) || 1),
        });
        if (reg.needsEmailConfirmation) {
          notify('Check your email to confirm your Supabase account, then sign in.', 'info');
          setMode('login');
          return;
        }
        notify('Farm account created and synced with Supabase!', 'success');
      }
      await onAuthenticated();
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setShowResend(err.code === 'EMAIL_NOT_CONFIRMED');
      } else {
        setError('Authentication failed.');
        setShowResend(false);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResendConfirmation() {
    if (!email.trim()) return;
    setResending(true);
    try {
      await api.resendConfirmation(email.trim());
      notify('Confirmation email resent! Check your inbox and spam folder.', 'success');
      setShowResend(false);
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Could not resend email right now.', 'error');
    } finally {
      setResending(false);
    }
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Farm account setup"
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 bg-forest text-white">
          <div className="flex items-center gap-2.5">
            <Sprout className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-base font-bold">Farm Profile &amp; Account</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 hover:bg-white/15 touch-target flex items-center justify-center"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {profile && !profile.is_guest && (
            <div className="rounded-xl bg-forest-50 border border-forest-100 p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-forest truncate">Signed in as {profile.full_name}</p>
                <p className="text-xs text-slate-600 truncate">{profile.location_name}</p>
              </div>
              <button type="button" onClick={handleLogout} disabled={busy} className="btn-secondary !py-1.5 !px-3 text-xs">
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                mode === 'login' ? 'bg-white text-forest shadow-sm' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                mode === 'register' ? 'bg-white text-forest shadow-sm' : 'text-slate-600'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'register' && (
              <div>
                <label className="field-label" htmlFor="auth-name">Full Name</label>
                <input
                  id="auth-name"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="field-input"
                  placeholder="e.g., Ramesh Reddy"
                />
              </div>
            )}

            <div>
              <label className="field-label" htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field-input"
                placeholder="farmer@example.com"
              />
            </div>

            <div>
              <label className="field-label" htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field-input"
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Your password'}
              />
            </div>

            {mode === 'register' && (
              <>
                <div>
                  <label className="field-label" htmlFor="auth-loc">Farm Location</label>
                  <input
                    id="auth-loc"
                    required
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    className="field-input"
                    placeholder="Village, District"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="field-label" htmlFor="auth-size">Farm Size</label>
                    <input
                      id="auth-size"
                      type="number"
                      min="0.1"
                      step="0.1"
                      value={farmSize}
                      onChange={(e) => setFarmSize(e.target.value)}
                      className="field-input"
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="auth-unit">Unit</label>
                    <select
                      id="auth-unit"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value as 'acres' | 'hectares')}
                      className="field-input"
                    >
                      {PROFILE_UNITS.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="field-label" htmlFor="auth-soil">Primary Soil</label>
                    <select
                      id="auth-soil"
                      value={soilType}
                      onChange={(e) => setSoilType(e.target.value as Profile['primary_soil_type'])}
                      className="field-input"
                    >
                      {SOIL_TYPES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="field-label" htmlFor="auth-lang">Language</label>
                    <select
                      id="auth-lang"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as Profile['preferred_language'])}
                      className="field-input"
                    >
                      {UI_LANGUAGE_CODES.map((code) => (
                        <option key={code} value={code}>{LANG_LABELS[code]}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            )}

            {error && (
              <div role="alert" className="text-xs font-medium text-alertred-700 bg-alertred-50 border border-red-200 rounded-lg px-3 py-2 space-y-2">
                <p>{error}</p>
                {showResend && email.trim() && (
                  <button
                    type="button"
                    onClick={() => void handleResendConfirmation()}
                    disabled={resending}
                    className="text-forest font-semibold underline hover:text-forest-800"
                  >
                    {resending ? 'Sending…' : 'Resend confirmation email'}
                  </button>
                )}
              </div>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{mode === 'login' ? 'Sign In' : 'Create Farm Account'}</span>
            </button>
          </form>

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white px-2 text-slate-500">or try instantly</span>
            </div>
          </div>

          <button type="button" onClick={handleGuest} disabled={busy} className="btn-secondary w-full">
            Continue in Guest Demo Mode
          </button>
        </div>
      </div>
    </div>
  );
}
