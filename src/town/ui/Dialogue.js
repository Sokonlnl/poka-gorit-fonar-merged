import { VIEW, RENDER_SCALE as RS } from '../config.js';
import { SPEAKERS } from '../data/story.js';
import { G, addTrust } from '../game/state.js';
import { text, DIALOG_FONT, raggedRect } from './common.js';
import { portraitTexture } from './icons.js';

// Нижняя панель разговора по макету Figma «Диалог — нижняя панель»
// (кадр 1920×900). Все размеры макета умножены на K, чтобы текст на экране
// 1280×720 оставался крупным.
const K = 0.75;
const PLATE_W = Math.round(1337 * K);
const PLATE_MIN_H = Math.round(220 * K);
const BOTTOM = Math.round(35 * K);
const INSET = 6 * K; // тёмная плашка внутри полупрозрачной
const PAD_L = 32 * K;
const PAD_R = 24 * K;
const PAD_Y = 24 * K;
const GAP = 32 * K; // между репликой и ответами
const NAME_H = 32 * K;
const SPEECH_GAP = 12 * K;
const ANSWERS_W = Math.round(446 * K);
const ANSWER_PAD = 24 * K;
const LINE_GAP = 8 * K;
const LINE_PAD_X = 12 * K;
const LINE_PAD_Y = 2 * K;

const C = {
  name: '#ffc400',
  role: 'rgba(255,255,255,0.5)',
  text: '#ffffff',
  number: '#64583d',
  hover: '#ffc400',
};
const SIZE = { name: `${Math.round(32 * K)}px`, text: `${Math.round(24 * K)}px` };
const LINE_SPACING = 4;
// Значок «дальше» — оранжевый треугольник 14×7 в правом нижнем углу.
const MORE_W = 14 * K;
const MORE_H = 7 * K;
const MORE_COLOR = 0xd36d0e;

const PORTRAIT_H = 660;
const CHARS_PER_SEC = 70;

/**
 * Разговор по сценарию из src/data/story.js.
 * Щелчок или пробел — дальше; выбор — щелчком, цифрой или стрелками и Enter.
 * opts: { onAct(name), onEnd(), vars, portraits = true, depth = 900 }
 */
export class Dialogue {
  constructor(scene, steps, opts = {}) {
    this.scene = scene;
    this.opts = opts;
    this.queue = [...steps];
    this.depth = opts.depth ?? 900;
    this.portraits = opts.portraits !== false;
    this.objects = [];
    this.answers = [];
    this.active = true;
    this.hover = -1;

    const add = (o) => { this.objects.push(o); return o.setDepth(this.depth); };

    // Перехватывает щелчки, чтобы под разговором ничего не нажималось.
    this.blocker = add(scene.add.zone(0, 0, VIEW.width, VIEW.height).setOrigin(0).setInteractive());
    this.blocker.on('pointerup', () => this.advance());

    this.shade = add(scene.add.graphics());
    this.shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.55, 0.55);
    this.shade.fillRect(0, VIEW.height - 300, VIEW.width, 300);

    // Персонаж стоит по центру, панель закрывает его снизу.
    this.portrait = add(scene.add.image(VIEW.width / 2, VIEW.height, '__WHITE').setOrigin(0.5, 1).setVisible(false));
    this.portraitKey = null;
    this.plate = add(scene.add.graphics());
    this.answersLine = add(scene.add.graphics());
    this.hoverBox = add(scene.add.graphics());

    const base = { fontFamily: DIALOG_FONT, fontStyle: '600' };
    this.name = add(text(scene, 0, 0, '', { ...base, fontSize: SIZE.name, color: C.name }));
    this.role = add(text(scene, 0, 0, '', { ...base, fontSize: SIZE.text, color: C.role }));
    this.body = add(text(scene, 0, 0, '', { ...base, fontSize: SIZE.text, color: C.text, lineSpacing: LINE_SPACING }));
    this.more = add(scene.add.graphics());
    this.more.fillStyle(MORE_COLOR, 1).fillTriangle(0, 0, MORE_W, 0, MORE_W / 2, MORE_H);
    scene.tweens.add({ targets: this.more, alpha: 0.2, yoyo: true, repeat: -1, duration: 500 });

