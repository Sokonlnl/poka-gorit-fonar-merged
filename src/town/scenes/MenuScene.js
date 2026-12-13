import { VIEW } from '../config.js';
import { G, SLOT_COUNT, slotInfo, lastSlot, loadGame, startNewGame, saveGame, deleteSlot } from '../game/state.js';
import { setupCamera, text, button, cover, drawPanel, goTo, COLORS } from '../ui/common.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    setupCamera(this, true);
    this._leaving = false;
    this.cameras.main.fadeIn(600, 0, 0, 0);

    cover(this.add.image(0, 0, 'hub')).setTint(0x8a94a0);
    const shade = this.add.graphics();
    shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.8, 0.1, 0.8, 0.1);
    shade.fillRect(0, 0, VIEW.width, VIEW.height);

    text(this, 90, 120, 'Пока горит фонарь', { fontSize: '56px', color: '#f0d9a8', stroke: '#000', strokeThickness: 6 });
    text(this, 94, 192, 'Глава 1. Гримсхольм', { fontSize: '20px', color: COLORS.dim, fontStyle: 'italic' });

    this.ui = [];
    this.showMain();
  }

  clear() {
    for (const o of this.ui) o.destroy();
    this.ui = [];
  }

  showMain() {
    this.clear();
    const x = 94;
    let y = 290;
    const last = lastSlot();
    if (last >= 0) {
      const info = slotInfo(last);
      this.ui.push(button(this, x, y, 300, 50, 'Продолжить', () => this.loadSlot(last)));
      this.ui.push(text(this, x + 316, y + 14, info.title, { fontSize: '17px', color: COLORS.dim }));
      y += 68;
    }
    this.ui.push(button(this, x, y, 300, 50, 'Новая игра', () => this.showSlots('new')));
    y += 68;
    const any = [...Array(SLOT_COUNT).keys()].some((i) => slotInfo(i));
    this.ui.push(button(this, x, y, 300, 50, 'Загрузить', () => this.showSlots('load'), { enabled: any }));
    y += 100;
    this.ui.push(text(this, x, y, 'WASD — лодка   ·   ПКМ — заброс   ·   ЛКМ — обвести знак   ·   B — трюм   ·   J — журнал   ·   Esc — пауза', {
      fontSize: '15px', color: COLORS.dim,
    }));
  }

  showSlots(mode) {
    this.clear();
    const g = this.add.graphics();
    this.ui.push(g);
    drawPanel(g, 80, 260, 560, 360);
    this.ui.push(text(this, 110, 280, mode === 'new' ? 'Новая игра — выберите слот' : 'Загрузить', { fontSize: '24px', color: COLORS.warm }));
    for (let i = 0; i < SLOT_COUNT; i++) {
      const info = slotInfo(i);
      const y = 330 + i * 76;
      const label = info ? `Слот ${i + 1}: ${info.title}` : `Слот ${i + 1}: пусто`;
      const enabled = mode === 'new' || !!info;
      this.ui.push(button(this, 110, y, 380, 56, label, () => {
        if (mode === 'load') return this.loadSlot(i);
        if (info) return this.confirmOverwrite(i);
        this.newGame(i);
      }, { enabled, fontSize: '17px' }));
      if (info) this.ui.push(text(this, 504, y + 18, info.when, { fontSize: '14px', color: COLORS.dim }));
    }
    this.ui.push(button(this, 110, 560, 160, 40, '← Назад', () => this.showMain(), { fontSize: '16px' }));
  }

  confirmOverwrite(i) {
    this.clear();
    const g = this.add.graphics();
    this.ui.push(g);
    drawPanel(g, 80, 300, 560, 200);
    this.ui.push(text(this, 110, 326, `В слоте ${i + 1} уже есть партия.\nНачать заново и стереть её?`, { fontSize: '21px', lineSpacing: 6 }));
    this.ui.push(button(this, 110, 420, 200, 48, 'Стереть', () => { deleteSlot(i); this.newGame(i); }));
    this.ui.push(button(this, 330, 420, 200, 48, 'Отмена', () => this.showSlots('new')));
  }

  newGame(slot) {
    startNewGame(slot);
    saveGame();
    goTo(this, 'Story', { bg: 'bg_ferryman', script: 'ferry', next: 'Dock' });
  }

  loadSlot(slot) {
    if (!loadGame(slot)) return;
    // Пролог не сохраняется посередине: загрузка всегда возвращает на остров.
    goTo(this, G.s.night === 0 && !G.s.flags.prologueSea ? 'Dock' : 'Hub');
  }
}
