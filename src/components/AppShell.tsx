import React from 'react';
import {
  CloudSun,
  History,
  LayoutDashboard,
  MapPin,
  PlusCircle,
  Settings,
  Sprout,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import type { Profile } from '@shared/schemas';
import type { UiDictionary } from '@shared/i18n';

export type NavRoute = 'dashboard' | 'new-advisory' | 'weather' | 'history' | 'settings' | 'report';

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  profile: Profile | null;
  dict: UiDictionary;
  onOpenAuthModal: () => void;
  isOnline: boolean;
  children: React.ReactNode;
}

export function AppShell({
  activeRoute,
  onNavigate,
  profile,
  dict,
  onOpenAuthModal,
  isOnline,
  children,
}: AppShellProps) {
  const navItems: Array<{ id: NavRoute; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: dict.nav.dashboard, icon: LayoutDashboard },
    { id: 'new-advisory', label: dict.nav.newAdvisory, icon: PlusCircle },
    { id: 'weather', label: dict.nav.weatherAlerts, icon: CloudSun },
    { id: 'history', label: dict.nav.history, icon: History },
    { id: 'settings', label: dict.nav.settings, icon: Settings },
  ];

  const isNavActive = (id: NavRoute) =>
    activeRoute === id || (activeRoute === 'report' && id === 'history');

  return (
    <div className="min-h-screen flex bg-slatebg text-charcoal">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:flex-col md:w-64 md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-slate-100">
          <div className="h-10 w-10 rounded-xl bg-forest text-white flex items-center justify-center shrink-0 shadow-sm">
            <Sprout className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-charcoal leading-tight truncate">{dict.appName}</h1>
            <p className="text-xs text-slate-600 truncate">{dict.appTagline}</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors touch-target ${
                  active
                    ? 'bg-forest-50 text-forest border border-forest-100 font-semibold'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-charcoal border border-transparent'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3">
          {profile && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <MapPin className="h-3.5 w-3.5 text-forest shrink-0" aria-hidden="true" />
                <span className="truncate">{profile.location_name || 'Set location'}</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 truncate">
                {profile.farm_size ?? 2} {profile.default_unit} · {profile.primary_soil_type ?? 'Loamy'} soil
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenAuthModal}
            className="w-full flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-left transition-colors touch-target"
          >
            <UserCheck className="h-4 w-4 text-forest shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-charcoal truncate">
                {profile?.full_name ?? 'Guest Demo'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {profile?.is_guest ? dict.common.guestBadge : 'Synced via Supabase'}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col md:pl-64 min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden h-9 w-9 rounded-lg bg-forest text-white flex items-center justify-center shrink-0">
              <Sprout className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-charcoal truncate md:hidden">{dict.appName}</p>
              <p className="hidden md:flex items-center gap-1.5 text-sm text-slate-700 font-medium truncate">
                <MapPin className="h-4 w-4 text-forest shrink-0" aria-hidden="true" />
                <span className="truncate">{profile?.location_name || 'Select farm location'}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amberwarn-50 text-amberwarn-700 border border-amber-200 px-2.5 py-1 text-xs font-semibold">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                Offline
              </span>
            )}
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="md:hidden inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-charcoal touch-target"
            >
              <UserCheck className="h-3.5 w-3.5 text-forest" aria-hidden="true" />
              <span className="max-w-[100px] truncate">
                {profile?.is_guest ? 'Demo' : profile?.full_name.split(' ')[0] ?? 'Account'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('new-advisory')}
              className="hidden sm:inline-flex btn-primary !py-2"
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>{dict.nav.newAdvisory}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10 print-full">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 shadow-lg"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 px-1 min-h-[56px] text-[10px] font-medium transition-colors ${
                active ? 'text-forest bg-forest-50/70' : 'text-slate-600 hover:text-charcoal'
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : ''}`} aria-hidden="true" />
              <span className="truncate max-w-full">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