    this.onKey = (e) => {
      if (!this.active) return;
      if (this.choosing) {
        const n = Number(e.key);
        if (n >= 1 && n <= this.choosing.length) return this.choose(n - 1);
        if (e.code === 'ArrowDown' || e.code === 'KeyS') return this.setHover((this.hover + 1) % this.choosing.length);
        if (e.code === 'ArrowUp' || e.code === 'KeyW') return this.setHover((this.hover - 1 + this.choosing.length) % this.choosing.length);
        if ((e.code === 'Enter' || e.code === 'Space') && this.hover >= 0) this.choose(this.hover);
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter') this.advance();
    };
    scene.input.keyboard.on('keydown', this.onKey);
    scene.events.once('shutdown', () => this.destroy());

    this.next();
  }

  /** Раскладка панели. withAnswers — справа колонка ответов. Высота подстраивается под текст. */
  layout(withAnswers, answersH = 0) {
    const x = Math.round((VIEW.width - PLATE_W) / 2);
    const innerW = PLATE_W - PAD_L - PAD_R;
    const speechW = withAnswers ? innerW - GAP - ANSWERS_W : innerW;
    const hasName = !!this.name.text;

    this.body.setWordWrapWidth(speechW, true);
    // Высоту считаем по полному тексту, чтобы панель не прыгала, пока текст печатается.
    const shown = this.body.text;
    this.body.setText(this.full || '');
    const bodyH = this.full ? this.body.height : 0;
    this.body.setText(shown);
    const speechH = (hasName ? NAME_H + SPEECH_GAP : 0) + bodyH;
    const h = Math.round(Math.max(PLATE_MIN_H, Math.max(speechH, answersH) + PAD_Y * 2));
    const y = VIEW.height - BOTTOM - h;
    this.box = { x, y, w: PLATE_W, h, speechW };

    this.plate.clear();
    // Край рваный, как в макете: частые зубцы до ~5 px.
    raggedRect(this.plate, x, y, PLATE_W, h, 0x000000, 0.3, 6, 1, 4);
    raggedRect(this.plate, x + INSET, y + INSET, PLATE_W - INSET * 2, h - INSET * 2, 0x000000, 0.9, 4.5, 2, 4);

    const left = x + PAD_L;
    const top = y + PAD_Y;
    this.name.setPosition(left, top);
    // Роль стоит на одной базовой линии с именем.
    this.role.setPosition(left + this.name.width + 12 * K, top + (this.name.height - this.role.height) * 0.78);
    this.body.setPosition(left, hasName ? top + NAME_H + SPEECH_GAP : top);
    this.more.setPosition(x + PLATE_W - PAD_R - MORE_W, y + h - PAD_Y - MORE_H);

    this.answersLine.clear();
    if (withAnswers) {
      const ax = x + PLATE_W - PAD_R - ANSWERS_W;
      this.answersLine.fillStyle(0x64583d, 1).fillRect(ax, y + PAD_Y, 2, h - PAD_Y * 2);
      this.answersBox = { x: ax + 2 + ANSWER_PAD, y: y + h / 2 - answersH / 2, w: ANSWERS_W - 2 - ANSWER_PAD };
    }
  }

  next() {
    if (!this.active) return;
    const step = this.queue.shift();
    if (!step) return this.end();
    if (step.act) {
      this.opts.onAct?.(step.act);
      return this.next();
    }
    if (step.choice) return this.showChoice(step.choice);
    this.showLine(step);
  }

  /** Показать персонажа по центру; при смене — короткое появление. */
  setPortrait(key) {
    const show = this.portraits && key && this.scene.textures.exists(key) ? key : null;
    if (show === this.portraitKey) return;
    this.portraitKey = show;
    if (!show) {
      this.portrait.setVisible(false);
      return;
    }
    this.portrait.setTexture(portraitTexture(this.scene, show, PORTRAIT_H)).setScale(1 / RS).setVisible(true).setAlpha(0);
    this.scene.tweens.add({ targets: this.portrait, alpha: 1, duration: 180 });
  }

  showLine(step) {
    const sp = SPEAKERS[step.who] || SPEAKERS.text;
    this.setPortrait(sp.portrait);

    let value = step.text;
    for (const [k, v] of Object.entries(this.opts.vars || {})) value = value.replaceAll(`{${k}}`, v);
    this.name.setText(sp.name);
    this.role.setText(sp.role || '');
    this.full = value;
    this.shown = 0;
    this.body.setText('');
    this.layout(false);
    this.more.setVisible(false);
    this.typing = true;
  }

  update(dt) {
    if (!this.typing) return;
    this.shown = Math.min(this.full.length, this.shown + dt * CHARS_PER_SEC);
    this.body.setText(this.full.slice(0, Math.floor(this.shown)));
    if (this.shown >= this.full.length) this.finishTyping();
  }

