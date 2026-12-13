import { VIEW, RENDER_SCALE as RS } from '../config.js';
import { FISH } from '../data/fish.js';
import { GradePipeline } from '../fx/GradePipeline.js';
import { makeIcons } from '../ui/icons.js';
import { makeRadialTexture } from '../util/textures.js';
import { setupCamera, text, COLORS, loadFonts } from '../ui/common.js';

// Загружает все картинки среза и готовит общие текстуры.
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    setupCamera(this);
    this.fontsReady = loadFonts();
    const bar = this.add.graphics();
    const label = text(this, VIEW.width / 2, VIEW.height / 2 - 30, 'Фитиль занимается…', { color: COLORS.dim, fontStyle: 'italic' }).setOrigin(0.5);
    this.load.on('progress', (v) => {
      bar.clear();
      bar.fillStyle(0x2a1d16, 1).fillRect(VIEW.width / 2 - 160, VIEW.height / 2, 320, 6);
      bar.fillStyle(0xf2b766, 1).fillRect(VIEW.width / 2 - 160, VIEW.height / 2, 320 * v, 6);
    });
    this.load.on('complete', () => label.destroy());

    // Трюм: доски под сеткой и монеты на плашке с деньгами (макет Figma «invent»).
    this.load.image('ui_inv_wood', 'town/assets/ui/inventory_wood.jpg');
    this.load.svg('ui_coins', 'town/assets/ui/coins.svg', { scale: 0.8 * RS });

    // Остров и сцены
    this.load.image('hub', 'town/assets/source/town/hub_night.webp');
    // Фоны внутри зданий (маяка пока нет — там остаётся вид острова).
    this.load.image('bg_place_house', 'town/assets/source/places/house.webp');
    this.load.image('bg_place_workshop', 'town/assets/source/places/workshop.webp');
    this.load.image('bg_place_market', 'town/assets/source/places/market.webp');
    this.load.image('bg_place_tackle', 'town/assets/source/places/tackle.webp');
    this.load.image('bg_ferryman', 'town/assets/source/characters/ferryman.webp');
    this.load.image('bg_ivar_boat', 'town/assets/source/characters/ivar_boat.webp');
    this.load.image('bg_nizhniy_1', 'town/assets/source/characters/nizhniy_1_lantern.webp');
    this.load.image('bg_nizhniy_2', 'town/assets/source/characters/nizhniy_2_shadow.webp');
    this.load.image('bg_nizhniy_3', 'town/assets/source/characters/nizhniy_3_rise.webp');

    // Портреты
    this.load.image('p_agata', 'town/assets/source/characters/agata.webp');
    this.load.image('p_brun', 'town/assets/source/characters/brun.webp');
    this.load.image('p_mira', 'town/assets/source/characters/mira.webp');
    this.load.image('p_lo', 'town/assets/source/characters/lo.webp');
    this.load.image('p_nils', 'town/assets/source/characters/nils.webp');

    // Рыбы: пути записаны в src/data/fish.js
    for (const f of FISH) this.load.image(`fish_${f.id}`, f.img);
  }

  create() {
    if (!this.renderer.pipelines.getPostPipeline('GradePipeline')) {
      this.renderer.pipelines.addPostPipeline('GradePipeline', GradePipeline);
    }
    makeIcons(this);
    makeRadialTexture(this, 'light', 512, [[0, 1], [0.4, 0.97], [0.7, 0.6], [0.88, 0.18], [1, 0]]);
    makeRadialTexture(this, 'glow', 256, [[0, 1], [0.35, 0.45], [1, 0]]);
    makeRadialTexture(this, 'dot', 32, [[0, 1], [0.6, 0.35], [1, 0]]);
    // Тексты диалогов растрируются при создании, поэтому ждём шрифты.
    this.fontsReady.then(() => this.scene.start('Menu'));
  }
}
