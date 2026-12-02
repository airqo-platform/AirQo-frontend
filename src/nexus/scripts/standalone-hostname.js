const { createServer, isIP } = require('node:net');
const dns = require('node:dns');

const LOOPBACK_HOSTNAMES = new Set([
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
]);

function normalizeHostname(hostname) {
  return hostname.trim().toLowerCase().replace(/\.+$/, '');
}

function isLoopbackHostname(hostname) {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    LOOPBACK_HOSTNAMES.has(hostname)
  );
}

function lookupHostname(hostname) {
  return new Promise(resolve => {
    let settled = false;
    let timeout;

    const finish = addresses => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resolve(addresses);
    };

    timeout = setTimeout(() => finish([]), 1000);
    try {
      dns.lookup(hostname, { all: true, verbatim: true }, (error, addresses) =>
        finish(error ? [] : addresses)
      );
    } catch {
      finish([]);
    }
  });
}

function isLoopbackAddress(address) {
  if (isIP(address) === 4) {
    return address.startsWith('127.');
  }

  return address.toLowerCase() === '::1';
}

function supportsIpv6() {
  return new Promise(resolve => {
    const server = createServer();
    let settled = false;

    const finish = supported => {
      if (settled) return;
      settled = true;

      if (!server.listening) {
        resolve(supported);
        return;
      }

      server.close(error => resolve(supported && !error));
    };

    server.once('error', () => finish(false));
    server.listen({ host: '::1', port: 0, ipv6Only: false }, () =>
      finish(true)
    );
  });
}

async function selectStandaloneHostname(
  configuredHostname,
  { canBindIpv6 = supportsIpv6, resolveHostname = lookupHostname, authUrl } = {}
) {
  let configured =
    typeof configuredHostname === 'string' ? configuredHostname.trim() : '';

  if (!configured && typeof authUrl === 'string' && authUrl.trim()) {
    try {
      let authHost = new URL(authUrl).hostname.toLowerCase();
      if (authHost.startsWith('[') && authHost.endsWith(']')) {
        authHost = authHost.slice(1, -1);
      }

      if (isIP(authHost) && isLoopbackAddress(authHost)) {
        configured = authHost;
      } else if (isLoopbackHostname(normalizeHostname(authHost))) {
        configured = 'localhost';
      }
    } catch {
      // Ignore invalid auth URLs and keep the normal wildcard fallback.
    }
  }

  if (configured && isIP(configured)) {
    return configured;
  }

  if (configured) {
    const normalized = normalizeHostname(configured);
    if (isLoopbackHostname(normalized)) {
      return normalized === 'localhost' &&
        configured.toLowerCase() === 'localhost'
        ? configured
        : 'localhost';
    }

    const addresses = await resolveHostname(configured);
    if (
      addresses.length > 0 &&
      addresses.every(({ address }) => isLoopbackAddress(address))
    ) {
      return addresses[0].address;
    }
  }

  let ipv6Available = false;
  try {
    ipv6Available = await canBindIpv6();
  } catch {
    // Keep startup available on hosts where the IPv6 capability probe fails.
  }

  return ipv6Available ? '::' : '0.0.0.0';
}

module.exports = {
  selectStandaloneHostname,
};
