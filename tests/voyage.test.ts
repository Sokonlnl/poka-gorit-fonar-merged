import { describe, expect, it, vi } from 'vitest';
import { createVoyageModel, Expedition, type Voyage } from '@app/voyage';
import { validateContent } from '@core/content/validate';

function launch(overrides: Partial<Voyage['start']> = {}) {
  const finish = vi.fn<Voyage['finish']>();
  const voyage: Voyage = {
    start: {
      money: 29, boatHp: 91, night: 2, hull: 1, upgrades: {}, flags: {}, quests: {},
      hold: [
        { kind: 'item', id: 'rod_1', x: 1, y: 1, rot: 0 },
        { kind: 'item', id: 'oil', x: 2, y: 0, rot: 0 },
      ], ...overrides,
    },
    gear: {
      rod_1: { name: 'Удочка', image: '', shape: ['###'], protected: true },
      oil: { name: 'Масло', image: '', shape: ['##'], protected: false },
    },
    notes: { note_1: { title: 'I', text: 'Буй' }, note_2: { title: 'II', text: 'Камни' } },
    quests: { A1: { title: 'Камбала', hint: '' } },
    finish, leave: vi.fn(), journal: vi.fn(), readNote: vi.fn(),
  };
  const model = createVoyageModel(voyage, () => 0.45);
  const trip = new Expedition(model, voyage);
  model.startNight();
  return { model, sea: model.sea, trip, finish };
}

describe('Остров и ночная рыбалка', () => {
  it('передаёт улов, снаряжение, деньги и книгу рыб в слот один раз', () => {
    const { model, sea, trip, finish } = launch({ quests: { A1: 'active' } });
    expect(validateContent(model.content)).toEqual([]);
    expect(model.discardFish(model.hold.items[0]!.uid)).toBe(false);
    expect(sea.debugBite('flounder')).toBe(true);
    sea.debugCatch();
    expect(sea.takeLoot()).toBe(true);
    expect(trip.tasks()[0]?.hint).toContain('1/3');
    sea.dock();
    sea.dock();
    expect(finish).toHaveBeenCalledTimes(1);
    expect(sea.summary?.fishCount).toBe(1);
    expect(finish).toHaveBeenCalledWith(expect.objectContaining({
      money: 29, hp: 91, book: { flounder: true },
      hold: expect.arrayContaining([expect.objectContaining({ id: 'flounder', kind: 'fish' })]),
    }), 'returned');
    const next = launch({ hold: trip.snapshot().hold });
    expect(next.trip.snapshot().hold).toEqual(trip.snapshot().hold);
  });
  it('сохраняет порядок записок и открывает камни только после встречи с Мирой', () => {
    expect(launch().trip.target).toBeUndefined();
    const quests = { Z1: 'active' };
    expect(launch({ quests }).model.world.findings).toHaveLength(1);
    const { trip, model, sea } = launch({ flags: { miraMet: true }, quests });
    for (const id of ['note-1', 'note-2']) {
      const target = trip.target!;
      expect(target.id).toBe(id);
      expect(model.world.zoneAt(target).id).toBe('shallows');
      sea.boat.place(target.x, target.y, 0);
      model.update(16);
    }
    expect(trip.snapshot().notes).toEqual(['note_1', 'note_2']);
    expect(trip.target).toBeUndefined();
  });
  it('учитывает киль, запас масла и паузу журнала', () => {
    expect(launch().model.isZoneUnlocked('big-water')).toBe(false);
    const { model, trip } = launch({ hull: 2 });
    expect(model.isZoneUnlocked('big-water')).toBe(true);
    model.lantern.setFraction(0.4);
    const before = model.lantern.leftMs;
    model.pause('journal');
    model.update(100);
    model.resume('journal');
    trip.use('oil');
    expect(model.lantern.leftMs).toBeCloseTo(before + 60000);
    expect(trip.snapshot().hold.map(({ id }) => id)).toEqual(['rod_1']);
  });
  it('после крушения не выдаёт улов на берегу', () => {
    const { sea, finish } = launch();
    sea.debugBite('herring');
    sea.debugCatch();
    sea.takeLoot();
    sea.wreck();
    expect(finish).toHaveBeenCalledWith(expect.objectContaining({ hold: [] }), 'lost');
  });
});
