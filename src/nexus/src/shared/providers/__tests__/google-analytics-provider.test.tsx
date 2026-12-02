import { render } from '@testing-library/react';
import ReactGA from 'react-ga4';
import { GoogleAnalyticsProvider } from '../google-analytics-provider';

jest.mock('next/navigation', () => ({
  useParams: () => ({}),
  usePathname: () => '/user/delete/confirm/short-token',
}));

jest.mock('react-ga4', () => ({
  __esModule: true,
  default: {
    initialize: jest.fn(),
    send: jest.fn(),
  },
}));

jest.mock('@/shared/utils/analyticsConstants', () => ({
  GA_MEASUREMENT_ID: 'G-TEST',
}));

describe('GoogleAnalyticsProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.history.replaceState(
      {},
      '',
      '/user/delete/confirm/short-token?token=private#fragment'
    );
    Object.defineProperty(document, 'referrer', {
      configurable: true,
      value: 'https://referrer.example/user/home?code=private',
    });
  });

  it('sends sanitized full URL fields with page views', () => {
    render(
      <GoogleAnalyticsProvider>
        <div>Content</div>
      </GoogleAnalyticsProvider>
    );

    expect(ReactGA.send).toHaveBeenCalledWith({
      hitType: 'pageview',
      page: '/user/delete/confirm/:dynamic',
      page_location: 'http://localhost/user/delete/confirm/:dynamic',
      page_referrer: 'https://referrer.example/user/home',
    });
  });
});
