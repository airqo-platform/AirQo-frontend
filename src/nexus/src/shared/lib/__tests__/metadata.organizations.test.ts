import {
  createRouteMetadata,
  generateOrgMetadata,
  generatePageMetadata,
} from '../metadata';

describe('organization page metadata', () => {
  it('keeps the collection metadata for the trailing-slash route', () => {
    expect(generatePageMetadata('/system/organizations/').title).toEqual({
      absolute: 'Organizations | AirQo Nexus',
    });
  });

  it('uses detail metadata only when an organization id is present', () => {
    expect(generatePageMetadata('/system/organizations/org-123').title).toEqual(
      {
        absolute: 'Organization Details | AirQo Nexus',
      }
    );
  });

  it('preserves complete social cards and route canonicals', () => {
    const metadata = createRouteMetadata({
      title: 'Air Quality Data',
      description: 'Explore air quality measurements across Africa.',
      canonicalPath: '/',
    });

    expect(metadata.alternates?.canonical).toBe('/');
    expect(metadata.title).toEqual({
      absolute: 'Air Quality Data | AirQo Nexus',
    });
    expect(metadata.openGraph).toMatchObject({
      title: 'Air Quality Data | AirQo Nexus',
      description: 'Explore air quality measurements across Africa.',
      url: '/',
    });
    expect(metadata.openGraph?.images).toEqual([
      expect.objectContaining({
        url: '/images/airqo-nexus-social-card.jpg',
        width: 1200,
        height: 630,
        alt: expect.stringContaining('AirQo Nexus'),
      }),
    ]);
    expect(metadata.twitter).toMatchObject({
      card: 'summary_large_image',
      title: 'Air Quality Data | AirQo Nexus',
      images: ['/images/airqo-nexus-social-card.jpg'],
    });
  });

  it('keeps organization metadata out of search results', () => {
    const metadata = generateOrgMetadata('example-org', 'dashboard');

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.title).toEqual({
      absolute: 'Dashboard - example-org | AirQo Nexus',
    });
    expect(metadata.openGraph).toMatchObject({
      title: 'Dashboard - example-org | AirQo Nexus',
      images: [
        expect.objectContaining({
          url: '/images/airqo-nexus-social-card.jpg',
          width: 1200,
          height: 630,
        }),
      ],
    });
    expect(metadata.twitter).toMatchObject({
      title: 'Dashboard - example-org | AirQo Nexus',
      images: ['/images/airqo-nexus-social-card.jpg'],
    });
  });
});
