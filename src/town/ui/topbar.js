import { VIEW } from '../config.js';
import { G } from '../game/state.js';
import { text, COLORS } from './common.js';

/** Верхняя строка на острове: ночь, деньги, долги. Возвращает функцию обновления. */
export function topBar(scene) {
  const g = scene.add.graphics().setDepth(800);
  g.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.8, 0.8, 0, 0);
  g.fillRect(0, 0, VIEW.width, 70);
  const left = text(scene, 24, 16, '', { fontSize: '20px', color: COLORS.warm }).setDepth(801);
  const right = text(scene, VIEW.width - 24, 18, '', { fontSize: '17px', color: COLORS.dim }).setOrigin(1, 0).setDepth(801);
  const update = () => {
    const s = G.s;
    left.setText(`${s.night === 0 ? 'Пролог' : `Ночь ${s.night}`}   ·   ${s.money} крон`);
    right.setText(`Долг Брюну: ${s.debtBrun}   ·   За дом Агате: ${s.houseDebt}   ·   J — журнал`);
  };
  update();
  return update;
}

/** Открыть журнал поверх сцены (J). */
export function bindJournal(scene) {
  scene.input.keyboard.on('keydown-J', () => openJournal(scene));
}

export function openJournal(scene) {
  if (scene.scene.isActive('Journal')) return;
  scene.scene.pause();
  scene.scene.launch('Journal', { from: scene.scene.key });
}
