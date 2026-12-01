import { createRouteMetadata } from '@/shared/lib/metadata';

export const metadata = createRouteMetadata({
  title: 'Your Interests',
  description:
    'Choose your air quality interests to personalize your AirQo Nexus experience.',
  noIndex: true,
});

export default function InterestLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
