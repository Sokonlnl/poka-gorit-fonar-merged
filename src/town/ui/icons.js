import { RENDER_SCALE as RS } from '../config.js';
import { FISH_BY_ID } from '../data/fish.js';
import { resampleTexture } from '../util/textures.js';

// Размер клетки трюма в логических пикселях.
export const CELL = 39;

/** Текстура, нарисованная на холсте в плотности экрана. Рисуем в логических единицах; k — во сколько раз крупнее. */
function canvasTex(scene, key, w, h, draw, k = 1) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, Math.round(w * k * RS), Math.round(h * k * RS));
  const ctx = tex.getContext();
  ctx.scale(RS * k, RS * k);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  draw(ctx, w, h);
  tex.refresh();
}

// ---------- Предметы: рисованный стиль игры ----------
// Толстый чернильный контур, плоские тона с жёсткой границей света и тени,
// штриховка в тени, блики и потёртости — как у лодки, щупальца и портретов.

const INK = '#0b0705';

/** Залить фигуру и обвести чернилами (контур наполовину снаружи). */
function inked(ctx, path, fill, lw = 2.4) {
  ctx.beginPath();
  path(ctx);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

/** Рисовать только внутри фигуры. */
function within(ctx, path, draw) {
  ctx.save();
  ctx.beginPath();
  path(ctx);
  ctx.clip();
  draw();
  ctx.restore();
}

/** Штриховка параллельными линиями под углом a (в пределах текущего клипа). */
function hatch(ctx, x, y, w, h, a, gap, alpha = 0.55, lw = 0.9) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(a);
  ctx.strokeStyle = `rgba(11,7,5,${alpha})`;
  ctx.lineWidth = lw;
  const r = Math.hypot(w, h) / 2 + 2;
  ctx.beginPath();
  for (let i = -r; i <= r; i += gap) {
    ctx.moveTo(i, -r);
    ctx.lineTo(i, r);
  }
  ctx.stroke();
  ctx.restore();
}

/** Полоса вдоль ломаной с переменной толщиной: стороны from..to (−1 нижняя, +1 верхняя). */
function band(pts, from, to) {
  const a = pts.map((p) => ({ x: p.x + p.nx * p.w * from, y: p.y + p.ny * p.w * from }));
  const b = pts.map((p) => ({ x: p.x + p.nx * p.w * to, y: p.y + p.ny * p.w * to })).reverse();
  return (ctx) => {
    [...a, ...b].forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  };
}

/** Точки оси от (x0,y0) к (x1,y1) с толщиной w(t). Нормаль смотрит вверх. */
function axis(x0, y0, x1, y1, n, w) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const nx = (y1 - y0) / len;
  const ny = -(x1 - x0) / len;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push({ t, x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, nx: -nx, ny: -ny, w: w(t) });
  }
  // нормаль «вверх» (к меньшему y)
  for (const p of pts) if (p.ny > 0) { p.nx = -p.nx; p.ny = -p.ny; }
  return pts;
}

const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Удочка в клетках 3×1. look: { wood, woodDark, woodLit, grip, gripDark, fitting, fittingLit, thread, reel }
 */
