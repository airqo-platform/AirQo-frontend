import type { Metadata } from 'next';
import { createRouteMetadata } from '@/shared/lib/metadata';

export const metadata: Metadata = createRouteMetadata({
  title: 'Create an account',
  description:
    'Create a free AirQo Nexus account to explore African air quality data, maps, analytics, and downloadable measurements.',
  noIndex: true,
});

export default function RegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
