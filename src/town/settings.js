// Все настройки визуала в одном месте. Меняются панелью (G) и клавишами,
// сохраняются в браузере. Чтобы закрепить подобранные значения как
// стандартные, скопируйте их кнопкой в панели и перенесите в DEFAULTS.
export const DEFAULTS = {
  // Кадр
  filter: true,
  // Масляный мазок поверх всего кадра размывает детали. В Disco Elysium
  // живописность — в самих нарисованных ассетах, а кадр остаётся чётким.
  oil: false,
  oilRadius: 2,
  exposure: 1.0,
  saturation: 0.6,
  contrast: 1.12,
  shadowTint: '#d1f2ff',
  highlightTint: '#ffedbd',
  highlightStrength: 0.45,
  canvas: 0.07,
  grain: 0.045,
  vignette: 0.6,

  // Ночь и фонарь
  darkness: 0.93,
  darkColor: '#04070b',
  lightRadiusMax: 360,
  lightRadiusMin: 120,
  lanternTint: '#ffc98c',
  glowColor: '#ffa648',
  glowStrength: 0.08,

  // Вода
  // Море рисуется шейдером мазками (src/fx/water.js).
  waveScale: 1, // размер волн (множитель)
  waterSpeed: 1,
  waveSwell: 1, // сила зыби, которая катится по воде
  waterCrest: 1, // светлые гребни
  waterFoam: 1, // пена на гребнях
  waterShadows: 0.6, // тени под водой
  waterDeep: '#06131a',
  waterMid: '#12373e',
  waterLight: '#21605e',
  waterCrestColor: '#7ccbb8',
  waterFoamColor: '#e2f5ee',
  waterVariation: 0.18, // крупные пятна яркости против повтора
  waterTint: '#ffffff',
  waterBrightness: 1.0,
  spotColor: '#d8e6dc',

  // Волны от лодки
  wakeStrength: 1.0,
  wakeSpread: 0.35, // половина угла клина, радианы (~20°)
  wakeLife: 3.2, // сколько секунд живёт гребень
  wakeColor: '#d6e8e0',

  // Проверка ассетов
  dropKeyOut: true,
  propSize: 260,

  // Отладка
  infiniteFuel: false,
  showHelp: true,
};

const STORAGE_KEY = 'fonar.visual.v2';
// Из прошлой версии переносим всё, кроме мазка: его стандарт поменялся.
const LEGACY_KEY = 'fonar.visual.v1';
const LEGACY_SKIP = ['oil', 'oilRadius'];

function load() {
  const s = { ...DEFAULTS };
  try {
    let saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!saved) {
      saved = JSON.parse(localStorage.getItem(LEGACY_KEY) || '{}');
      for (const k of LEGACY_SKIP) delete saved[k];
    }
    for (const k of Object.keys(DEFAULTS)) {
      if (k in saved && typeof saved[k] === typeof DEFAULTS[k]) s[k] = saved[k];
    }
  } catch (e) {
    // Хранилище недоступно — работаем со стандартными значениями.
  }
  return s;
}

export const settings = load();

export function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (e) {
    // Не сохранилось — не страшно, настройки живут до перезагрузки.
  }
}

export function resetSettings() {
  Object.assign(settings, DEFAULTS);
  saveSettings();
}

/** Только визуальные значения, без отладочных флагов, — для копирования. */
export function exportSettings() {
  const { infiniteFuel, showHelp, ...visual } = settings;
  return JSON.stringify(visual, null, 2);
}

export const hexToInt = (hex) => parseInt(hex.slice(1), 16);
export const hexToRgb = (hex) => {
  const n = hexToInt(hex);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