function drawRod(ctx, w, h, look) {
  const x0 = 7;
  const y0 = h - 13;
  const x1 = w - 6;
  const y1 = 9;
  const P = (t) => ({ x: lerp(x0, x1, t), y: lerp(y0, y1, t) });

  // Леска: с кончика вниз, крючок у нижнего края.
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.bezierCurveTo(x1 + 3, h * 0.45, x1 - 2, h - 14, x1 - 9, h - 10);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(225,220,200,0.75)';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x1 - 9, h - 10);
  ctx.lineTo(x1 - 9, h - 5);
  ctx.quadraticCurveTo(x1 - 9, h - 1.5, x1 - 13, h - 2.5);
  ctx.quadraticCurveTo(x1 - 15.5, h - 4, x1 - 14, h - 6.5);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = look.fittingLit;
  ctx.stroke();

  // Удилище: от толстого к тонкому.
  const rod = axis(x0, y0, x1, y1, 40, (t) => lerp(3.4, 1.1, t));
  inked(ctx, band(rod, -1, 1), look.wood, 2.2);
  within(ctx, band(rod, -1, 1), () => {
    ctx.beginPath();
    band(rod, -1, -0.1)(ctx);
    ctx.fillStyle = look.woodDark;
    ctx.fill();
    ctx.beginPath();
    band(rod, 0.35, 0.8)(ctx);
    ctx.fillStyle = look.woodLit;
    ctx.fill();
  });

  // Обмотки ниткой у колец и колена.
  for (const t of [0.42, 0.62, 0.8, 0.93]) {
    const p = P(t);
    const r = lerp(3.4, 1.1, t) + 1.2;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
    ctx.fillStyle = INK;
    ctx.fillRect(-3.2, -r - 0.8, 6.4, (r + 0.8) * 2);
    ctx.fillStyle = look.thread;
    ctx.fillRect(-2.4, -r, 4.8, r * 2);
    ctx.strokeStyle = 'rgba(11,7,5,0.6)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let k = -1.6; k <= 1.6; k += 1.6) {
      ctx.moveTo(k, -r);
      ctx.lineTo(k + 0.8, r);
    }
    ctx.stroke();
    ctx.restore();
  }
  // Кольца над удилищем.
  for (const t of [0.42, 0.62, 0.8]) {
    const p = P(t);
    const r = 2.6 - t * 0.8;
    ctx.beginPath();
    ctx.arc(p.x - 1, p.y - r - 3.2, r, 0, Math.PI * 2);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = look.fittingLit;
    ctx.stroke();
  }
  // Тюльпан на кончике.
  ctx.beginPath();
  ctx.arc(x1, y1, 2, 0, Math.PI * 2);
  ctx.fillStyle = look.fitting;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Рукоять: пробка (или кожа) с кольцевой штриховкой и торцевым колпачком.
  const grip = axis(x0 - 1, y0 + 0.5, lerp(x0, x1, 0.26), lerp(y0, y1, 0.26), 16, (t) => lerp(5.6, 4.4, t));
  inked(ctx, band(grip, -1, 1), look.grip, 2.4);
  within(ctx, band(grip, -1, 1), () => {
    ctx.beginPath();
    band(grip, -1, -0.15)(ctx);
    ctx.fillStyle = look.gripDark;
    ctx.fill();
    ctx.beginPath();
    band(grip, 0.4, 0.8)(ctx);
    ctx.fillStyle = 'rgba(255,235,200,0.22)';
    ctx.fill();
    // Поры пробки / стёжка
    ctx.fillStyle = 'rgba(11,7,5,0.55)';
    for (let i = 1; i < grip.length - 1; i++) {
      const g = grip[i];
      for (const s of [-0.5, 0.15, 0.6]) {
        if ((i + Math.round(s * 4)) % 3) continue;
        ctx.fillRect(g.x + g.nx * g.w * s - 0.5, g.y + g.ny * g.w * s - 0.5, 1, 1);
      }
    }
    ctx.strokeStyle = 'rgba(11,7,5,0.7)';
    ctx.lineWidth = 0.9;
    for (const t of [0.33, 0.66]) {
      const g = grip[Math.round(t * 16)];
      ctx.beginPath();
      ctx.moveTo(g.x - g.nx * g.w, g.y - g.ny * g.w);
      ctx.lineTo(g.x + g.nx * g.w, g.y + g.ny * g.w);
      ctx.stroke();
    }
  });
  // Колпачок на торце
  const cap = axis(x0 - 4, y0 + 1.6, x0 + 1, y0 - 0.4, 4, () => 5.4);
  inked(ctx, band(cap, -1, 1), look.fitting, 2);
  within(ctx, band(cap, -1, 1), () => {
    ctx.beginPath();
    band(cap, 0.3, 0.75)(ctx);
    ctx.fillStyle = look.fittingLit;
    ctx.fill();
  });

  // Катушка под рукоятью.
  const rp = P(0.3);
  const rx = rp.x + 1;
  const ry = rp.y + 9;
  ctx.fillStyle = INK;
  ctx.fillRect(rx - 2.4, rp.y - 1, 4.8, 6);
  inked(ctx, (c) => c.arc(rx, ry, 8, 0, Math.PI * 2), look.reel, 2.4);
  within(ctx, (c) => c.arc(rx, ry, 8, 0, Math.PI * 2), () => {
    ctx.beginPath();
    ctx.arc(rx + 3, ry + 3, 8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(11,7,5,0.4)';
    ctx.fill();
    hatch(ctx, rx, ry, 9, 9, 0.8, 2.2, 0.45);
    // блик-серп
    ctx.beginPath();
    ctx.arc(rx, ry, 6, Math.PI * 1.05, Math.PI * 1.6);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = look.fittingLit;
    ctx.stroke();
  });
  // Барабан с намотанной леской и ручка.
  ctx.beginPath();
  ctx.arc(rx, ry, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = '#d9d2bd';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rx, ry);
  ctx.lineTo(rx + 6.5, ry + 5);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rx + 6.5, ry + 5, 2.1, 0, Math.PI * 2);
  ctx.fillStyle = look.gripDark;
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.stroke();
}

