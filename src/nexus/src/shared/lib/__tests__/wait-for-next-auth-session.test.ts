import type { Session } from 'next-auth';
import { waitForNextAuthSession } from '../wait-for-next-auth-session';

const makeSessionResponse = (session: Session | null, ok = true) =>
  ({
    ok,
    json: async () => session,
  }) as Response;

describe('waitForNextAuthSession', () => {
  it('keeps polling successful empty reads until the new session cookie is visible', async () => {
    const expectedSession = {
      user: { email: 'person@example.com' },
      accessToken: 'expected-token',
      expires: new Date(Date.now() + 60_000).toISOString(),
    } as Session;
    const fetchSession = jest
      .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
      .mockResolvedValueOnce(makeSessionResponse(null))
      .mockResolvedValueOnce(makeSessionResponse(null))
      .mockResolvedValueOnce(makeSessionResponse(expectedSession));

    await expect(
      waitForNextAuthSession(() => true, 'expected-token', {
        timeoutMs: 1_000,
        pollIntervalMs: 0,
        fetchSession,
      })
    ).resolves.toEqual(expectedSession);

    expect(fetchSession).toHaveBeenCalledTimes(3);
  });

  it('does not retry failed HTTP responses', async () => {
    const fetchSession = jest
      .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
      .mockResolvedValue(makeSessionResponse(null, false));

    await expect(
      waitForNextAuthSession(() => true, null, { fetchSession })
    ).resolves.toBeNull();
    expect(fetchSession).toHaveBeenCalledTimes(1);
  });

  it('does not retry network failures or aborted requests', async () => {
    const fetchSession = jest
      .fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>()
      .mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(
      waitForNextAuthSession(() => true, null, { fetchSession })
    ).resolves.toBeNull();
    expect(fetchSession).toHaveBeenCalledTimes(1);
  });

  it('does not start a request after the caller has cancelled bootstrap', async () => {
    const fetchSession = jest.fn<
      ReturnType<typeof fetch>,
      Parameters<typeof fetch>
    >();

    await expect(
      waitForNextAuthSession(() => false, null, { fetchSession })
    ).resolves.toBeNull();
    expect(fetchSession).not.toHaveBeenCalled();
  });
});
