import type { ComponentType } from "react";
import {
  AqBezierCurve02,
  AqCollocation,
  AqCpuChip01,
  AqFileQuestion02,
  AqMarkerPin01,
  AqMonitor,
  AqPackagePlus,
  AqPlus,
  AqShield01,
  AqUsers01,
} from "@airqo/icons-react";
import { ROUTE_LINKS } from "@/core/routes";

/** What a card does when it isn't a plain link: opens a dialog on Home. */
export type HomeFeatureAction = "add_device";

export interface HomeFeature {
  id: string;
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  /** A page in Vertex. */
  href?: string;
  /** A page in another AirQo app, opened in a new tab. */
  externalHref?: string;
  action?: HomeFeatureAction;
  /** Set when the card can't be used, saying why. */
  lockedReason?: string;
}

export interface HomeAccess {
  isPersonalContext: boolean;
  /** Display name of the organisation workspace, e.g. "KCCA". Empty in the personal workspace. */
  organisationName: string;
  /** Devices in an organisation. The personal workspace's own devices need no permission. */
  canViewDevices: boolean;
  /** Cohort pages check DEVICE.VIEW in every workspace, including the personal one. */
  canViewCohorts: boolean;
  canViewSites: boolean;
  canViewMembers: boolean;
  canViewRoles: boolean;
  /** Members and roles live in Nexus; empty when there's no organisation to link to. */
  membersHref: string;
  rolesHref: string;
}

export interface AdminAccess {
  canViewNetworks: boolean;
  canViewCohorts: boolean;
  canViewSites: boolean;
  canViewShipping: boolean;
  networkRequests: boolean;
  siteManagement: boolean;
  shipping: boolean;
}

export interface HomeTip {
  id: string;
  text: string;
  href?: string;
  externalHref?: string;
  /** Scrolls to a section on Home instead of leaving the page. */
  section?: "visibility";
}

export const NO_PERMISSION = "Ask an admin for access";

const locked = (allowed: boolean) => (allowed ? undefined : NO_PERMISSION);

/**
 * The organisation's path segment in Nexus links. The stored slug comes first; without one, Nexus
 * matches the title by the rule in its own org-slug.ts, which also turns "/" into a dash. Encoded
 * so nothing in it can split the path.
 */
