import { defineNamespace } from '../../core/i18n';

/** "measure" namespace — all user-visible strings of this feature (uz is the source of truth). */
export const measureI18n = defineNamespace('measure', {
  uz: {
    title: 'Aqlli metr',
    arReady: 'AR oʻlchash tayyor. Rejimni tanlang.',
    arUnavailable: 'Bu qurilmada AR oʻlchash mavjud emas (ARCore yoʻq yoki ilova brauzerda ochilgan). Qoʻlda oʻlchang.',
    arInstall: 'AR uchun Google Play Services for AR kerak.', install: 'ARCore oʻrnatish', quickScan: 'Xonani tezkor skanerlash (ARCoreʼsiz)',
    manual: 'Qoʻlda kiritish', list: 'Saqlangan oʻlchamlar', save: 'Saqlash', name: 'Nomi', defaultName: 'Oʻlcham',
    mode: { distance: 'Masofa', polyline: 'Siniq chiziq', area: 'Maydon', height: 'Balandlik', room: 'Xona' },
    kind: { distance: 'Masofa', height: 'Balandlik', area: 'Maydon', volume: 'Hajm', opening: 'Proyom', polyline: 'Siniq chiziq', room: 'Xona' },
    length: 'Uzunlik', width: 'Eni', heightField: 'Balandlik', area: 'Maydon', volume: 'Hajm', accuracy: 'Aniqlik ±{value} sm',
    result: 'Natija', method: { ar: 'AR', manual: 'Qoʻlda' },
    empty: 'Hali oʻlcham saqlanmagan', emptyHint: 'AR yoki qoʻlda oʻlchang va saqlang.',
    deleteTitle: 'Oʻlchamni oʻchirish?',
  },
  ru: {
    title: 'Умный метр',
    arReady: 'AR-измерение готово. Выберите режим.',
    arUnavailable: 'AR-измерение недоступно на этом устройстве (нет ARCore или приложение открыто в браузере). Измерьте вручную.',
    arInstall: 'Для AR нужны Google Play Services for AR.', install: 'Установить ARCore', quickScan: 'Быстрый скан комнаты (без ARCore)',
    manual: 'Ввести вручную', list: 'Сохранённые замеры', save: 'Сохранить', name: 'Название', defaultName: 'Замер',
    mode: { distance: 'Расстояние', polyline: 'Ломаная', area: 'Площадь', height: 'Высота', room: 'Комната' },
    kind: { distance: 'Расстояние', height: 'Высота', area: 'Площадь', volume: 'Объём', opening: 'Проём', polyline: 'Ломаная', room: 'Комната' },
    length: 'Длина', width: 'Ширина', heightField: 'Высота', area: 'Площадь', volume: 'Объём', accuracy: 'Точность ±{value} см',
    result: 'Результат', method: { ar: 'AR', manual: 'Вручную' },
    empty: 'Замеров пока нет', emptyHint: 'Измерьте через AR или вручную и сохраните.',
    deleteTitle: 'Удалить замер?',
  },
  en: {
    title: 'Smart meter',
    arReady: 'AR measuring is ready. Choose a mode.',
    arUnavailable: 'AR measuring is not available on this device (no ARCore, or the app runs in a browser). Measure manually.',
    arInstall: 'AR needs Google Play Services for AR.', install: 'Install ARCore', quickScan: 'Quick room scan (no ARCore)',
    manual: 'Enter manually', list: 'Saved measurements', save: 'Save', name: 'Name', defaultName: 'Measurement',
    mode: { distance: 'Distance', polyline: 'Polyline', area: 'Area', height: 'Height', room: 'Room' },
    kind: { distance: 'Distance', height: 'Height', area: 'Area', volume: 'Volume', opening: 'Opening', polyline: 'Polyline', room: 'Room' },
    length: 'Length', width: 'Width', heightField: 'Height', area: 'Area', volume: 'Volume', accuracy: 'Accuracy ±{value} cm',
    result: 'Result', method: { ar: 'AR', manual: 'Manual' },
    empty: 'No measurements yet', emptyHint: 'Measure with AR or manually and save.',
    deleteTitle: 'Delete measurement?',
  },
});
