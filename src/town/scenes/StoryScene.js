import { VIEW } from '../config.js';
import { SCRIPTS } from '../data/story.js';
import { setupCamera, cover, goTo } from '../ui/common.js';
import { talk } from '../ui/Dialogue.js';

/**
 * Сцена-картинка с разговором: паром, поломка лодки.
 * data: { bg, script (ключ SCRIPTS или массив шагов), vars, next, nextData, onAct }
 */
export class StoryScene extends Phaser.Scene {
  constructor() {
    super('Story');
  }

  create(data) {
    setupCamera(this, true);
    this._leaving = false;
    const cam = this.cameras.main;
    cam.fadeIn(900, 0, 0, 0);

    const bg = cover(this.add.image(0, 0, data.bg || 'hub')).setTint(0x9aa0a8);
    // Медленный наезд камеры на картинку.
    this.tweens.add({ targets: bg, scale: bg.scale * 1.06, duration: 30000, ease: 'Sine.easeInOut' });
    const shade = this.add.graphics();
    shade.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.35, 0.35, 0.1, 0.1);
    shade.fillRect(0, 0, VIEW.width, VIEW.height);

    const steps = Array.isArray(data.script) ? data.script : SCRIPTS[data.script];
    this.time.delayedCall(700, () => {
      talk(this, steps, {
        vars: data.vars,
        onAct: data.onAct,
        onEnd: () => goTo(this, data.next || 'Hub', data.nextData),
      });
    });
  }
}
