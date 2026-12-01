'use client';

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import AuthLayout from '@/shared/layouts/AuthLayout';
import SocialAuthSection from '@/shared/components/auth/SocialAuthSection';
import SelectedEmailCard from '@/shared/components/auth/SelectedEmailCard';
import { signIn } from 'next-auth/react';
import { usePostHog } from 'posthog-js/react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button, Input } from '@/shared/components/ui';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from '@/shared/components/ui';
import { loginSchema, type LoginFormData } from '@/shared/lib/validators';
import { EMAIL_MAX, PASSWORD_MAX } from '@/shared/lib/validation-limits';
import {
  normalizeCallbackUrl,
  redirectWithReload,
} from '@/shared/lib/auth-redirect';
import { CROSS_TAB_LOGIN_KEY } from '@/shared/hooks/useLogout';
import { LoadingState } from '@/shared/components/ui/loading-state';
import { setPendingRegistrationEmail } from '@/shared/lib/registration-handoff';
import { sanitizeErrorForLogging } from '@/shared/utils/sanitizeErrorForLogging';
import { clearPendingAuthAnalytics } from '@/shared/lib/pending-auth-analytics';
import { trackAuthEvent } from '@/shared/utils/enhancedAnalytics';

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <LoginPageContent />
    </Suspense>
  );
}

function LoginPageContent() {
  const posthog = usePostHog();
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<'email' | 'password'>('email');
  const stepContainerRef = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();
  const callbackUrl =
    normalizeCallbackUrl(searchParams.get('callbackUrl')) || '/user/home';

  const {
    register,
    handleSubmit,
    trigger,
    watch,
    resetField,
    setFocus,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
    mode: 'onChange',
  });

  const emailValue = (watch('email') || '').trim();

  useEffect(() => {
    if (step === 'email') {
      setFocus('email');
    } else {
      setFocus('password');
    }
  }, [setFocus, step]);

  const handleContinue = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const isEmailValid = await trigger('email');
    if (!isEmailValid) {
      return;
    }

    setStep('password');
  };

  const handleGoBack = () => {
    resetField('password');
    setStep('email');
  };

  const handleRegisterClick = () => {
    if (emailValue) {
      setPendingRegistrationEmail(emailValue);
    }
  };

  const onSubmit = async (data: LoginFormData) => {
    setLoading(true);

    try {
      clearPendingAuthAnalytics();
      const res = await signIn('credentials', {
        redirect: false,
        email: data.email,
        password: data.password,
        callbackUrl,
      });

      if (!res) {
        trackAuthEvent(posthog, 'login', {
          result: 'failure',
          failure_category: 'no_response',
        });
        toast.error(
          'Sign-in temporarily unavailable',
          'We could not confirm the sign-in response. Please try again.'
        );
        return;
      }

      if (res?.error) {
        const failureCategory =
          res.error === 'AuthRateLimited'
            ? 'rate_limited'
            : res.error === 'AuthServiceUnavailable'
              ? 'service_unavailable'
              : res.error === 'CredentialsSignin'
                ? 'invalid_credentials'
                : 'other';
        trackAuthEvent(posthog, 'login', {
          result: 'failure',
          failure_category: failureCategory,
        });
        let errorMessage =
          'Unable to sign in. Please check your details and try again.';
        let errorTitle = 'Sign-in failed';

        // Map the generic error code to a user-friendly message
        if (res.error === 'CredentialsSignin') {
          errorMessage =
            'Incorrect username or password. Please check your credentials and try again.';
          errorTitle = 'Invalid Credentials';
        } else if (res.error === 'AuthServiceUnavailable') {
          errorMessage =
            'We could not reach the sign-in service. Check your connection and try again.';
          errorTitle = 'Sign-in temporarily unavailable';
        } else if (res.error === 'AuthRateLimited') {
          errorMessage =
            'There have been too many sign-in attempts. Please wait a moment and try again.';
          errorTitle = 'Please try again shortly';
        }

        toast.error(errorTitle, errorMessage);
      } else {
        trackAuthEvent(posthog, 'login', { result: 'success' });
        toast.success('Welcome back!', 'You have successfully signed in.');

        // Signal other tabs/apps that login occurred
        try {
          localStorage.setItem(CROSS_TAB_LOGIN_KEY, String(Date.now()));
        } catch {
          // Ignore storage errors
        }

        redirectWithReload(normalizeCallbackUrl(res?.url) || callbackUrl);
      }
    } catch (error) {
      const safeError = sanitizeErrorForLogging(error);
      console.error('Unexpected login error:', {
        code: safeError.code,
        name: safeError.name,
        status: safeError.status,
      });
      toast.error(
        'Login Failed',
        'An unexpected error occurred. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      heading="Access open air quality data and insights across Africa"
      subtitle="AirQo provides openly available air quality data to support research, policy, and public awareness."
    >
      {step === 'email' ? (
        <form onSubmit={handleContinue} className="w-full space-y-4">
          <Input
            label="Email Address"
            type="email"
            placeholder="user@example.com"
            error={errors.email?.message}
            maxLength={EMAIL_MAX}
            {...register('email')}
          />

          <Button type="submit" fullWidth disabled={loading}>
            Continue
          </Button>

          <SocialAuthSection
            mode="login"
            disabled={loading}
            callbackUrl={callbackUrl}
          />

          <div className="w-full pt-0 text-center">
            <p className="text-sm">
              Don&apos;t have an account?{' '}
              <Link
                href="/user/creation/individual/register"
                className="text-blue-600"
                onClick={handleRegisterClick}
              >
                Register
              </Link>
            </p>
          </div>
        </form>
      ) : (
        <div
          ref={stepContainerRef}
          tabIndex={-1}
          className="w-full space-y-4 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        >
          <SelectedEmailCard email={emailValue} onChangeEmail={handleGoBack} />

          <>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <Input
                label="Password"
                type="password"
                placeholder="password"
                error={errors.password?.message}
                containerClassName="mb-0"
                showPasswordToggle
                maxLength={PASSWORD_MAX}
                {...register('password')}
              />

              <div className="flex items-center justify-end gap-3">
                <Link
                  href="/user/forgotPwd"
                  className="text-sm font-medium text-blue-600 hover:text-blue-800"
                >
                  Forgot Password?
                </Link>
              </div>

              <Button
                type="submit"
                fullWidth
                loading={loading}
                disabled={loading}
              >
                {loading ? 'Signing in...' : 'Login'}
              </Button>
            </form>
            <SocialAuthSection
              mode="login"
              disabled={loading}
              callbackUrl={callbackUrl}
            />
          </>

          <div className="w-full pt-0 text-center">
            <p className="text-sm">
              Don&apos;t have an account?{' '}
              <Link
                href="/user/creation/individual/register"
                className="text-blue-600"
                onClick={handleRegisterClick}
              >
                Register
              </Link>
            </p>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}
