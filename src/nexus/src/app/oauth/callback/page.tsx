'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { LoadingState } from '@/shared/components/ui/loading-state';
import {
  normalizeCallbackUrl,
  redirectWithReload,
} from '@/shared/lib/auth-redirect';

export default function OAuthCallbackPage() {
  const { status } = useSession();

  useEffect(() => {
    if (status !== 'unauthenticated') return;

    const callbackUrl =
      normalizeCallbackUrl(
        new URLSearchParams(window.location.search).get('callbackUrl')
      ) || '/user/home';
    redirectWithReload(
      `/user/login?callbackUrl=${encodeURIComponent(callbackUrl)}`
    );
  }, [status]);

  return <LoadingState text="Completing sign in..." />;
}
