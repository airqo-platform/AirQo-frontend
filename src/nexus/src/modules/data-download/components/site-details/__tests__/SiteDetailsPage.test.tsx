import React from 'react';
import { render, screen } from '@testing-library/react';

const mockUseRecentReadings = jest.fn();
const mockUseResolveSiteByName = jest.fn();

jest.mock('next/link', () => ({ __esModule: true, default: 'a' }));
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock('@/shared/hooks', () => ({
  useUser: () => ({ user: { id: 'user-1' }, activeGroup: { id: 'group-1' } }),
}));
jest.mock('@/modules/analytics', () => ({
  useRecentReadings: (...args: unknown[]) => mockUseRecentReadings(...args),
}));
jest.mock('@/modules/analytics/utils/recentReadings', () => ({
  selectLatestRecentReading: () => null,
}));
jest.mock('@/modules/data-download/hooks/useResolveSiteByName', () => ({
  useResolveSiteByName: (...args: unknown[]) =>
    mockUseResolveSiteByName(...args),
}));
jest.mock('@/shared/components/ui/loading-state', () => ({
  LoadingState: () => null,
}));
jest.mock('@/shared/components/ui/error-state', () => ({
  ErrorState: () => null,
}));
jest.mock('@/shared/components/ui/button', () => ({ Button: () => null }));
jest.mock('../SiteCurrentReadingCard', () => ({
  SiteCurrentReadingCard: () => null,
}));
jest.mock('../SiteTrendChartCard', () => ({ SiteTrendChartCard: () => null }));
jest.mock('../SiteForecastCard', () => ({ SiteForecastCard: () => null }));
jest.mock('../SiteHealthRecommendationsCard', () => ({
  SiteHealthRecommendationsCard: () => null,
}));

import { SiteDetailsPage } from '../SiteDetailsPage';

describe('SiteDetailsPage', () => {
  beforeEach(() => {
    mockUseRecentReadings.mockReset();
    mockUseRecentReadings.mockReturnValue({
      readings: [],
      isLoading: false,
      isFetching: false,
      error: null,
      refetch: jest.fn(),
    });
    mockUseResolveSiteByName.mockReset();
    mockUseResolveSiteByName.mockReturnValue({
      data: null,
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    });
  });

  it('opens an id-backed detail page using only the recent measurements request', () => {
    render(
      <SiteDetailsPage
        siteSlug="akwa"
        siteId="site-1"
        backHref="/user/data-export"
      />
    );

    expect(screen.getByRole('heading', { name: 'Akwa' })).toBeInTheDocument();
    expect(mockUseRecentReadings).toHaveBeenCalledWith(
      expect.objectContaining({
        siteIds: ['site-1'],
        measurementsOnly: true,
        keepPreviousData: false,
      })
    );
  });
});
