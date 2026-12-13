import { VIEW } from '../config.js';
import { G } from '../game/state.js';
import { markers } from '../game/progress.js';
import { NIGHT_MOOD } from '../data/story.js';
import { setupCamera, text, goTo, toast, COLORS, lx, ly } from '../ui/common.js';
import { topBar, bindJournal } from '../ui/topbar.js';

// Картинка острова 2000×1126 вписана в кадр с масштабом 0.64.
const K = 0.64;

// Места на картинке (в пикселях исходника): x1, y1, x2, y2.
export const PLACES = {
  house: { name: 'Дом Ивара', rect: [70, 50, 400, 160] },
  tackle: { name: 'Снасти Миры', rect: [210, 150, 590, 470] },
  lighthouse: { name: 'Маяк', rect: [1120, 0, 1260, 330] },
  market: { name: 'Рынок Агаты', rect: [730, 390, 1150, 790] },
  workshop: { name: 'Мастерская Брюна', rect: [0, 480, 640, 1126] },
  dock: { name: 'Пристань', rect: [680, 800, 1440, 1126] },
  wreck: { name: 'Остов лодки Кнута', rect: [1470, 560, 1610, 690], label: true },
};

function status(id) {
  const s = G.s;
  if (s.night === 0 && id !== 'house' && id !== 'wreck') return 'Ночь. Все спят.';
  switch (id) {
    case 'house': return s.outingDone || s.night === 0 ? 'Лечь спать' : 'Журнал, кровать';
    case 'tackle': return s.night < 2 ? 'Заперто изнутри' : 'Снасти, книга рыб';
    case 'lighthouse': return 'Не горит';
    case 'market': return 'Продать улов, долг за дом';
    case 'workshop': return 'Лодка, масло, доски';
    case 'dock': return s.outingDone ? 'Сегодня уже выходил' : 'Выйти в море';
    case 'wreck': return 'Лежит у Чёрных камней с прошлой осени';
    default: return '';
  }
}

export class HubScene extends Phaser.Scene {
  constructor() {
    super('Hub');
  }

  create(data = {}) {
    setupCamera(this, true);
    this._leaving = false;
    this.cameras.main.fadeIn(500, 0, 0, 0);

    this.bg = this.add.image(0, 0, 'hub').setOrigin(0).setScale(K);
    // На картинке маяк горит, а в главе он погашен: приглушаем огонь и луч.
    // Мягкое радиальное пятно в режиме умножения: края прозрачные, швов не видно.
    for (const [w, h, tint] of [[620, 150, 0x2c3440], [260, 110, 0x1c222c]]) {
      this.add.image(1180 * K, 58 * K, 'glow').setBlendMode(Phaser.BlendModes.MULTIPLY)
        .setDisplaySize(w * K, h * K).setTint(tint);
    }

    // Подсветка здания под мышью: та же картинка, обрезанная по месту, в режиме сложения.
    this.glow = this.add.image(0, 0, 'hub').setOrigin(0).setScale(K).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.28).setVisible(false);

    this.label = text(this, 0, 0, '', {
      fontSize: '22px', color: '#f0d9a8', stroke: '#000', strokeThickness: 5, align: 'center',
    }).setOrigin(0.5, 1).setDepth(50);
    this.sub = text(this, 0, 0, '', {
      fontSize: '16px', color: COLORS.dim, stroke: '#000', strokeThickness: 4, fontStyle: 'italic', align: 'center',
    }).setOrigin(0.5, 0).setDepth(50);

    // «!» — там что-то новое
    const m = markers();
    this.marks = {};
    for (const [id, on] of Object.entries(m)) {
      if (!on || !PLACES[id]) continue;
      const [x1, y1, x2] = PLACES[id].rect;
      const t = text(this, ((x1 + x2) / 2) * K, Math.max(78, y1 * K + 14), '!', {
        fontSize: '34px', color: '#f2b766', stroke: '#000', strokeThickness: 6, fontStyle: 'bold',
      }).setOrigin(0.5).setDepth(40);
      this.marks[id] = t;
      this.tweens.add({ targets: t, y: t.y - 6, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.easeInOut' });
    }

    topBar(this);
    bindJournal(this);

    const mood = NIGHT_MOOD[Math.min(G.s.night, 3)];
    const moodBg = this.add.graphics().setDepth(60);
    moodBg.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.75, 0.75);
    moodBg.fillRect(0, VIEW.height - 80, VIEW.width, 80);
    text(this, VIEW.width / 2, VIEW.height - 30, mood, { fontSize: '17px', color: COLORS.dim, fontStyle: 'italic' })
      .setOrigin(0.5).setDepth(61);

    this.hover = null;
    this.input.on('pointermove', (p) => this.onMove(lx(p), ly(p)));
    this.input.on('pointerup', (p) => this.onClick(lx(p), ly(p)));

    if (data.toast) this.time.delayedCall(600, () => toast(this, data.toast));
  }

  placeAt(x, y) {
    const sx = x / K;
    const sy = y / K;
    // Порядок важен: мелкие места проверяются раньше крупных.
    for (const id of ['house', 'lighthouse', 'wreck', 'tackle', 'market', 'dock', 'workshop']) {
      const [x1, y1, x2, y2] = PLACES[id].rect;
      if (sx >= x1 && sx <= x2 && sy >= y1 && sy <= y2) return id;
    }
    return null;
  }

  onMove(x, y) {
    const id = y < 44 ? null : this.placeAt(x, y);
    if (id === this.hover) return;
    // Над выбранным местом «!» мешает подписи — прячем его.
    for (const [k, t] of Object.entries(this.marks)) t.setVisible(k !== id);
    this.hover = id;
    if (!id) {
      this.glow.setVisible(false);
      this.label.setText('');
      this.sub.setText('');
      this.input.setDefaultCursor('default');
      return;
    }
    const [x1, y1, x2, y2] = PLACES[id].rect;
    this.glow.setCrop(x1, y1, x2 - x1, y2 - y1).setVisible(true);
    const cx = ((x1 + x2) / 2) * K;
    const top = Math.max(110, y1 * K + 60);
    this.label.setText(PLACES[id].name).setPosition(cx, top);
    this.sub.setText(status(id)).setPosition(cx, top + 4);
    this.input.setDefaultCursor(PLACES[id].label ? 'default' : 'pointer');
  }

  onClick(x, y) {
    if (y < 44 || this._leaving) return;
    const id = this.placeAt(x, y);
    if (!id || PLACES[id].label) return;
    const s = G.s;
    if (s.night === 0 && id !== 'house') {
      toast(this, 'Ночь. Брюн сказал идти домой — крайний дом, над обрывом.');
      return;
    }
    this.input.setDefaultCursor('default');
    if (id === 'dock') {
      goTo(this, 'Dock');
      return;
    }
    goTo(this, 'Place', { place: id });
  }
}
