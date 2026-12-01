import type { MetadataRoute } from 'next';
import { publicSiteOrigin } from '@/shared/lib/site-url';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/system/',
        '/console/',
        '/api/',
        '/org-invite',
        '/request-organization',
      ],
    },
    sitemap: publicSiteOrigin + '/sitemap.xml',
  };
}
