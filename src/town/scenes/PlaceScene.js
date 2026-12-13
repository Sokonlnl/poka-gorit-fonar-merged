import { VIEW, CONFIG, RENDER_SCALE as RS } from '../config.js';
import { G, saveGame, sellCatch, HOLD_ROWS, HOLD_COLS, hullStats, setQuest, addTrust, upgradePrice, autoPlace, removeFromHold, defOf, countInHold } from '../game/state.js';
import { QUESTS, MIRA_BOOK, questReady, sleep } from '../game/progress.js';
import { SCRIPTS } from '../data/story.js';
import { SHOP } from '../data/items.js';
import { FISH_BY_ID } from '../data/fish.js';
import { setupCamera, text, button, goTo, toast, drawPanel, placeTitle, COLORS } from '../ui/common.js';
import { portraitTexture } from '../ui/icons.js';
import { resampleTexture } from '../util/textures.js';
import { talk } from '../ui/Dialogue.js';
import { HoldGrid } from '../ui/HoldGrid.js';
import { inventoryPanel, inventorySize, inventoryGridPos } from '../ui/InventoryPanel.js';
import { CELL } from '../ui/icons.js';
import { topBar, bindJournal, openJournal } from '../ui/topbar.js';
import { PLACES } from './HubScene.js';

const OWNER = {
  market: { who: 'agata', portrait: 'p_agata', title: 'Рынок Агаты' },
  workshop: { who: 'brun', portrait: 'p_brun', title: 'Мастерская Брюна' },
  tackle: { who: 'mira', portrait: 'p_mira', title: 'Снасти Миры' },
  house: { who: 'nils', portrait: null, title: 'Дом Ивара' },
  lighthouse: { who: 'lo', portrait: null, title: 'Маяк' },
};

const IDLE = {
  market: '«Рыба — на прилавок. Разговоры — потом.»',
  workshop: '«Лодка — это доски и упрямство. Доски я дам. Упрямство — твоё.»',
  tackle: '«Не стой в темноте. Не бери то, что смотрит. Не отвечай.»',
  house: 'Холодная печь. Карта на стене с пометками брата. Под потолком — его фонарь, без фитиля.',
};

// Слева — панель действий и покупок, справа — трюм отдельной панелью (макет Figma),
// между ними — хозяин места.
const PX = 24; // панель действий
const PY = 196;
const PW = 320;
const PH = 504;
const INV_SIZE = inventorySize(HOLD_COLS * CELL, HOLD_ROWS.length * CELL);
const INV_X = 1280 - 24 - INV_SIZE.w;
const INV_Y = 96;

export class PlaceScene extends Phaser.Scene {
  constructor() {
    super('Place');
  }

  create(data) {
    this.place = data.place;
    this.owner = OWNER[this.place];
    // Свои фоны мест уже нарисованы в нужной гамме — фильтр кадра их только затемняет.
    setupCamera(this, !this.textures.exists(`bg_place_${this.place}`));
    this._leaving = false;
    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.talking = false;

    this.drawBackground();
    if (this.owner.portrait) {
      const mid = (PX + PW + INV_X) / 2;
      this.add.image(mid, VIEW.height, portraitTexture(this, this.owner.portrait, 620)).setOrigin(0.5, 1).setScale(1 / RS);
    }
    this.refreshBar = topBar(this);
    placeTitle(this, this.owner.title);
    bindJournal(this);

    this.back = button(this, 24, 142, 190, 42, '← На площадь', () => this.leave(), { fontSize: '17px' });
    this.input.keyboard.on('keydown-ESC', () => this.leave());

    this.panelObjs = [];
    this.grid = null;
    this.build();
    this.enter();
  }

