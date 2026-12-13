// Логический кадр: всё в игре (позиции, размеры, радиусы) считается в этих единицах.
export const VIEW = { width: 1280, height: 720 };

// Во сколько раз canvas плотнее логического кадра. На Retina-экране кадр 1280×720
// растягивается браузером в 2–2,5 раза и мылится, поэтому рисуем сразу в 2 раза
// плотнее (на обычном большом мониторе — в 1,5). Выше 2 — лишняя нагрузка.
const deviceWidth = window.innerWidth * (window.devicePixelRatio || 1);
export const RENDER_SCALE = Math.min(2, Math.max(1, Math.round((deviceWidth / VIEW.width) * 4) / 4));

// Игровые константы. Всё, что нужно подкрутить при балансе, — здесь.
// Подробности и смысл чисел — docs/design/*.md.
export const CONFIG = {
  // Карта моря: остров внизу, море уходит на север (docs/design/world.md).
  world: { width: 6000, height: 7000 },
  dockPos: { x: 3000, y: 6400 },
  // Где начинается берег острова (по y), до волнистого края.
  coastY: 6560,

  // Зоны — по расстоянию от пристани.
  zones: { shallows: 1500, open: 3500, fogEdge: 4200 },

  // Сколько секунд горит полный фонарь в начале игры.
  lanternSeconds: 180,
  prologueLanternSeconds: 90,
  warnSeconds: 30,
  oilCanSeconds: 60,

  boat: {
    length: 168, // длина лодки в мире, px
    accel: 70,
    reverseAccel: 40,
    maxReverse: 40,
    turnRate: 1.6, // рад/с
    waterDrag: 0.55,
    radius: 42, // для столкновений
  },
  // Корпуса лодки: скорость и прочность. Корпус II открывает Большую воду.
  hulls: {
    1: { name: 'Скорлупа', maxSpeed: 90, hp: 100 },
    2: { name: 'Скорлупа с килем', maxSpeed: 120, hp: 140 },
  },

  dock: {
    width: 320, // ширина причала в мире, px
    lightRadius: 170,
    refuelRadius: 260,
    refuelPerSecond: 0.06, // доля фонаря в секунду — медленно
  },

  // Рыбалка
  fishing: {
    castRange: 190, // насколько близко к месту надо остановиться
    stopSpeed: 14, // ниже этой скорости лодка считается остановленной
    patternSize: 165, // половина размера фигуры узора, логических px (крупно — камера при ловле приближена)
    corridor: 30, // допуск от линии, px (растёт вместе с узором)
    biteMin: 1.0,
    biteMax: 2.4,
  },

  // Нижний
  creature: {
    strikeWarn: 1.2, // сколько секунд видны пузыри перед ударом
    strikeDamage: 15,
    strikeEvery: [8, 15], // интервал между ударами в темноте, с
    stillMultiplier: 3, // «не стой в темноте на одном месте»
  },

  economy: {
    boatPrice: 120,
    debtCap: 300,
    upgradeDebtLimit: 150,
    housePrice: 300,
    repairPerHp: 1,
  },

  // Допуск при вырезании светлого фона с концепт-листов.
  keyTolerance: 30,
};
