'use client';

import * as React from 'react';
import MapGL from 'react-map-gl/mapbox';
import { cn } from '@/shared/lib/utils';
import 'mapbox-gl/dist/mapbox-gl.css';
import { MapConfigurationFallback } from './MapConfigurationFallback';

interface MapBoxProps {
  className?: string;
  initialViewState?: {
    longitude: number;
    latitude: number;
    zoom: number;
  };
  style?: React.CSSProperties;
}

export const MapBox: React.FC<MapBoxProps> = ({
  className,
  initialViewState = {
    longitude: 17.61872846571009,
    latitude: 5.468074924059209,
    zoom: 2.6680390382433803,
  },
  style,
}) => {
  // SECURITY NOTE: Mapbox access token must be client-side accessible
  // because react-map-gl requires it for map initialization and API calls.
  // Token security is managed through Mapbox dashboard restrictions.
  // See docs/MAPBOX_SECURITY.md for security best practices.
  const mapboxAccessToken = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;

  if (!mapboxAccessToken) {
    return <MapConfigurationFallback className={className} style={style} />;
  }

  return (
    <div
      className={cn('h-full w-full overflow-visible', className)}
      style={style}
    >
      <MapGL
        mapboxAccessToken={mapboxAccessToken}
        initialViewState={initialViewState}
        style={{ width: '100%', height: '100%' }}
        mapStyle="mapbox://styles/mapbox/streets-v12"
        minZoom={0.5}
        maxZoom={18}
        attributionControl={false}
      />
    </div>
  );
};
