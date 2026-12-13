import { G, countInHold, hasInHold, saveGame } from './state.js';
import { NOTES } from '../data/story.js';

// Сюжетные задачи среза (docs/story/chapter1_quests.md).
export const QUESTS = {
  A1: { who: 'Агата', title: 'Три камбалы за одну ночь', hint: 'Ровно три камбалы в трюме — и к Агате.' },
  M1: { who: 'Мира', title: 'Книга Миры', hint: 'По одной: сельдь, речной окунь, камбала.' },
  Z1: { who: 'Ивар', title: 'Чёрная вода у буя', hint: 'Старый буй к северо-востоку от пристани.' },
  Z2: { who: 'Ивар', title: 'Чёрная вода у камней', hint: 'Северные камни, к северо-западу от пристани.' },
  B1: { who: 'Брюн', title: 'Киль для Большой воды', hint: 'Восемьдесят крон Брюну — и можно дальше мелководья.' },
};

export const MIRA_BOOK = ['herring', 'river-perch', 'flounder'];

export const isPrologue = () => G.s.night === 0;

/**
 * Чёрная вода у камней (записка 2, конец среза) появляется только после знакомства с Мирой:
 * иначе главу можно закончить в первую ночь, не услышав её правил.
 */
export const rocksOpen = () => !!G.s.flags.miraMet;
const Z2_WAIT = 'Стрелка ведёт к камням, но вода там тихая. Ивар записывал правила у Миры — сначала к ней.';

/** Подсказка задачи в журнале (у некоторых меняется по ходу сюжета). */
export function questHint(id) {
  if (id === 'Z2' && !rocksOpen()) return Z2_WAIT;
  return QUESTS[id].hint;
}

/** Можно ли сдать задачу прямо сейчас (для «!» на острове). */
export function questReady(id) {
  const s = G.s;
  if (s.quests[id] !== 'active') return false;
  if (id === 'A1') return countInHold('flounder') === 3;
  if (id === 'M1') return MIRA_BOOK.every((f) => hasInHold(f));
  return false;
}

/** Где на острове есть что-то новое. */
export function markers() {
  const s = G.s;
  const m = {};
  if (s.night === 0) {
    m.house = true;
    return m;
  }
  if (!s.flags.agataMet || questReady('A1') || (s.flags.agataMet && !s.quests.A1)) m.market = true;
  if (s.night >= 2 && (!s.flags.miraMet || questReady('M1'))) m.tackle = true;
  if (s.outings >= 2 && !s.flags.hullOffered) m.workshop = true;
  if (!s.outingDone) m.dock = true;
  else m.house = true;
  return m;
}

export function sleep() {
  const s = G.s;
  const found = [];
  s.hold = s.hold.filter((t) => {
    if (NOTES[t.id]) {
      if (!s.notes.includes(t.id)) {
        s.notes.push(t.id);
        found.push(t.id);
      }
      return false;
    }
    return true;
  });
  s.night += 1;
  s.outingDone = false;
  saveGame();
  return found;
}
