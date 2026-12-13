import type { Expedition } from '@app/voyage';
import type { Action } from '@game/input/keymap';
import { h } from '../dom';

export class VoyageBar {
  readonly el: HTMLElement;
  private readonly health = h('span');
  private readonly oil = h('button');
  private readonly repair = h('button');
  private readonly dock = h('button', {}, 'На пристань');
  private readonly marker = h('span.voyage__marker');
  private lastHp = -1;

  constructor(private readonly trip: Expedition, press: (a: Action) => () => void) {
    const { model } = trip;
    this.oil.onclick = press('oil');
    this.repair.onclick = press('repair');
    this.dock.onclick = () => { if (!model.paused) model.sea.dock(); };
    this.el = h('div.voyage', {}, this.marker,
      h('div.voyage__tools', {}, this.health, this.oil, this.repair,
        h('button', { onclick: press('journal') }, 'J · Журнал'), this.dock));
    const refresh = () => {
      const count = (id: string) => model.hold.items.filter((item) => item.fishId === id).length;
      this.oil.textContent = 'E · Масло ×' + count('oil');
      this.repair.textContent = 'F · Доски ×' + count('planks');
    };
    model.hold.onChange(refresh);
    refresh();
  }

  update(): void {
    const { model, hp, maxHp, target } = this.trip;
    if (hp !== this.lastHp) {
      this.health.textContent = 'Корпус ' + hp + '/' + maxHp;
      this.health.classList.toggle('is-low', hp < maxHp * 0.3);
      this.lastHp = hp;
    }
    if (this.dock.hidden === model.sea.canDock) this.dock.hidden = !model.sea.canDock;
    if (target) {
      const { boat } = model.sea;
      const dx = target.x - boat.x;
      const dy = target.y - boat.y;
      const direction = '→↘↓↙←↖↑↗'[(8 + Math.round(Math.atan2(dy, dx) * 4 / Math.PI)) % 8];
      const name = model.content.findings.find((f) => f.id === target.id)?.title;
      const label = direction + '  ' + name + ' · ' + Math.round(Math.hypot(dx, dy) / model.balance.world.pxPerMeter) + ' м';
      if (this.marker.textContent !== label) this.marker.textContent = label;
    } else if (this.marker.textContent) this.marker.textContent = '';
  }
}
