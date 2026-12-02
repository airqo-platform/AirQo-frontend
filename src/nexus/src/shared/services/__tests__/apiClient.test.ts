import axios, { AxiosError, AxiosHeaders } from 'axios';
import { getSession } from 'next-auth/react';
import logger from '@/shared/lib/logger';
import { AuthType, ApiClient } from '../apiClient';

jest.unmock('axios');
jest.mock('next-auth/react', () => ({
  getSession: jest.fn(),
}));

describe('ApiClient session refresh rejection', () => {
  const previousApiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

  afterEach(() => {
    jest.restoreAllMocks();
    if (previousApiBaseUrl === undefined) {
      delete process.env.NEXT_PUBLIC_API_BASE_URL;
    } else {
      process.env.NEXT_PUBLIC_API_BASE_URL = previousApiBaseUrl;
    }
  });

  it('keeps an unauthorized refresh rejection out of network failure reporting', async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'https://api.example.test';
    const payload = btoa(
      JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 60 })
    );
    const expiredAccessToken = `header.${payload}.signature`;
    jest.mocked(getSession).mockResolvedValue({
      accessToken: expiredAccessToken,
    } as never);

    const refreshResponse = {
      data: {},
      status: 401,
      statusText: 'Unauthorized',
      headers: new AxiosHeaders(),
      config: { headers: new AxiosHeaders() },
    };
    jest
      .spyOn(axios, 'post')
      .mockRejectedValue(
        new AxiosError(
          'Unauthorized',
          'ERR_BAD_REQUEST',
          undefined,
          undefined,
          refreshResponse
        )
      );
    const slackErrorSpy = jest.spyOn(logger, 'errorWithSlack');
    const unauthorizedHandler = jest.fn();
    window.addEventListener('auth:unauthorized', unauthorizedHandler);

    try {
      const client = new ApiClient(AuthType.JWT);
      client.setAuthToken(expiredAccessToken);

      await expect(client.get('/protected')).rejects.toThrow(
        'The API rejected the session refresh'
      );

      expect(unauthorizedHandler).toHaveBeenCalledTimes(1);
      expect(
        (
          unauthorizedHandler.mock.calls[0][0] as CustomEvent
        ).detail.refreshRejectedFor(expiredAccessToken)
      ).toBe(true);
      expect(slackErrorSpy).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('auth:unauthorized', unauthorizedHandler);
    }
  });
});
