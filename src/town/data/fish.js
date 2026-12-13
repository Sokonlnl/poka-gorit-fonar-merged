import { FISH as species } from '@content/fish';
import { assetUrl } from '../../assets/registry';

export const FISH = species.map(({ id, name, stats, image }) => ({
  id, name, price: stats.price, zone: stats.zone, img: assetUrl(image),
  shape: stats.holdShape, w: stats.holdShape[0].length, h: stats.holdShape.length,
}));
export const FISH_BY_ID = Object.fromEntries(FISH.map((f) => [f.id, f]));
export const ZONE_NAMES = { shallows: 'Мелководье', 'big-water': 'Большая вода', fog: 'Туман' };
