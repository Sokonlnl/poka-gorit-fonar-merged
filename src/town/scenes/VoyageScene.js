import { G, saveGame, syncVoyage, finishVoyage } from '../game/state.js';
import { talk } from '../ui/Dialogue.js';
import { BREAK_DETAILS, NOTES, SCRIPTS } from '../data/story.js';
import { ITEMS } from '../data/items.js';
import { QUESTS, questHint } from '../game/progress.js';
import { setupCamera, cover } from '../ui/common.js';

// У города и моря разные версии Phaser. Время и ввод в море принадлежат
// одному экземпляру Phaser 4, который живёт только на протяжении рейса.
export class VoyageScene extends Phaser.Scene {
  constructor() {
    super('Sea');
  }

  create() {
    setupCamera(this);
    cover(this.add.image(0, 0, 'hub')).setTint(0x333d49);
    saveGame();
    const frame = document.createElement('iframe');
    frame.title = 'Ночная рыбалка';
    frame.allowFullscreen = true;
    const gear = {};
    for (const [id, item] of Object.entries(ITEMS)) {
      gear[id] = {
        name: item.name,
        shape: Array(item.h).fill('#'.repeat(item.w)),
        image: this.textures.get(item.icon).getSourceImage().toDataURL(),
        protected: !!item.story || id.startsWith('rod_'),
      };
    }
    const start = structuredClone(G.s);
    let outcome;
    frame.voyage = {
      start, gear, notes: NOTES,
      quests: Object.fromEntries(Object.keys(QUESTS).map((id) => [id, { title: QUESTS[id].title, hint: questHint(id) }])),
      readNote: (id, resume) => {
        frame.style.visibility = 'hidden';
        window.focus();
        const image = cover(this.add.image(0, 0, 'bg_ivar_boat'));
        talk(this, id === 'note-1' ? SCRIPTS.note1Found : SCRIPTS.note2Found, {
          onEnd: () => {
            image.destroy();
            frame.style.visibility = 'visible';
            frame.contentWindow.focus();
            resume();
          },
        });
      },
      journal: (snapshot, resume) => {
        syncVoyage(snapshot);
        frame.style.visibility = 'hidden';
        window.focus();
        this.scene.launch('Journal', { from: 'Sea', onClose: () => {
          frame.style.visibility = 'visible';
          frame.contentWindow.focus();
          resume();
        } });
        this.scene.pause();
      },
      finish: (snapshot, reason) => {
        if (outcome) return;
        outcome = reason;
        finishVoyage(snapshot, reason);
      },
      leave: () => {
        if (outcome === 'lost') {
          const first = G.s.breaks === 1;
          const detail = BREAK_DETAILS[(G.s.breaks - 2) % BREAK_DETAILS.length];
          this.scene.start('Story', {
            bg: first ? 'bg_nizhniy_3' : 'bg_nizhniy_2',
            script: first ? 'breakFirst' : 'breakAgain',
            vars: { detail }, next: 'Hub',
            nextData: { toast: G.s.night === 0 ? 'Иди в дом Ивара, над обрывом.' : 'Брюн дал новую лодку в долг.' },
          });
        } else if (outcome === 'returned') {
          this.scene.start('Hub', { toast: G.s.night === 0
            ? 'Брюн забрал фонарь. Иди домой — крайний дом, над обрывом.'
            : 'Ты на берегу. Улов можно продать на рынке Агаты.' });
        } else {
          G.s = start;
          this.scene.start('Dock');
        }
      },
    };
    this.events.once('shutdown', () => {
      frame.remove();
      window.focus();
    });
    frame.src = './sea.html';
    frame.addEventListener('load', () => frame.contentWindow.focus());
    document.body.append(frame);
  }
}
