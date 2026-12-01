import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { createRouteMetadata } from '@/shared/lib/metadata';
import { getRequestMetadataBase } from '@/shared/lib/site-url';

const loginMetadata: Metadata = createRouteMetadata({
  title: 'Sign in',
  description:
    'Sign in to AirQo Nexus to explore air quality maps, analytics, rankings, and data exports across Africa.',
  noIndex: true,
});

export async function generateMetadata(): Promise<Metadata> {
  const metadataBase = getRequestMetadataBase(headers());

  return metadataBase ? { ...loginMetadata, metadataBase } : loginMetadata;
}

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
