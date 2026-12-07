// Cleaning rules for the parts of the homepage an admin can arrange: section order, headings,
// featured products, category tiles and offer cards. Pure functions, so they are easy to test.
export const HOME_SECTIONS = ['hero', 'categories', 'featuredProducts', 'offers', 'testimonials'];
export const MAX_FEATURED = 12;
const MAX_OFFERS = 8;
const MAX_CATEGORIES = 20;

const httpError = (message) => Object.assign(new Error(message), { statusCode: 400 });
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const list = (value, label) => {
  if (!Array.isArray(value)) throw httpError(`${label} must be a list.`);
  return value;
};

/** A page on this site ("/products"), a spot on the page ("#offers") or a full web address. Nothing else. */
export function safeLink(value, label = 'Link') {
  const link = String(value ?? '').trim();
  if (!link) return '';
  if (/^https?:\/\/[^\s]+$/i.test(link) || /^#[\w-]*$/.test(link) || /^\/(?![/\\])[^\s]*$/.test(link)) return link.slice(0, 500);
  throw httpError(`${label} must start with "/" (a page on this site), "#" or "https://".`);
}

export function safeImage(value) {
  const url = String(value ?? '').trim();
  if (!url) return '';
  if (/^https?:\/\/[^\s]+$/i.test(url) || /^\/(?![/\\])[^\s]*$/.test(url)) return url.slice(0, 1000);
  throw httpError('Image address must start with "https://" or "/".');
}

/** Every known section exactly once, in the admin's order; anything missing goes to the end. */
export function cleanSectionOrder(value) {
  const wanted = [...new Set(list(value, 'Section order').map(String))].filter((s) => HOME_SECTIONS.includes(s));
  return [...wanted, ...HOME_SECTIONS.filter((s) => !wanted.includes(s))];
}

export function cleanFeaturedIds(value) {
  const ids = [...new Set(list(value, 'Featured products').map((v) => String(v)))];
  if (ids.some((id) => !/^[a-f\d]{24}$/i.test(id))) throw httpError('One of the featured products is not valid.');
  if (ids.length > MAX_FEATURED) throw httpError(`Choose at most ${MAX_FEATURED} featured products.`);
  return ids;
}

export function cleanOfferCards(value) {
  const cards = list(value, 'Offer cards');
  if (cards.length > MAX_OFFERS) throw httpError(`Keep it to ${MAX_OFFERS} offer cards.`);
  return cards.map((c, i) => {
    const title = text(c?.title, 80);
    if (!title) throw httpError(`Offer card ${i + 1} needs a title.`);
    return {
      badge: text(c?.badge, 30),
      title,
      description: text(c?.description, 240),
      image: safeImage(c?.image),
      ctaText: text(c?.ctaText, 40),
      ctaLink: safeLink(c?.ctaLink, `Offer card ${i + 1} link`),
      isActive: c?.isActive !== false
    };
  });
}

export function cleanCategories(value) {
  const items = list(value, 'Categories');
  if (items.length > MAX_CATEGORIES) throw httpError(`Keep it to ${MAX_CATEGORIES} categories.`);
  const used = new Set();
  return items.map((c, i) => {
    const name = text(c?.name, 60);
    if (!name) throw httpError(`Category ${i + 1} needs a name.`);
    let key = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || `category-${i + 1}`;
    while (used.has(key)) key = `${key}-${i + 1}`;
    used.add(key);
    return { name, image: safeImage(c?.image), link: safeLink(c?.link, `Category ${i + 1} link`), key };
  });
}