export const getNexusOrgSlug = (group?: { organization_slug?: string; grp_title?: string } | null) => {
  const slug =
    group?.organization_slug?.trim() ||
    (group?.grp_title ?? "").trim().toLowerCase().replace(/[\s_/?#%]+/g, "-");
  return slug ? encodeURIComponent(slug) : "";
};

const isFeaturePage = (href: string, feature: HomeFeature) =>
  !!feature.href && (href === feature.href || href.startsWith(`${feature.href}/`));

/**
 * Whether a recent admin page can still be opened: the Administrative Panel offers it (feature
 * flags included) and the role has that page's own permission, not just access to the panel.
 */
export const canOpenAdminPage = (href: string, adminFeatures: HomeFeature[]) =>
  adminFeatures.some((feature) => !feature.lockedReason && isFeaturePage(href, feature));

/**
 * Whether Home's own card for a page is locked. The sidebar's route check doesn't cover every
 * workspace page (Cohorts and My Sites aren't in it), so recent pages ask the cards as well.
 */
export const isLockedOnHome = (href: string, features: HomeFeature[]) =>
  features.some((feature) => !!feature.lockedReason && isFeaturePage(href, feature));

export const getDevicesHref = (isPersonalContext: boolean) =>
  isPersonalContext ? ROUTE_LINKS.MY_DEVICES : ROUTE_LINKS.ORG_ASSETS;

export const getSitesHref = (isPersonalContext: boolean) =>
  isPersonalContext ? ROUTE_LINKS.MY_SITES : ROUTE_LINKS.ORG_SITES;

/** The shortcuts under "Jump right in", for the workspace the user is in. */
export const getHomeFeatures = (access: HomeAccess): HomeFeature[] => {
  const owner = access.isPersonalContext ? "you own" : `in ${access.organisationName || "this organisation"}`;

  const features: HomeFeature[] = [
    {
      id: "devices",
      title: access.isPersonalContext ? "My devices" : "Devices",
      description: `Status, readings and deployment for every device ${owner}.`,
      icon: AqMonitor,
      href: getDevicesHref(access.isPersonalContext),
      // My Devices has no permission check of its own: everyone can see the devices they own
      lockedReason: access.isPersonalContext ? undefined : locked(access.canViewDevices),
    },
    {
      id: "add_device",
      title: "Add a device",
      description: "Claim an AirQo sensor, or register one from another manufacturer.",
      icon: AqPlus,
      action: "add_device",
    },
    {
      id: "sites",
      title: access.isPersonalContext ? "My sites" : "Sites",
      description: access.isPersonalContext
        ? "Where your devices are deployed."
        : "Where the organisation's devices are deployed.",
      icon: AqMarkerPin01,
      href: getSitesHref(access.isPersonalContext),
      lockedReason: locked(access.canViewSites),
    },
    {
      id: "cohorts",
      title: "Cohorts",
      description: "Group devices and choose who can see their data.",
      icon: AqCollocation,
      href: ROUTE_LINKS.DEVICE_COHORTS,
      lockedReason: locked(access.canViewCohorts),
    },
  ];

  if (!access.isPersonalContext && access.canViewMembers && access.membersHref) {
    features.push({
      id: "members",
      title: "Members",
      description: "Invite people and manage who's in the organisation, in Nexus.",
      icon: AqUsers01,
      externalHref: access.membersHref,
    });
  }

  if (!access.isPersonalContext && access.canViewRoles && access.rolesHref) {
    features.push({
      id: "roles",
      title: "Roles & permissions",
      description: "Decide what each member can see and change, in Nexus.",
      icon: AqShield01,
      externalHref: access.rolesHref,
    });
  }

  return features;
};

/** AirQo staff with the admin panel: the same pages the Administrative Panel menu offers. */
export const getAdminFeatures = (access: AdminAccess): HomeFeature[] => {
  const features: HomeFeature[] = [
    {
      id: "admin_networks",
      title: "Sensor manufacturers",
      description: "Browse each manufacturer's devices and add new ones.",
      icon: AqCpuChip01,
      href: ROUTE_LINKS.ADMIN_NETWORKS,
      lockedReason: locked(access.canViewNetworks),
    },
  ];

  if (access.networkRequests) {
    features.push({
      id: "admin_network_requests",
      title: "Manufacturer requests",
      description: "Review requests to add a new sensor manufacturer.",
      icon: AqFileQuestion02,
      href: ROUTE_LINKS.ADMIN_NETWORK_REQUESTS,
      lockedReason: locked(access.canViewNetworks),
    });
  }

  features.push({
    id: "admin_cohorts",
    title: "All cohorts",
    description: "Every cohort on the platform, across organisations.",
    icon: AqCollocation,
    href: ROUTE_LINKS.COHORTS,
    lockedReason: locked(access.canViewCohorts),
  });

  if (access.siteManagement) {
    features.push(
      {
        id: "admin_sites",
        title: "All sites",
        description: "Manage monitoring sites across every organisation.",
        icon: AqMarkerPin01,
        href: ROUTE_LINKS.SITES,
        lockedReason: locked(access.canViewSites),
      },
      {
        id: "admin_grids",
        title: "Grids",
        description: "Group sites into monitoring grids.",
        icon: AqBezierCurve02,
        href: ROUTE_LINKS.GRIDS,
        lockedReason: locked(access.canViewSites),
      }
    );
  }

  if (access.shipping) {
    features.push({
      id: "admin_shipping",
      title: "Shipping",
      description: "Track shipping status and print device labels.",
      icon: AqPackagePlus,
      href: ROUTE_LINKS.ADMIN_SHIPPING,
      lockedReason: locked(access.canViewShipping || access.canViewNetworks),
    });
  }

  return features;
};

/** Things people often don't know Vertex can do. Each one goes somewhere. */
export const getHomeTips = ({
  isPersonalContext,
  canViewCohorts,
  beaconHref,
  showDesktopApp,
}: {
  isPersonalContext: boolean;
  canViewCohorts: boolean;
  beaconHref: string;
  showDesktopApp: boolean;
}): HomeTip[] => {
  const devicesHref = getDevicesHref(isPersonalContext);
  const tips: HomeTip[] = [
    {
      id: "not_transmitting",
      text: "See which devices have stopped sending data.",
      href: `${devicesHref}?status=not_transmitting`,
    },
    {
      id: "beacon",
      text: "Find out why a device is offline, and how to fix it, in Beacon.",
      externalHref: beaconHref,
    },
    {
      id: "visibility",
      text: "Make a cohort public so its data shows on the AirQo map.",
      section: "visibility",
    },
  ];

  if (canViewCohorts) {
    tips.push({
      id: "cohorts",
      text: "Group devices into a cohort to share their data in one go.",
      href: ROUTE_LINKS.DEVICE_COHORTS,
    });
  }

  if (showDesktopApp) {
    tips.push({
      id: "desktop_app",
      text: "Keep Vertex a click away with the desktop app.",
      href: ROUTE_LINKS.DOWNLOAD,
    });
  }

  return tips;
};

/** Grid columns that leave no lonely card on the last row for the usual counts. */
export const getFeatureGridClass = (count: number) => {
  if (count === 4) return "sm:grid-cols-2 xl:grid-cols-4";
  if (count <= 2) return "sm:grid-cols-2";
  return "sm:grid-cols-2 lg:grid-cols-3";
};
