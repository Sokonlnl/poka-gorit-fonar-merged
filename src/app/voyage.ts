import { CONTENT } from '@content/index';
import { BALANCE } from '@core/balance';
import type { Equipment, FindingDef, GameContent } from '@core/content/types';
import { MemoryStorage } from '@core/deps';
import type { NightEndReason } from '@core/gameEvents';
import type { Placement } from '@core/hold/hold';
import { GameModel } from '@core/model/game';
import { newSave, writeSave } from '@core/save/save';

interface Cargo extends Placement {
  kind: 'item' | 'fish';
  id: string;
}

interface Snapshot {
  hold: Cargo[];
  money: number;
  hp: number;
  notes: string[];
  book: Record<string, boolean>;
}

export interface Voyage {
  start: {
    hold: Cargo[];
    money: number;
    boatHp: number;
    night: number;
    hull: number;
    upgrades: Record<string, boolean>;
    flags: Record<string, boolean>;
    quests: Record<string, string>;
  };
  gear: Record<string, Equipment>;
  notes: Record<string, { title: string; text: string }>;
  quests: Record<string, { title: string; hint: string }>;
  readNote(id: string, resume: () => void): void;
  journal(snapshot: Snapshot, resume: () => void): void;
  finish(snapshot: Snapshot, reason: NightEndReason): void;
  leave(): void;
}

// The shore owns save slots. A voyage can never write into another slot or
// duplicate its catch by reloading the sea before settling at the dock.
export function createVoyageModel(voyage: Voyage, random = Math.random) {
  const { start, gear, notes } = voyage;
  const storage = new MemoryStorage();
  const data = newSave();
  data.money = start.money;
  if (start.hull >= 2) data.upgrades.keel = 1;
  data.hold.items = start.hold.map(({ id, x, y, rot }) => ({
    fishId: id, rot, x, y, price: CONTENT.fish.find((fish) => fish.id === id)?.stats?.price ?? 0,
  }));
  writeSave(storage, data);

  const findings: FindingDef[] = [];
  const buoy = start.quests.Z1 === 'active' && !start.flags.note_1;
  if (buoy) findings.push({
    id: 'note-1', zone: 'shallows', title: 'Старый буй',
    text: notes.note_1!.text + ' На обороте — стрелка к северным камням.',
    offset: [1900, -1150],
  });
  if (start.flags.miraMet && !start.flags.note_2 && (buoy || start.quests.Z2 === 'active')) {
    findings.push({
      id: 'note-2', zone: 'shallows', title: 'Северные камни',
      text: notes.note_2!.text, offset: [-2200, -1800], requires: buoy ? 'note-1' : undefined,
    });
  }
  const content: GameContent = {
    ...CONTENT, equipment: gear, findings,
    fish: start.upgrades.line ? CONTENT.fish.map((fish) => fish.stats
      ? { ...fish, stats: { ...fish.stats, reelTimeSec: fish.stats.reelTimeSec * 1.25 } } : fish) : CONTENT.fish,
  };
  const balance = structuredClone(BALANCE);
  if (start.upgrades.rod2) Object.assign(balance.reel.scoring, {
    contourZeroDeviation: BALANCE.reel.scoring.contourZeroDeviation * 1.25,
  });
  if (start.night === 0) Object.assign(balance.lantern, { durationSec: 90 });
  const model = new GameModel({ storage, random, clock: { now: () => performance.now() } }, content, balance);
  if (model.hold.items.length !== start.hold.length) throw new Error('Не удалось перенести весь трюм с пристани.');
  return model;
}

export class Expedition {
  readonly book: Record<string, boolean> = {};
  readonly maxHp: number;
  hp: number;
  private lastImpact = -Infinity;

  constructor(readonly model: GameModel, readonly voyage: Voyage) {
    this.hp = voyage.start.boatHp;
    this.maxHp = voyage.start.hull === 2 ? 140 : 100;
    model.events.on('fish:caught', ({ fishId }) => {
      this.book[fishId] = true;
    });
    model.events.on('boat:bump', ({ kind, strength }) => {
      if (kind !== 'hazard' || strength < 0.55 || model.sea.timeMs - this.lastImpact < 1500) return;
      this.lastImpact = model.sea.timeMs;
      this.hp = Math.max(0, this.hp - Math.round(10 * strength));
    });
    model.events.on('night:ended', ({ reason }) => voyage.finish(this.snapshot(), reason));
  }

  snapshot(): Snapshot {
    return {
      hold: this.model.hold.items.map(({ fishId, x, y, rot }) => ({
        id: fishId, x, y, rot, kind: this.voyage.gear[fishId] ? 'item' : 'fish',
      })),
      money: this.model.money,
      hp: this.hp,
      notes: this.model.progress.findings.map((id) => id.replace('-', '_')),
      book: { ...this.book },
    };
  }

  use(id: 'oil' | 'planks'): string {
    const { sea, lantern, hold } = this.model;
    if (this.model.paused || sea.phase !== 'sail') return 'Сначала закончи ловлю';
    const item = hold.items.find((it) => it.fishId === id);
    if (!item) return id === 'oil' ? 'В трюме нет масла' : 'В трюме нет досок';
    if (id === 'oil') {
      if (!lantern.lit) return 'Фитиль погас. Скорее к причалу!';
      if (lantern.leftMs > lantern.totalMs - 1000) return 'Фонарь полон';
      lantern.setFraction((lantern.leftMs + 60000) / lantern.totalMs);
      hold.remove(item.uid);
      return 'Масло долито';
    }
    if (this.hp >= this.maxHp) return 'Корпус цел';
    if (sea.boat.speed > 14) return 'Останови лодку для ремонта';
    this.hp = Math.min(this.maxHp, this.hp + 30);
    hold.remove(item.uid);
    return 'Лодка подлатана';
  }

  get target() {
    return this.model.world.findings.find((f) => this.model.canCollect(f.id));
  }

  tasks(): { title: string; hint: string }[] {
    const { start, quests } = this.voyage;
    const { hold } = this.model;
    const count = (id: string) => hold.items.filter((it) => it.fishId === id).length;
    if (start.night === 0) return [{
      title: 'Первая рыбалка',
      hint: hold.items.some((item) => !this.voyage.gear[item.fishId]) ? 'Вернись к причалу Брюна.' : 'Поймай рыбу у пристани и забери её в трюм.',
    }];
    const active = { ...start.quests };
    if (this.model.hasFinding('note-1')) {
      active.Z1 = 'done';
      active.Z2 = 'active';
    }
    if (this.model.hasFinding('note-2')) active.Z2 = 'done';
    return Object.keys(active).filter((id) => active[id] === 'active' && quests[id]).map((id) => {
      const task = { ...quests[id]! };
      if (id === 'A1') task.hint = 'Камбала · ' + count('flounder') + '/3';
      if (id === 'M1') task.hint = ['herring', 'river-perch', 'flounder'].map((key) =>
        (count(key) ? '✓ ' : '○ ') + this.model.content.fish.find((fish) => fish.id === key)?.name).join(' · ');
      return task;
    });
  }
}
