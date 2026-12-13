import { VIEW, RENDER_SCALE as RS } from '../config.js';
import { G, saveGame, HOLD_ROWS, HOLD_COLS, autoPlace, defOf, newUid } from '../game/state.js';
import { SCRIPTS, BOARD, BOARD_NILS, BOARD_IVAR_CROSS, BOARD_ERASED } from '../data/story.js';
import { setupCamera, text, button, goTo, toast, drawPanel, CHALK_FONT, COLORS } from '../ui/common.js';
import { talk } from '../ui/Dialogue.js';
import { HoldGrid } from '../ui/HoldGrid.js';
import { inventoryPanel, inventorySize, inventoryGridPos } from '../ui/InventoryPanel.js';
import { CELL } from '../ui/icons.js';
import { topBar, bindJournal } from '../ui/topbar.js';
import { PLACES } from './HubScene.js';

const CHEST = { x: 440, y: 150, w: 380, h: 420 };
// Грифельная доска возвращений в деревянной раме.
const BOARD_BOX = { x: 24, y: 150, w: 380, h: 330 };
const CHALK = 0xecebe4;
// Трюм — панель по макету Figma «invent» справа, сетка внутри неё.
const INV = { ...inventorySize(HOLD_COLS * CELL, HOLD_ROWS.length * CELL), x: 0, y: 150 };
INV.x = 1280 - 24 - INV.w;
const GRID = inventoryGridPos(INV.x, INV.y);

export class DockScene extends Phaser.Scene {
  constructor() {
    super('Dock');
  }

  create() {
    setupCamera(this, true);
    this._leaving = false;
    this.talking = false;
    this.cameras.main.fadeIn(450, 0, 0, 0);

    const [x1, y1, x2, y2] = PLACES.dock.rect;
    const s = Math.max(VIEW.width / (x2 - x1), VIEW.height / (y2 - y1));
    const img = this.add.image(VIEW.width / 2, VIEW.height / 2, 'hub').setScale(s).setTint(0x6a707c);
    img.setOrigin((x1 + x2) / 2 / img.width, (y1 + y2) / 2 / img.height);
    const shade = this.add.graphics();
    shade.fillStyle(0x000000, 0.35).fillRect(0, 0, VIEW.width, VIEW.height);

    this.refreshBar = topBar(this);
    bindJournal(this);
    if (G.s.night > 0) {
      button(this, 24, 84, 190, 42, '← На площадь', () => this.leave(), { fontSize: '17px' });
      this.input.keyboard.on('keydown-ESC', () => this.leave());
    }

    this.drawBoard();

    this.chestG = this.add.graphics();
    this.chestObjs = [];
    this.grid = new HoldGrid(this, GRID.x, GRID.y, {
      depth: 60,
      onDropOutside: (t, x, y, pending) => this.dropToChest(t, x, y),
      onChange: () => this.buildSide(),
      tooltip: (t) => `${defOf(t).name}\n${defOf(t).desc || ''}`,
    });
    inventoryPanel(this, INV.x, INV.y, INV.w, INV.h, { money: G.s.money, depth: 10 });
    text(this, INV.x + INV.w / 2, INV.y + INV.h + 10, 'Перетащи мышью · ПКМ или R — повернуть', { fontSize: '13px', color: COLORS.dim })
      .setOrigin(0.5, 0).setDepth(11);

    this.goBtn = button(this, INV.x, 610, INV.w, 54, 'Выйти в море', () => this.goSea(), { fontSize: '21px' });
    this.goWhy = text(this, INV.x, 672, '', { fontSize: '14px', color: COLORS.red });

    this.buildSide();

    if (G.s.night === 0 && !G.s.flags.dockBrun) {
      G.s.flags.dockBrun = true;
      this.talking = true;
      this.grid.setEnabled(false);
      this.time.delayedCall(500, () => talk(this, SCRIPTS.dockBrun, {
        onEnd: () => {
          this.talking = false;
          this.grid.setEnabled(true);
          saveGame();
        },
      }));
    }
  }

  /** Список на доске с учётом сюжета: имя Нильса, крест Ивару, точка у Нильса. */
  boardList() {
    const f = G.s.flags;
    const list = BOARD.map((b) => (b.name === 'И. Эке' && f.ivarCross ? { ...b, cross: true, about: BOARD_IVAR_CROSS } : b));
    if (f.agataMet) list.push({ ...BOARD_NILS, dot: !!f.nilsDot });
    return list;
  }

