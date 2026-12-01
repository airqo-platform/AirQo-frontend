import { createRouteMetadata } from '@/shared/lib/metadata';

export const metadata = createRouteMetadata({
  title: 'Forgot Password',
  description: 'Request a secure password reset for your AirQo Nexus account.',
  noIndex: true,
});

export default function ForgotPwdLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
