'use client';

import AuthLayout from '@/shared/layouts/AuthLayout';
import Link from 'next/link';
import { Button, Input } from '@/shared/components/ui';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from '@/shared/components/ui';
import {
  forgotPwdSchema,
  type ForgotPwdFormData,
} from '@/shared/lib/validators';
import { EMAIL_MAX } from '@/shared/lib/validation-limits';
import { useForgotPassword } from '@/shared/hooks/useAuth';
import { Suspense, useState } from 'react';
import { LoadingState } from '@/shared/components/ui/loading-state';
import { isAxiosError } from 'axios';

const GENERIC_RESET_REQUEST_MESSAGE =
  'If an account exists for this email, reset instructions will be sent.';

const isResetServiceUnavailable = (error: unknown): boolean => {
  if (!isAxiosError(error)) {
    return false;
  }

  if (error.response) {
    return error.response.status >= 500 && error.response.status < 600;
  }

  return ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(
    error.code || ''
  );
};

export default function ForgotPwdPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <ForgotPwdPageContent />
    </Suspense>
  );
}

function ForgotPwdPageContent() {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<ForgotPwdFormData>({
    resolver: zodResolver(forgotPwdSchema),
    defaultValues: {
      email: '',
    },
    mode: 'onChange',
  });

  const { trigger: forgotPassword, isMutating } = useForgotPassword();

  const onSubmit = async (data: ForgotPwdFormData) => {
    try {
      await forgotPassword({ email: data.email });
      setIsSubmitted(true);
      setSubmittedEmail(data.email);
      toast.success('Request received', GENERIC_RESET_REQUEST_MESSAGE);
    } catch (error) {
      if (isResetServiceUnavailable(error)) {
        toast.error(
          'Reset request temporarily unavailable',
          'We could not reach the reset service. Please try again shortly.'
        );
        return;
      }

      // Account-specific 4xx/application failures must not reveal whether the
      // submitted email belongs to an account.
      setIsSubmitted(true);
      setSubmittedEmail(data.email);
      toast.success('Request received', GENERIC_RESET_REQUEST_MESSAGE);
    }
  };

  const handleTryAgain = () => {
    setIsSubmitted(false);
    setSubmittedEmail('');
    reset();
  };

  return (
    <AuthLayout
      heading="Forgot Your Password?"
      subtitle={
        isSubmitted
          ? `If an account exists for ${submittedEmail}, reset instructions will be sent. Please check your inbox and spam folder.`
          : 'Enter your email address and we will send you a link to reset your password.'
      }
    >
      {isSubmitted ? (
        <div className="w-full space-y-4">
          <div className="p-4 bg-green-50 border border-green-200 rounded-md">
            <p className="text-green-800 text-sm">
              If an account exists for this email, reset instructions will be
              sent. Please check your inbox and spam folder.
            </p>
          </div>

          <Input
            label="Email Address"
            type="email"
            value={submittedEmail}
            disabled
            containerClassName="mb-4"
          />

          <Button
            type="button"
            fullWidth
            variant="outlined"
            onClick={handleTryAgain}
          >
            Try Again
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="w-full">
          <Input
            label="Email Address"
            type="email"
            placeholder="e.g. greta.nagawa@gmail.com"
            error={errors.email?.message}
            containerClassName="mb-4"
            maxLength={EMAIL_MAX}
            {...register('email')}
          />

          <Button type="submit" fullWidth loading={isMutating} className="mt-4">
            {isMutating ? 'Sending Reset Link...' : 'Submit'}
          </Button>
        </form>
      )}

      <div className="mt-6 text-center w-full">
        <p className="text-sm">
          Remember your password?{' '}
          <Link
            href="/user/login"
            className="text-blue-600 hover:text-blue-800 transition-colors"
          >
            Login
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
