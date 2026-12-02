export type LoginFailureCode =
  | 'CredentialsSignin'
  | 'AuthRateLimited'
  | 'AuthServiceUnavailable';

/** Keep upstream outages and throttling distinct from rejected credentials. */
export const getLoginFailureCode = (status: number): LoginFailureCode => {
  if (status === 429) {
    return 'AuthRateLimited';
  }

  if (status === 404 || status >= 500) {
    return 'AuthServiceUnavailable';
  }

  return 'CredentialsSignin';
};