  /** Доска возвращений: тёмный грифель в раме, имена и кресты мелом. */
  drawBoard() {
    const B = BOARD_BOX;
    const g = this.add.graphics();
    // Рама: тёмное дерево, чернильный контур, светлая кромка сверху, гвозди.
    g.fillStyle(0x0b0705, 1).fillRect(B.x - 3, B.y - 3, B.w + 6, B.h + 6);
    g.fillStyle(0x4a3426, 1).fillRect(B.x, B.y, B.w, B.h);
    g.fillStyle(0x6a4c34, 1).fillRect(B.x, B.y, B.w, 3);
    g.fillStyle(0x2a1d16, 1).fillRect(B.x, B.y + B.h - 4, B.w, 4);
    const F = 12;
    const sx = B.x + F;
    const sy = B.y + F;
    const sw = B.w - F * 2;
    const sh = B.h - F * 2;
    g.fillStyle(0x0b0705, 1).fillRect(sx - 2, sy - 2, sw + 4, sh + 4);
    g.fillStyle(0x1e2523, 1).fillRect(sx, sy, sw, sh);
    g.fillGradientStyle(0x2a3330, 0x2a3330, 0x161b1a, 0x161b1a, 0.9, 0.9, 0.9, 0.9);
    g.fillRect(sx, sy, sw, sh);
    for (const [nx, ny] of [[B.x + 6, B.y + 6], [B.x + B.w - 6, B.y + 6], [B.x + 6, B.y + B.h - 6], [B.x + B.w - 6, B.y + B.h - 6]]) {
      g.fillStyle(0x0b0705, 1).fillCircle(nx, ny, 3.4);
      g.fillStyle(0x8a847a, 1).fillCircle(nx - 0.6, ny - 0.6, 2);
    }
    // Разводы от стёртого мела.
    const rnd = (i) => {
      const v = Math.sin(i * 12.9898) * 43758.5453;
      return v - Math.floor(v);
    };
    // Мазки тряпкой: вытянутые полосы, внутри — несколько слоёв для мягкого края.
    for (let i = 0; i < 9; i++) {
      const w = 90 + rnd(i) * 150;
      const h = 8 + rnd(i + 30) * 14;
      const cx = sx + 40 + rnd(i + 10) * (sw - 80);
      const cy = sy + 30 + rnd(i + 20) * (sh - 60);
      for (let k = 0; k < 4; k++) {
        g.fillStyle(CHALK, 0.012 + rnd(i + 50) * 0.012).fillEllipse(cx + k * 3, cy + k * 0.6, w * (1 - k * 0.18), h * (1 - k * 0.2));
      }
    }

    const chalk = (x, y, value, size, alpha = 0.9) => text(this, x, y, value, {
      fontFamily: CHALK_FONT, fontSize: `${size}px`, fontStyle: '600', color: '#ecebe4',
    }).setAlpha(alpha).setShadow(0, 0, 'rgba(236,235,228,0.35)', 3, false, true);

    // Стёртые имена прошлых лет — едва видно.
    BOARD_ERASED.forEach((n, i) => chalk(sx + sw - 14, sy + 118 + i * 96, n, 24, 0.06).setOrigin(1, 0).setAngle(-3 + i * 4));

    chalk(B.x + B.w / 2, sy + 8, 'Доска возвращений', 26, 0.85).setOrigin(0.5, 0);
    this.chalkLine(g, sx + 60, sy + 46, sx + sw - 60, sy + 44, 1.6, 0.55);

    const list = this.boardList();
    const about = text(this, B.x, B.y + B.h + 12, '', { fontSize: '15px', color: COLORS.ink, fontStyle: 'italic', wordWrap: { width: B.w } });
    const hint = 'Имя мелом — ушёл в море. Крест — не вернулся.';
    const hintText = text(this, B.x, B.y + B.h + 12, hint, { fontSize: '14px', color: COLORS.dim, wordWrap: { width: B.w } });
    list.forEach((b, i) => {
      const y = sy + 60 + i * 46;
      const t = chalk(sx + 34, y, b.name, 32).setAngle(i % 2 ? 0.8 : -0.6).setInteractive({ useHandCursor: true });
      if (b.cross) this.chalkCross(g, sx + 236 + (i % 2) * 6, y + 21);
      if (b.dot) g.fillStyle(CHALK, 0.85).fillCircle(sx + 230, y + 26, 3.2);
      t.on('pointerover', () => { about.setText(b.about); hintText.setVisible(false); t.setAlpha(1); });
      t.on('pointerout', () => { about.setText(''); hintText.setVisible(true); t.setAlpha(0.9); });
    });

    // Зерно мела: мелкие крапины цвета грифеля поверх надписей.
    const grain = this.add.graphics();
    for (let i = 0; i < 420; i++) {
      grain.fillStyle(0x1e2523, 0.55).fillRect(sx + rnd(i + 100) * sw, sy + rnd(i + 900) * sh, 1.2, 1.2);
    }
  }

