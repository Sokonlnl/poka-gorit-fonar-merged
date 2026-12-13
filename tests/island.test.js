import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import { createVoyageModel, Expedition } from '@app/voyage';
import { MemoryStorage } from '@core/deps';

vi.stubGlobal('window', { innerWidth: 1280, devicePixelRatio: 1 });
const { G, startNewGame, saveGame, loadGame, sellCatch, finishVoyage, canPlace } = await import('../src/town/game/state.js');
const { QUESTS, sleep, questReady } = await import('../src/town/game/progress.js');
const { ITEMS } = await import('../src/town/data/items.js');
const { NOTES } = await import('../src/town/data/story.js');
const { FISH_BY_ID } = await import('../src/town/data/fish.js');

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage());
  startNewGame(1);
});
afterAll(() => vi.unstubAllGlobals());

function sail() {
  const gear = Object.fromEntries(Object.entries(ITEMS).map(([id, def]) => [
    id, { shape: Array(def.h).fill('#'.repeat(def.w)), protected: id.startsWith('rod_') },
  ]));
  const voyage = { start: structuredClone(G.s), gear, quests: QUESTS, notes: NOTES, finish: finishVoyage };
  const model = createVoyageModel(voyage, () => .3);
  new Expedition(model, voyage);
  model.startNight();
  return model.sea;
}

function catchFish(sea, fish) {
  expect(sea.debugBite(fish)).toBe(true);
  sea.debugCatch();
  expect(sea.takeLoot()).toBe(true);
}

it('переносит улов на рынок, сохраняет деньги и проверяет оба заказа на следующую ночь', () => {
  const sea = sail();
  catchFish(sea, 'herring');
  sea.dock();
  expect(loadGame(1)).toBe(true);
  expect(G.s.flags.prologueSea).toBe(true);
  expect(G.s.book.herring).toBe(true);
  expect(sellCatch()).toBe(FISH_BY_ID.herring.price);
  expect(sellCatch()).toBe(0);
  expect(G.s.hold.map(t => t.id)).toEqual(['rod_1', 'oil']);
  sleep();
  G.s.quests = { A1: 'active', M1: 'active' };
  const second = sail();
  for (const id of ['flounder', 'herring', 'river-perch', 'flounder', 'flounder']) catchFish(second, id);
  second.dock();
  expect(loadGame(1)).toBe(true);
  expect(G.s.money).toBe(FISH_BY_ID.herring.price);
  expect(questReady('A1')).toBe(true);
  expect(questReady('M1')).toBe(true);
  for (const t of G.s.hold) expect(canPlace(G.s.hold, t, t.x, t.y, t.rot, t.uid)).toBe(true);
  expect(G.s.outings).toBe(2);
});

it('возвращает удочку после крушения и не меняет другой слот', () => {
  saveGame();
  startNewGame(2);
  const debt = G.s.debtBrun;
  const sea = sail();
  catchFish(sea, 'flounder');
  sea.wreck();
  expect(loadGame(2)).toBe(true);
  expect(G.s.debtBrun).toBeGreaterThan(debt);
  expect(G.s.hold.map(t => t.id)).toEqual(['rod_1']);
  expect(loadGame(1)).toBe(true);
  expect(G.s.debtBrun).toBe(debt);
  expect(G.s.outings).toBe(0);
});
