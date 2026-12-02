import type { Metadata } from 'next';
import { createRouteMetadata } from '@/shared/lib/metadata';

export const metadata: Metadata = createRouteMetadata({
  title: 'Organization invitation',
  description:
    'Review and accept an invitation to join an organization in AirQo Nexus.',
  noIndex: true,
});

export default function OrganizationInviteLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