  /** Меловая черта: основной штрих с «зерном» и тонкий след рядом. */
  chalkLine(g, x1, y1, x2, y2, lw = 3, alpha = 0.85) {
    const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 4));
    for (let i = 0; i < n; i++) {
      const a = i / n;
      const b = (i + 1) / n;
      const k = 0.6 + 0.4 * Math.abs(Math.sin(i * 2.7 + x1));
      g.lineStyle(lw, CHALK, alpha * k).lineBetween(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b);
    }
    g.lineStyle(lw * 0.45, CHALK, alpha * 0.35).lineBetween(x1 + 1, y1 - 1, x2 + 0.5, y2 - 1.2);
  }

  /** Крест мелом, чуть кривой — рука торопилась. */
  chalkCross(g, x, y) {
    this.chalkLine(g, x + 1, y - 17, x - 1, y + 17, 3.2);
    this.chalkLine(g, x - 11, y - 6, x + 11, y - 7.5, 3.2);
  }

  buildSide() {
    const s = G.s;
    for (const o of this.chestObjs) o.destroy();
    this.chestObjs = [];
    const g = this.chestG;
    g.clear();
    drawPanel(g, CHEST.x, CHEST.y, CHEST.w, CHEST.h, 0.9);
    const add = (o) => { this.chestObjs.push(o); return o; };
    add(text(this, CHEST.x + 24, CHEST.y + 16, 'Сундук на пристани', { fontSize: '22px', color: COLORS.warm }));
    add(text(this, CHEST.x + 24, CHEST.y + 48, 'Брось сюда вещь из трюма. Щелчок по строке — обратно в трюм.', {
      fontSize: '14px', color: COLORS.dim, wordWrap: { width: CHEST.w - 48 },
    }));
    if (!s.chest.length) {
      add(text(this, CHEST.x + 24, CHEST.y + 110, 'Пусто.', { fontSize: '17px', color: COLORS.dim, fontStyle: 'italic' }));
    }
    s.chest.forEach((t, i) => {
      const y = CHEST.y + 100 + i * 44;
      add(this.add.image(CHEST.x + 56, y + 16, defOf(t).icon).setScale(0.6 / RS));
      const label = add(text(this, CHEST.x + 100, y + 4, defOf(t).name, { fontSize: '18px' }).setInteractive({ useHandCursor: true }));
      label.on('pointerover', () => label.setColor('#ffe2b0'));
      label.on('pointerout', () => label.setColor(COLORS.ink));
      label.on('pointerup', () => this.takeFromChest(t));
    });

    const { ok, why } = this.canGo();
    this.goBtn.setEnabled(ok);
    this.goWhy.setText(why);
  }

  dropToChest(t, x, y) {
    const inChest = x >= CHEST.x && x <= CHEST.x + CHEST.w && y >= CHEST.y && y <= CHEST.y + CHEST.h;
    if (!inChest) return false;
    if (t.kind === 'fish') {
      toast(this, 'Рыбу — к Агате, а не в сундук.');
      return false;
    }
    G.s.chest.push({ uid: t.uid || newUid(), kind: t.kind, id: t.id });
    this.time.delayedCall(0, () => this.buildSide());
    return true;
  }

  takeFromChest(t) {
    if (this.talking) return;
    const s = G.s;
    if (!autoPlace({ kind: t.kind, id: t.id, uid: t.uid })) {
      toast(this, 'В трюме нет места.');
      return;
    }
    s.chest = s.chest.filter((x) => x !== t);
    this.grid.refresh();
    this.buildSide();
  }

  canGo() {
    const s = G.s;
    if (s.night === 0 && s.flags.prologueSea) return { ok: false, why: 'Брюн ушёл. Иди домой.' };
    if (s.outingDone) return { ok: false, why: 'Этой ночью ты уже выходил. Масла больше нет — до завтра.' };
    if (!s.hold.some((t) => t.id === 'rod_1' || t.id === 'rod_2')) return { ok: false, why: 'Без удочки в трюме ловить нечем.' };
    return { ok: true, why: '' };
  }

  goSea() {
    if (this.talking || !this.canGo().ok) return;
    goTo(this, 'Sea', { prologue: G.s.night === 0 });
  }

  leave() {
    if (this.talking || this._leaving) return;
    saveGame();
    goTo(this, 'Hub');
  }
}
