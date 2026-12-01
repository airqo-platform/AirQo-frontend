import React from 'react';
import { render, screen } from '@testing-library/react';
import { MapConfigurationFallback } from '../MapConfigurationFallback';

describe('MapConfigurationFallback', () => {
  it('shows generic guidance without exposing configuration identifiers', () => {
    render(<MapConfigurationFallback />);

    const fallback = screen.getByRole('status');
    expect(fallback).toHaveTextContent('Map view is unavailable right now.');
    expect(fallback).toHaveTextContent('Please try again later.');
    expect(fallback.textContent).not.toMatch(
      /NEXT_PUBLIC_|MAPBOX|access token/i
    );
  });
});
