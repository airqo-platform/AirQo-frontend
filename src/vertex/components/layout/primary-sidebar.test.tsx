import { fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrimarySidebar from './primary-sidebar';

let mockPathname = '/home';
vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}));

// The real config resolves the API origin from env vars on import
vi.mock('@/vertex.config', () => ({
  vertexConfig: {
    org: { name: 'AirQo Vertex', logo: '/images/airqo_logo.svg' },
    features: { networkRequests: true, siteManagement: true, shipping: true },
  },
}));

vi.mock('@/core/hooks/useRecentlyVisited', () => ({
  useRecentlyVisited: () => ({ visitedPages: [] }),
}));

const mockUseUserContext = vi.fn();
vi.mock('@/core/hooks/useUserContext', () => ({
  useUserContext: () => mockUseUserContext(),
}));

const grantedPermissions = new Set<string>(['MEMBER_VIEW', 'ROLE_VIEW']);
vi.mock('@/core/hooks/usePermissions', () => ({
  usePermission: (permission: string) => grantedPermissions.has(permission),
}));

const userContextValue = (overrides: Record<string, unknown> = {}) => ({
  isExternalOrg: false,
  isPersonalContext: true,
  activeGroup: null,
  getContextPermissions: () => ({
    canViewDevices: true,
    canViewSites: true,
    canViewNetworks: false,
    canViewShipping: false,
  }),
  ...overrides,
});

const orgContext = () =>
  userContextValue({
    isExternalOrg: true,
    isPersonalContext: false,
    activeGroup: { _id: 'grp-1', grp_title: 'KAMPALA_MARCH BABIES' },
  });

const renderMenu = (
  props: Partial<React.ComponentProps<typeof PrimarySidebar>> = {}
) =>
  render(
    <PrimarySidebar
      isOpen
      onClose={() => {}}
      activeModule="devices"
      onModuleChange={() => {}}
      {...props}
    />
  );

const workspaceNav = (container: HTMLElement) => {
  const nav = container.querySelector<HTMLElement>(
    '[data-vertex-mobile-workspace-nav]'
  );
  if (!nav) throw new Error('workspace nav not rendered');
  return nav;
};

const linkNames = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole('link')
    .map(link => link.textContent);

// After React's handlers run, stop jsdom from following the link (it can't navigate)
const stopNavigation = (event: Event) => event.preventDefault();

describe('PrimarySidebar workspace pages below lg', () => {
  beforeEach(() => {
    mockPathname = '/home';
    document.addEventListener('click', stopNavigation);
    return () => document.removeEventListener('click', stopNavigation);
  });

  it('lists the personal workspace pages, hidden from lg up', () => {
    mockUseUserContext.mockReturnValue(userContextValue());
    const { container } = renderMenu();

    const nav = workspaceNav(container);
    expect(nav).toHaveClass('lg:hidden');
    expect(linkNames(nav)).toEqual(['My Devices', 'My Sites', 'Cohorts']);
    expect(within(nav).getByRole('link', { name: 'My Devices' })).toHaveAttribute(
      'href',
      '/devices/my-devices'
    );
    expect(within(nav).getByText('Personal assets')).toBeInTheDocument();
  });

  it('lists the organisation pages and the Members and Roles links', () => {
    mockUseUserContext.mockReturnValue(orgContext());
    const { container } = renderMenu();

    const nav = workspaceNav(container);
    expect(linkNames(nav)).toEqual([
      'Devices',
      'Sites',
      'Cohorts',
      'Members',
      'Roles & Permissions',
    ]);
    expect(
      within(nav).getByRole('link', { name: 'Members' }).getAttribute('href')
    ).toMatch(/\/org\/kampala-march-babies\/members$/);
  });

  it('applies the same permission checks as the desktop sidebar', () => {
    grantedPermissions.delete('ROLE_VIEW');
    try {
      mockUseUserContext.mockReturnValue(
        userContextValue({
          ...orgContext(),
          getContextPermissions: () => ({
            canViewDevices: false,
            canViewSites: true,
          }),
        })
      );
      const { container } = renderMenu();

      const nav = workspaceNav(container);
      expect(within(nav).getByRole('link', { name: 'Devices' })).toHaveClass(
        'pointer-events-none'
      );
      expect(within(nav).getByRole('link', { name: 'Sites' })).not.toHaveClass(
        'pointer-events-none'
      );
      expect(
        within(nav).queryByRole('link', { name: 'Roles & Permissions' })
      ).toBeNull();
    } finally {
      grantedPermissions.add('ROLE_VIEW');
    }
  });

  it('lists the admin pages in the admin module', () => {
    mockUseUserContext.mockReturnValue(userContextValue());
    const { container } = renderMenu({ activeModule: 'admin' });

    expect(linkNames(workspaceNav(container))).toEqual([
      'Sensor Manufacturers',
      'Manufacturer Requests',
      'Cohorts',
      'Sites',
      'Grids',
      'Shipping',
    ]);
  });

  it('closes the menu and shows progress when a page is picked', () => {
    mockUseUserContext.mockReturnValue(userContextValue());
    const onClose = vi.fn();
    const onNavigate = vi.fn();
    const { container } = renderMenu({ onClose, onNavigate });

    fireEvent.click(
      within(workspaceNav(container)).getByRole('link', { name: 'My Sites' })
    );

    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes without progress for the current page or an external link', () => {
    mockPathname = '/devices/my-devices';
    mockUseUserContext.mockReturnValue(userContextValue());
    const onClose = vi.fn();
    const onNavigate = vi.fn();
    const { container, unmount } = renderMenu({ onClose, onNavigate });

    fireEvent.click(
      within(workspaceNav(container)).getByRole('link', { name: 'My Devices' })
    );
    unmount();

    mockUseUserContext.mockReturnValue(orgContext());
    const org = renderMenu({ onClose, onNavigate });
    fireEvent.click(
      within(workspaceNav(org.container)).getByRole('link', { name: 'Members' })
    );

    expect(onNavigate).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