  drawBackground() {
    const key = `bg_place_${this.place}`;
    if (this.textures.exists(key)) {
      // Свой фон места: заранее уменьшаем до размера экрана, иначе WebGL даёт рваные края.
      const out = `${key}_screen`;
      const src = this.textures.get(key).getSourceImage();
      const w = Math.max(VIEW.width, (VIEW.height * src.width) / src.height) * RS;
      if (!this.textures.exists(out)) resampleTexture(this, key, out, w);
      this.add.image(VIEW.width / 2, VIEW.height / 2, out).setScale(1 / RS);
      // Справа панель с товарами — фон под ней чуть темнее.
      const g = this.add.graphics();
      g.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0.55, 0, 0.55);
      g.fillRect(0, 0, VIEW.width, VIEW.height);
      return;
    }
    const [x1, y1, x2, y2] = PLACES[this.place].rect;
    const w = x2 - x1;
    const h = y2 - y1;
    // Не увеличиваем больше чем в 2.4 раза: мелкие места иначе превращаются в кашу.
    const s = Math.min(2.4, Math.max(VIEW.width / w, VIEW.height / h) * 0.9);
    const img = this.add.image(VIEW.width / 2, VIEW.height / 2, 'hub').setScale(s).setTint(0x626874);
    img.setOrigin((x1 + w / 2) / img.width, (y1 + h / 2) / img.height);
    const g = this.add.graphics();
    g.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.2, 0.75, 0.2, 0.75);
    g.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  leave() {
    if (this.talking || this._leaving) return;
    saveGame();
    goTo(this, 'Hub');
  }

  say(steps, onEnd) {
    this.talking = true;
    this.grid?.setEnabled(false);
    talk(this, steps, {
      portraits: false,
      onAct: (a) => this.act(a),
      onEnd: () => {
        this.talking = false;
        this.grid?.setEnabled(true);
        this.build();
        saveGame();
        onEnd?.();
      },
    });
  }

  act(name) {
    const s = G.s;
    s.flags[name] = true;
    if (name === 'orderTaken') setQuest('A1', 'active');
    if (name === 'buoyTold') setQuest('Z1', 'active');
    if (name === 'miraMet') setQuest('M1', 'active');
    if (name === 'hullOffered') setQuest('B1', 'active');
  }

  /** Разговор при входе. */
  enter() {
    const s = G.s;
    const f = s.flags;
    const after = (cb) => {
      this.talking = true;
      this.grid?.setEnabled(false);
      this.time.delayedCall(450, cb);
    };
    switch (this.place) {
      case 'market':
        if (!f.agataMet) after(() => this.say([...SCRIPTS.agataFirst, ...SCRIPTS.agataOrder]));
        break;
      case 'workshop':
        if (s.outings >= 2 && !f.hullOffered) after(() => this.say(SCRIPTS.brunHullOffer));
        break;
      case 'tackle':
        if (s.night < 2) after(() => this.say(SCRIPTS.miraClosed, () => this.leave()));
        else if (!f.miraMet) {
          // Записка со стрелкой уже у Нильса — Мира отпускает его к камням.
          const rocks = s.quests.Z2 === 'active' && !f.note_2;
          after(() => this.say(rocks ? [...SCRIPTS.miraFirst, ...SCRIPTS.miraRocks] : SCRIPTS.miraFirst));
        }
        break;
      case 'house':
        if (s.night === 0 && !f.housePrologue) {
          f.housePrologue = true;
          after(() => this.say(SCRIPTS.housePrologue));
        }
        break;
      case 'lighthouse':
        after(() => this.say(SCRIPTS.loClosed, () => this.leave()));
        break;
      default:
    }
  }

  // ---------- Правая панель ----------

  clearPanel() {
    for (const o of this.panelObjs) o.destroy();
    this.panelObjs = [];
  }

  addT(x, y, value, style) {
    const t = text(this, x, y, value, style);
    this.panelObjs.push(t);
    return t;
  }

  addB(x, y, w, h, label, fn, opts) {
    const b = button(this, x, y, w, h, label, () => { if (!this.talking) fn(); }, opts);
    this.panelObjs.push(b);
    return b;
  }

  build() {
    this.clearPanel();
    this.refreshBar();
    const g = this.add.graphics();
    this.panelObjs.push(g);
    // Под цитатой хозяина начинаются действия.
    this.top = PY + 22;
    if (IDLE[this.place] && (this.place !== 'tackle' || G.s.night >= 2)) {
      const q = this.addT(PX + 24, this.top, IDLE[this.place], { fontSize: '16px', color: COLORS.dim, fontStyle: 'italic', wordWrap: { width: PW - 48 } });
      this.top += q.height + 26;
    }
    const fn = { market: this.buildMarket, workshop: this.buildWorkshop, tackle: this.buildTackle, house: this.buildHouse }[this.place];
    if (fn) fn.call(this);
    // Панель действий — по высоте содержимого (трюм справа не считаем).
    // Пустую панель (маяк заперт) не рисуем.
    let bottom = this.top;
    let filled = false;
    for (const o of this.panelObjs) {
      const obj = o.container || o;
      if (o === g || !obj.getBounds || obj.type === 'Graphics') continue;
      const r = obj.getBounds();
      if (r.x < PX + PW) {
        bottom = Math.max(bottom, r.bottom);
        filled = true;
      }
    }
    if (filled) drawPanel(g, PX, PY, PW, Math.min(PH, Math.max(160, bottom - PY + 24)), 0.9);
  }

  /** Трюм — отдельная панель справа; сетка создаётся один раз, панель перерисовывается с деньгами. */
  ensureGrid(opts) {
    for (const o of inventoryPanel(this, INV_X, INV_Y, INV_SIZE.w, INV_SIZE.h, { money: G.s.money })) this.panelObjs.push(o);
    const { x, y } = inventoryGridPos(INV_X, INV_Y);
    if (!this.grid) {
      this.grid = new HoldGrid(this, x, y, { depth: 60, ...opts });
      this.grid.setEnabled(!this.talking);
    } else {
      this.grid.refresh();
    }
  }

  // ---------- Агата ----------

  buildMarket() {
    const s = G.s;
    this.ensureGrid({
      onClick: (t) => this.sellOne(t),
      tooltip: (t) => (t.kind === 'fish' ? `${FISH_BY_ID[t.id].name} — ${FISH_BY_ID[t.id].price} кр.\nЩелчок — продать` : `${defOf(t).name}\nНе продаётся`),
    });
    const fishValue = s.hold.filter((t) => t.kind === 'fish').reduce((a, t) => a + FISH_BY_ID[t.id].price, 0);
    const rx = PX + 24;
    const bw = PW - 48;
    let y = this.top;
    this.addT(rx, y, 'Щелчок по рыбе в трюме — продать.', { fontSize: '16px', color: COLORS.dim });
    y += 34;
    this.addB(rx, y, bw, 44, fishValue ? `Продать всю рыбу: ${fishValue} кр.` : 'Рыбы нет', () => this.sellAll(), { enabled: fishValue > 0, fontSize: '16px' });
    y += 70;

    if (s.quests.A1 === 'active') {
      this.addT(rx, y, `Заказ: три камбалы\nВ трюме: ${countInHold('flounder')} (нужно ровно 3)`, { fontSize: '16px', lineSpacing: 4 });
      y += 58;
      this.addB(rx, y, bw, 40, 'Отдать три камбалы', () => this.deliverA1(), { enabled: questReady('A1'), fontSize: '16px' });
      y += 64;
    } else if (s.quests.A1 === 'done') {
      this.addT(rx, y, 'Заказ Агаты выполнен.', { fontSize: '16px', color: COLORS.dim });
      y += 40;
    }

    this.addT(rx, y, `Долг за дом: ${s.houseDebt} кр.`, { fontSize: '17px' });
    y += 32;
    const can = Math.min(s.money, s.houseDebt);
    this.addB(rx, y, (bw - 10) / 2, 38, 'Внести 50', () => this.payHouse(50), { enabled: s.money >= 50 && s.houseDebt > 0, fontSize: '15px' });
    this.addB(rx + (bw + 10) / 2, y, (bw - 10) / 2, 38, `Внести ${can}`, () => this.payHouse(can), { enabled: can > 0, fontSize: '15px' });
  }

  sellOne(t) {
    if (t.kind !== 'fish') {
      toast(this, 'Это не продаётся.');
      return;
    }
    sellCatch(t.uid);
    this.afterSale();
  }

  sellAll() {
    sellCatch();
    this.afterSale();
  }

  afterSale() {
    const s = G.s;
    this.build();
    if (!s.flags.firstSale) {
      s.flags.firstSale = true;
      this.say(SCRIPTS.agataBuoy);
    } else saveGame();
  }

  deliverA1() {
    const s = G.s;
    for (const t of s.hold.filter((x) => x.id === 'flounder')) removeFromHold(t.uid);
    s.money += 30;
    addTrust('agata', 1);
    setQuest('A1', 'done');
    this.say(SCRIPTS.agataOrderDone, () => this.afterSale());
  }

  payHouse(n) {
    const s = G.s;
    n = Math.min(n, s.money, s.houseDebt);
    s.money -= n;
    s.houseDebt -= n;
    this.build();
  }

  // ---------- Брюн ----------

  buildWorkshop() {
    const s = G.s;
    const hull = hullStats();
    let y = this.top;
    const lx0 = PX + 24;
    const shop = SHOP.workshop.filter((it) => it.id !== 'hull2' || (s.flags.hullOffered && s.hull === 1));
    for (const it of shop) {
      const price = it.kind === 'upgrade' ? upgradePrice(it) : it.price;
      y += this.shopRow(lx0, y, it, price, false);
    }
    if (s.hull === 2) {
      this.addT(lx0, y, `Лодка: ${hull.name}`, { fontSize: '16px', color: COLORS.teal });
      y += 34;
    }
    const missing = hull.hp - s.boatHp;
    const repair = missing * CONFIG.economy.repairPerHp;
    this.addT(lx0, y, `Корпус: ${s.boatHp} из ${hull.hp}`, { fontSize: '17px' });
    this.addB(lx0 + 170, y - 6, 102, 36, missing ? `Чинить: ${repair}` : 'Цела', () => this.repair(repair), { enabled: missing > 0 && s.money >= repair, fontSize: '15px' });
    y += 50;
    this.addT(lx0, y, `Долг Брюну: ${s.debtBrun} кр.`, { fontSize: '17px' });
    y += 30;
    const can = Math.min(s.money, s.debtBrun);
    this.addB(lx0, y, 126, 36, 'Отдать 20', () => this.payBrun(20), { enabled: s.money >= 20 && s.debtBrun > 0, fontSize: '15px' });
    this.addB(lx0 + 136, y, 136, 36, `Отдать ${can}`, () => this.payBrun(can), { enabled: can > 0, fontSize: '15px' });
    if (s.debtBrun > CONFIG.economy.upgradeDebtLimit) {
      this.addT(lx0, y + 48, `Пока долг больше ${CONFIG.economy.upgradeDebtLimit}, Брюн не берётся за киль.`, { fontSize: '14px', color: COLORS.red, wordWrap: { width: 270 } });
    }

    this.ensureGrid({});
  }

  /**
   * Строка лавки: картинка в тёмной ячейке, название и описание, справа кнопка с ценой.
   * Возвращает высоту строки.
   */
  shopRow(x, y, it, price, owned) {
    const IW = 58;
    const IH = 46;
    const BW = 72;
    const textX = x + IW + 10;
    const textW = PW - 48 - IW - 10 - BW - 8;
    const g = this.add.graphics();
    this.panelObjs.push(g);
    g.fillStyle(0x080808, 0.9).fillRoundedRect(x, y + 2, IW, IH, 4);
    g.lineStyle(1.5, 0x64583d, 1).strokeRoundedRect(x + 0.75, y + 2.75, IW - 1.5, IH - 1.5, 4);
    if (it.icon && this.textures.exists(it.icon)) {
      const src = this.textures.get(it.icon).getSourceImage();
      // Вписываем картинку в ячейку (текстуры нарисованы в плотности экрана).
      const k = Math.min((IW - 8) / (src.width / RS), (IH - 8) / (src.height / RS));
      const img = this.add.image(x + IW / 2, y + 2 + IH / 2, it.icon).setScale(k / RS);
      this.panelObjs.push(img);
    }
    const name = this.addT(textX, y, it.name, { fontSize: '16px', wordWrap: { width: textW + BW } });
    const desc = this.addT(textX, y + name.height + 2, it.desc, { fontSize: '13px', color: COLORS.dim, wordWrap: { width: textW } });
    this.addB(x + PW - 48 - BW, y + name.height + 2, BW, 34, owned ? 'Есть' : `${price} кр.`, () => this.buy(it, price), {
      enabled: !owned && G.s.money >= price, fontSize: '15px',
    });
    return Math.max(IH + 4, name.height + 2 + Math.max(desc.height, 34)) + 14;
  }

  buy(it, price) {
    const s = G.s;
    if (it.id === 'hull2') {
      if (s.debtBrun > CONFIG.economy.upgradeDebtLimit) {
        this.say(SCRIPTS.brunDebtLock);
        return;
      }
      s.money -= price;
      s.hull = 2;
      s.boatHp = hullStats().hp;
      s.boughtOnce.hull2 = true;
      setQuest('B1', 'done');
      this.build();
      if (!s.flags.brunAfterHull) {
        s.flags.brunAfterHull = true;
        this.say(SCRIPTS.brunAfterHull);
      }
      return;
    }
    if (it.id === 'rod2' || it.id === 'line') {
      s.money -= price;
      s.upgrades[it.id] = true;
      s.boughtOnce[it.id] = true;
      if (it.id === 'rod2') {
        const old = s.hold.find((t) => t.id === 'rod_1') || s.chest.find((t) => t.id === 'rod_1');
        if (old) old.id = 'rod_2';
        else if (!autoPlace({ kind: 'item', id: 'rod_2' })) s.chest.push({ uid: `c${Date.now()}`, kind: 'item', id: 'rod_2' });
      }
      toast(this, it.id === 'rod2' ? 'Удочка Миры — в трюме вместо старой.' : 'Крепкая леска намотана.');
      this.build();
      return;
    }
    // Вещь в трюм
    if (!autoPlace({ kind: 'item', id: it.id })) {
      toast(this, 'В трюме нет места. Освободи место на пристани.');
      return;
    }
    s.money -= price;
    this.build();
  }

  repair(cost) {
    const s = G.s;
    s.money -= cost;
    s.boatHp = hullStats().hp;
    this.build();
  }

  payBrun(n) {
    const s = G.s;
    n = Math.min(n, s.money, s.debtBrun);
    s.money -= n;
    s.debtBrun -= n;
    this.build();
  }

  // ---------- Мира ----------

  buildTackle() {
    const s = G.s;
    if (s.night < 2) return;
    const lx0 = PX + 24;
    let y = this.top;
    for (const it of SHOP.tackle) {
      y += this.shopRow(lx0, y, it, upgradePrice(it), !!s.upgrades[it.id]);
    }
    if (s.quests.M1 === 'active') {
      y += 10;
      const have = MIRA_BOOK.map((id) => `${countInHold(id) ? '✓' : '·'} ${FISH_BY_ID[id].name}`).join('\n');
      this.addT(lx0, y, `Для книги Миры:\n${have}`, { fontSize: '16px', lineSpacing: 4 });
      y += 100;
      this.addB(lx0, y, PW - 48, 40, 'Отдать для книги — 30 кр.', () => this.deliverM1(), { enabled: questReady('M1'), fontSize: '16px' });
    } else if (s.quests.M1 === 'done') {
      this.addT(lx0, y + 10, 'Книга Миры: первые страницы заполнены.', { fontSize: '15px', color: COLORS.dim });
    }
    this.ensureGrid({});
  }

  deliverM1() {
    const s = G.s;
    for (const id of MIRA_BOOK) {
      const t = s.hold.find((x) => x.id === id);
      if (t) removeFromHold(t.uid);
    }
    s.money += 30;
    addTrust('mira', 1);
    setQuest('M1', 'done');
    this.say(SCRIPTS.miraBookDone);
  }

  // ---------- Дом ----------

  buildHouse() {
    const s = G.s;
    const lx0 = PX + 24;
    let y = this.top;
    if (s.night >= 1 && !s.outingDone) {
      this.addT(lx0, y, 'Этой ночью ты ещё не выходил в море.', { fontSize: '16px', color: COLORS.dim, fontStyle: 'italic' });
      y += 34;
    }
    this.addB(lx0, y, PW - 48, 48, 'Лечь спать', () => this.sleep());
    this.addB(lx0, y + 64, PW - 48, 48, 'Журнал', () => openJournal(this));
    this.addT(lx0, y + 140, 'Сон — следующая ночь и сохранение.\nЗаписки Ивара хранятся в журнале.', {
      fontSize: '15px', color: COLORS.dim, lineSpacing: 4, wordWrap: { width: PW - 48 },
    });
  }

  sleep() {
    sleep();
    const s = G.s;
    if (s.notes.includes('note_2') && s.notes.includes('note_1') && !s.flags.sliceEnd) {
      s.flags.sliceEnd = true;
      saveGame();
      goTo(this, 'Story', { bg: 'bg_ivar_boat', script: 'sliceEnd', next: 'Hub', nextData: { toast: `Ночь ${s.night}` } });
      return;
    }
    goTo(this, 'Hub', { toast: `Ночь ${s.night}` });
  }
}

