import React from 'react';
import { ProfilePage } from '@/modules/user-profile';
import { createRouteMetadata } from '@/shared/lib/metadata';

export const metadata = createRouteMetadata({
  title: 'User Profile',
  description:
    'Manage your AirQo Nexus account details, security settings, and preferences.',
  noIndex: true,
});

const Page = () => {
  return <ProfilePage />;
};

export default Page;
