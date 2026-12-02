import robots from '../robots';
import sitemap from '../sitemap';

describe('public metadata routes', () => {
  it('allows invitation URLs to expose their noindex directive to crawlers', () => {
    const metadata = robots();
    const rules = Array.isArray(metadata.rules)
      ? metadata.rules[0]
      : metadata.rules;
    const disallow = Array.isArray(rules.disallow)
      ? rules.disallow
      : [rules.disallow];

    expect(disallow).not.toContain('/org-invite');
    expect(disallow).toContain('/request-organization');
  });

  it('does not advertise the authenticated root redirect in the sitemap', () => {
    expect(sitemap()).toEqual([]);
  });
});
