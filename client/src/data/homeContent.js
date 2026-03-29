import { dryFruitCategories } from './categories.js';

export const hero = {
  title: 'The Art of Nourishment, Curated in Gold',
  subtitle:
    'Discover hand-selected dry fruits sourced for purity, freshness, and exquisite flavor. Designed for gifting, wellness, and daily indulgence.',
  cta: 'Shop Signature Collection',
  secondaryCta: 'View Seasonal Offers',
  image:
    'https://images.unsplash.com/photo-1608797178974-15b35a64ede9?auto=format&fit=crop&w=1400&q=80'
};

export const categories = dryFruitCategories;

export const featuredProducts = [
  {
    name: 'Royal California Almonds',
    category: 'Almonds',
    weight: '500g premium pack',
    price: '$24',
    originalPrice: '$31',
    discountPercent: 22,
    rating: 4.8,
    image:
      'https://images.unsplash.com/photo-1599599810769-bcde5a160d32?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Silk Roasted Cashews',
    category: 'Cashews',
    weight: '400g chef cut',
    price: '$27',
    originalPrice: '$35',
    discountPercent: 24,
    rating: 4.9,
    image:
      'https://images.unsplash.com/photo-1615485291234-9b1a88c4b8de?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Emerald Pistachio Hearts',
    category: 'Pistachios',
    weight: '350g handpicked',
    price: '$29',
    originalPrice: '$38',
    discountPercent: 23,
    rating: 4.7,
    image:
      'https://images.unsplash.com/photo-1615486363972-f79e6b7df4da?auto=format&fit=crop&w=900&q=80'
  },
  {
    name: 'Mountain Walnut Halves',
    category: 'Walnuts',
    weight: '450g luxury grade',
    price: '$25',
    originalPrice: '$33',
    discountPercent: 18,
    rating: 4.6,
    image:
      'https://images.unsplash.com/photo-1590080877777-f3b8cd4d2f3d?auto=format&fit=crop&w=900&q=80'
  }
];

export const offers = [
  {
    title: 'Festive Gift Trunk',
    description: 'Curated 6-jar hamper in handcrafted rigid box.',
    badge: 'Limited'
  },
  {
    title: 'Wellness Morning Combo',
    description: 'Almond + walnut + raisins bundle with 15% intro savings.',
    badge: 'Best Value'
  }
];

export const reviews = [
  {
    name: 'Aria Mehta',
    role: 'Nutrition Coach',
    quote: 'Exceptional freshness and an unmistakably premium feel from packaging to taste.'
  },
  {
    name: 'Kabir Rao',
    role: 'Corporate Gifting Lead',
    quote: 'Our clients loved the luxury gift boxes. Elegant, clean, and consistently high quality.'
  },
  {
    name: 'Zara Khan',
    role: 'Home Chef',
    quote: 'The pistachios and dates are incredible. This has become a staple in my kitchen.'
  }
];

export const trustBadges = [
  'Farm-Sourced',
  'Lab-Tested Purity',
  'Premium Packaging',
  '24-Hour Dispatch'
];
