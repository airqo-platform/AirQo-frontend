import { createRouteMetadata } from '@/shared/lib/metadata';

export const metadata = createRouteMetadata({
  title: 'Reset Password',
  description:
    'Set a new password for your AirQo Nexus account using your reset link.',
  noIndex: true,
});

export default function ResetPasswordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
