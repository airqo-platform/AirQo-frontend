import {
  clearPendingAuthAnalytics,
  consumePendingAuthAnalytics,
  storePendingAuthAnalytics,
} from '../pending-auth-analytics';

describe('pending social-auth analytics', () => {
  beforeEach(() => sessionStorage.clear());

  it('records only a coarse provider and mode until a successful session is observed', () => {
    storePendingAuthAnalytics('login', 'google', 1000);

    expect(consumePendingAuthAnalytics(2000)).toEqual({
      mode: 'login',
      provider: 'google',
    });
    expect(consumePendingAuthAnalytics(2001)).toBeNull();
  });

  it('drops stale or future-dated attempts', () => {
    storePendingAuthAnalytics('register', 'github', 1000);
    expect(consumePendingAuthAnalytics(1000 + 15 * 60 * 1000 + 1)).toBeNull();

    storePendingAuthAnalytics('login', 'linkedin', 5000);
    expect(consumePendingAuthAnalytics(4999)).toBeNull();
  });

  it('clears a pending social attempt before credential sign-in', () => {
    storePendingAuthAnalytics('login', 'twitter', 1000);
    clearPendingAuthAnalytics();

    expect(consumePendingAuthAnalytics(1001)).toBeNull();
  });
});
