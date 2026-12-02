import useSWR from 'swr';
import useSWRMutation from 'swr/mutation';
import { useSWRConfig } from 'swr';
import { authService } from '../services/authService';
import { userService } from '../services/userService';
import { usePostHog } from 'posthog-js/react';
import { trackAuthEvent } from '../utils/enhancedAnalytics';
import { swrRetryPolicy } from '../lib/retryPolicy';
import type {
  LoginRequest,
  CheckEmailRequest,
  RegisterRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  UserDetailsResponse,
  UserRolesResponse,
} from '../types/api';

// User Details fetcher
const userDetailsFetcher = async (
  userId: string
): Promise<UserDetailsResponse> => {
  return await userService.getUserDetails(userId);
};

// User Roles fetcher
const userRolesFetcher = async (): Promise<UserRolesResponse> => {
  return await userService.getUserRoles();
};

// User Roles by ID fetcher
const userRolesByIdFetcher = async (
  userId: string
): Promise<UserRolesResponse> => {
  return await userService.getUserRolesById(userId);
};

// Login mutation
export const useLogin = () => {
  const posthog = usePostHog();
  return useSWRMutation(
    'auth/login',
    async (key, { arg }: { arg: LoginRequest }) => {
      return await authService.login(arg);
    },
    {
      onSuccess: data => {
        trackAuthEvent(posthog, 'login', {
          result: 'success',
          has_token: Boolean(data?.token),
        });
      },
    }
  );
};

// Check whether an account exists before continuing to credentials.
export const useCheckEmail = () => {
  return useSWRMutation(
    'auth/check-email',
    async (key, { arg }: { arg: CheckEmailRequest }) => {
      return await authService.checkEmail(arg);
    }
  );
};

// Register mutation
export const useRegister = () => {
  const posthog = usePostHog();
  return useSWRMutation(
    'auth/register',
    async (key, { arg }: { arg: RegisterRequest }) => {
      const response = await authService.register(arg);

      trackAuthEvent(posthog, 'register', {
        category: arg.category,
        result: 'success',
      });

      return response;
    }
  );
};

// Forgot password mutation
export const useForgotPassword = () => {
  const posthog = usePostHog();
  return useSWRMutation(
    'auth/forgot-password',
    async (key, { arg }: { arg: ForgotPasswordRequest }) => {
      return await authService.forgotPassword(arg);
    },
    {
      onSuccess: () => {
        trackAuthEvent(posthog, 'password_reset_requested', {
          result: 'success',
        });
      },
    }
  );
};

// Reset password mutation
export const useResetPassword = () => {
  const posthog = usePostHog();
  return useSWRMutation(
    'auth/reset-password',
    async (key, { arg }: { arg: ResetPasswordRequest }) => {
      return await authService.resetPassword(arg);
    },
    {
      onSuccess: () => {
        trackAuthEvent(posthog, 'password_reset_completed', {
          result: 'success',
        });
      },
    }
  );
};

// Verify email mutation
export const useVerifyEmail = () => {
  return useSWRMutation(
    'auth/verify-email',
    async (key, { arg }: { arg: { userId: string; token: string } }) => {
      return await userService.verifyEmail(arg.userId, arg.token);
    }
  );
};

// User details hook
export const useUserDetails = (userId: string | null) => {
  return useSWR<UserDetailsResponse>(
    userId ? `user/details/${userId}` : null,
    userId ? () => userDetailsFetcher(userId) : null,
    {
      revalidateOnFocus: false,
      // User details are the head of the user -> group -> cohorts -> sites
      // chain; a stuck user fetch stalls everything, so reconnect
      // revalidation + bounded network retry must apply (issue #4023).
      ...swrRetryPolicy,
      // The auth tree mounts more than once per load; reuse the cached
      // profile instead of re-firing the request on each remount.
      revalidateIfStale: false,
      dedupingInterval: 5000,
    }
  );
};

// User roles hook
export const useUserRoles = () => {
  return useSWR<UserRolesResponse>('user/roles', userRolesFetcher, {
    revalidateOnFocus: false,
    ...swrRetryPolicy,
    revalidateIfStale: false,
    dedupingInterval: 10000,
  });
};

// User roles by ID hook
export const useUserRolesById = (userId: string | null) => {
  return useSWR<UserRolesResponse>(
    userId ? `user/roles/${userId}` : null,
    userId ? () => userRolesByIdFetcher(userId) : null,
    {
      revalidateOnFocus: false,
      ...swrRetryPolicy,
      revalidateIfStale: false,
      dedupingInterval: 10000,
    }
  );
};

// Cache invalidation helper
export const useMutateUserData = () => {
  const { mutate } = useSWRConfig();

  return {
    invalidateUserData: () => {
      mutate(key => {
        const rootKey =
          typeof key === 'string'
            ? key
            : Array.isArray(key) && typeof key[0] === 'string'
              ? key[0]
              : null;
        return rootKey?.startsWith('user/') ?? false;
      });
    },
  };
};