/** Жестяная канистра с маслом: клетки 2×1. */
function drawOil(ctx, w, h) {
  const body = (c) => c.roundRect(9, 13, 46, 27, 3.5);
  // Носик — длинный, к правому верхнему углу.
  const spout = (c) => {
    c.moveTo(50, 21);
    c.lineTo(80, 7.5);
    c.lineTo(83, 11.5);
    c.lineTo(53, 28);
    c.closePath();
  };
  inked(ctx, spout, '#6b6c3b', 2.2);
  within(ctx, spout, () => {
    ctx.beginPath();
    ctx.moveTo(52, 26);
    ctx.lineTo(82, 10);
    ctx.lineTo(84, 13);
    ctx.lineTo(54, 30);
    ctx.fillStyle = '#3c3d1f';
    ctx.fill();
  });
  // Капля на конце носика.
  inked(ctx, (c) => {
    c.moveTo(82, 10.5);
    c.quadraticCurveTo(86.5, 17, 84, 20.5);
    c.quadraticCurveTo(81, 22.5, 80, 18.5);
    c.quadraticCurveTo(80, 14, 82, 10.5);
  }, '#f0a640', 1.4);
  ctx.fillStyle = '#ffe2a0';
  ctx.fillRect(81.6, 15, 1.2, 2.4);

  // Ручка-скоба сверху.
  ctx.beginPath();
  ctx.moveTo(27, 14);
  ctx.quadraticCurveTo(36, 1, 47, 14);
  ctx.lineWidth = 5.2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#7d7e48';
  ctx.stroke();

  // Корпус.
  inked(ctx, body, '#5f6233', 2.6);
  within(ctx, body, () => {
    // тень справа-снизу
    ctx.beginPath();
    ctx.moveTo(40, 13);
    ctx.lineTo(56, 13);
    ctx.lineTo(56, 41);
    ctx.lineTo(9, 41);
    ctx.lineTo(9, 35);
    ctx.lineTo(36, 33);
    ctx.closePath();
    ctx.fillStyle = '#3d401f';
    ctx.fill();
    hatch(ctx, 38, 13, 18, 28, 0.6, 2.4, 0.5);
    // свет слева
    ctx.fillStyle = '#8f9156';
    ctx.fillRect(11, 15, 5, 17);
    ctx.fillStyle = 'rgba(230,230,190,0.5)';
    ctx.fillRect(12, 16, 1.6, 12);
    // рёбра жёсткости
    ctx.strokeStyle = 'rgba(11,7,5,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(10, 19.5);
    ctx.lineTo(55, 19.5);
    ctx.moveTo(10, 34.5);
    ctx.lineTo(55, 34.5);
    ctx.stroke();
    // ржавчина
    ctx.fillStyle = 'rgba(120,58,24,0.75)';
    for (const [x, y, r] of [[47, 37, 2.6], [51, 33, 1.5], [20, 38, 1.8], [43, 16, 1.2]]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // вмятина
    ctx.beginPath();
    ctx.arc(30, 30, 5, Math.PI * 1.1, Math.PI * 1.7);
    ctx.strokeStyle = 'rgba(220,220,170,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
  });
  // Этикетка с огоньком.
  const label = (c) => c.rect(19, 21.5, 17, 12);
  inked(ctx, label, '#cbb98c', 1.6);
  within(ctx, label, () => {
    ctx.fillStyle = 'rgba(80,50,20,0.35)';
    ctx.fillRect(30, 21, 7, 13);
  });
  inked(ctx, (c) => {
    c.moveTo(27.5, 24);
    c.quadraticCurveTo(31.5, 28, 29.5, 31);
    c.quadraticCurveTo(27.5, 32.5, 25.5, 31);
    c.quadraticCurveTo(23.5, 28, 27.5, 24);
  }, '#e8892c', 1.1);
  // Пробка-горловина.
  inked(ctx, (c) => c.roundRect(12, 8, 8, 6, 1.5), '#7d7e48', 2);
  ctx.fillStyle = '#b9b98a';
  ctx.fillRect(13.5, 9, 2, 3.5);
  // Заклёпки
  ctx.fillStyle = INK;
  for (const x of [13, 52]) {
    for (const y of [16.5, 37.5]) {
      ctx.beginPath();
      ctx.arc(x, y, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Связка досок и горшок смолы: клетки 2×1. */
function drawPlanks(ctx, w, h) {
  const plank = (x, y, len, th, cut) => (c) => {
    c.moveTo(x, y + cut[0]);
    c.lineTo(x + len, y);
    c.lineTo(x + len - cut[1], y + th);
    c.lineTo(x + 1, y + th);
    c.closePath();
  };
  const drawPlank = (path, x, y, len, th, base, dark, lit) => {
    inked(ctx, path, base, 2.4);
    within(ctx, path, () => {
      ctx.fillStyle = dark;
      ctx.fillRect(x - 2, y + th * 0.62, len + 4, th);
      ctx.fillStyle = lit;
      ctx.fillRect(x, y + 1.2, len, 1.6);
      // волокна
      ctx.strokeStyle = 'rgba(11,7,5,0.65)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (const [dy, a, b] of [[0.35, 0.05, 0.55], [0.55, 0.3, 0.95], [0.75, 0.0, 0.4]]) {
        const yy = y + th * dy;
        ctx.moveTo(x + len * a, yy);
        ctx.bezierCurveTo(x + len * (a + 0.12), yy - 1.5, x + len * (b - 0.12), yy + 1.5, x + len * b, yy);
      }
      ctx.stroke();
      // сучок
      ctx.beginPath();
      ctx.ellipse(x + len * 0.68, y + th * 0.42, 2.6, 1.6, 0, 0, Math.PI * 2);
      ctx.lineWidth = 0.9;
      ctx.stroke();
    });
  };
  drawPlank(plank(4, 9, 64, 12, [1.5, 3]), 4, 9, 64, 12, '#7d5b3c', '#59402a', 'rgba(255,220,170,0.3)');
  drawPlank(plank(9, 22, 62, 12, [0, 2]), 9, 22, 62, 12, '#6c4e33', '#4b3522', 'rgba(255,220,170,0.25)');
  // Гвозди
  ctx.fillStyle = '#9b9488';
  for (const [x, y] of [[11, 14], [61, 13], [64, 27]]) {
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  // Верёвка: две обмотки, витая.
  for (const x of [22, 50]) {
    const rope = (c) => c.rect(x, 7, 5, 29);
    inked(ctx, rope, '#b39a6a', 1.8);
    within(ctx, rope, () => {
      ctx.fillStyle = '#7f6a44';
      ctx.fillRect(x + 3, 7, 3, 29);
      ctx.strokeStyle = 'rgba(11,7,5,0.75)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let y = 6; y < 37; y += 3) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + 5, y + 2.4);
      }
      ctx.stroke();
    });
  }

  // Горшок смолы справа.
  const pot = (c) => {
    c.moveTo(70, 22);
    c.lineTo(89, 22);
    c.lineTo(87, 41);
    c.lineTo(72, 41);
    c.closePath();
  };
  // проволочная дужка
  ctx.beginPath();
  ctx.moveTo(70.5, 23);
  ctx.quadraticCurveTo(79.5, 7, 88.5, 23);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#8b8478';
  ctx.stroke();
  inked(ctx, pot, '#5a4636', 2.4);
  within(ctx, pot, () => {
    ctx.fillStyle = '#33261b';
    ctx.fillRect(81, 20, 10, 23);
    hatch(ctx, 81, 22, 8, 20, 0.6, 2.2, 0.6);
    ctx.fillStyle = 'rgba(240,210,160,0.35)';
    ctx.fillRect(72.5, 25, 1.6, 12);
  });
  // смола в горле и потёк
  inked(ctx, (c) => c.ellipse(79.5, 22, 9.5, 2.6, 0, 0, Math.PI * 2), '#0f0a07', 1.8);
  inked(ctx, (c) => {
    c.moveTo(73, 22);
    c.lineTo(76, 22);
    c.quadraticCurveTo(76.5, 29, 75, 31);
    c.quadraticCurveTo(73.5, 31.5, 73.5, 28);
    c.closePath();
  }, '#0f0a07', 1.2);
  ctx.fillStyle = 'rgba(255,240,210,0.7)';
  ctx.beginPath();
  ctx.ellipse(77, 21.4, 3, 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Записка Ивара: мокрый листок, сложенный уголок, его знак. Клетка 1×1. */
function drawNote(ctx, w, h) {
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.13);
  const paper = (c) => {
    c.moveTo(-15, -18);
    c.lineTo(9, -18);
    c.lineTo(15, -12);
    c.lineTo(15, 14);
    c.lineTo(11, 16.5);
    c.lineTo(7, 14.5);
    c.lineTo(2, 17.5);
    c.lineTo(-3, 15);
    c.lineTo(-8, 17.5);
    c.lineTo(-15, 15.5);
    c.closePath();
  };
  inked(ctx, paper, '#cdbf98', 2.4);
  within(ctx, paper, () => {
    // складка посередине: нижняя половина в тени
    ctx.fillStyle = '#a99b74';
    ctx.fillRect(-16, 1, 32, 18);
    ctx.strokeStyle = 'rgba(11,7,5,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-16, 1);
    ctx.lineTo(16, 1);
    ctx.stroke();
    hatch(ctx, -16, 1, 32, 18, 0.7, 2.6, 0.3, 0.7);
    // мокрые пятна
    for (const [x, y, r, a] of [[-7, -8, 7, 0.28], [8, 9, 6, 0.32], [-10, 12, 4, 0.25]]) {
      const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r);
      g.addColorStop(0, `rgba(70,62,45,${a * 0.5})`);
      g.addColorStop(0.85, `rgba(70,62,45,${a})`);
      g.addColorStop(1, 'rgba(70,62,45,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // строки почерка, поплывшие от воды
    ctx.strokeStyle = 'rgba(32,36,52,0.7)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (const [y, a, b] of [[-14, -12, 5], [-10.5, -12, 9], [-7, -12, 2], [-3.5, -12, 7]]) {
      ctx.moveTo(a, y);
      for (let x = a; x < b; x += 2.5) ctx.quadraticCurveTo(x + 0.6, y - 1.2, x + 1.25, y + (x % 5 ? 0.6 : -0.4));
    }
    ctx.stroke();
  });
  // загнутый уголок
  inked(ctx, (c) => {
    c.moveTo(9, -18);
    c.lineTo(15, -12);
    c.lineTo(9, -12);
    c.closePath();
  }, '#e6dbb8', 1.6);
  // Знак Ивара: крючок, перечёркнутый волной — крупно, чернилами.
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, 2.5);
  ctx.lineTo(4, 9);
  ctx.quadraticCurveTo(4, 13.5, -0.5, 13.5);
  ctx.quadraticCurveTo(-4.5, 13, -4, 9.5);
  ctx.moveTo(-8, 7);
  ctx.quadraticCurveTo(-3.5, 3, 0, 7);
  ctx.quadraticCurveTo(3.5, 11, 8, 6.5);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1a1410';
  ctx.stroke();
  ctx.restore();
}

/** Катушка крепкой лески: клетка 1×1. */
function drawLine(ctx, w, h) {
  // Свободный конец с грузилом — к правому нижнему углу.
  ctx.beginPath();
  ctx.moveTo(33, 30);
  ctx.bezierCurveTo(40, 33, 44, 36, 40, 41);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(225,228,215,0.85)';
  ctx.stroke();
  inked(ctx, (c) => {
    c.moveTo(40, 39);
    c.quadraticCurveTo(43.5, 42, 40.5, 44.5);
    c.quadraticCurveTo(37, 44.5, 38, 41.5);
    c.closePath();
  }, '#7b7d80', 1.2);

  // Намотанная леска между щёчками.
  const wound = (c) => c.rect(11, 10, 24, 26);
  inked(ctx, wound, '#c9cdc0', 2.2);
  within(ctx, wound, () => {
    ctx.fillStyle = '#8f9488';
    ctx.fillRect(10, 26, 26, 12);
    ctx.strokeStyle = 'rgba(11,7,5,0.45)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let y = 10.5; y < 37; y += 1.8) {
      ctx.moveTo(11, y);
      ctx.lineTo(35, y + 1.2);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,245,0.55)';
    ctx.fillRect(11, 13, 24, 1.6);
  });
  // Деревянные щёчки катушки.
  for (const x of [10, 36]) {
    const cheek = (c) => c.ellipse(x, 23, 5, 18, 0, 0, Math.PI * 2);
    inked(ctx, cheek, '#8a6440', 2.4);
    within(ctx, cheek, () => {
      ctx.fillStyle = '#5c4129';
      ctx.fillRect(x - 1, 4, 7, 40);
      ctx.fillStyle = 'rgba(255,225,180,0.35)';
      ctx.fillRect(x - 3.6, 10, 1.4, 22);
    });
    ctx.beginPath();
    ctx.ellipse(x, 23, 1.6, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
  }
}

/** Киль и обшивка: корпус лодки в профиль, пояса внакрой, киль и форштевень. Клетки 2×1. */
function drawHull(ctx, w, h) {
  // Корпус: корма слева, нос справа поднимается дугой к планширю.
  const hull = (c) => {
    c.moveTo(9, 9);
    c.lineTo(78, 8);
    c.quadraticCurveTo(86, 7, 87, 6);
    c.quadraticCurveTo(84, 30, 68, 35);
    c.lineTo(17, 35);
    c.quadraticCurveTo(11, 34, 9, 9);
    c.closePath();
  };
  // Киль под днищем и форштевень по носу.
  inked(ctx, (c) => {
    c.moveTo(14, 33);
    c.lineTo(70, 33);
    c.quadraticCurveTo(85, 29, 88, 4);
    c.lineTo(91, 4);
    c.quadraticCurveTo(89, 34, 71, 39);
    c.lineTo(16, 39);
    c.closePath();
  }, '#3b2a1c', 2.4);
  inked(ctx, hull, '#8a6a46', 2.4);
  // Пояса обшивки внакрой: каждый ниже — темнее; швы чуть провисают к середине.
  const seam = (y) => (c) => {
    c.moveTo(4, y);
    c.quadraticCurveTo(48, y + 3, 92, y - 2);
  };
  within(ctx, hull, () => {
    const bands = [[19, '#77593a'], [27, '#614630']];
    for (const [y, col] of bands) {
      ctx.beginPath();
      seam(y)(ctx);
      ctx.lineTo(92, 44);
      ctx.lineTo(4, 44);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
    }
    // светлая кромка у каждого пояса
    ctx.strokeStyle = 'rgba(255,225,180,0.35)';
    ctx.lineWidth = 1.2;
    for (const y of [11.5, 20.5, 28.5]) {
      ctx.beginPath();
      seam(y)(ctx);
      ctx.stroke();
    }
    // швы чернилами
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    for (const y of [19, 27]) {
      ctx.beginPath();
      seam(y)(ctx);
      ctx.stroke();
    }
    // волокна
    ctx.strokeStyle = 'rgba(11,7,5,0.45)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (const [y, a, b] of [[14.5, 14, 44], [15, 52, 74], [23, 20, 50], [31, 30, 62]]) {
      ctx.moveTo(a, y);
      ctx.quadraticCurveTo((a + b) / 2, y + 1.2, b, y);
    }
    ctx.stroke();
    // тень к корме и днищу
    hatch(ctx, 56, 20, 34, 18, 0.7, 2.3, 0.4);
    hatch(ctx, 8, 27, 20, 10, 0.7, 2.3, 0.3);
  });
  // Медные заклёпки по швам.
  ctx.fillStyle = '#d08a46';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  for (const y of [19, 27]) {
    for (let x = 16; x < 80; x += 9) {
      const t = (x - 4) / 88;
      const yy = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * (y + 3) + t * t * (y - 2) - 1.4;
      if (y === 27 && x > 72) continue;
      ctx.beginPath();
      ctx.arc(x, yy, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  // Планширь.
  inked(ctx, (c) => {
    c.moveTo(7, 6.5);
    c.lineTo(80, 5.5);
    c.quadraticCurveTo(86, 5, 88, 3.5);
    c.lineTo(88, 7);
    c.quadraticCurveTo(85, 9, 80, 9.5);
    c.lineTo(7, 10.5);
    c.closePath();
  }, '#a5845a', 1.8);
}

export function makeIcons(scene) {
  canvasTex(scene, 'icon_rod_1', CELL * 3, CELL, (ctx, w, h) => drawRod(ctx, w, h, {
    wood: '#8a6a44', woodDark: '#5e4329', woodLit: '#b89363',
    grip: '#a98457', gripDark: '#6d5232',
    fitting: '#6f6b64', fittingLit: '#b8b2a6',
    thread: '#c9b892', reel: '#5a4129',
  }));
  canvasTex(scene, 'icon_rod_2', CELL * 3, CELL, (ctx, w, h) => drawRod(ctx, w, h, {
    wood: '#4f2f1f', woodDark: '#2c1810', woodLit: '#7c5038',
    grip: '#3a2418', gripDark: '#1f120b',
    fitting: '#b08a3e', fittingLit: '#f0d48a',
    thread: '#a3302a', reel: '#9c7a34',
  }));
  canvasTex(scene, 'icon_oil', CELL * 2, CELL, drawOil);
  canvasTex(scene, 'icon_planks', CELL * 2, CELL, drawPlanks);
  canvasTex(scene, 'icon_note', CELL, CELL, drawNote);
  // Улучшения из лавок — только для строк магазина.
  canvasTex(scene, 'icon_line', CELL, CELL, drawLine);
  canvasTex(scene, 'icon_hull2', CELL * 2, CELL, drawHull);
  // Крупная записка — для карточки находки в море.
  canvasTex(scene, 'icon_note_lg', CELL, CELL, drawNote, 1.7);
}

/** Картинка рыбы, уменьшенная под её клетки в трюме (без поворота). */
export function fishHoldTexture(scene, id) {
  const key = `fishhold_${id}`;
  if (scene.textures.exists(key)) return key;
  const f = FISH_BY_ID[id];
  const src = scene.textures.get(`fish_${id}`).getSourceImage();
  const bw = f.w * CELL - 6;
  const bh = f.h * CELL - 6;
  const s = Math.min(bw / src.width, bh / src.height);
  resampleTexture(scene, `fish_${id}`, key, src.width * s * RS);
  return key;
}

/** Картинка рыбы заданной ширины (логические пиксели) — для карточек и книги. */
export function fishTexture(scene, id, width) {
  const key = `fish_${id}_w${Math.round(width)}`;
  if (!scene.textures.exists(key)) resampleTexture(scene, `fish_${id}`, key, width * RS);
  return key;
}

/** Портрет нужной высоты: заранее уменьшен, чтобы не было рваных краёв. */
export function portraitTexture(scene, key, height) {
  const out = `${key}_h${Math.round(height)}`;
  if (!scene.textures.exists(out)) {
    const src = scene.textures.get(key).getSourceImage();
    resampleTexture(scene, key, out, (src.width * height * RS) / src.height);
  }
  return out;
}

// ---------- Полоса масла и фонарь (SVG в assets/ui, вырезаны из assets/source/ui) ----------

// Во сколько раз уменьшить SVG на экране. BootScene растрирует их сразу в нужном
// размере (× RENDER_SCALE), чтобы края оставались чёткими.
export const LANTERN_UI = {
  bar: 0.42, // timer-bar.svg 1340×88
  lantern: 0.34, // lantern.svg 382×366
  // Жёлоб с маслом в timer-bar.svg и уровень кронштейнов кольца в lantern.svg
  fillX0: 107,
  fillW: 1126,
  barW: 1340,
  barMidY: 44,
  lanternArmY: 218,
  lanternW: 382,
  // Пламя в lantern.svg: рамка вырезки и точка, где оно сидит на фитиле
  flameBox: { x: 160, y: 150, w: 48, h: 92 },
  flameFoot: { x: 184, y: 238 },
};
