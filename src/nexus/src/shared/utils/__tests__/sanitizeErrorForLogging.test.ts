import { sanitizeErrorForLogging } from '../sanitizeErrorForLogging';

describe('sanitizeErrorForLogging', () => {
  describe('primitive / falsy inputs', () => {
    it('null returns { message: "null" }', () => {
      const result = sanitizeErrorForLogging(null);
      expect(result).toEqual({ message: 'null' });
    });

    it('undefined returns { message: "undefined" }', () => {
      const result = sanitizeErrorForLogging(undefined);
      expect(result).toEqual({ message: 'undefined' });
    });

    it('false returns { message: "false" }', () => {
      const result = sanitizeErrorForLogging(false);
      expect(result).toEqual({ message: 'false' });
    });

    it('0 returns { message: "0" }', () => {
      const result = sanitizeErrorForLogging(0);
      expect(result).toEqual({ message: '0' });
    });

    it('string returns { message: the string }', () => {
      const result = sanitizeErrorForLogging('something went wrong');
      expect(result).toEqual({ message: 'something went wrong' });
    });

    it('number returns { message: stringified number }', () => {
      const result = sanitizeErrorForLogging(404);
      expect(result).toEqual({ message: '404' });
    });
  });

  describe('empty object', () => {
    it('returns all undefined for {}', () => {
      const result = sanitizeErrorForLogging({});
      expect(result.code).toBeUndefined();
      expect(result.message).toBeUndefined();
      expect(result.name).toBeUndefined();
      expect(result.status).toBeUndefined();
      expect(result.method).toBeUndefined();
      expect(result.statusText).toBeUndefined();
    });
  });

  describe('full object extraction', () => {
    it('extracts code, message, name, status, response.status, response.statusText, config.method', () => {
      const result = sanitizeErrorForLogging({
        code: 'ERR_NETWORK',
        message: 'Network Error',
        name: 'AxiosError',
        status: 503,
        response: {
          status: 500,
          statusText: 'Internal Server Error',
        },
        config: {
          method: 'post',
        },
      });
      expect(result.code).toBe('ERR_NETWORK');
      expect(result.message).toBe('Network Error');
      expect(result.name).toBe('AxiosError');
      expect(result.status).toBe(503);
      expect(result.statusText).toBe('Internal Server Error');
      expect(result.method).toBe('POST');
    });
  });

  describe('code as number', () => {
    it('extracts numeric code', () => {
      const result = sanitizeErrorForLogging({ code: 500 });
      expect(result.code).toBe(500);
    });
  });

  describe('status fallback logic', () => {
    it('prefers candidate.status over response.status', () => {
      const result = sanitizeErrorForLogging({
        status: 400,
        response: { status: 500 },
      });
      expect(result.status).toBe(400);
    });

    it('falls back to response.status when candidate.status is not a number', () => {
      const result = sanitizeErrorForLogging({
        status: 'not-a-number',
        response: { status: 502 },
      });
      expect(result.status).toBe(502);
    });

    it('response.status as non-number falls through to undefined', () => {
      const result = sanitizeErrorForLogging({
        response: { status: 'bad' },
      });
      expect(result.status).toBeUndefined();
    });
  });

  describe('config.method', () => {
    it('uppercases string method', () => {
      const result = sanitizeErrorForLogging({ config: { method: 'get' } });
      expect(result.method).toBe('GET');
    });

    it('non-string method falls through to undefined', () => {
      const result = sanitizeErrorForLogging({ config: { method: 123 } });
      expect(result.method).toBeUndefined();
    });

    it('missing config produces undefined method', () => {
      const result = sanitizeErrorForLogging({ config: {} });
      expect(result.method).toBeUndefined();
    });
  });

  describe('message as non-string', () => {
    it('non-string message falls through to undefined', () => {
      const result = sanitizeErrorForLogging({ message: 42 });
      expect(result.message).toBeUndefined();
    });

    it('object message falls through to undefined', () => {
      const result = sanitizeErrorForLogging({ message: { detail: 'fail' } });
      expect(result.message).toBeUndefined();
    });
  });

  describe('sensitive message redaction', () => {
    it('redacts authorization headers and bearer tokens', () => {
      const result = sanitizeErrorForLogging({
        message: 'Authorization: Bearer secret-token accessToken=private-token',
      });

      expect(result.message).toBe(
        'Authorization: [REDACTED] accessToken=[REDACTED]'
      );
    });

    it.each([
      'Basic dXNlcjpwYXNz',
      'Token secret-token',
      'Digest digest-token',
    ])('redacts the complete Authorization value for %s', value => {
      expect(sanitizeErrorForLogging(`Authorization: ${value}`).message).toBe(
        'Authorization: [REDACTED]'
      );
    });

    it('does not consume a following authorization header as a password value', () => {
      expect(
        sanitizeErrorForLogging(
          'password=hunter2 Authorization: Basic dXNlcjpwYXNz'
        ).message
      ).toBe('password=[REDACTED] Authorization: [REDACTED]');
    });

    it('redacts Basic credentials in escaped JSON authorization values', () => {
      const message = String.raw`"{\"authorization\":\"Basic credential\"}"`;

      expect(sanitizeErrorForLogging(message).message).toBe(
        String.raw`"{\"authorization\":\"[REDACTED]\"}"`
      );
    });

    it('redacts a quoted Digest authorization value with escaped quotes', () => {
      const message = String.raw`Authorization: "Digest username=\"alice\", realm=\"example\", response=\"digest-secret\"" status: 401`;

      expect(sanitizeErrorForLogging(message).message).toBe(
        'Authorization: [REDACTED] status: 401'
      );
    });

    it('consumes escaped quotes inside a quoted Authorization value', () => {
      const escapedQuote = String.fromCharCode(92, 34);
      const message =
        'Request failed: {"authorization":"Digest username=' +
        escapedQuote +
        'alice' +
        escapedQuote +
        ', realm=' +
        escapedQuote +
        'example' +
        escapedQuote +
        ', response=' +
        escapedQuote +
        'digest-secret' +
        escapedQuote +
        '"}';

      expect(sanitizeErrorForLogging(message).message).toBe(
        'Request failed: {"authorization":"[REDACTED]"}'
      );
    });

    it('redacts every parameter in an unquoted Digest authorization header', () => {
      const message =
        'Authorization: Digest username="alice", realm="example", nonce="nonce", uri="/api", response="digest-secret", qop=auth, nc=00000001, cnonce="client", opaque="opaque", algorithm=MD5\nNext-Header: keep-this';

      expect(sanitizeErrorForLogging(message).message).toBe(
        'Authorization: [REDACTED]\nNext-Header: keep-this'
      );
    });

    it('redacts escaped JSON keys for all supported sensitive labels', () => {
      const message = JSON.stringify(
        JSON.stringify({
          access_token: 'access-secret',
          refresh_token: 'refresh-secret',
          id_token: 'id-secret',
          password: 'password-secret',
          secret: 'secret-value',
        })
      );
      const expected = JSON.stringify(
        JSON.stringify({
          access_token: '[REDACTED]',
          refresh_token: '[REDACTED]',
          id_token: '[REDACTED]',
          password: '[REDACTED]',
          secret: '[REDACTED]',
        })
      );

      expect(sanitizeErrorForLogging(message).message).toBe(expected);
    });

    it('redacts the full Digest value from a JSON Authorization field', () => {
      const message = JSON.stringify({
        authorization:
          'Digest username="alice", realm="example", response="digest-secret"',
        requestId: 'request-123',
      });

      expect(sanitizeErrorForLogging(message).message).toBe(
        '{"authorization":"[REDACTED]","requestId":"request-123"}'
      );
    });

    it('redacts password and JWT values in primitive messages', () => {
      expect(
        sanitizeErrorForLogging('password: "private" JWT abc.def.ghi').message
      ).toBe('password: [REDACTED] JWT [REDACTED]');
    });

    it('redacts values for quoted JSON keys across all supported labels', () => {
      const result = sanitizeErrorForLogging(
        JSON.stringify({
          authorization: 'Bearer auth-secret',
          access_token: 'access-secret',
          refresh_token: 'refresh-secret',
          id_token: 'id-secret',
          password: 'password-secret',
          secret: 'secret-value',
        })
      );

      expect(result.message).toBe(
        '{"authorization":"[REDACTED]","access_token":"[REDACTED]","refresh_token":"[REDACTED]","id_token":"[REDACTED]","password":"[REDACTED]","secret":"[REDACTED]"}'
      );
    });
  });

  describe('response.statusText', () => {
    it('extracts string statusText', () => {
      const result = sanitizeErrorForLogging({
        response: { statusText: 'Not Found' },
      });
      expect(result.statusText).toBe('Not Found');
    });

    it('non-string statusText falls through to undefined', () => {
      const result = sanitizeErrorForLogging({
        response: { statusText: 404 },
      });
      expect(result.statusText).toBeUndefined();
    });
  });

  describe('name as non-string', () => {
    it('non-string name falls through to undefined', () => {
      const result = sanitizeErrorForLogging({ name: 123 });
      expect(result.name).toBeUndefined();
    });
  });
});
