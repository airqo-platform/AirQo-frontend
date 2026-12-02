import React from 'react';
import { MapPage } from '@/modules/airqo-map';
import { createRouteMetadata } from '@/shared/lib/metadata';

export const metadata = createRouteMetadata({
  title: 'Air Quality Map',
  description:
    'Explore air quality readings and monitoring locations across Africa with the AirQo Nexus map.',
  noIndex: true,
});

const Page = () => {
  return <MapPage />;
};

export default Page;
