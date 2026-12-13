/**
 * Убирает однотонный светлый фон с концепт-листа: заливка от краёв картинки
 * по пикселям, близким к цвету фона, плюс мягкий край без светлого ореола.
 */
export function keyOutBackground(scene, srcKey, dstKey, tol = 30) {
  const img = scene.textures.get(srcKey).getSourceImage();
  const w = img.width;
  const h = img.height;
  const tex = scene.textures.createCanvas(dstKey, w, h);
  const ctx = tex.getContext();
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h);
  const d = data.data;

  // Цвет фона: медиана по четырём углам.
  const corners = [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]].map(([x, y]) => {
    const i = (y * w + x) * 4;
    return [d[i], d[i + 1], d[i + 2]];
  });
  const bg = [0, 1, 2].map((k) => corners.map((c) => c[k]).sort((a, b) => a - b)[1]);
  const dist = (i) => Math.hypot(d[i] - bg[0], d[i + 1] - bg[1], d[i + 2] - bg[2]);

  // 0 — не посещён, 1 — фон, 2 — край объекта
  const state = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);

  while (stack.length) {
    const p = stack.pop();
    if (state[p]) continue;
    const i = p * 4;
    if (dist(i) > tol) {
      state[p] = 2;
      continue;
    }
    state[p] = 1;
    d[i + 3] = 0;
    const x = p % w;
    const y = (p / w) | 0;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }

  // Мягкий край: полупрозрачность и вычитание цвета фона из смешанных пикселей.
  for (let p = 0; p < w * h; p++) {
    if (state[p] !== 2) continue;
    const i = p * 4;
    const a = Math.min(1, Math.max(0.05, (dist(i) - tol) / (tol * 2.5)));
    if (a >= 1) continue;
    for (let k = 0; k < 3; k++) {
      d[i + k] = Math.max(0, Math.min(255, (d[i + k] - bg[k] * (1 - a)) / a));
    }
    d[i + 3] = Math.round(a * 255);
  }

  ctx.putImageData(data, 0, 0);
  tex.refresh();
  return tex;
}

/**
 * Качественно уменьшает текстуру до нужной ширины (в пикселях экрана).
 * WebGL при сильном уменьшении без мип-карт даёт рваные «пиксельные» края,
 * поэтому уменьшаем заранее: пополам за шаг, со сглаживанием высокого качества.
 */
export function resampleTexture(scene, srcKey, dstKey, targetWidth) {
  const src = scene.textures.get(srcKey).getSourceImage();
  const tw = Math.max(1, Math.round(targetWidth));
  const th = Math.max(1, Math.round((src.height * tw) / src.width));

  let cur = src;
  let cw = src.width;
  let ch = src.height;
  while (cw / 2 >= tw) {
    const nw = Math.max(tw, Math.floor(cw / 2));
    const nh = Math.max(th, Math.floor(ch / 2));
    const c = document.createElement('canvas');
    c.width = nw;
    c.height = nh;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, nw, nh);
    cur = c;
    cw = nw;
    ch = nh;
  }

  if (scene.textures.exists(dstKey)) scene.textures.remove(dstKey);
  const tex = scene.textures.createCanvas(dstKey, tw, th);
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur, 0, 0, tw, th);
  tex.refresh();
  return tex;
}

/** Радиальный градиент (белый, меняется только прозрачность) для света и бликов. */
export function makeRadialTexture(scene, key, size, stops) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, size, size);
  const ctx = tex.getContext();
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  for (const [pos, alpha] of stops) g.addColorStop(pos, `rgba(255,255,255,${alpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  tex.refresh();
}

/**
 * Вырезает лодку, нарисованную прямо на воде (assets/source/boat_painted.webp).
 * Однотонного фона нет, поэтому отличаем по цвету: вода и пена — бирюзовые и
 * голубые (синего больше, чем красного), лодка — коричневая, с тёмным контуром.
 * Заливка идёт от краёв картинки по «воде»; из остального остаётся самый большой
 * кусок — сама лодка (блики и тёмные мазки на воде отбрасываются).
 * Результат обрезан по лодке.
 */
export function keyOutWater(scene, srcKey, dstKey) {
  const img = scene.textures.get(srcKey).getSourceImage();
  const w = img.width;
  const h = img.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h);
  const d = data.data;

  const isWater = (p) => {
    const i = p * 4;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    if (b > r + 12 && g > r + 4) return true; // бирюзовая и тёмно-синяя вода
    return r + g + b > 510 && b >= r; // белая пена
  };

  // 0 — лодка (пока), 1 — вода
  const bg = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const p = stack.pop();
    if (bg[p] || !isWater(p)) continue;
    bg[p] = 1;
    const x = p % w;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (p >= w) stack.push(p - w);
    if (p < w * (h - 1)) stack.push(p + w);
  }

  // Самый большой связный кусок «не воды» — лодка.
  const label = new Int32Array(w * h);
  let best = 0;
  let bestSize = 0;
  let next = 1;
  for (let s = 0; s < w * h; s++) {
    if (bg[s] || label[s]) continue;
    let size = 0;
    stack.push(s);
    label[s] = next;
    while (stack.length) {
      const p = stack.pop();
      size++;
      const x = p % w;
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w];
      for (const q of nb) {
        if (q < 0 || q >= w * h || bg[q] || label[q]) continue;
        label[q] = next;
        stack.push(q);
      }
    }
    if (size > bestSize) {
      bestSize = size;
      best = next;
    }
    next++;
  }

  // Прозрачность: всё, кроме лодки, убираем; край смягчаем на пиксель.
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  const keep = (p) => p >= 0 && p < w * h && label[p] === best;
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (!keep(p)) {
      d[i + 3] = 0;
      continue;
    }
    const x = p % w;
    const y = (p / w) | 0;
    const around = (x > 0 && keep(p - 1)) + (x < w - 1 && keep(p + 1)) + keep(p - w) + keep(p + w);
    if (around < 4) d[i + 3] = around <= 2 ? 110 : 190;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  ctx.putImageData(data, 0, 0);

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  if (scene.textures.exists(dstKey)) scene.textures.remove(dstKey);
  const tex = scene.textures.createCanvas(dstKey, cw, ch);
  tex.getContext().drawImage(c, minX, minY, cw, ch, 0, 0, cw, ch);
  tex.refresh();
  return tex;
}
