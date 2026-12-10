import { defineNamespace } from '../../core/i18n';

export const calcI18n = defineNamespace('calc', {
  uz: {
    title: 'Usta PRO', saved: 'Saqlangan hisob-kitoblar', search: 'Kalkulyator qidirish',
    categories: { walls: 'Devor va bloklar', mixes: 'Beton va aralashmalar', finish: 'Pardoz', roof: 'Tom va izolyatsiya', geometry: 'Maydon/hajm', money: 'Xarajatlar', units: 'Birliklar' },
    calculate: 'Hisoblash', result: 'Natija', formula: 'Formula', parameters: 'Ishlatilgan parametrlar', save: 'Saqlash',
    addEstimate: 'Smetaga qoʻshish', addedEstimate: 'Smetaga qoʻshildi', share: 'Ulashish', recalculate: 'Qayta hisoblash',
    noResults: 'Natija yoʻq', invalid: 'Qiymatni tekshiring', noValue: 'Bu qiymatlar bilan natija chiqmaydi', savedOk: 'Hisob-kitob saqlandi',
    savedEmpty: 'Saqlangan hisob-kitoblar yoʻq', savedEmptyBody: 'Natija sahifasida “Saqlash” tugmasini bosing.', open: 'Ochish',
    names: { brick: 'Gʻisht', gasBlock: 'Gazoblok', foamBlock: 'Penoblok', cinderBlock: 'Shlakoblok', concrete: 'Beton hajmi', cement: 'Sement', sand: 'Qum', gravel: 'Shagʻal', tile: 'Kafel', laminate: 'Laminat', parquet: 'Parket', linoleum: 'Linoleum', paint: 'Boʻyoq', wallpaper: 'Oboy', drywall: 'Gipsokarton', plaster: 'Suvoq (gipsli)', plasterCement: 'Suvoq (sement-qumli)', putty: 'Shpaklyovka', roofing: 'Tom qoplamasi', insulation: 'Issiqlik izolyatsiyasi', foundation: 'Poydevor hajmi', wallArea: 'Devor maydoni', floorArea: 'Pol maydoni', ceilingArea: 'Shift maydoni', roomVolume: 'Xona hajmi', landArea: 'Yer maydoni', fence: 'Panjara', baseboard: 'Plintus', pipe: 'Quvur uzunligi', squareMeter: 'Kvadrat metr', cubicMeter: 'Kub metr', perimeter: 'Perimetr', materialCost: 'Material narxi', labor: 'Ustaning ish haqi', transport: 'Transport xarajatlari', converter: 'Oʻlchov birliklari' },
    fields: { length: 'Uzunlik', width: 'Kenglik', height: 'Balandlik', thickness: 'Qalinlik', count: 'Soni', waste: 'Zaxira', price: 'Narx', area: 'Maydon', rate: 'Stavka', days: 'Kunlar', workers: 'Ishchilar', distance: 'Masofa', trips: 'Reyslar', opening: 'Eshik/deraza maydoni', pitch: 'Nishab burchagi', coverage: 'Sarf (m²/L)', coats: 'Qatlamlar', perimeter: 'Xona perimetri', doors: 'Eshiklar eni (jami)' },
    out: { area: 'Maydon', volume: 'Hajm', length: 'Uzunlik', count: 'Soni', bags: 'Qoplar', weight: 'Ogʻirlik', liters: 'Hajm (litr)', rolls: 'Rulonlar', sheets: 'Listlar', sotix: 'Sotix', cost: 'Summa', posts: 'Ustunlar', feet: 'Fut', inches: 'Dyuym', centimeters: 'Santimetr', millimeters: 'Millimetr' },
  },
  ru: {
    title: 'Usta PRO', saved: 'Сохранённые расчёты', search: 'Поиск калькулятора',
    categories: { walls: 'Стены и блоки', mixes: 'Бетон и смеси', finish: 'Отделка', roof: 'Кровля и изоляция', geometry: 'Площадь/объём', money: 'Расходы', units: 'Единицы' },
    calculate: 'Рассчитать', result: 'Результат', formula: 'Формула', parameters: 'Параметры', save: 'Сохранить',
    addEstimate: 'Добавить в смету', addedEstimate: 'Добавлено в смету', share: 'Поделиться', recalculate: 'Пересчитать',
    noResults: 'Ничего не найдено', invalid: 'Проверьте значение', noValue: 'С этими значениями результат не получается', savedOk: 'Расчёт сохранён',
    savedEmpty: 'Сохранённых расчётов нет', savedEmptyBody: 'Нажмите «Сохранить» на странице результата.', open: 'Открыть',
    names: { brick: 'Кирпич', gasBlock: 'Газоблок', foamBlock: 'Пеноблок', cinderBlock: 'Шлакоблок', concrete: 'Объём бетона', cement: 'Цемент', sand: 'Песок', gravel: 'Щебень', tile: 'Плитка', laminate: 'Ламинат', parquet: 'Паркет', linoleum: 'Линолеум', paint: 'Краска', wallpaper: 'Обои', drywall: 'Гипсокартон', plaster: 'Штукатурка (гипсовая)', plasterCement: 'Штукатурка (цементно-песчаная)', putty: 'Шпаклёвка', roofing: 'Кровельное покрытие', insulation: 'Теплоизоляция', foundation: 'Объём фундамента', wallArea: 'Площадь стен', floorArea: 'Площадь пола', ceilingArea: 'Площадь потолка', roomVolume: 'Объём комнаты', landArea: 'Площадь участка', fence: 'Забор', baseboard: 'Плинтус', pipe: 'Длина труб', squareMeter: 'Квадратный метр', cubicMeter: 'Кубический метр', perimeter: 'Периметр', materialCost: 'Стоимость материала', labor: 'Оплата мастера', transport: 'Транспортные расходы', converter: 'Единицы измерения' },
    fields: { length: 'Длина', width: 'Ширина', height: 'Высота', thickness: 'Толщина', count: 'Количество', waste: 'Запас', price: 'Цена', area: 'Площадь', rate: 'Ставка', days: 'Дни', workers: 'Рабочие', distance: 'Расстояние', trips: 'Рейсы', opening: 'Площадь дверей/окон', pitch: 'Угол наклона', coverage: 'Расход (м²/л)', coats: 'Слои', perimeter: 'Периметр комнаты', doors: 'Ширина дверей (сумма)' },
    out: { area: 'Площадь', volume: 'Объём', length: 'Длина', count: 'Количество', bags: 'Мешки', weight: 'Вес', liters: 'Объём (литры)', rolls: 'Рулоны', sheets: 'Листы', sotix: 'Сотки', cost: 'Сумма', posts: 'Столбы', feet: 'Футы', inches: 'Дюймы', centimeters: 'Сантиметры', millimeters: 'Миллиметры' },
  },
  en: {
    title: 'Usta PRO', saved: 'Saved calculations', search: 'Search calculator',
    categories: { walls: 'Walls and blocks', mixes: 'Concrete and mixes', finish: 'Finishing', roof: 'Roof and insulation', geometry: 'Area/volume', money: 'Costs', units: 'Units' },
    calculate: 'Calculate', result: 'Result', formula: 'Formula', parameters: 'Used parameters', save: 'Save',
    addEstimate: 'Add to estimate', addedEstimate: 'Added to estimate', share: 'Share', recalculate: 'Recalculate',
    noResults: 'No results', invalid: 'Check the value', noValue: 'These values give no result', savedOk: 'Calculation saved',
    savedEmpty: 'No saved calculations', savedEmptyBody: 'Tap “Save” on a result page.', open: 'Open',
    names: { brick: 'Brick', gasBlock: 'Aerated block', foamBlock: 'Foam block', cinderBlock: 'Cinder block', concrete: 'Concrete volume', cement: 'Cement', sand: 'Sand', gravel: 'Gravel', tile: 'Tile', laminate: 'Laminate', parquet: 'Parquet', linoleum: 'Linoleum', paint: 'Paint', wallpaper: 'Wallpaper', drywall: 'Drywall', plaster: 'Plaster (gypsum)', plasterCement: 'Plaster (cement-sand)', putty: 'Putty', roofing: 'Roofing', insulation: 'Insulation', foundation: 'Foundation volume', wallArea: 'Wall area', floorArea: 'Floor area', ceilingArea: 'Ceiling area', roomVolume: 'Room volume', landArea: 'Land area', fence: 'Fence', baseboard: 'Baseboard', pipe: 'Pipe length', squareMeter: 'Square meter', cubicMeter: 'Cubic meter', perimeter: 'Perimeter', materialCost: 'Material cost', labor: 'Labor cost', transport: 'Transport costs', converter: 'Unit converter' },
    fields: { length: 'Length', width: 'Width', height: 'Height', thickness: 'Thickness', count: 'Count', waste: 'Reserve', price: 'Price', area: 'Area', rate: 'Rate', days: 'Days', workers: 'Workers', distance: 'Distance', trips: 'Trips', opening: 'Door/window area', pitch: 'Roof pitch', coverage: 'Coverage (m²/L)', coats: 'Coats', perimeter: 'Room perimeter', doors: 'Door widths (total)' },
    out: { area: 'Area', volume: 'Volume', length: 'Length', count: 'Count', bags: 'Bags', weight: 'Weight', liters: 'Volume (liters)', rolls: 'Rolls', sheets: 'Sheets', sotix: 'Sotix', cost: 'Amount', posts: 'Posts', feet: 'Feet', inches: 'Inches', centimeters: 'Centimeters', millimeters: 'Millimeters' },
  },
});
