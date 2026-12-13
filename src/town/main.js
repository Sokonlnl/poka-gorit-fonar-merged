import { BootScene } from './scenes/BootScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { StoryScene } from './scenes/StoryScene.js';
import { HubScene } from './scenes/HubScene.js';
import { PlaceScene } from './scenes/PlaceScene.js';
import { DockScene } from './scenes/DockScene.js';
import { VoyageScene } from './scenes/VoyageScene.js';
import { JournalScene } from './scenes/JournalScene.js';
import { G } from './game/state.js';
import { VIEW, RENDER_SCALE } from './config.js';

// Canvas в RENDER_SCALE раз плотнее логического кадра; камеры сцен
// увеличены на столько же, так что игровые координаты остаются 1280×720.
const game = new Phaser.Game({
  type: Phaser.WEBGL,
  parent: 'game',
  width: VIEW.width * RENDER_SCALE,
  height: VIEW.height * RENDER_SCALE,
  backgroundColor: '#030406',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  // Правая кнопка мыши поворачивает вещи в трюме — меню браузера не нужно.
  disableContextMenu: true,
  scene: [BootScene, MenuScene, StoryScene, HubScene, PlaceScene, DockScene, VoyageScene, JournalScene],
});

// Ссылка на игру для отладки из консоли браузера.
window.__game = game;
window.__G = G;

