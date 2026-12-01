'use client';

import { useEffect, Suspense } from 'react';
import { useParams, usePathname } from 'next/navigation';
import ReactGA from 'react-ga4';
import { sanitizeAnalyticsPath } from '@/shared/lib/analytics-route';
import { getSanitizedAnalyticsPageContext } from '@/shared/utils/analytics';
import { GA_MEASUREMENT_ID } from '@/shared/utils/analyticsConstants';

export function GoogleAnalyticsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  useEffect(() => {
    // Only initialize Google Analytics if measurement ID is configured
    if (GA_MEASUREMENT_ID) {
      ReactGA.initialize(GA_MEASUREMENT_ID, {
        gtagOptions: { send_page_view: false },
      });
    }
  }, []);

  return (
    <Suspense fallback={null}>
      <GAPageView />
      {children}
    </Suspense>
  );
}

function GAPageView() {
  const pathname = usePathname();
  const params = useParams();
  const analyticsPath = sanitizeAnalyticsPath(
    pathname,
    (params ?? {}) as Record<string, string | string[]>
  );

  useEffect(() => {
    // Only send pageview if GA is configured
    if (pathname && GA_MEASUREMENT_ID) {
      // Send pageview to Google Analytics
      ReactGA.send({
        hitType: 'pageview',
        page: analyticsPath,
        ...getSanitizedAnalyticsPageContext(),
      });
    }
  }, [analyticsPath, pathname]);

  return null;
}
