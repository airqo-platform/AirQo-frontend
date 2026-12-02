import type { AuthMethods } from '@/shared/types/api';

const AUTH_METHOD_KEYS = [
  'password',
  'google',
  'github',
  'linkedin',
  'microsoft',
  'twitter',
  'facebook',
  'apple',
] as const;

/** Normalize the provider flags returned by the API before storing them. */
export const normalizeAuthMethods = (
  value: unknown
): AuthMethods | undefined => {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const candidate = value as Partial<
    Record<(typeof AUTH_METHOD_KEYS)[number], unknown>
  >;
  if (!AUTH_METHOD_KEYS.some(key => key in candidate)) {
    return undefined;
  }

  return {
    password: Boolean(candidate.password),
    google: Boolean(candidate.google),
    github: Boolean(candidate.github),
    linkedin: Boolean(candidate.linkedin),
    microsoft: Boolean(candidate.microsoft),
    twitter: Boolean(candidate.twitter),
    facebook: Boolean(candidate.facebook),
    apple: Boolean(candidate.apple),
  };
};
