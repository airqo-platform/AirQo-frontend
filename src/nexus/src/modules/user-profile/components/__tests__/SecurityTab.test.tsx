import { render, screen } from '@testing-library/react';
import { useSession } from 'next-auth/react';
import { useUpdatePassword, useUser } from '@/shared/hooks';
import type { ButtonHTMLAttributes } from 'react';
import SecurityTab from '../SecurityTab';

jest.mock('next-auth/react', () => ({ useSession: jest.fn() }));

jest.mock('@/shared/hooks', () => ({
  useUpdatePassword: jest.fn(),
  useUser: jest.fn(),
}));

jest.mock('@/shared/components/ui', () => {
  const React = require('react');
  return {
    Button: ({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) =>
      React.createElement('button', props, children),
    Input: ({ label }: { label: string }) =>
      React.createElement('input', { 'aria-label': label }),
    Banner: ({ title }: { title: string }) =>
      React.createElement('div', null, title),
    toast: { error: jest.fn(), success: jest.fn() },
  };
});

jest.mock('@/shared/components/ui/password-requirements', () => ({
  PasswordRequirements: () => 'Password Requirements',
}));

jest.mock('../SettingsLayout', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ children }: { children: unknown }) =>
      React.createElement('section', null, children),
  };
});

jest.mock('../AccountDeletionCard', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('../ConnectedAccounts', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@/modules/organization', () => ({
  LeaveOrganizationCard: () => null,
}));

jest.mock('@/shared/components/auth/SetPasswordPromptDialog', () => ({
  OPEN_SET_PASSWORD_PROMPT_EVENT: 'test-open-set-password-prompt',
}));

describe('SecurityTab password state', () => {
  beforeEach(() => {
    (useSession as jest.Mock).mockReturnValue({
      data: { authMethods: { password: true } },
      status: 'authenticated',
    });
    (useUser as jest.Mock).mockReturnValue({
      user: { id: 'user-id', authMethods: { password: false } },
      activeGroup: null,
      isLoading: false,
    });
    (useUpdatePassword as jest.Mock).mockReturnValue({
      trigger: jest.fn(),
    });
  });

  it('uses the refreshed session instead of offering a stale set-password action', () => {
    render(<SecurityTab />);

    expect(screen.getByText('Password Requirements')).toBeInTheDocument();
    expect(screen.queryByText('No password is set')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Set a password' })
    ).not.toBeInTheDocument();
  });
});
