import type { UpgradeDef } from '@core/content/types';

export const UPGRADES: readonly UpgradeDef[] = [
  { id: 'keel', name: 'Киль и обшивка', kind: 'boat', levels: [{ price: 80, effects: [{ type: 'zoneAccess', zone: 'big-water' }] }] },
];
