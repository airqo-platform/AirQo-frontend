import { createRouteMetadata } from '@/shared/lib/metadata';

export const metadata = createRouteMetadata({
  title: 'Verify Email',
  description:
    'Verify your AirQo Nexus account email address to complete registration.',
  noIndex: true,
});

export default function VerifyEmailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
