import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockGetSitesSummaryAuthenticated = jest.fn();
const mockFetchAllSitesSummary = jest.fn();

jest.mock('@/shared/services/deviceService', () => ({
  deviceService: {
    getSitesSummaryAuthenticated: (...args: unknown[]) =>
      mockGetSitesSummaryAuthenticated(...args),
  },
}));

jest.mock('@/shared/services/siteSummary', () => ({
  fetchAllSitesSummary: (...args: unknown[]) =>
    mockFetchAllSitesSummary(...args),
}));

import { useResolveSiteByName } from '../useResolveSiteByName';

describe('useResolveSiteByName', () => {
  beforeEach(() => {
    window.localStorage.removeItem('nexus:site-slug-index');
    mockGetSitesSummaryAuthenticated.mockReset();
    mockFetchAllSitesSummary.mockReset();
  });

  it('uses a route site id immediately without requesting the site summary', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: React.PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => useResolveSiteByName('akwa', 'site-1'),
      { wrapper }
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(
      expect.objectContaining({ siteId: 'site-1', displayName: 'Akwa' })
    );
    expect(mockGetSitesSummaryAuthenticated).not.toHaveBeenCalled();
    expect(mockFetchAllSitesSummary).not.toHaveBeenCalled();
  });
});