  finishTyping() {
    this.typing = false;
    this.body.setText(this.full);
    this.more.setVisible(true);
  }

  advance() {
    if (!this.active || this.choosing) return;
    if (this.typing) return this.finishTyping();
    this.next();
  }

  /** Выбор ответа: последняя реплика остаётся слева, варианты — справа. */
  showChoice(options) {
    this.choosing = options;
    this.typing = false;
    this.more.setVisible(false);
    if (!this.full) {
      // Выбор без реплики перед ним — говорит Нильс.
      this.name.setText(SPEAKERS.nils.name);
      this.role.setText('');
      this.setPortrait(SPEAKERS.nils.portrait);
    }
    this.body.setText(this.full || '');

    const base = { fontFamily: DIALOG_FONT, fontStyle: '600', fontSize: SIZE.text };
    const rowW = ANSWERS_W - 2 - ANSWER_PAD;
    // Сначала тексты — по ним считается высота колонки.
    const rows = options.map((o, i) => {
      const num = text(this.scene, 0, 0, `${i + 1}.`, { ...base, color: C.number }).setDepth(this.depth + 1);
      const label = text(this.scene, 0, 0, o.text, { ...base, color: C.text, lineSpacing: 2 })
        .setDepth(this.depth + 1)
        .setWordWrapWidth(rowW - LINE_PAD_X * 2 - num.width - 12 * K, true);
      const h = Math.max(num.height, label.height) + LINE_PAD_Y * 2;
      return { num, label, h };
    });
    const answersH = rows.reduce((s, r) => s + r.h, 0) + LINE_GAP * (rows.length - 1);
    this.layout(true, answersH);

    let y = this.answersBox.y;
    rows.forEach((r, i) => {
      const x = this.answersBox.x;
      r.num.setPosition(x + LINE_PAD_X, y + LINE_PAD_Y);
      r.label.setPosition(x + LINE_PAD_X + r.num.width + 12 * K, y + LINE_PAD_Y);
      const zone = this.scene.add.zone(x, y, rowW, r.h).setOrigin(0).setDepth(this.depth + 2).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => this.setHover(i));
      zone.on('pointerup', (p, lx, ly, ev) => { ev?.stopPropagation?.(); this.choose(i); });
      this.answers.push({ ...r, zone, x, y, w: rowW });
      y += r.h + LINE_GAP;
    });
    this.setHover(-1);
  }

  /** Подсветка варианта: жёлтый текст, полоса слева и тёплый фон. */
  setHover(i) {
    this.hover = i;
    const g = this.hoverBox.clear();
    this.answers.forEach((a, j) => {
      const on = j === i;
      a.num.setColor(on ? C.hover : C.number);
      a.label.setColor(on ? C.hover : C.text);
      if (on) {
        g.fillStyle(0xffc400, 0.12).fillRoundedRect(a.x, a.y, a.w, a.h, 3);
        g.fillStyle(0xffc400, 1).fillRect(a.x, a.y, 2, a.h);
      }
    });
  }

  clearAnswers() {
    for (const a of this.answers) {
      a.num.destroy();
      a.label.destroy();
      a.zone.destroy();
    }
    this.answers = [];
    this.hoverBox?.clear();
    this.answersLine?.clear();
  }

  choose(i) {
    const o = this.choosing[i];
    this.choosing = null;
    this.clearAnswers();
    for (const [who, n] of Object.entries(o.trust || {})) addTrust(who, n);
    if (o.set && G.s) G.s.flags[o.set] = true;
    this.queue.unshift(...(o.reply || []));
    // Щелчок по варианту не должен сразу пролистать ответ.
    this.scene.time.delayedCall(50, () => this.next());
  }

  end() {
    if (!this.active) return;
    this.destroy();
    this.opts.onEnd?.();
  }

  destroy() {
    if (!this.active) return;
    this.active = false;
    this.scene.input.keyboard.off('keydown', this.onKey);
    this.clearAnswers();
    for (const o of this.objects) o.destroy();
    this.objects = [];
  }
}

/** Запускает разговор и вызывает его update каждый кадр. Возвращает Dialogue. */
export function talk(scene, steps, opts = {}) {
  const d = new Dialogue(scene, steps, opts);
  const tick = (_t, delta) => {
    if (!d.active) return scene.events.off('update', tick);
    d.update(delta / 1000);
  };
  scene.events.on('update', tick);
  return d;
}
