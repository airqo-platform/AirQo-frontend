import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  // Nexus has no indexable public landing page. The root redirects to an
  // authenticated, noindex route, so it should not be advertised in a sitemap.
  return [];
}
