import { RENDER_SCALE as RS } from '../config.js';
import { text, raggedRect, TITLE_FONT } from './common.js';
import { CELL } from './icons.js';

// Панель трюма по макету Figma «invent» (кадр 1920×900, размеры × K):
// чёрная рамка со скруглением, доски внутри, тёмная полоса справа,
// плашка с деньгами в правом верхнем углу (заходит за край рамки).
const K = 0.75;
export const INV = {
  border: Math.round(16 * K),
  radius: Math.round(13 * K),
  pad: 16, // от рамки до сетки
  head: 62, // место сверху под плашку с деньгами
  strip: 64, // тёмная полоса справа от сетки
};

/** Размер панели под сетку трюма (gw × gh). */
export function inventorySize(gw, gh) {
  const w = INV.border * 2 + INV.pad * 2 + gw + INV.strip;
  const h = INV.border * 2 + INV.head + gh + INV.pad;
  return { w, h };
}

/** Где ставить HoldGrid внутри панели. */
export function inventoryGridPos(x, y) {
  return { x: x + INV.border + INV.pad, y: y + INV.border + INV.head };
}

/** Доски, растянутые на размер панели (как в макете), — один раз на размер. */
function woodTexture(scene, w, h) {
  const key = `ui_inv_wood_${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get('ui_inv_wood').getSourceImage();
  const tex = scene.textures.createCanvas(key, Math.round(w * RS), Math.round(h * RS));
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, tex.width, tex.height);
  tex.refresh();
  return key;
}

/**
 * Рисует панель трюма. Возвращает созданные объекты (их удаляет вызывающая сцена).
 * opts: { money, depth = 0 }
 */
export function inventoryPanel(scene, x, y, w, h, opts = {}) {
  const depth = opts.depth ?? 0;
  const objs = [];
  const add = (o) => { objs.push(o); return o.setDepth(depth); };

  const B = INV.border;
  const frame = add(scene.add.graphics());
  frame.fillStyle(0x000000, 1).fillRoundedRect(x, y, w, h, INV.radius);
  const iw = w - B * 2;
  const ih = h - B * 2;
  if (scene.textures.exists('ui_inv_wood')) {
    add(scene.add.image(x + B, y + B, woodTexture(scene, iw, ih)).setOrigin(0).setScale(1 / RS));
  } else {
    frame.fillStyle(0x2a2118, 1).fillRect(x + B, y + B, iw, ih);
  }
  // Тёмная полоса справа — как отдельная доска.
  const strip = add(scene.add.graphics());
  strip.fillStyle(0x080808, 0.6).fillRect(x + w - B - INV.strip + 4, y + B, INV.strip - 4, ih);

  if (opts.money !== undefined) {
    // Плашка с деньгами: полупрозрачная подложка и чёрная плашка с рваным краем.
    const pw = Math.round(226 * K);
    const ph = Math.round(78 * K);
    const px = x + w - pw + 8;
    const py = y + 6;
    const plate = add(scene.add.graphics());
    raggedRect(plate, px, py, pw, ph, 0x000000, 0.3, 3, 11, 4);
    raggedRect(plate, px + 5, py + 5, pw - 2, ph - 10, 0x000000, 1, 2.5, 12, 4);
    const cy = py + ph / 2;
    let tx = px + 18;
    if (scene.textures.exists('ui_coins')) {
      const coin = add(scene.add.image(tx, cy, 'ui_coins').setOrigin(0, 0.5).setScale(1 / RS));
      tx += coin.displayWidth + 9;
    }
    add(text(scene, tx, cy + 1, Number(opts.money).toLocaleString('ru-RU'), {
      fontFamily: TITLE_FONT, fontSize: `${Math.round(28 * K)}px`, color: '#ffffff',
    }).setOrigin(0, 0.5));
  }
  return objs;
}

/**
 * Ячейка трюма по макету «Item Slot»: почти чёрная, латунная рамка 2px,
 * внутренняя тень сверху-слева и светлый кант снизу-справа.
 * Ячейки идут с шагом CELL, между ними зазор GAP.
 */
export const SLOT_GAP = 6;
export function drawSlot(g, px, py) {
  const s = CELL - SLOT_GAP;
  const x = px + SLOT_GAP / 2;
  const y = py + SLOT_GAP / 2;
  g.fillStyle(0x080808, 1).fillRoundedRect(x, y, s, s, 3);
  // Светлый кант снизу и справа (inset −3 −3).
  g.fillStyle(0x332f24, 0.88);
  g.fillRect(x + 2, y + s - 4, s - 4, 2);
  g.fillRect(x + s - 4, y + 2, 2, s - 4);
  // Тень сверху и слева (inset 4 4).
  g.fillStyle(0x1a1712, 0.7);
  g.fillRect(x + 2, y + 2, s - 4, 3);
  g.fillRect(x + 2, y + 2, 3, s - 4);
  g.lineStyle(1.5, 0x64583d, 1).strokeRoundedRect(x + 0.75, y + 0.75, s - 1.5, s - 1.5, 3);
}
