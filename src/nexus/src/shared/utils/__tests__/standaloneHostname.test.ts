import { selectStandaloneHostname } from '../../../../scripts/standalone-hostname';

describe('selectStandaloneHostname', () => {
  it.each(['127.0.0.1', '192.0.2.10', '::1', '2001:db8::1'])(
    'preserves explicit IP address %s',
    async hostname => {
      const canBindIpv6 = jest.fn(async () => true);

      await expect(
        selectStandaloneHostname(hostname, { canBindIpv6 })
      ).resolves.toBe(hostname);
      expect(canBindIpv6).not.toHaveBeenCalled();
    }
  );

  it.each([
    ['localhost', 'localhost'],
    ['LOCALHOST.', 'localhost'],
    ['localhost.localdomain', 'localhost'],
    ['api.localhost', 'localhost'],
    ['ip6-localhost', 'localhost'],
  ])('keeps loopback alias %s loopback-only', async (hostname, expected) => {
    const canBindIpv6 = jest.fn(async () => true);

    await expect(
      selectStandaloneHostname(hostname, { canBindIpv6 })
    ).resolves.toBe(expected);
    expect(canBindIpv6).not.toHaveBeenCalled();
  });

  it('keeps custom hostnames that resolve only to loopback scoped', async () => {
    const canBindIpv6 = jest.fn(async () => true);
    const resolveHostname = jest.fn(async () => [
      { address: '127.0.0.7', family: 4 },
    ]);

    await expect(
      selectStandaloneHostname('private-alias', {
        canBindIpv6,
        resolveHostname,
      })
    ).resolves.toBe('127.0.0.7');
    expect(canBindIpv6).not.toHaveBeenCalled();
  });

  it('uses IPv6 wildcard for the fallback when IPv6 is available', async () => {
    await expect(
      selectStandaloneHostname(undefined, { canBindIpv6: async () => true })
    ).resolves.toBe('::');
    await expect(
      selectStandaloneHostname('container-host', {
        canBindIpv6: async () => true,
        resolveHostname: async () => [{ address: '192.0.2.20', family: 4 }],
      })
    ).resolves.toBe('::');
  });

  it.each([
    ['http://localhost:3000', 'localhost'],
    ['http://127.0.0.1:3000', '127.0.0.1'],
    ['http://[::1]:3000', '::1'],
  ])(
    'keeps a local production server aligned with NEXTAUTH_URL %s',
    async (authUrl, expectedHostname) => {
      const canBindIpv6 = jest.fn(async () => true);

      await expect(
        selectStandaloneHostname(undefined, { authUrl, canBindIpv6 })
      ).resolves.toBe(expectedHostname);
      expect(canBindIpv6).not.toHaveBeenCalled();
    }
  );

  it('keeps the wildcard bind for deployed auth URLs', async () => {
    await expect(
      selectStandaloneHostname(undefined, {
        authUrl: 'https://nexus.airqo.net',
        canBindIpv6: async () => true,
      })
    ).resolves.toBe('::');
  });

  it('falls back to IPv4 wildcard when IPv6 is unavailable', async () => {
    await expect(
      selectStandaloneHostname(undefined, { canBindIpv6: async () => false })
    ).resolves.toBe('0.0.0.0');
    await expect(
      selectStandaloneHostname('container-host', {
        canBindIpv6: async () => false,
        resolveHostname: async () => [],
      })
    ).resolves.toBe('0.0.0.0');
  });
});
