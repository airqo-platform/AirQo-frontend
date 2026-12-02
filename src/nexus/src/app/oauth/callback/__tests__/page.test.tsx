import { render, waitFor } from '@testing-library/react';
import { useSession } from 'next-auth/react';
import { redirectWithReload } from '@/shared/lib/auth-redirect';
import OAuthCallbackPage from '../page';

jest.mock('next-auth/react', () => ({
  useSession: jest.fn(),
}));

jest.mock('@/shared/lib/auth-redirect', () => {
  const actual = jest.requireActual('@/shared/lib/auth-redirect');

  return {
    ...actual,
    redirectWithReload: jest.fn(),
  };
});

describe('OAuth callback page', () => {
  beforeEach(() => {
    jest.mocked(redirectWithReload).mockClear();
    window.history.replaceState(
      {},
      '',
      '/oauth/callback?callbackUrl=%2Fuser%2Fmap%3Fview%3Dmap'
    );
  });

  it('returns failed handoffs to sign-in and preserves the intended destination', async () => {
    jest.mocked(useSession).mockReturnValue({
      data: null,
      status: 'unauthenticated',
      update: jest.fn(),
    });

    render(<OAuthCallbackPage />);

    await waitFor(() => {
      expect(redirectWithReload).toHaveBeenCalledWith(
        '/user/login?callbackUrl=%2Fuser%2Fmap%3Fview%3Dmap'
      );
    });
  });

  it('does not redirect an in-progress handoff', () => {
    jest.mocked(useSession).mockReturnValue({
      data: null,
      status: 'loading',
      update: jest.fn(),
    });

    render(<OAuthCallbackPage />);

    expect(redirectWithReload).not.toHaveBeenCalled();
  });
});
