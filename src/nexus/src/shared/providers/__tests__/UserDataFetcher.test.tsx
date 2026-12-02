import React from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { UserDataFetcher } from '../UserDataFetcher';
import userReducer from '@/shared/store/userSlice';

const mockUseSession = jest.fn();
const mockUseUserDetails = jest.fn();
const mockLogout = jest.fn();

jest.mock('next-auth/react', () => ({
  useSession: () => mockUseSession(),
}));

jest.mock('@/shared/hooks', () => ({
  useActiveGroupCohorts: jest.fn(),
}));

jest.mock('@/shared/hooks/useAuth', () => ({
  useUserDetails: (...args: unknown[]) => mockUseUserDetails(...args),
}));

jest.mock('@/shared/hooks/useLogout', () => ({
  useLogout: () => mockLogout,
}));

jest.mock('@/shared/providers/global-loading-provider', () => ({
  useGlobalLoading: jest.fn(),
}));

jest.mock('@/shared/providers/aqi-config-provider', () => ({
  AqiConfigProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/shared/components/ui/error-state', () => {
  const ReactModule = jest.requireActual<typeof React>('react');
  return {
    ErrorState: ({
      title,
      retryAction,
    }: {
      title: string;
      retryAction?: { label: string; onClick: () => void };
    }) =>
      ReactModule.createElement(
        'section',
        null,
        ReactModule.createElement('h2', null, title),
        retryAction
          ? ReactModule.createElement(
              'button',
              { onClick: retryAction.onClick },
              retryAction.label
            )
          : null
      ),
  };
});

jest.mock('@/shared/components/ui/button', () => {
  const ReactModule = jest.requireActual<typeof React>('react');
  return {
    Button: ({
      children,
      onClick,
      type,
    }: {
      children: React.ReactNode;
      onClick?: React.MouseEventHandler<HTMLButtonElement>;
      type?: 'button' | 'submit' | 'reset';
    }) => ReactModule.createElement('button', { onClick, type }, children),
  };
});

const fetchedUser = {
  _id: 'user-1',
  email: 'person@example.com',
  groups: [{ _id: 'group-1', grp_title: 'AirQo', organization_slug: 'airqo' }],
};

const renderFetcher = () => {
  const store = configureStore({ reducer: { user: userReducer } });
  return render(
    <Provider store={store}>
      <UserDataFetcher>
        <div>Protected content</div>
      </UserDataFetcher>
    </Provider>
  );
};

describe('UserDataFetcher account bootstrap', () => {
  beforeEach(() => {
    mockUseSession.mockReset();
    mockUseSession.mockReturnValue({
      data: { user: { _id: 'user-1' } },
      status: 'authenticated',
    });
    mockUseUserDetails.mockReset();
    mockUseUserDetails.mockReturnValue({
      data: { users: [fetchedUser] },
      error: undefined,
      isLoading: false,
      mutate: jest.fn(),
    });
    mockLogout.mockReset();
  });

  it('keeps bootstrap pending until fetched groups are hydrated', async () => {
    renderFetcher();

    expect(await screen.findByText('Protected content')).toBeInTheDocument();
    expect(
      screen.queryByText('No workspace available')
    ).not.toBeInTheDocument();
  });

  it('offers sign-out when an authenticated account has no workspace', () => {
    mockUseUserDetails.mockReturnValue({
      data: { users: [{ ...fetchedUser, groups: [] }] },
      error: undefined,
      isLoading: false,
      mutate: jest.fn(),
    });

    renderFetcher();

    expect(screen.getByText('No workspace available')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });
});
