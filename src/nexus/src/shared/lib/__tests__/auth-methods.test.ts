import { normalizeAuthMethods } from '../auth-methods';

describe('normalizeAuthMethods', () => {
  it('normalizes known provider flags to booleans', () => {
    expect(
      normalizeAuthMethods({ password: 1, google: true, microsoft: false })
    ).toEqual({
      password: true,
      google: true,
      github: false,
      linkedin: false,
      microsoft: false,
      twitter: false,
      facebook: false,
      apple: false,
    });
  });

  it('ignores objects that do not contain a recognized provider', () => {
    expect(normalizeAuthMethods({ role: 'admin' })).toBeUndefined();
    expect(normalizeAuthMethods(null)).toBeUndefined();
  });
});
