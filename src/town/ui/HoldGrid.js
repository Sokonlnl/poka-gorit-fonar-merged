import { G, HOLD_ROWS, HOLD_COLS, cellExists, itemCells, canPlace, defOf, thingSize, findPlace, newUid } from '../game/state.js';
import { RENDER_SCALE as RS } from '../config.js';
import { CELL, fishHoldTexture } from './icons.js';
import { text, lx, ly } from './common.js';
import { drawSlot } from './InventoryPanel.js';

const DRAG_START = 6;

/**
 * Трюм лодки: сетка по форме корпуса, вещи перетаскиваются мышью.
 * Правая кнопка, колесо или R — повернуть (и при перетаскивании, и на месте).
 *
 * opts:
 *   depth
 *   onClick(thing)                       — щелчок без перетаскивания
 *   onDropOutside(thing, x, y, pending)  — бросили мимо сетки; true — вещь забрали
 *   onChange()                           — что-то переложили
 *   pendingPos {x, y}                    — где лежит новая находка, пока её не уложили
 *   tooltip(thing) → строка              — подсказка при наведении
 */
export class HoldGrid {
  constructor(scene, x, y, opts = {}) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.opts = opts;
    this.depth = opts.depth ?? 50;
    this.enabled = true;
    this.visible = true;
    this.sprites = new Map();
    this.pending = null;
    this.drag = null;

    this.bg = scene.add.graphics().setDepth(this.depth);
    this.hl = scene.add.graphics().setDepth(this.depth + 1);
    this.pendingBg = scene.add.graphics().setDepth(this.depth);
    this.tip = text(scene, 0, 0, '', {
      fontSize: '16px', backgroundColor: '#0d0907', padding: { x: 8, y: 5 }, wordWrap: { width: 260 },
    }).setDepth(this.depth + 20).setVisible(false);

    this.onDown = this.onDown.bind(this);
    this.onMove = this.onMove.bind(this);
    this.onUp = this.onUp.bind(this);
    this.onWheel = this.onWheel.bind(this);
    this.onKey = this.onKey.bind(this);
    scene.input.on('pointerdown', this.onDown);
    scene.input.on('pointermove', this.onMove);
    scene.input.on('pointerup', this.onUp);
    scene.input.on('wheel', this.onWheel);
    scene.input.keyboard.on('keydown-R', this.onKey);
    scene.events.once('shutdown', () => this.destroy());

