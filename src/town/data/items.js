// Снаряжение и находки, которые лежат в трюме (docs/design/fishing.md, раздел 3).
// icon — ключ текстуры, которую рисует src/ui/icons.js.
// story — сюжетный предмет: не продаётся, не выбрасывается, не теряется при поломке.
export const ITEMS = {
  rod_1: { name: 'Удочка', w: 3, h: 1, icon: 'icon_rod_1', desc: 'Старая, но держит.' },
  rod_2: { name: 'Удочка Миры', w: 3, h: 1, icon: 'icon_rod_2', desc: 'Тёмное дерево, латунь. Прощает неточную руку.' },
  oil: { name: 'Запасное масло', w: 2, h: 1, icon: 'icon_oil', desc: 'E — долить фонарь на минуту.' },
  planks: { name: 'Доски и смола', w: 2, h: 1, icon: 'icon_planks', desc: 'F — подлатать лодку, когда она стоит.' },
  note_1: { name: 'Записка Ивара', w: 1, h: 1, icon: 'icon_note', story: true, desc: 'Мокрая бумага, его почерк.' },
  note_2: { name: 'Записка Ивара', w: 1, h: 1, icon: 'icon_note', story: true, desc: 'Мокрая бумага, его почерк.' },
};

// Магазины среза. Улучшения после поломки лодки стоят полцены (boughtOnce).
// icon — картинка в строке лавки (src/ui/icons.js).
export const SHOP = {
  workshop: [
    { id: 'hull2', kind: 'upgrade', name: 'Киль и обшивка', price: 80, icon: 'icon_hull2',
      desc: 'Лодка быстрее и крепче. Можно выйти на Большую воду.' },
    { id: 'oil', kind: 'item', name: 'Запасное масло', price: 12, icon: 'icon_oil',
      desc: 'Пока маяк закрыт, масло продаёт Брюн.' },
    { id: 'planks', kind: 'item', name: 'Доски и смола', price: 15, icon: 'icon_planks', desc: 'Подлатать лодку в море.' },
  ],
  tackle: [
    { id: 'rod2', kind: 'upgrade', name: 'Удочка Миры', price: 70, icon: 'icon_rod_2', desc: 'Шире допуск, когда обводишь узор.' },
    { id: 'line', kind: 'upgrade', name: 'Крепкая леска', price: 35, icon: 'icon_line', desc: 'Узор тает медленнее, леска держит дольше.' },
  ],
};

/** Размер вещи в клетках с учётом поворота. */
export function sizeOf(def, rot) {
  return rot ? { w: def.h, h: def.w } : { w: def.w, h: def.h };
}
