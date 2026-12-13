import { VIEW, RENDER_SCALE as RS } from '../config.js';

export const FONT = 'Georgia, "Times New Roman", serif';
// Шрифты диалогов (макет в Figma): узкий Yanone Kaffeesatz для текста, Greengoth для заголовков.
// Файлы — assets/fonts, загружаются в BootScene (loadFonts).
export const DIALOG_FONT = '"Yanone Kaffeesatz", "Arial Narrow", sans-serif';
export const TITLE_FONT = 'Greengoth, Georgia, serif';
// Надписи мелом (доска возвращений) — рукописный Caveat, лицензия OFL.
export const CHALK_FONT = 'Caveat, "Comic Sans MS", cursive';

/** Загружает шрифты из assets/fonts. Возвращает Promise; ошибки не мешают запуску. */
export function loadFonts() {
  const fonts = [
    new FontFace('Yanone Kaffeesatz', `url(${'town/assets/fonts/yanone_kaffeesatz.ttf'})`, { weight: '200 700' }),
    new FontFace('Greengoth', `url(${'town/assets/fonts/greengoth.ttf'})`),
    new FontFace('Caveat', `url(${'town/assets/fonts/caveat.ttf'})`, { weight: '400 700' }),
  ];
  return Promise.all(fonts.map((f) => f.load().then((ok) => document.fonts.add(ok)).catch(() => null)));
}
export const COLORS = {
  ink: '#e9dcc0',
  dim: '#a89c84',
  warm: '#f2b766',
  red: '#d9694a',
  teal: '#7fd6c8',
  wood: 0x2a1d16,
  woodLight: 0x4a3426,
  woodEdge: 0x120c09,
  iron: 0x55504a,
  cell: 0x0d0a08,
};

/** Камера сцены: логические координаты 1280×720, отрисовка с плотностью экрана. */
export function setupCamera(scene, withGrade = false) {
  const cam = scene.cameras.main;
  cam.setOrigin(0, 0).setZoom(RS);
  if (withGrade && scene.renderer.pipelines?.getPostPipeline('GradePipeline')) cam.setPostPipeline('GradePipeline');
  return cam;
}

/** Текст, растеризованный в плотности экрана (иначе мылится). */
export function text(scene, x, y, value, style = {}) {
  return scene.add.text(x, y, value, {
    fontFamily: FONT,
    color: COLORS.ink,
    fontSize: '18px',
    resolution: RS,
    ...style,
  });
}

/** Повторяемый «шум» для рваного края: одинаковый при каждой перерисовке. */
function jitter(i, seed) {
  const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return v - Math.floor(v) - 0.5;
}

/** Прямоугольник с рваными краями, как оторванная полоса бумаги. */
export function raggedRect(g, x, y, w, h, color, alpha, amp, seed, step = 7) {
  const pts = [];
  let i = 0;
  const push = (px, py, nx, ny) => {
    const d = jitter(i++, seed) * amp + jitter(i * 0.37, seed + 3) * amp * 0.6;
    pts.push({ x: px + nx * d, y: py + ny * d });
  };
  for (let t = 0; t < w; t += step) push(x + t, y, 0, -1);
  for (let t = 0; t < h; t += step) push(x + w, y + t, 1, 0);
  for (let t = 0; t < w; t += step) push(x + w - t, y + h, 0, 1);
  for (let t = 0; t < h; t += step) push(x, y + h - t, -1, 0);
  g.fillStyle(color, alpha).fillPoints(pts, true);
}

/** Логические координаты указателя (для сцен без прокрутки камеры). */
export const lx = (p) => p.x / RS;
export const ly = (p) => p.y / RS;

