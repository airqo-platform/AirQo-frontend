import { getLoginFailureCode } from '@/shared/lib/login-failure-code';

describe('getLoginFailureCode', () => {
  it('maps authentication rejection to the generic credentials error', () => {
    expect(getLoginFailureCode(401)).toBe('CredentialsSignin');
  });

  it('keeps throttling separate from incorrect credentials', () => {
    expect(getLoginFailureCode(429)).toBe('AuthRateLimited');
  });

  it.each([404, 500, 503])(
    'maps upstream status %i to service unavailable',
    status => {
      expect(getLoginFailureCode(status)).toBe('AuthServiceUnavailable');
    }
  );
});
