import { describe, expect, it } from 'vitest';
import { DEFAULT_CONTENT, gallery, siteContentSchema } from './content';

describe('content photo sets', () => {
  it('lists the main image first, then extras, without repeats and at most five', () => {
    expect(gallery({ image: '/a.jpg', images: ['/b.jpg', '/a.jpg', '/c.jpg', '/d.jpg', '/e.jpg'] })).toEqual(['/a.jpg', '/b.jpg', '/c.jpg', '/d.jpg', '/e.jpg']);
    expect(gallery({ image: '/a.jpg' })).toEqual(['/a.jpg']);
  });

  it('accepts content published before photo sets existed', () => {
    const { images: _hero, ...hero } = DEFAULT_CONTENT.hero;
    const old = { ...DEFAULT_CONTENT, hero, explore: DEFAULT_CONTENT.explore.map(({ images: _e, ...e }) => e) };
    const parsed = siteContentSchema.parse(old);
    expect(parsed.hero.images).toEqual([]);
    expect(parsed.explore[0]!.images).toEqual([]);
  });

  it('ships the defaults with 3 to 5 photos for each moving section', () => {
    expect(gallery(DEFAULT_CONTENT.hero)).toHaveLength(5);
    expect(gallery(DEFAULT_CONTENT.creators)).toHaveLength(4);
    expect(siteContentSchema.safeParse(DEFAULT_CONTENT).success).toBe(true);
  });
});

describe('dronography section', () => {
  it('fills in the drone section for content published before it existed', () => {
    const { drone: _d, ...old } = DEFAULT_CONTENT;
    const parsed = siteContentSchema.parse(old);
    expect(parsed.drone.enabled).toBe(true);
    expect(gallery(parsed.drone).length).toBeGreaterThanOrEqual(3);
  });
});
