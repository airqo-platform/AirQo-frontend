import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import LoginPage from '../page';
import { consumePendingRegistrationEmail } from '@/shared/lib/registration-handoff';
import { signIn } from 'next-auth/react';
import { waitForNextAuthSession } from '@/shared/lib/wait-for-next-auth-session';
import { redirectWithReload } from '@/shared/lib/auth-redirect';
import { CROSS_TAB_LOGIN_KEY } from '@/shared/hooks/useLogout';
import { toast } from '@/shared/components/ui';
import type { Session } from 'next-auth';

const mockCheckEmail = jest.fn();
const mockRouterPush = jest.fn();

jest.mock('next-auth/react', () => ({
  signIn: jest.fn(),
}));

jest.mock('@/shared/lib/wait-for-next-auth-session', () => ({
  waitForNextAuthSession: jest.fn(),
}));

jest.mock('@/shared/lib/auth-redirect', () => {
  const actual = jest.requireActual('@/shared/lib/auth-redirect');

  return {
    ...actual,
    redirectWithReload: jest.fn(),
  };
});

jest.mock('posthog-js/react', () => ({
  usePostHog: () => null,
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockRouterPush }),
  useSearchParams: () => new URLSearchParams(),
}));

jest.mock('@/shared/hooks/useAuth', () => ({
  useCheckEmail: () => ({ trigger: mockCheckEmail, isMutating: false }),
}));

jest.mock('@/shared/components/ui', () => ({
  Button: ({
    children,
    loading,
    disabled,
    fullWidth,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
    loading?: boolean;
    fullWidth?: boolean;
  }) => {
    void fullWidth;

    return (
      <button {...props} disabled={disabled || loading}>
        {children}
      </button>
    );
  },
  Input: React.forwardRef<
    HTMLInputElement,
    React.InputHTMLAttributes<HTMLInputElement> & {
      label: string;
      error?: string;
      containerClassName?: string;
      showPasswordToggle?: boolean;
    }
  >(function MockInput(
    { label, error, containerClassName, showPasswordToggle, ...inputProps },
    ref
  ) {
    void showPasswordToggle;

    return (
      <div className={containerClassName}>
        <label>
          {label}
          <input {...inputProps} ref={ref} />
          {error ? <span>{error}</span> : null}
        </label>
      </div>
    );
  }),
  Banner: ({ title, message }: { title: string; message: string }) => (
    <div>
      <h2>{title}</h2>
      <p>{message}</p>
    </div>
  ),
  LoadingState: () => <div>Loading</div>,
  toast: {
    error: jest.fn(),
    info: jest.fn(),
    success: jest.fn(),
  },
}));

jest.mock('@/shared/layouts/AuthLayout', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <main>{children}</main>
  ),
}));

jest.mock('@/shared/components/auth/SocialAuthSection', () => ({
  __esModule: true,
  default: () => <div data-testid="social-auth" />,
}));

jest.mock('@/shared/components/auth/SelectedEmailCard', () => ({
  __esModule: true,
  default: ({
    email,
    onChangeEmail,
  }: {
    email: string;
    onChangeEmail: () => void;
  }) => (
    <div>
      <span>{email}</span>
      <button type="button" onClick={onChangeEmail}>
        Change email
      </button>
    </div>
  ),
}));

jest.mock('@/shared/utils/enhancedAnalytics', () => ({
  trackAuthEvent: jest.fn(),
}));

