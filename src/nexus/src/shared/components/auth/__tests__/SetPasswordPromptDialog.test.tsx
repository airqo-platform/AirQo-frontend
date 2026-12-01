import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import SetPasswordPromptDialog, {
  OPEN_SET_PASSWORD_PROMPT_EVENT,
} from '../SetPasswordPromptDialog';

const mockAuthState: {
  sessionAuthMethods?: { password: boolean };
  userAuthMethods?: { password: boolean };
} = {};

jest.mock('next-auth/react', () => ({
  useSession: () => ({
    data: {
      authMethods: mockAuthState.sessionAuthMethods,
      user: { _id: 'test-user' },
    },
    status: 'authenticated',
    update: jest.fn(),
  }),
}));

jest.mock('@/shared/hooks', () => ({
  useSetPassword: () => ({ trigger: jest.fn(), isMutating: false }),
  useUser: () => ({
    user: mockAuthState.userAuthMethods
      ? { authMethods: mockAuthState.userAuthMethods }
      : null,
  }),
}));

jest.mock('@/shared/components/ui', () => ({
  Banner: () => null,
  Input: ({ label, ...props }: { label: string }) => {
    const React = jest.requireActual<typeof import('react')>('react');
    return React.createElement('input', {
      'aria-label': label,
      ...props,
    });
  },
  toast: {
    error: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
  },
}));

jest.mock('@/shared/components/ui/dialog', () => ({
  __esModule: true,
  default: ({
    isOpen,
    secondaryAction,
    children,
  }: {
    isOpen: boolean;
    secondaryAction: { label: string; onClick: () => void };
    children: ReactNode;
  }) => {
    const React = jest.requireActual<typeof import('react')>('react');
    if (!isOpen) return null;
    return React.createElement(
      'div',
      { role: 'dialog' },
      children,
      React.createElement(
        'button',
        { onClick: secondaryAction.onClick },
        secondaryAction.label
      )
    );
  },
}));

jest.mock('@/shared/components/ui/password-requirements', () => ({
  PasswordRequirements: () => null,
}));

jest.mock('@/shared/lib/oauth-session', () => ({
  verifyBackendOAuthSession: jest.fn(),
}));

describe('SetPasswordPromptDialog auth state and timer behavior', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    sessionStorage.clear();
    mockAuthState.sessionAuthMethods = { password: false };
    mockAuthState.userAuthMethods = undefined;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('does not reopen after a manually opened prompt is dismissed', () => {
    render(<SetPasswordPromptDialog />);

    act(() => {
      window.dispatchEvent(new Event(OPEN_SET_PASSWORD_PROMPT_EVENT));
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens from Redux auth methods when the session has not loaded them', () => {
    mockAuthState.sessionAuthMethods = undefined;
    mockAuthState.userAuthMethods = { password: false };

    render(<SetPasswordPromptDialog />);

    act(() => {
      window.dispatchEvent(new Event(OPEN_SET_PASSWORD_PROMPT_EVENT));
    });

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('New password')).toBeInTheDocument();
  });
});