    this.drawGrid();
    this.refresh();
  }

  get width() { return HOLD_COLS * CELL; }
  get height() { return HOLD_ROWS.length * CELL; }

  drawGrid() {
    const g = this.bg;
    g.clear();
    for (let y = 0; y < HOLD_ROWS.length; y++) {
      for (let x = 0; x < HOLD_COLS; x++) {
        if (!cellExists(x, y)) continue;
        drawSlot(g, this.x + x * CELL, this.y + y * CELL);
      }
    }
    if (this.opts.pendingPos) {
      const { x, y } = this.opts.pendingPos;
      this.pendingBg.clear();
      this.pendingBg.lineStyle(1.5, 0xf2b766, 0.5).strokeRoundedRect(x - CELL * 1.6, y - CELL * 1.1, CELL * 3.2, CELL * 2.2, 6);
    }
  }

  /** Перерисовать вещи из G.s.hold. */
  refresh() {
    for (const s of this.sprites.values()) s.destroy();
    this.sprites.clear();
    for (const t of G.s.hold) this.sprites.set(t.uid, this.makeSprite(t));
    if (this.pending) this.sprites.set(this.pending.uid, this.makeSprite(this.pending));
    this.layoutAll();
    this.setVisible(this.visible);
  }

  makeSprite(thing) {
    const scene = this.scene;
    const def = defOf(thing);
    const c = scene.add.container(0, 0).setDepth(this.depth + 2);
    const back = scene.add.graphics();
    let img;
    if (thing.kind === 'fish') img = scene.add.image(0, 0, fishHoldTexture(scene, thing.id)).setScale(1 / RS);
    else img = scene.add.image(0, 0, def.icon);
    if (thing.kind !== 'fish') img.setScale(1 / RS);
    c.add([back, img]);
    c.back = back;
    c.img = img;
    c.thing = thing;
    return c;
  }

  /** Перерисовать подложку вещи под её поворот и состояние. */
  styleSprite(c, rot, state = 'idle') {
    const def = defOf(c.thing);
    const w = (rot ? def.h : def.w) * CELL;
    const h = (rot ? def.w : def.h) * CELL;
    c.img.rotation = rot ? Math.PI / 2 : 0;
    c.back.clear();
    const color = def.story ? 0x6a5530 : c.thing.kind === 'fish' ? 0x1f3a3a : 0x3a2a1c;
    c.cells = itemCells(c.thing, rot);
    for (const cell of c.cells) {
      const x = cell.x * CELL - w / 2 + 1;
      const y = cell.y * CELL - h / 2 + 1;
      c.back.fillStyle(color, state === 'drag' ? 0.5 : 0.7).fillRoundedRect(x, y, CELL - 2, CELL - 2, 3);
      c.back.lineStyle(1, state === 'drag' ? 0xf2b766 : 0x8a7050, 0.7).strokeRoundedRect(x, y, CELL - 2, CELL - 2, 3);
    }
    c.size = { w, h };
  }

  layoutAll() {
    for (const [uid, c] of this.sprites) {
      if (this.pending && uid === this.pending.uid) {
        this.styleSprite(c, this.pending.rot);
        c.setPosition(this.opts.pendingPos.x, this.opts.pendingPos.y);
        continue;
      }
      const t = c.thing;
      const s = thingSize(t);
      this.styleSprite(c, t.rot);
      c.setPosition(this.x + (t.x + s.w / 2) * CELL, this.y + (t.y + s.h / 2) * CELL);
    }
  }

  setVisible(v) {
    this.visible = v;
    this.bg.setVisible(v);
    this.pendingBg.setVisible(v && !!this.pending);
    for (const s of this.sprites.values()) s.setVisible(v);
    if (!v) {
      this.tip.setVisible(false);
      this.hl.clear();
    }
    return this;
  }

  setEnabled(v) {
    this.enabled = v;
    if (!v) this.tip.setVisible(false);
    return this;
  }

  // ---------- Новая находка ----------

  setPending(kind, id) {
    this.pending = { uid: newUid(), kind, id, rot: 0 };
    this.refresh();
    return this.pending;
  }

  /** Уложить находку на первое свободное место. */
  placePending() {
    if (!this.pending) return true;
    const spot = findPlace(G.s.hold, this.pending);
    if (!spot) return false;
    G.s.hold.push({ ...this.pending, ...spot });
    this.pending = null;
    this.refresh();
    this.opts.onChange?.();
    return true;
  }

  dropPending() {
    this.pending = null;
    this.refresh();
  }

  // ---------- Мышь ----------

  hit(x, y) {
    // Сверху — то, что нарисовано позже; находку проверяем первой.
    const list = [...this.sprites.values()].reverse();
    if (this.pending) list.unshift(this.sprites.get(this.pending.uid));
    return list.find((c) => c && c.cells.some((cell) => cell.x === Math.floor((x - c.x + c.size.w / 2) / CELL) && cell.y === Math.floor((y - c.y + c.size.h / 2) / CELL)));
  }

  inGridBounds(x, y) {
    return x >= this.x && x <= this.x + this.width && y >= this.y && y <= this.y + this.height;
  }

  onDown(p) {
    if (!this.enabled || !this.visible) return;
    const x = lx(p);
    const y = ly(p);
    if (this.drag) {
      if (p.rightButtonDown()) this.rotateDrag();
      return;
    }
    const c = this.hit(x, y);
    if (!c) return;
    this.claimed = true;
    if (p.rightButtonDown()) {
      this.rotateInPlace(c);
      return;
    }
    const isPending = this.pending && c.thing.uid === this.pending.uid;
    this.drag = {
      c, sx: x, sy: y, ox: c.x - x, oy: c.y - y, moved: false,
      rot: isPending ? this.pending.rot : c.thing.rot, pending: isPending,
    };
  }

  onMove(p) {
    if (!this.visible) return;
    const x = lx(p);
    const y = ly(p);
    const d = this.drag;
    if (!d) {
      this.updateTip(x, y);
      return;
    }
    if (!d.moved && Math.hypot(x - d.sx, y - d.sy) > DRAG_START) {
      d.moved = true;
      d.c.setDepth(this.depth + 10);
      this.styleSprite(d.c, d.rot, 'drag');
      this.tip.setVisible(false);
    }
    if (!d.moved) return;
    d.c.setPosition(x + d.ox, y + d.oy);
    this.drawTarget();
  }

  targetCell(d = this.drag) {
    const left = d.c.x - d.c.size.w / 2;
    const top = d.c.y - d.c.size.h / 2;
    return { cx: Math.round((left - this.x) / CELL), cy: Math.round((top - this.y) / CELL) };
  }

  drawTarget() {
    const d = this.drag;
    this.hl.clear();
    const { cx, cy } = this.targetCell();
    const def = defOf(d.c.thing);
    const w = d.rot ? def.h : def.w;
    const h = d.rot ? def.w : def.h;
    if (!this.inGridBounds(d.c.x, d.c.y)) return;
    const ok = canPlace(G.s.hold, d.c.thing, cx, cy, d.rot, d.c.thing.uid);
    const color = ok ? 0x6fcf7a : 0xd9694a;
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        if (!cellExists(cx + xx, cy + yy) || !d.c.cells.some((cell) => cell.x === xx && cell.y === yy)) continue;
        this.hl.fillStyle(color, 0.35).fillRect(this.x + (cx + xx) * CELL + 2, this.y + (cy + yy) * CELL + 2, CELL - 4, CELL - 4);
      }
    }
  }

  onUp(p) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.hl.clear();
    d.c.setDepth(this.depth + 2);
    const thing = d.c.thing;
    if (!d.moved) {
      if (p.button === 0) this.opts.onClick?.(d.pending ? this.pending : thing);
      this.layoutAll();
      return;
    }
    const { cx, cy } = this.targetCell(d);
    if (canPlace(G.s.hold, thing, cx, cy, d.rot, thing.uid)) {
      if (d.pending) {
        G.s.hold.push({ uid: thing.uid, kind: thing.kind, id: thing.id, x: cx, y: cy, rot: d.rot });
        this.pending = null;
      } else {
        Object.assign(thing, { x: cx, y: cy, rot: d.rot });
      }
      this.refresh();
      this.opts.onChange?.();
      return;
    }
    if (!this.inGridBounds(lx(p), ly(p)) && this.opts.onDropOutside?.(d.pending ? this.pending : thing, lx(p), ly(p), d.pending)) {
      if (d.pending) this.pending = null;
      else G.s.hold = G.s.hold.filter((t) => t.uid !== thing.uid);
      this.refresh();
      this.opts.onChange?.();
      return;
    }
    if (d.pending) this.pending.rot = d.rot;
    this.layoutAll();
  }

  rotateDrag() {
    const d = this.drag;
    if (!d) return;
    d.rot = d.rot ? 0 : 1;
    d.ox = 0;
    d.oy = 0;
    this.styleSprite(d.c, d.rot, d.moved ? 'drag' : 'idle');
    if (d.moved) {
      const p = this.scene.input.activePointer;
      d.c.setPosition(lx(p), ly(p));
      this.drawTarget();
    }
  }

  rotateInPlace(c) {
    const t = c.thing;
    if (this.pending && t.uid === this.pending.uid) {
      this.pending.rot = this.pending.rot ? 0 : 1;
      this.layoutAll();
      return;
    }
    const rot = t.rot ? 0 : 1;
    if (canPlace(G.s.hold, t, t.x, t.y, rot, t.uid)) {
      t.rot = rot;
      this.layoutAll();
      this.opts.onChange?.();
    } else {
      this.flash(c);
    }
  }

  flash(c) {
    this.scene.tweens.add({ targets: c, x: c.x + 4, yoyo: true, repeat: 2, duration: 40 });
  }

  onWheel(p) {
    if (this.drag?.moved) this.rotateDrag();
  }

  onKey() {
    if (!this.enabled || !this.visible) return;
    if (this.drag) return this.rotateDrag();
    const p = this.scene.input.activePointer;
    const c = this.hit(lx(p), ly(p));
    if (c) this.rotateInPlace(c);
  }

  updateTip(x, y) {
    const c = this.enabled ? this.hit(x, y) : null;
    if (!c) {
      this.tip.setVisible(false);
      return;
    }
    const value = this.opts.tooltip ? this.opts.tooltip(c.thing) : defOf(c.thing).name;
    this.tip.setText(value).setVisible(true);
    // Подсказка не должна уходить за край экрана.
    const tx = Math.min(x + 16, 1280 - this.tip.width - 8);
    const ty = Math.min(y + 18, 720 - this.tip.height - 8);
    this.tip.setPosition(tx, ty);
  }

  /** Указатель над сеткой или над находкой — чтобы сцена не реагировала на этот щелчок. */
  contains(x, y) {
    if (!this.visible) return false;
    if (this.inGridBounds(x, y)) return true;
    const pp = this.opts.pendingPos;
    return !!(this.pending && pp && Math.abs(x - pp.x) < CELL * 1.6 && Math.abs(y - pp.y) < CELL * 1.1);
  }

  get dragging() {
    return !!this.drag;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    const i = this.scene.input;
    i.off('pointerdown', this.onDown);
    i.off('pointermove', this.onMove);
    i.off('pointerup', this.onUp);
    i.off('wheel', this.onWheel);
    i.keyboard?.off('keydown-R', this.onKey);
    for (const s of this.sprites.values()) s.destroy();
    this.bg.destroy();
    this.hl.destroy();
    this.pendingBg.destroy();
    this.tip.destroy();
  }
}