describe('individual login email check', () => {
  beforeEach(() => {
    mockCheckEmail.mockReset();
    mockRouterPush.mockReset();
    jest.mocked(signIn).mockReset();
    jest.mocked(waitForNextAuthSession).mockReset();
    jest.mocked(redirectWithReload).mockReset();
    jest.mocked(toast.error).mockReset();
    jest.mocked(toast.success).mockReset();
    window.sessionStorage.clear();
  });

  const submitEmail = async (email: string) => {
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: email },
    });
    fireEvent.submit(screen.getByLabelText(/email address/i).closest('form')!);
  };

  it('checks an existing email before showing the password form', async () => {
    mockCheckEmail.mockResolvedValue({
      exists: true,
      authMethods: { password: true },
    });

    await submitEmail('person@example.com');

    await waitFor(() => {
      expect(mockCheckEmail).toHaveBeenCalledWith({
        email: 'person@example.com',
      });
    });
    expect(await screen.findByLabelText(/^password$/i)).toBeInTheDocument();
  });

  it('sends an unknown email to registration and preserves the address', async () => {
    mockCheckEmail.mockResolvedValue({ exists: false });

    await submitEmail('new@example.com');

    await waitFor(() => {
      expect(mockRouterPush).toHaveBeenCalledWith(
        '/user/creation/individual/register'
      );
    });
    expect(consumePendingRegistrationEmail()).toBe('new@example.com');
    expect(screen.queryByLabelText(/^password$/i)).not.toBeInTheDocument();
  });

  it('shows only linked social sign-in methods for a social-only account', async () => {
    mockCheckEmail.mockResolvedValue({
      exists: true,
      authMethods: { password: false, google: true },
    });

    await submitEmail('social@example.com');

    expect(
      await screen.findByText(/uses a connected provider/i)
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/^password$/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('social-auth')).toBeInTheDocument();
  });

  it('waits for the NextAuth session before redirecting after password sign-in', async () => {
    mockCheckEmail.mockResolvedValue({
      exists: true,
      authMethods: { password: true },
    });
    jest.mocked(signIn).mockResolvedValue({
      error: null,
      status: 200,
      ok: true,
      url: '/user/home',
    });
    jest.mocked(waitForNextAuthSession).mockResolvedValue({
      user: { email: 'person@example.com' },
      accessToken: 'access-token',
      expires: new Date(Date.now() + 60_000).toISOString(),
    });

    await submitEmail('person@example.com');
    const passwordInput = await screen.findByLabelText(/^password$/i);
    fireEvent.change(passwordInput, { target: { value: 'strong-password' } });
    fireEvent.submit(passwordInput.closest('form')!);

    await waitFor(() => {
      expect(waitForNextAuthSession).toHaveBeenCalledWith(
        expect.any(Function),
        null
      );
      expect(redirectWithReload).toHaveBeenCalledWith('/user/home');
    });
  });

  it('stops the session wait and ignores its result after the login page unmounts', async () => {
    mockCheckEmail.mockResolvedValue({
      exists: true,
      authMethods: { password: true },
    });
    jest.mocked(signIn).mockResolvedValue({
      error: null,
      status: 200,
      ok: true,
      url: '/user/home',
    });

    let canContinue: (() => boolean) | undefined;
    let resolveSession: (session: Session | null) => void = () => undefined;
    jest.mocked(waitForNextAuthSession).mockImplementation(shouldContinue => {
      canContinue = shouldContinue;
      return new Promise<Session | null>(resolve => {
        resolveSession = resolve;
      });
    });

    localStorage.removeItem(CROSS_TAB_LOGIN_KEY);
    const { unmount } = render(<LoginPage />);
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'person@example.com' },
    });
    fireEvent.submit(screen.getByLabelText(/email address/i).closest('form')!);

    const passwordInput = await screen.findByLabelText(/^password$/i);
    fireEvent.change(passwordInput, { target: { value: 'strong-password' } });
    fireEvent.submit(passwordInput.closest('form')!);

    await waitFor(() => {
      expect(waitForNextAuthSession).toHaveBeenCalled();
    });
    expect(canContinue?.()).toBe(true);

    unmount();
    expect(canContinue?.()).toBe(false);

    await act(async () => {
      resolveSession({
        user: { email: 'person@example.com' },
        accessToken: 'access-token',
        expires: new Date(Date.now() + 60_000).toISOString(),
      });
    });

    expect(redirectWithReload).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
    expect(localStorage.getItem(CROSS_TAB_LOGIN_KEY)).toBeNull();
  });

  it('ignores an email-check result when the email changes while it is pending', async () => {
    let resolveCheck: (result: {
      exists: boolean;
      authMethods: { password: boolean; google: boolean };
    }) => void = () => undefined;
    mockCheckEmail.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          resolveCheck = resolve;
        })
    );

    render(<LoginPage />);
    const emailInput = screen.getByLabelText(/email address/i);
    fireEvent.change(emailInput, {
      target: { value: 'account-a@example.com' },
    });
    fireEvent.submit(emailInput.closest('form')!);

    await waitFor(() => expect(mockCheckEmail).toHaveBeenCalledTimes(1));
    fireEvent.change(emailInput, {
      target: { value: 'account-b@example.com' },
    });

    await act(async () => {
      resolveCheck({
        exists: true,
        authMethods: { password: false, google: true },
      });
    });

    expect(screen.getByLabelText(/email address/i)).toHaveValue(
      'account-b@example.com'
    );
    expect(
      screen.queryByText(/this account uses a connected provider/i)
    ).not.toBeInTheDocument();
  });
});
