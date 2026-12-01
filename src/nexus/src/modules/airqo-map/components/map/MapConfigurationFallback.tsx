import React from 'react';
import { cn } from '@/shared/lib/utils';

interface MapConfigurationFallbackProps {
  className?: string;
  style?: React.CSSProperties;
}

export const MapConfigurationFallback: React.FC<
  MapConfigurationFallbackProps
> = ({ className, style }) => (
  <div
    role="status"
    className={cn(
      'flex h-full items-center justify-center rounded-lg bg-muted px-4 py-6 text-center',
      className
    )}
    style={style}
  >
    <div>
      <p className="text-muted-foreground">
        Map view is unavailable right now.
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        Please try again later. If this continues, contact support.
      </p>
    </div>
  </div>
);
