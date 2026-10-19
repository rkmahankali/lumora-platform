/**
 * Imagery used on marketing pages. These are synthetic SVG placeholders; to switch to
 * licensed photography, drop files into public/images and change the paths here.
 */
export const OCCASION_IMAGES: Record<string, string> = {
  wedding: '/images/occasions/wedding.svg',
  birthday: '/images/occasions/birthday.svg',
  portraits: '/images/occasions/portraits.svg',
  corporate: '/images/occasions/corporate.svg',
  'real-estate': '/images/occasions/real-estate.svg',
  food: '/images/occasions/food.svg',
  product: '/images/occasions/product.svg',
  'music-video': '/images/occasions/music-video.svg',
};

export const PLAN_AHEAD_IMAGE = '/images/occasions/plan.svg';

/** Creators page imagery (synthetic placeholders). */
export const CREATOR_IMAGES = {
  hero: '/images/creators/hero.svg',
  gear: '/images/creators/gear.svg',
  learn: '/images/creators/learn.svg',
  compete: '/images/creators/compete.svg',
  ai: '/images/creators/ai.svg',
  storage: '/images/creators/storage.svg',
  global: '/images/creators/global.svg',
  referral: '/images/creators/referral.svg',
} as const;
