import type { MetadataRoute } from 'next';
import { publicSiteOrigin } from '@/shared/lib/site-url';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: publicSiteOrigin,
      changeFrequency: 'monthly',
      priority: 1,
    },
  ];
}
