// Homepage settings an admin can arrange: order, featured products, offer cards, categories.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';

const { default: SiteSettings } = await import('../src/modules/site/site.model.js');
const { default: site } = await import('../src/modules/site/site.service.js');
const layout = await import('../src/modules/site/site.layout.js');

// One real settings document held in memory (real schema, so defaults and validation apply).
let doc;
const original = SiteSettings.findOne;
before(() => {
  SiteSettings.findOne = async () => doc;
});
after(() => {
  SiteSettings.findOne = original;
});
beforeEach(() => {
  doc = new SiteSettings({ key: 'main' });
  doc.save = async () => {
    await doc.validate();
    return doc;
  };
});

const id = (n) => String(n).padStart(24, 'a');

describe('homepage defaults', () => {
  it('starts with the same offers, headings and order the site had before', async () => {
    const s = await site.getHomepage();
    assert.deepEqual(s.offerCards.map((o) => o.title), ['Festive Gift Trunk', 'Wellness Morning Combo']);
    assert.equal(s.headings.categories, 'Luxury Categories');
    assert.deepEqual(s.sectionOrder, layout.HOME_SECTIONS);
    assert.equal(s.hero.secondaryCtaLink, '#offers');
  });
});

describe('arranging the homepage', () => {
  it('keeps the chosen section order and never loses a section', async () => {
    const s = await site.updateLayout({ sectionOrder: ['offers', 'hero', 'offers', 'nonsense'] });
    assert.deepEqual(s.sectionOrder, ['offers', 'hero', 'categories', 'featuredProducts', 'testimonials']);
  });

  it('stores featured products in the chosen order without repeats', async () => {
    const s = await site.updateLayout({ featuredProductIds: [id(3), id(1), id(3), id(2)] });
    assert.deepEqual(s.featuredProductIds, [id(3), id(1), id(2)]);
    await assert.rejects(site.updateLayout({ featuredProductIds: ['abc'] }), /not valid/);
    await assert.rejects(site.updateLayout({ featuredProductIds: Array.from({ length: 13 }, (_, i) => id(i)) }), /at most 12/);
  });

  it('saves offer cards in order and lets all of them be removed', async () => {
    const s = await site.updateLayout({ headings: { offers: 'Diwali Deals' }, offerCards: [{ title: 'B', ctaText: 'Go', ctaLink: '/products' }, { title: 'A', isActive: false }] });
    assert.deepEqual(s.offerCards.map((o) => [o.title, o.isActive]), [['B', true], ['A', false]]);
    assert.equal(s.headings.offers, 'Diwali Deals');
    assert.equal((await site.updateLayout({ offerCards: [] })).offerCards.length, 0);
  });

  it('saves category tiles with unique keys', async () => {
    const s = await site.updateLayout({ featuredCategories: [{ name: 'Nuts', image: 'https://x.test/a.jpg' }, { name: 'nuts' }] });
    assert.equal(new Set(s.featuredCategories.map((c) => c.key)).size, 2);
    await assert.rejects(site.updateLayout({ featuredCategories: [{ name: ' ' }] }), /needs a name/);
  });

  it('rejects dangerous links and saves nothing from that request', async () => {
    for (const bad of ['javascript:alert(1)', '//evil.test', 'data:text/html,x', '/\\evil.test']) {
      assert.throws(() => layout.safeLink(bad), /must start/, bad);
    }
    for (const ok of ['/products?category=Nuts', '#offers', 'https://example.com/x']) assert.equal(layout.safeLink(ok), ok);
    await assert.rejects(site.updateLayout({ sectionOrder: ['offers'], offerCards: [{ title: 'X', ctaLink: 'javascript:alert(1)' }] }), /link/);
    assert.deepEqual([...doc.sectionOrder], layout.HOME_SECTIONS);
  });

  it('updates the hero label and button links', async () => {
    const s = await site.updateHero({ eyebrow: '', ctaLink: '/products?category=Nuts', secondaryCtaText: '' }, null);
    assert.equal(s.hero.eyebrow, '');
    assert.equal(s.hero.ctaLink, '/products?category=Nuts');
    await assert.rejects(site.updateHero({ ctaLink: 'javascript:1' }, null), /Main button link/);
  });
});
