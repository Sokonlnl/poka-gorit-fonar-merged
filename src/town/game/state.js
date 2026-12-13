import { HOLDS } from '@content/holds';
import { parseShape, rotateCells } from '@core/hold/hold';
import { CONFIG } from '../config.js';
import { FISH_BY_ID } from '../data/fish.js';
import { ITEMS, sizeOf } from '../data/items.js';

// Состояние партии. Хранится в объекте G, а не в переменной:
// модули получают ссылку на G один раз, а G.s можно заменить при загрузке.
export const G = { s: null, slot: 0 };

const SLOT_KEY = (i) => `fonar.save.${i}`;
const LAST_KEY = 'fonar.lastSlot';
export const SLOT_COUNT = 3;

// Форма трюма: ряды от носа к корме, каждый по центру (docs/design/fishing.md).
export const HOLD_ROWS = HOLDS.start.map((row) => row.split('#').length - 1);
export const HOLD_COLS = HOLDS.start[0].length;

let uidCounter = 1;
export const newUid = () => `t${Date.now().toString(36)}${(uidCounter++).toString(36)}`;

export function newState() {
  return {
    version: 1,
    night: 0, // 0 — пролог
    outingDone: false, // этой ночью уже выходил в море
    money: 0,
    debtBrun: CONFIG.economy.boatPrice,
    houseDebt: CONFIG.economy.housePrice,
    trust: { agata: 0, brun: 0, mira: 0, lo: 0 },
    flags: {},
    hull: 1,
    upgrades: {}, // rod2, line
    boughtOnce: {}, // что уже покупалось: повторно — за полцены
    boatHp: CONFIG.hulls[1].hp,
    breaks: 0,
    hold: [], // { uid, kind: 'fish'|'item', id, x, y, rot }
    chest: [], // { uid, kind, id }
    notes: [], // найденные записки
    book: {}, // пойманные виды
    quests: {}, // id → 'active' | 'done'
    rulesBroken: [],
    outings: 0,
  };
}

/** Описание вещи в трюме: рыба или предмет. */
export function defOf(thing) {
  return thing.kind === 'fish' ? FISH_BY_ID[thing.id] : ITEMS[thing.id];
}

export function thingSize(thing) {
  return sizeOf(defOf(thing), thing.rot);
}

// ---------- Трюм ----------

/** Есть ли такая клетка в трюме (с учётом формы корпуса). */
export function cellExists(x, y) {
  if (y < 0 || y >= HOLD_ROWS.length) return false;
  const n = HOLD_ROWS[y];
  const start = (HOLD_COLS - n) / 2;
  return x >= start && x < start + n;
}

export function canPlace(hold, thing, x, y, rot, ignoreUid) {
  const occupied = new Set();
  for (const other of hold) {
    if (other.uid === ignoreUid) continue;
    for (const c of itemCells(other, other.rot)) occupied.add((other.y + c.y) * HOLD_COLS + other.x + c.x);
  }
  return itemCells(thing, rot).every((c) => cellExists(x + c.x, y + c.y) && !occupied.has((y + c.y) * HOLD_COLS + x + c.x));
}

export function itemCells(thing, rot) {
  const def = defOf(thing);
  return rotateCells(parseShape(def.shape ?? Array(def.h).fill('#'.repeat(def.w))), rot);
}

/** Первое место, куда вещь влезает (сначала как есть, потом повёрнутой). */
export function findPlace(hold, thing) {
  for (const rot of [thing.rot || 0, thing.rot ? 0 : 1]) {
    for (let y = 0; y < HOLD_ROWS.length; y++) {
      for (let x = 0; x < HOLD_COLS; x++) {
        if (canPlace(hold, thing, x, y, rot)) return { x, y, rot };
      }
    }
  }
  return null;
}

/** Кладёт вещь в трюм на первое свободное место. Возвращает false, если места нет. */
export function autoPlace(thing) {
  const s = G.s;
  const spot = findPlace(s.hold, thing);
  if (!spot) return false;
  s.hold.push({ uid: thing.uid || newUid(), kind: thing.kind, id: thing.id, ...spot });
  return true;
}

export function hasInHold(id) {
  return G.s.hold.some((t) => t.id === id);
}

export function countInHold(id) {
  return G.s.hold.filter((t) => t.id === id).length;
}

export function removeFromHold(uid) {
  const s = G.s;
  s.hold = s.hold.filter((t) => t.uid !== uid);
}

// ---------- Партия ----------

