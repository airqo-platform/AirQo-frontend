import { isPublicAuthRoute } from '../public-routes';

describe('isPublicAuthRoute', () => {
  it('allows the public home page', () => {
    expect(isPublicAuthRoute('/')).toBe(true);
  });

  it('allows authentication routes and invitation routes', () => {
    expect(isPublicAuthRoute('/user/login')).toBe(true);
    expect(isPublicAuthRoute('/oauth/callback')).toBe(true);
    expect(isPublicAuthRoute('/org-invite/token')).toBe(true);
  });

  it('does not allow authenticated dashboard routes', () => {
    expect(isPublicAuthRoute('/user/home')).toBe(false);
    expect(isPublicAuthRoute('/system/users')).toBe(false);
  });
});
