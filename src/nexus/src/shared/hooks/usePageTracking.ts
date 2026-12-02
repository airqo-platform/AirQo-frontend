'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useParams, usePathname } from 'next/navigation';
import { usePostHog } from 'posthog-js/react';
import { sanitizeAnalyticsPath } from '@/shared/lib/analytics-route';
import { trackPageDwell } from '../utils/enhancedAnalytics';

interface ActivePage {
  pathname: string;
  analyticsPath: string;
  activeSince: number | null;
}

/** Tracks sanitized route dwell time while excluding time spent in a hidden tab. */
export const usePageTracking = (): void => {
  const pathname = usePathname();
  const params = useParams();
  const posthog = usePostHog();
  const activePageRef = useRef<ActivePage | null>(null);

  const analyticsPath = useMemo(
    () =>
      sanitizeAnalyticsPath(
        pathname,
        (params ?? {}) as Record<string, string | string[]>
      ),
    [pathname, params]
  );

  const recordDwell = useCallback(
    (transport?: 'sendBeacon' | 'fetch') => {
      const activePage = activePageRef.current;
      if (!activePage || activePage.activeSince === null) return;

      const now = Date.now();
      const seconds = Math.max(0, (now - activePage.activeSince) / 1000);
      activePage.activeSince = null;
      trackPageDwell(posthog, activePage.analyticsPath, seconds, {
        transport,
      });
    },
    [posthog]
  );

  useEffect(() => {
    if (!pathname) return;

    const previousPage = activePageRef.current;
    if (previousPage?.pathname === pathname) return;

    recordDwell();
    activePageRef.current = {
      pathname,
      analyticsPath,
      activeSince: document.visibilityState === 'visible' ? Date.now() : null,
    };
  }, [analyticsPath, pathname, recordDwell]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      const activePage = activePageRef.current;
      if (!activePage) return;

      if (document.visibilityState === 'hidden') {
        recordDwell('sendBeacon');
      } else if (activePage.activeSince === null) {
        activePage.activeSince = Date.now();
      }
    };

    const handlePageHide = () => recordDwell('sendBeacon');
    const handlePageShow = () => {
      const activePage = activePageRef.current;
      if (activePage && activePage.activeSince === null) {
        activePage.activeSince = Date.now();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [recordDwell]);
};