export function startNewGame(slot) {
  G.s = newState();
  G.slot = slot;
  // В трюме с самого начала — удочка и банка масла (их даёт Брюн в прологе).
  autoPlace({ kind: 'item', id: 'rod_1' });
  autoPlace({ kind: 'item', id: 'oil' });
}

export function hullStats() {
  return CONFIG.hulls[G.s.hull];
}

export function setQuest(id, status) {
  G.s.quests[id] = status;
}

export function addTrust(who, n) {
  const t = G.s.trust;
  t[who] = Math.max(0, Math.min(3, (t[who] || 0) + n));
}

/** Цена улучшения: после поломки лодки повторно — полцены. */
export function upgradePrice(item) {
  return G.s.boughtOnce[item.id] ? Math.ceil(item.price / 2) : item.price;
}

/** Лодка сломана: что теряется (docs/design/lantern_and_boat.md, раздел 6). */
export function applyBreakage() {
  const s = G.s;
  const e = CONFIG.economy;
  s.breaks += 1;
  // Улов и снаряжение тонут; сюжетные вещи остаются.
  s.hold = s.hold.filter((t) => t.kind === 'item' && ITEMS[t.id].story);
  // Улучшения — до базовых.
  s.hull = 1;
  s.upgrades = {};
  s.boatHp = CONFIG.hulls[1].hp;
  // Базовая удочка возвращается всегда: без неё нельзя ловить.
  s.chest = s.chest.filter((t) => t.id !== 'rod_2');
  if (!s.hold.some((t) => t.id.startsWith('rod')) && !s.chest.some((t) => t.id.startsWith('rod'))) {
    autoPlace({ kind: 'item', id: 'rod_1' });
  }
  s.debtBrun = Math.min(e.debtCap, s.debtBrun + e.boatPrice);
  s.flags.safetySpot = true;
}

// ---------- Сохранения ----------

export function saveGame() {
  if (!G.s) return;
  const data = { ...G.s, savedAt: Date.now() };
  localStorage.setItem(SLOT_KEY(G.slot), JSON.stringify(data));
  localStorage.setItem(LAST_KEY, String(G.slot));
}

export function loadGame(slot) {
  const raw = localStorage.getItem(SLOT_KEY(slot));
  if (!raw) return false;
  try {
    G.s = { ...newState(), ...JSON.parse(raw) };
    G.slot = slot;
    localStorage.setItem(LAST_KEY, String(slot));
    return true;
  } catch {
    return false;
  }
}

export function slotInfo(slot) {
  const raw = localStorage.getItem(SLOT_KEY(slot));
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    const date = new Date(s.savedAt || 0);
    const when = `${date.toLocaleDateString('ru-RU')} ${date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
    const night = s.night === 0 ? 'Пролог' : `Ночь ${s.night}`;
    return { title: `${night} · ${s.money} крон`, when };
  } catch {
    return null;
  }
}

export function deleteSlot(slot) {
  localStorage.removeItem(SLOT_KEY(slot));
}

export function lastSlot() {
  const v = localStorage.getItem(LAST_KEY);
  const n = v === null ? -1 : Number(v);
  return n >= 0 && slotInfo(n) ? n : -1;
}

// Журнал показывает текущее состояние рейса. Только итоги ночи записываются в слот.
export function syncVoyage(snapshot) {
  G.s.hold = snapshot.hold.map((item) => ({ ...item, rot: item.rot % 2, uid: newUid() }));
  G.s.money = snapshot.money;
  G.s.boatHp = snapshot.hp;
  Object.assign(G.s.book, snapshot.book);
  for (const id of snapshot.notes) {
    G.s.flags[id] = true;
    if (id === 'note_1') {
      G.s.quests.Z1 = 'done';
      G.s.quests.Z2 ??= 'active';
    } else if (id === 'note_2') G.s.quests.Z2 = 'done';
    // Даже с полным трюмом сюжетная записка остаётся у Нильса.
    if (!G.s.notes.includes(id)) G.s.notes.push(id);
  }
}

export function finishVoyage(snapshot, reason) {
  syncVoyage(snapshot);
  if (reason === 'lost') applyBreakage();
  G.s.outings += 1;
  G.s.outingDone = true;
  if (G.s.night === 0) G.s.flags.prologueSea = true;
  saveGame();
}

export function sellCatch(uid) {
  const sold = G.s.hold.filter(t => t.kind === 'fish' && (uid === undefined || uid === t.uid));
  const value = sold.reduce((sum, t) => sum + FISH_BY_ID[t.id].price, 0);
  G.s.money += value;
  G.s.hold = G.s.hold.filter(t => !sold.includes(t));
  return value;
}
