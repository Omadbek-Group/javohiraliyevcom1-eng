import { defineNamespace } from '../../core/i18n';

/** "materials" namespace — user-entered materials market (uz is the source of truth). */
export const materialsI18n = defineNamespace('materials', {
  uz: {
    title: 'Materiallar bozori', banner: 'Doʻkonlar bilan integratsiya hali yoʻq. Bu yerda faqat siz kiritgan materiallar va narxlar saqlanadi.',
    search: 'Nomi, ishlab chiqaruvchi yoki sotuvchi', all: 'Barchasi', add: 'Material qoʻshish', edit: 'Materialni tahrirlash',
    empty: 'Hali material yoʻq', emptyHint: 'Doʻkondagi narxlarni kiriting va solishtiring.', noPrice: 'Narx kiritilmagan',
    compare: 'Solishtirish ({n})', compareTitle: 'Solishtirish', compareHint: '2–3 ta materialni belgilang', select: 'Belgilash',
    cheapest: 'Eng arzon', priceDate: 'Narx yangilangan: {date}', notFound: 'Material topilmadi', deleteTitle: 'Materialni oʻchirish?',
    f: { name: 'Nomi', category: 'Turkum', unit: 'Oʻlchov birligi', price: 'Narx (soʻm, 1 birlik uchun)', size: 'Oʻlcham', manufacturer: 'Ishlab chiqaruvchi', seller: 'Sotuvchi / doʻkon', notes: 'Izoh' },
    err: { nameAndUnitRequired: 'Nomi va birligini kiriting', invalidPrice: 'Narx notoʻgʻri' },
    cat: { brick: 'Gʻisht', block: 'Blok', concrete: 'Beton', cement: 'Sement', sand: 'Qum', gravel: 'Shagʻal', rebar: 'Armatura', tile: 'Kafel', laminate: 'Laminat', parquet: 'Parket', linoleum: 'Linoleum', paint: 'Boʻyoq', wallpaper: 'Gulqogʻoz', drywall: 'Gipsokarton', plaster: 'Suvoq', putty: 'Shpaklyovka', roofing: 'Tom yopmasi', insulation: 'Issiqlik izolyatsiyasi', wood: 'Yogʻoch', metal: 'Metall', glass: 'Shisha', plumbing: 'Santexnika', electrical: 'Elektr', misc: 'Boshqa' },
  },
  ru: {
    title: 'Рынок материалов', banner: 'Интеграции с магазинами пока нет. Здесь хранятся только материалы и цены, введённые вами.',
    search: 'Название, производитель или продавец', all: 'Все', add: 'Добавить материал', edit: 'Редактировать материал',
    empty: 'Материалов пока нет', emptyHint: 'Введите цены из магазинов и сравните их.', noPrice: 'Цена не указана',
    compare: 'Сравнить ({n})', compareTitle: 'Сравнение', compareHint: 'Отметьте 2–3 материала', select: 'Отметить',
    cheapest: 'Дешевле всего', priceDate: 'Цена обновлена: {date}', notFound: 'Материал не найден', deleteTitle: 'Удалить материал?',
    f: { name: 'Название', category: 'Категория', unit: 'Единица измерения', price: 'Цена (сум за единицу)', size: 'Размер', manufacturer: 'Производитель', seller: 'Продавец / магазин', notes: 'Заметка' },
    err: { nameAndUnitRequired: 'Укажите название и единицу', invalidPrice: 'Неверная цена' },
    cat: { brick: 'Кирпич', block: 'Блок', concrete: 'Бетон', cement: 'Цемент', sand: 'Песок', gravel: 'Щебень', rebar: 'Арматура', tile: 'Плитка', laminate: 'Ламинат', parquet: 'Паркет', linoleum: 'Линолеум', paint: 'Краска', wallpaper: 'Обои', drywall: 'Гипсокартон', plaster: 'Штукатурка', putty: 'Шпаклёвка', roofing: 'Кровля', insulation: 'Утеплитель', wood: 'Дерево', metal: 'Металл', glass: 'Стекло', plumbing: 'Сантехника', electrical: 'Электрика', misc: 'Другое' },
  },
  en: {
    title: 'Materials market', banner: 'No store integration yet. Only materials and prices you enter are stored here.',
    search: 'Name, manufacturer or seller', all: 'All', add: 'Add material', edit: 'Edit material',
    empty: 'No materials yet', emptyHint: 'Enter store prices and compare them.', noPrice: 'No price entered',
    compare: 'Compare ({n})', compareTitle: 'Compare', compareHint: 'Select 2–3 materials', select: 'Select',
    cheapest: 'Cheapest', priceDate: 'Price updated: {date}', notFound: 'Material not found', deleteTitle: 'Delete material?',
    f: { name: 'Name', category: 'Category', unit: 'Unit', price: 'Price (UZS per unit)', size: 'Size', manufacturer: 'Manufacturer', seller: 'Seller / store', notes: 'Notes' },
    err: { nameAndUnitRequired: 'Enter a name and unit', invalidPrice: 'Invalid price' },
    cat: { brick: 'Brick', block: 'Block', concrete: 'Concrete', cement: 'Cement', sand: 'Sand', gravel: 'Gravel', rebar: 'Rebar', tile: 'Tile', laminate: 'Laminate', parquet: 'Parquet', linoleum: 'Linoleum', paint: 'Paint', wallpaper: 'Wallpaper', drywall: 'Drywall', plaster: 'Plaster', putty: 'Putty', roofing: 'Roofing', insulation: 'Insulation', wood: 'Wood', metal: 'Metal', glass: 'Glass', plumbing: 'Plumbing', electrical: 'Electrical', misc: 'Other' },
  },
});
