import type { PlaceDef } from '@core/content/types';

/**
 * Именованные места в море — вторая строка плашки зоны слева вверху (решение автора 2026-12-09).
 * Положение: angleDeg — угол от острова (0° — восток, 90° — юг, 180° — запад, 270° — север),
 * radiusSec — удалённость в секундах хода лодки от причала (границы зон — BALANCE.world.zoneSeconds).
 * ID не менять (могут попасть в сохранения и поручения).
 */
const place = (id: string, name: string, angleDeg: number, radiusSec: number): PlaceDef => ({
  id,
  name,
  angleDeg,
  radiusSec,
});

export const PLACES: readonly PlaceDef[] = [
  place('dock-waters', 'Пристань Брюна', 90, 0),
  place('shallows-east', 'Восточные отмели', 20, 25),
  place('shallows-west', 'Западные отмели', 160, 25),
  place('shallows-north', 'Северные камни', 270, 28),
  place('big-water-south', 'Южный пролив', 100, 65),
  place('big-water-north', 'Северная гряда', 290, 65),
  place('fog-east', 'Восточная мгла', 0, 115),
  place('fog-west', 'Чёрная вода', 200, 115),
];