/** Деревянная панель с железными уголками. */
export function drawPanel(g, x, y, w, h, alpha = 0.94) {
  g.fillStyle(COLORS.woodEdge, alpha).fillRoundedRect(x - 4, y - 4, w + 8, h + 8, 8);
  g.fillStyle(COLORS.wood, alpha).fillRoundedRect(x, y, w, h, 6);
  // Доски
  g.lineStyle(1, COLORS.woodEdge, 0.5);
  for (let yy = y + 34; yy < y + h - 8; yy += 34) g.lineBetween(x + 6, yy, x + w - 6, yy);
  // Уголки
  g.fillStyle(COLORS.iron, 1);
  for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
    g.fillTriangle(cx, cy, cx + (cx === x ? 18 : -18), cy, cx, cy + (cy === y ? 18 : -18));
    g.fillStyle(0x8a8378, 1).fillCircle(cx + (cx === x ? 6 : -6), cy + (cy === y ? 6 : -6), 2.5);
    g.fillStyle(COLORS.iron, 1);
  }
}

/**
 * Кнопка. Возвращает объект с setEnabled/setLabel/destroy.
 * opts: { fontSize, enabled, small }
 */
export function button(scene, x, y, w, h, label, onClick, opts = {}) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const t = text(scene, w / 2, h / 2, label, { fontSize: opts.fontSize || '18px', align: 'center' }).setOrigin(0.5);
  const zone = scene.add.zone(0, 0, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
  c.add([g, t, zone]);
  let enabled = opts.enabled !== false;
  let hover = false;
  const draw = () => {
    g.clear();
    g.fillStyle(COLORS.woodEdge, 1).fillRoundedRect(-2, -2, w + 4, h + 4, 6);
    g.fillStyle(hover && enabled ? COLORS.woodLight : COLORS.wood, 1).fillRoundedRect(0, 0, w, h, 5);
    g.lineStyle(1, hover && enabled ? 0xf2b766 : 0x6a5038, hover && enabled ? 0.9 : 0.6).strokeRoundedRect(0, 0, w, h, 5);
    t.setColor(enabled ? (hover ? '#ffe2b0' : COLORS.ink) : '#6f6556');
  };
  zone.on('pointerover', () => { hover = true; draw(); });
  zone.on('pointerout', () => { hover = false; draw(); });
  zone.on('pointerup', () => { if (enabled) onClick(); });
  draw();
  return {
    container: c,
    setEnabled(v) { enabled = v; zone.input.cursor = v ? 'pointer' : 'default'; draw(); return this; },
    setLabel(v) { t.setText(v); return this; },
    setVisible(v) { c.setVisible(v); zone.input.enabled = v; return this; },
    destroy() { c.destroy(); },
  };
}

/** Короткое сообщение внизу экрана, само исчезает. */
export function toast(scene, message, color = COLORS.warm, y = VIEW.height - 120) {
  const t = text(scene, VIEW.width / 2, y, message, {
    fontSize: '20px', color, fontStyle: 'italic', align: 'center',
    stroke: '#000000', strokeThickness: 4,
  }).setOrigin(0.5).setDepth(1000).setAlpha(0);
  scene.tweens.add({ targets: t, alpha: 1, duration: 250 });
  scene.tweens.add({ targets: t, alpha: 0, delay: 2600, duration: 600, onComplete: () => t.destroy() });
  return t;
}

/** Плавный переход в другую сцену через затемнение. */
export function goTo(scene, key, data) {
  const cam = scene.cameras.main;
  if (scene._leaving) return;
  scene._leaving = true;
  cam.fadeOut(450, 0, 0, 0);
  cam.once('camerafadeoutcomplete', () => {
    scene.scene.start(key, data);
  });
}

/** Растягивает картинку так, чтобы она закрыла весь кадр. */
export function cover(img) {
  const s = Math.max(VIEW.width / img.width, VIEW.height / img.height);
  img.setScale(s).setPosition(VIEW.width / 2, VIEW.height / 2).setOrigin(0.5);
  return img;
}

/**
 * Плашка с названием места (макет Figma: полупрозрачная полоса с рваным краем,
 * выходит из-за левого края экрана, название — шрифтом Greengoth).
 */
export function placeTitle(scene, title, y = 52, depth = 805) {
  const label = text(scene, 19, y + 15, title, { fontFamily: TITLE_FONT, fontSize: '24px', color: '#ffffff' }).setDepth(depth + 1);
  const g = scene.add.graphics().setDepth(depth);
  raggedRect(g, -68, y, 68 + 19 + label.width + 12, 75, 0x000000, 0.5, 2.5, 7);
  return { g, label };
}
