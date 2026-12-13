import { VIEW, RENDER_SCALE as RS } from '../config.js';
import { G } from '../game/state.js';
import { QUESTS, questHint } from '../game/progress.js';
import { NOTES, RULES } from '../data/story.js';
import { FISH, ZONE_NAMES } from '../data/fish.js';
import { setupCamera, text, button, drawPanel, COLORS } from '../ui/common.js';
import { fishTexture } from '../ui/icons.js';

const TABS = [
  ['quests', 'Задачи'],
  ['notes', 'Записки'],
  ['book', 'Книга рыб'],
  ['rules', 'Правила'],
];

const P = { x: 140, y: 70, w: 1000, h: 590 };

/** Журнал поверх любой сцены. data: { from, also } — какие сцены вернуть после закрытия. */
export class JournalScene extends Phaser.Scene {
  constructor() {
    super('Journal');
  }

  create(data) {
    this.from = data.from;
    this.onClose = data.onClose;
    this.bookPage = 0;
    this.also = data.also;
    setupCamera(this);
    const shade = this.add.graphics();
    shade.fillStyle(0x000000, 0.7).fillRect(0, 0, VIEW.width, VIEW.height);
    shade.setInteractive(new Phaser.Geom.Rectangle(0, 0, VIEW.width, VIEW.height), Phaser.Geom.Rectangle.Contains);
    const g = this.add.graphics();
    drawPanel(g, P.x, P.y, P.w, P.h, 0.97);
    text(this, P.x + 30, P.y + 18, 'Журнал Нильса', { fontSize: '28px', color: COLORS.warm });
    button(this, P.x + P.w - 150, P.y + 18, 120, 38, 'Закрыть', () => this.close(), { fontSize: '16px' });

    this.tabBtns = TABS.map(([id, label], i) => button(this, P.x + 30 + i * 170, P.y + 70, 160, 40, label, () => this.show(id), { fontSize: '17px' }));
    this.objs = [];
    this.input.keyboard.on('keydown-J', () => this.close());
    this.input.keyboard.on('keydown-ESC', () => this.close());
    this.show('quests');
  }

  close() {
    this.scene.resume(this.from);
    if (this.also) this.scene.resume(this.also);
    this.scene.stop();
    this.onClose?.();
  }

  clear() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  t(x, y, value, style) {
    const o = text(this, x, y, value, style);
    this.objs.push(o);
    return o;
  }

  show(tab) {
    this.clear();
    TABS.forEach(([id], i) => this.tabBtns[i].setLabel(id === tab ? `· ${TABS[i][1]} ·` : TABS[i][1]));
    const x = P.x + 34;
    const y = P.y + 136;
    const s = G.s;
    if (tab === 'quests') {
      const entries = Object.entries(s.quests);
      if (this.from === 'Sea' && s.night === 0) {
        this.t(x, y, 'Первая рыбалка', { fontSize: '19px', color: COLORS.ink });
        this.t(x, y + 32, s.hold.some((t) => t.kind === 'fish') ? 'Вернись к причалу Брюна.' : 'Поймай рыбу у пристани и забери её в трюм.', { fontSize: '17px', color: COLORS.dim });
      } else if (!entries.length) this.t(x, y, 'Пока никаких дел, кроме одного: найти Ивара.', { fontSize: '18px', color: COLORS.dim, fontStyle: 'italic' });
      entries.forEach(([id, st], i) => {
        const q = QUESTS[id];
        if (!q) return;
        const done = st === 'done';
        this.t(x, y + i * 62, `${done ? '✓' : '•'} ${q.title}  —  ${q.who}`, { fontSize: '19px', color: done ? COLORS.dim : COLORS.ink });
        if (!done) this.t(x + 22, y + i * 62 + 26, questHint(id), { fontSize: '15px', color: COLORS.dim, fontStyle: 'italic' });
      });
      this.t(x, P.y + P.h - 60, `Долг Брюну: ${s.debtBrun} кр.   ·   За дом Агате: ${s.houseDebt} кр.   ·   В кармане: ${s.money} кр.`, { fontSize: '16px', color: COLORS.warm });
    }
    if (tab === 'notes') {
      const ids = [...s.notes, ...s.hold.filter((t) => NOTES[t.id] && !s.notes.includes(t.id)).map((t) => t.id)];
      if (!ids.length) this.t(x, y, 'Ни одной записки. Ивар писал на мокрой бумаге — ищи в чёрной воде.', { fontSize: '18px', color: COLORS.dim, fontStyle: 'italic' });
      ids.forEach((id, i) => {
        this.t(x, y + i * 150, NOTES[id].title, { fontSize: '20px', color: COLORS.warm });
        this.t(x, y + i * 150 + 32, NOTES[id].text, { fontSize: '18px', fontStyle: 'italic', wordWrap: { width: P.w - 80 }, lineSpacing: 6 });
      });
    }
    if (tab === 'book') {
      const pageSize = 12;
      const pages = Math.ceil(FISH.length / pageSize);
      const list = FISH.slice(this.bookPage * pageSize, (this.bookPage + 1) * pageSize);
      for (let page = 0; page < pages; page++) {
        this.objs.push(button(this, x + page * 108, P.y + P.h - 74, 96, 38, String(page + 1), () => {
          this.bookPage = page;
          this.show('book');
        }, { enabled: page !== this.bookPage }));
      }
      list.forEach((f, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const cx = x + col * 236;
        const cy = y + row * 108;
        const known = s.book[f.id];
        const img = this.add.image(cx + 60, cy + 34, fishTexture(this, f.id, 84)).setScale(1 / RS);
        if (!known) img.setTintFill(0x1a1410).setAlpha(0.8);
        this.objs.push(img);
        this.t(cx + 124, cy + 10, known ? f.name : '???', { fontSize: '16px', wordWrap: { width: 110 } });
        this.t(cx + 124, cy + 52, known ? `${f.price} кр.` : ZONE_NAMES[f.zone], { fontSize: '13px', color: COLORS.dim });
      });
    }
    if (tab === 'rules') {
      if (!s.flags.miraMet) {
        this.t(x, y, 'Правил тут никто не пишет на дверях. Спроси у Миры, в лавке снастей.', { fontSize: '18px', color: COLORS.dim, fontStyle: 'italic' });
        return;
      }
      RULES.forEach((r, i) => this.t(x, y + i * 50, `${i + 1}. ${r}`, { fontSize: '21px' }));
      this.t(x, y + 180, '«Их не придумали — их выучили». — Мира', { fontSize: '16px', color: COLORS.dim, fontStyle: 'italic' });
    }
  }
}
