import { Metadata } from 'next';
import {
  getPageTitle,
  capitalizeTitle,
} from '@/shared/components/header/config/pageTitles';
import { publicSiteOrigin } from '@/shared/lib/site-url';

// Base metadata configuration
const baseMetadata: Metadata = {
  title: {
    default: 'AirQo Nexus',
    template: '%s | AirQo Nexus',
  },
  description:
    'Explore open air quality data, monitoring locations, and insights across Africa with AirQo Nexus.',
  keywords: [
    'AirQo Nexus',
    'air quality Africa',
    'open air quality data',
    'air pollution data',
    'air quality monitoring',
    'PM2.5 data',
    'air quality map',
    'environmental data analytics',
    'air quality research',
  ],
  authors: [{ name: 'AirQo Team' }],
  creator: 'AirQo',
  publisher: 'AirQo',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  metadataBase: new URL(publicSiteOrigin),
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: 'AirQo Nexus',
    title: 'AirQo Nexus',
    description:
      'Explore open air quality data, monitoring locations, and insights across Africa with AirQo Nexus.',
    images: [
      {
        url: '/images/airqo-nexus-social-card.jpg',
        width: 1200,
        height: 630,
        alt: 'AirQo Nexus: open air quality data and insights across Africa',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AirQo Nexus',
    description:
      'Explore open air quality data, monitoring locations, and insights across Africa with AirQo Nexus.',
    images: ['/images/airqo-nexus-social-card.jpg'],
    creator: '@AirQoProject',
    site: '@AirQoProject',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION,
  },
};

interface RouteMetadataOptions {
  title: string;
  description: string;
  canonicalPath?: string;
  keywords?: string[];
  noIndex?: boolean;
}

/** Build complete social metadata so route overrides keep the OG image/card. */
export function createRouteMetadata({
  title,
  description,
  canonicalPath,
  keywords,
  noIndex = false,
}: RouteMetadataOptions): Metadata {
  const socialTitle = title.includes('AirQo Nexus')
    ? title
    : `${title} | AirQo Nexus`;
  const socialUrl = canonicalPath ? { url: canonicalPath } : {};

  return {
    ...baseMetadata,
    // Absolute titles retain the Nexus brand inside nested auth layouts too.
    title: { absolute: socialTitle },
    description,
    keywords: keywords ?? baseMetadata.keywords,
    ...(canonicalPath ? { alternates: { canonical: canonicalPath } } : {}),
    openGraph: {
      ...baseMetadata.openGraph,
      ...socialUrl,
      title: socialTitle,
      description,
    },
    twitter: {
      ...baseMetadata.twitter,
      title: socialTitle,
      description,
    },
    ...(noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}

// Page-specific metadata overrides
const pageMetadata: Record<string, Partial<Metadata>> = {
  '/user/home': {
    title: 'Home',
    description:
      'Welcome to your AirQo dashboard. Monitor air quality data and insights.',
  },
  '/user/map': {
    title: 'Air Quality Map',
    description:
      'Interactive map showing real-time air quality data across monitoring locations.',
  },
  '/user/profile': {
    title: 'User Profile',
    description: 'Manage your AirQo account settings and preferences.',
  },
  '/user/data-export': {
    title: 'Data Export',
    description: 'Export air quality data for analysis and presentation.',
  },
  '/org/data-export': {
    title: 'Organization Data Export',
    description:
      'Export organization air quality data for analysis and presentation.',
  },
  '/org/members': {
    title: 'Organization Members',
    description: 'Manage organization members and their access permissions.',
  },
  '/org/profile': {
    title: 'Organization Profile',
    description: 'Manage your organization profile and settings.',
  },
  '/org/role-permissions': {
    title: 'Role Permissions',
    description: 'Configure roles and permissions for organization members.',
  },
  '/org/settings': {
    title: 'Organization Settings',
    description: 'Configure organization-wide settings and preferences.',
  },
  '/system/billing': {
    title: 'Billing',
    description: 'Manage invoices, customers, payments, and billing settings.',
  },
  '/system/billing/settings': {
    title: 'Billing Settings',
    description: 'Configure seller details, defaults, and numbering.',
  },
  '/system/billing/customers/[customerId]': {
    title: 'Customer Details',
    description: 'View customer details, balances, and invoices.',
  },
  '/system/billing/invoices/[invoiceId]': {
    title: 'Invoice Details',
    description: 'View invoice details, line items, and activity.',
  },
  '/system/clients': {
    title: 'API Clients',
    description: 'Manage API clients for platform integrations.',
  },
  '/system/security': {
    title: 'Security',
    description:
      'Review blocked IP ranges and investigate flagged tokens across the platform.',
  },
  '/system/org-requests': {
    title: 'Organization Requests',
    description: 'Review and manage organization onboarding requests.',
  },
  '/system/organizations': {
    title: 'Organizations',
    description: 'View and manage organizations across the platform.',
  },
  '/system/organizations/[id]': {
    title: 'Organization Details',
    description: 'View organization details, members, and role assignments.',
  },
  // Static route — no dynamic segment, so generatePageMetadata matches it by
  // exact key and no prefix mapping is needed below.
  '/system/activity-log': {
    title: 'Activity Log',
    description: 'Audit organization membership changes across the platform.',
  },
  '/system/user-statistics': {
    title: 'User Statistics',
    description: 'Inspect platform user statistics and account activity.',
  },
  '/system/platform-overview': {
    title: 'Platform Overview',
    description:
      'Headline platform totals: deployed monitors, operational status, and geographic coverage.',
  },
  '/system/api-keys': {
    title: 'API Key Usage',
    description: 'Rank API keys by call volume and inspect per-key usage.',
  },
  '/system/api-keys/[clientId]': {
    title: 'API Key Details',
    description: "Inspect one API key's usage, owner, routes and source IPs.",
  },
  '/system/learn': {
    title: 'Course Management',
    description: 'Create and manage AirQo Learn course content.',
  },
  '/system/learn/[id]': {
    title: 'Course Details',
    description: 'View and edit an AirQo Learn course.',
  },
  '/system/feedback': {
    title: 'Feedback',
    description: 'Review user feedback submissions and flagged issues.',
  },
  '/system/feedback/[id]': {
    title: 'Feedback Details',
    description: 'Review an individual feedback submission in detail.',
  },
  '/system/team-members': {
    title: 'Members',
    description: 'View staff members and manage role assignments.',
  },
  '/system/team-members/[memberId]': {
    title: 'Team Member Details',
    description: 'View team member profile and manage their role assignments.',
  },
};

// Generate metadata for a specific page
export function generatePageMetadata(pathname: string): Metadata {
  // Handle dynamic org routes
  let pageKey = pathname;
  if (pathname.startsWith('/org/')) {
    const parts = pathname.split('/');
    if (parts.length >= 4) {
      // org/slug/page
      pageKey = `/org/${parts[3]}`;
    }
  }

  // Handle user routes
  if (pathname.startsWith('/user/')) {
    const parts = pathname.split('/');
    if (parts.length >= 3) {
      pageKey = `/user/${parts[2]}`;
    }
  }
  if (pathname.startsWith('/system/feedback/')) {
    pageKey = '/system/feedback/[id]';
  }
  if (pathname.startsWith('/system/api-keys/')) {
    pageKey = '/system/api-keys/[clientId]';
  }
  if (pathname.startsWith('/system/team-members/')) {
    pageKey = '/system/team-members/[memberId]';
  }

  if (/^\/system\/organizations\/[^/]+(?:\/|$)/.test(pathname)) {
    pageKey = '/system/organizations/[id]';
  }

  if (pathname.startsWith('/system/billing/customers/')) {
    pageKey = '/system/billing/customers/[customerId]';
  }
  // `invoices/new` and `invoices/<id>/edit` are their own screens; only real
  // invoice detail routes get the Invoice Details metadata.
  if (
    pathname.startsWith('/system/billing/invoices/') &&
    !pathname.startsWith('/system/billing/invoices/new') &&
    !pathname.endsWith('/edit')
  ) {
    pageKey = '/system/billing/invoices/[invoiceId]';
  }

  if (pathname.startsWith('/system/learn/')) {
    pageKey = '/system/learn/[id]';
  }

  const pageSpecificMetadata = pageMetadata[pageKey] || {};

  // Generate dynamic title if not specified
  const title =
    typeof pageSpecificMetadata.title === 'string'
      ? pageSpecificMetadata.title
      : getPageTitle(pathname);
  const capitalizedTitle = capitalizeTitle(title);

  const description =
    typeof pageSpecificMetadata.description === 'string'
      ? pageSpecificMetadata.description
      : baseMetadata.description || '';
  const routeMetadata = createRouteMetadata({
    title: capitalizedTitle,
    description,
    noIndex: true,
  });
  const socialTitle = `${capitalizedTitle} | AirQo Nexus`;

  return {
    ...routeMetadata,
    ...pageSpecificMetadata,
    title: { absolute: socialTitle },
    description,
    openGraph: {
      ...routeMetadata.openGraph,
      ...pageSpecificMetadata.openGraph,
      title: socialTitle,
      description,
    },
    twitter: {
      ...routeMetadata.twitter,
      ...pageSpecificMetadata.twitter,
      title: socialTitle,
      description,
    },
  };
}

// Generate metadata for organization pages with dynamic slug
export function generateOrgMetadata(slug: string, subPath: string): Metadata {
  const pathname = `/org/${subPath}`;
  const pageSpecificMetadata = pageMetadata[pathname] || {};

  const pageTitle =
    typeof pageSpecificMetadata.title === 'string'
      ? pageSpecificMetadata.title
      : getPageTitle(pathname);
  const title = `${capitalizeTitle(pageTitle)} - ${slug}`;
  const description = `${pageSpecificMetadata.description || 'Organization management and air quality monitoring.'} - ${slug}`;
  const routeMetadata = createRouteMetadata({
    title,
    description,
    noIndex: true,
  });
  const socialTitle = `${title} | AirQo Nexus`;

  return {
    ...routeMetadata,
    ...pageSpecificMetadata,
    title: { absolute: socialTitle },
    description,
    openGraph: {
      ...routeMetadata.openGraph,
      ...pageSpecificMetadata.openGraph,
      title: socialTitle,
      description,
    },
    twitter: {
      ...routeMetadata.twitter,
      ...pageSpecificMetadata.twitter,
      title: socialTitle,
      description,
    },
  };
}

// Default export for root layout
export default baseMetadata;
