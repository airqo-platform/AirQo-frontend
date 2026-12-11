'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import {
  AqHomeSmile,
  AqCpuChip01,
  AqMonitor,
  AqMarkerPin01,
  AqPackagePlus,
  AqCollocation,
  AqBezierCurve02,
  AqFileQuestion02,
  AqUsers01,
  AqShield01,
  AqLinkExternal01,
} from '@airqo/icons-react';
import { useUserContext } from '@/core/hooks/useUserContext';
import { usePermission } from '@/core/hooks/usePermissions';
import { PERMISSIONS } from '@/core/permissions/constants';
import { ROUTE_LINKS } from '@/core/routes';
import { ANALYTICS_BASE_URL } from '@/core/urls';
import { NavItem, type NavItemType } from './NavItem';

export interface WorkspaceNavSection {
  heading?: string;
  items: NavItemType[];
}

/**
 * The pages the secondary sidebar lists for the active workspace (personal or
 * organisation) and module, with their permission checks. The primary menu
 * shows the same list below `lg`, where the secondary sidebar is hidden.
 */
export function useWorkspaceNavSections(
  activeModule: string
): WorkspaceNavSection[] {
  const { getContextPermissions, isExternalOrg, activeGroup } =
    useUserContext();
  const permissions = getContextPermissions();
  const canViewMembers = usePermission(PERMISSIONS.MEMBER.VIEW);
  const canViewRoles = usePermission(PERMISSIONS.ROLE.VIEW);
  const pathname = usePathname();

  if (activeModule === 'admin') {
    return [
      {
        heading: 'Administrative Panel',
        items: [
          {
            href: ROUTE_LINKS.ADMIN_NETWORKS,
            icon: AqCpuChip01,
            label: 'Sensor Manufacturers',
            disabled: !permissions.canViewNetworks,
            activeOverride: pathname === ROUTE_LINKS.ADMIN_NETWORKS,
          },
          {
            href: ROUTE_LINKS.ADMIN_NETWORK_REQUESTS,
            icon: AqFileQuestion02,
            label: 'Manufacturer Requests',
            disabled: !permissions.canViewNetworks,
            activeOverride: pathname === ROUTE_LINKS.ADMIN_NETWORK_REQUESTS,
          },
          {
            href: ROUTE_LINKS.COHORTS,
            icon: AqCollocation,
            label: 'Cohorts',
            disabled: !permissions.canViewDevices,
          },
          {
            href: ROUTE_LINKS.SITES,
            icon: AqMarkerPin01,
            label: 'Sites',
            disabled: !permissions.canViewSites,
          },
          {
            href: ROUTE_LINKS.GRIDS,
            icon: AqBezierCurve02,
            label: 'Grids',
            disabled: !permissions.canViewSites,
          },
          {
            href: ROUTE_LINKS.ADMIN_SHIPPING,
            icon: AqPackagePlus,
            label: 'Shipping',
          },
        ],
      },
    ];
  }

  if (activeModule !== 'devices') return [];

  const cohorts: WorkspaceNavSection = {
    heading: 'Data Access & Visibility',
    items: [
      {
        href: ROUTE_LINKS.DEVICE_COHORTS,
        icon: AqCollocation,
        label: 'Cohorts',
        disabled: !permissions.canViewDevices,
      },
    ],
  };

  if (!isExternalOrg) {
    return [
      { items: [{ href: ROUTE_LINKS.HOME, icon: AqHomeSmile, label: 'Home' }] },
      {
        heading: 'Personal assets',
        items: [
          { href: ROUTE_LINKS.MY_DEVICES, icon: AqMonitor, label: 'My Devices' },
          { href: ROUTE_LINKS.MY_SITES, icon: AqMarkerPin01, label: 'My Sites' },
        ],
      },
      cohorts,
    ];
  }

  // Organization slug used by the analytics platform: lowercase, spaces/underscores as dashes
  const orgSlug = activeGroup?.grp_title
    ?.toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-');
  const orgLinks: NavItemType[] = [];
  if (orgSlug && canViewMembers) {
    orgLinks.push({
      href: `${ANALYTICS_BASE_URL}/org/${orgSlug}/members`,
      icon: AqUsers01,
      label: 'Members',
      endIcon: AqLinkExternal01,
      external: true,
    });
  }
  if (orgSlug && canViewRoles) {
    orgLinks.push({
      href: `${ANALYTICS_BASE_URL}/org/${orgSlug}/roles`,
      icon: AqShield01,
      label: 'Roles & Permissions',
      endIcon: AqLinkExternal01,
      external: true,
    });
  }

  return [
    { items: [{ href: ROUTE_LINKS.HOME, icon: AqHomeSmile, label: 'Overview' }] },
    {
      heading: 'Organization Assets',
      items: [
        {
          href: ROUTE_LINKS.ORG_ASSETS,
          icon: AqMonitor,
          label: 'Devices',
          disabled: !permissions.canViewDevices,
        },
        {
          href: ROUTE_LINKS.ORG_SITES,
          icon: AqMarkerPin01,
          label: 'Sites',
          disabled: !permissions.canViewSites,
        },
      ],
    },
    cohorts,
    ...(orgLinks.length ? [{ heading: 'Organization', items: orgLinks }] : []),
  ];
}

const SidebarSectionHeading = ({
  children,
  isCollapsed,
}: {
  children: React.ReactNode;
  isCollapsed?: boolean;
}) =>
  !isCollapsed ? (
    <div className="mt-6 mb-2 px-2 text-xs font-semibold text-muted-foreground capitalize tracking-wider">
      {children}
    </div>
  ) : null;

export const WorkspaceNavList = ({
  sections,
  isCollapsed,
  onItemClick,
}: {
  sections: WorkspaceNavSection[];
  isCollapsed?: boolean;
  onItemClick?: (item: NavItemType) => void;
}) => (
  <>
    {sections.map((section, index) => (
      <React.Fragment key={section.heading ?? index}>
        {section.heading && (
          <SidebarSectionHeading isCollapsed={isCollapsed}>
            {section.heading}
          </SidebarSectionHeading>
        )}
        {section.items.map(item => (
          <NavItem
            key={item.href}
            item={item}
            isCollapsed={isCollapsed}
            onClick={onItemClick && (() => onItemClick(item))}
          />
        ))}
      </React.Fragment>
    ))}
  </>
);
