import type { Metadata } from 'next';
import { createRouteMetadata } from '@/shared/lib/metadata';

export const metadata: Metadata = createRouteMetadata({
  title: 'Sign in',
  description:
    'Sign in to AirQo Nexus to explore air quality maps, analytics, rankings, and data exports across Africa.',
  noIndex: true,
});

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
