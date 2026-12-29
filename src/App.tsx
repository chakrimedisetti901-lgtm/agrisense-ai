import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getDictionary } from '@shared/i18n';
import type { AdvisoryDetail, AdvisoryMessage, FarmPlot, Profile } from '@shared/schemas';
import { api, ApiClientError } from '@/lib/api';
import { AppShell, type NavRoute } from '@/components/AppShell';
import { DashboardView } from '@/components/DashboardView';
import { NewAdvisoryForm } from '@/components/NewAdvisoryForm';
import { WeatherAlertsView } from '@/components/WeatherAlertsView';
import { HistoryView } from '@/components/HistoryView';
import { SettingsView } from '@/components/SettingsView';
import { AdvisoryReportView } from '@/components/AdvisoryReportView';
import { AuthBannerModal } from '@/components/AuthBannerModal';
import { LoadingCard } from '@/components/Badges';
import { useToast } from '@/components/ToastContext';

export function App() {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [selectedAdvisoryId, setSelectedAdvisoryId] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [weatherLocationOverride, setWeatherLocationOverride] = useState<{
    name: string;
    lat: number;
    lon: number;
  } | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const authQuery = useQuery({
    queryKey: ['auth-me'],
    queryFn: api.getMe,
    staleTime: 60_000,
  });

  const profile: Profile | null = authQuery.data?.profile ?? null;
  const plots: FarmPlot[] = authQuery.data?.plots ?? [];

  const dict = useMemo(
    () => getDictionary(profile?.preferred_language),
    [profile?.preferred_language]
  );

  const activeWeatherLoc = useMemo(() => {
    if (weatherLocationOverride) return weatherLocationOverride;
    return {
      name: profile?.location_name || 'Warangal, Telangana',
      lat: profile?.latitude ?? 17.9689,
      lon: profile?.longitude ?? 79.5941,
    };
  }, [weatherLocationOverride, profile]);

  const weatherQuery = useQuery({
    queryKey: ['weather', activeWeatherLoc.lat, activeWeatherLoc.lon, activeWeatherLoc.name],
    queryFn: () => api.getWeather(activeWeatherLoc.lat, activeWeatherLoc.lon, activeWeatherLoc.name),
    staleTime: 10 * 60_000,
  });

  const advisoriesQuery = useQuery({
    queryKey: ['advisories'],
    queryFn: () => api.listAdvisories(),
    staleTime: 30_000,
  });

  const reportQuery = useQuery({
    queryKey: ['advisory', selectedAdvisoryId],
    queryFn: () => api.getAdvisory(selectedAdvisoryId!),
    enabled: route === 'report' && Boolean(selectedAdvisoryId),
  });

  async function refreshAllAfterAuth() {
    setWeatherLocationOverride(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['auth-me'] }),
      queryClient.invalidateQueries({ queryKey: ['advisories'] }),
      queryClient.invalidateQueries({ queryKey: ['weather'] }),
    ]);
  }

  function handleOpenAdvisory(id: string) {
    setSelectedAdvisoryId(id);
    setRoute('report');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleGenerated(detail: AdvisoryDetail) {
    queryClient.setQueryData(['advisory', detail.id], detail);
    void queryClient.invalidateQueries({ queryKey: ['advisories'] });
    setSelectedAdvisoryId(detail.id);
    setRoute('report');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleDeleteAdvisory(id: string) {
    if (!window.confirm('Delete this saved advisory plan? This cannot be undone.')) return;
    setDeletingId(id);
    try {
      await api.deleteAdvisory(id);
      queryClient.removeQueries({ queryKey: ['advisory', id] });
      await queryClient.invalidateQueries({ queryKey: ['advisories'] });
      notify('Advisory plan deleted.', 'info');
      if (route === 'report' && selectedAdvisoryId === id) {
        setSelectedAdvisoryId(null);
        setRoute('history');
      }
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Failed to delete advisory.', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  function handleMessageAppended(userMsg: AdvisoryMessage, assistantMsg: AdvisoryMessage) {
    if (!selectedAdvisoryId) return;
    queryClient.setQueryData<AdvisoryDetail>(['advisory', selectedAdvisoryId], (old) => {
      if (!old) return old;
      return {
        ...old,
        messages: [...old.messages, userMsg, assistantMsg],
      };
    });
  }

  return (
    <AppShell
      activeRoute={route}
      onNavigate={(next) => {
        setRoute(next);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      profile={profile}
      dict={dict}
      onOpenAuthModal={() => setAuthModalOpen(true)}
      isOnline={isOnline}
    >
      {authQuery.isError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-alertred-50 p-4 text-sm text-alertred-700 mb-6">
          Unable to connect to the AgriSense API server. Make sure the backend is running on port 3001.
        </div>
      )}

      {route === 'dashboard' && (
        <DashboardView
          profile={profile}
          plots={plots}
          advisories={advisoriesQuery.data?.advisories ?? []}
          weather={weatherQuery.data}
          weatherLoading={weatherQuery.isLoading}
          dict={dict}
          onNavigate={setRoute}
          onOpenAdvisory={handleOpenAdvisory}
        />
      )}

      {route === 'new-advisory' && (
        <NewAdvisoryForm
          profile={profile}
          plots={plots}
          onGenerated={handleGenerated}
        />
      )}

      {route === 'weather' && (
        <WeatherAlertsView
          defaultLocation={activeWeatherLoc}
          weather={weatherQuery.data}
          loading={weatherQuery.isFetching}
          onLocationChange={setWeatherLocationOverride}
          onRefresh={() => void weatherQuery.refetch()}
        />
      )}

      {route === 'history' && (
        <HistoryView
          advisories={advisoriesQuery.data?.advisories ?? []}
          loading={advisoriesQuery.isLoading}
          dict={dict}
          onOpenAdvisory={handleOpenAdvisory}
          onDeleteAdvisory={(id) => void handleDeleteAdvisory(id)}
          onCreateNew={() => setRoute('new-advisory')}
          deletingId={deletingId}
        />
      )}

      {route === 'settings' && profile && (
        <SettingsView
          profile={profile}
          plots={plots}
          onProfileUpdated={(updated) => {
            queryClient.setQueryData(['auth-me'], { profile: updated, plots });
            setWeatherLocationOverride(null);
            void queryClient.invalidateQueries({ queryKey: ['weather'] });
          }}
          onPlotsUpdated={(updatedPlots) => {
            queryClient.setQueryData(['auth-me'], { profile, plots: updatedPlots });
          }}
          onOpenAuthModal={() => setAuthModalOpen(true)}
        />
      )}

      {route === 'settings' && !profile && <LoadingCard lines={6} />}

      {route === 'report' && (
        reportQuery.isLoading ? (
          <LoadingCard lines={8} />
        ) : reportQuery.data ? (
          <AdvisoryReportView
            advisory={reportQuery.data}
            dict={dict}
            onBack={() => setRoute('history')}
            onDelete={(id) => void handleDeleteAdvisory(id)}
            onMessageAppended={handleMessageAppended}
            deleting={deletingId === reportQuery.data.id}
          />
        ) : (
          <div className="card-surface p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-charcoal">Advisory report not found.</p>
            <button type="button" onClick={() => setRoute('history')} className="btn-secondary">
              Back to History
            </button>
          </div>
        )
      )}

      <AuthBannerModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        profile={profile}
        onAuthenticated={refreshAllAfterAuth}
      />
    </AppShell>
  );
}

export default App;
