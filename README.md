# AURBRUNE — сайт бренда и фотореалистичный конфигуратор

Версия R7 объединяет главную страницу AURBRUNE и редактор отделок в одном статическом приложении:

- `/` — главная страница бренда и коллекций;
- `/configurator/brune-01/` — канонический адрес конфигуратора BRUNE 01;
- старые ссылки вида `/?product=...&view=...` продолжают открывать конфигуратор с сохранённым состоянием;
- `public/collections/index.json` — расширяемый реестр коллекций и предметов;
- `public/content/site.json` — контент главной страницы;
- `src/entry.js` — маршрутизация между сайтом и редактором;
- `src/home.js` и `src/home.css` — главная страница и её интерактивные сценарии.

Главная уже рассчитана на несколько линий: опубликованную `BRUNE 01`, экспериментальную `BRASS 02` и будущую `NOCTE 03`. Новые коллекции подключаются через реестр, без переделки общей архитектуры.

Единый фотореалистичный конфигуратор девяти товарных семейств Collection 01. Frontend читает `/collections/collection_01/manifest.json`, строит карточки изделий и показывает только те отделки и сцены, которые применимы к конкретному продукту. Все девять предметных сцен и семь интерьерных сцен имеют статус `READY`.

> **VISUAL_CONFIGURATION** — конфигуратор полностью работает как инструмент выбора дизайна и отделок. Изображения не заменяют физические образцы, утверждённый слэб камня, рабочую конструкторскую документацию, BOM, расчёт цены или разрешение на изготовление.

## Архитектура

- `src/entry.js` — выбор главной страницы или конфигуратора по маршруту и legacy-параметрам;
- `src/home.js` и `src/home.css` — data-driven главная страница AURBRUNE;
- `src/main.js` — каталог, маршрутизация, состояние продуктов, layered 2.5D compositor и embed API;
- `src/styles.css` — адаптивный премиальный интерфейс;
- `public/collections/index.json` — реестр коллекций, статусов и карточек предметов;
- `public/content/site.json` — тексты, материалы и этапы ателье;
- `public/collections/collection_01/manifest.json` — основной manifest коллекции;
- `public/collections/collection_01/products/` — генерируемые сцены, маски и варианты зон;
- `public/config/config.json` и `public/layers/manifest.json` — legacy fallback буфета;
- `dist/` — production-сборка.

Папки `public/collections` и `public/layers` создаются отдельным детерминированным pipeline. Их нельзя вручную исправлять внутри frontend-задачи.

Приложение статическое. Node.js нужен только для сборки:

```powershell
npm ci
npm run dev
npm run build
```

Production-файлы появляются в `dist/`.

## Изделия

Manifest содержит девять актуальных `productId`; для ревизионных изделий отдельно сохраняется стабильный `familyId`:

- `AUR-SID-01-R1` (`familyId: AUR-SID-01`) — буфет;
- `AUR-COF-01` — журнальный стол;
- `AUR-SHL-01` — стеллаж;
- `AUR-CNS-01` — консоль;
- `AUR-BED-01` — кровать;
- `AUR-BST-01` — прикроватные тумбы;
- `AUR-SDT-01-RF` (`familyId: AUR-SDT-01`) — усиленный приставной столик;
- `AUR-DIN-TBL-01` — обеденный стол;
- `AUR-DIN-CHR-01` — обеденный стул.

Имя, категория, описание, размеры, ревизия, готовность, блокировки, сцены, группы материалов, defaults и presets всегда берутся из manifest. Frontend не обещает одинаковую матрицу для разных изделий.

## Manifest Collection 01

Основной контракт имеет `schemaVersion: 2.0.0`:

```json
{
  "schemaVersion": "2.0.0",
  "collectionId": "FUR-AUR-COL01",
  "collectionName": "AURBRUNE / Quiet Monumentality",
  "status": "VISUAL_DEMO_NOT_FOR_ORDER",
  "catalogOrder": ["AUR-SID-01-R1", "AUR-COF-01"],
  "products": {
    "AUR-COF-01": {
      "productId": "AUR-COF-01",
      "revisionId": null,
      "name": "Журнальный стол AURBRUNE",
      "category": { "code": "TABLE/COFFEE_TABLE", "label": "Столы · Журнальные" },
      "description": "…",
      "dimensions": {
        "status": "DRAFT",
        "display": "1200 × 750 × 370 мм",
        "widthMm": 1200,
        "depthMm": 750,
        "heightMm": 370
      },
      "status": "LAYER_DEMO_READY",
      "availability": {
        "catalog": true,
        "configurator": {
          "enabled": true,
          "readyGroups": ["BODY", "METAL", "STONE"],
          "pendingGroups": []
        },
        "order": { "enabled": false, "reason": "NOT_PRODUCTION_APPROVED" }
      },
      "scenes": {},
      "optionGroups": {},
      "defaults": {},
      "presets": [],
      "blockers": []
    }
  }
}
```

Буфет сохраняет внешний проверенный layered manifest через:

```json
{ "manifestReference": "../../layers/manifest.json" }
```

Если collection manifest временно недоступен, frontend открывает legacy `/config/config.json`. Ссылка старого формата без `product` по-прежнему выбирает `AUR-SID-01`.

## Сцены

Роли сцен:

- `PRODUCT` — предметный ракурс;
- `INTERIOR_SINGLE` — отдельный интерьер изделия;
- `INTERIOR_GROUP` — групповой интерьер коллекции.

Переключатель «Предмет / В интерьере» не меняет выбранные отделки. Для интерьера сначала используется доступная `INTERIOR_SINGLE`, затем `INTERIOR_GROUP`. Интерьерные групповые сцены синхронно применяют выбранные материалы к предметам коллекции, сохраняя каноническую камеру и фон.

У буфета `AUR-SID-01-R1` и прикроватных тумб `AUR-BST-01` доступны `H0`, круглые `HR` и скобы `HB`, а также независимые отделки ручек `HF01–HF09` за исключением неподтверждённой `HF03`. Для спальни H0/HR/HB собираются только из локальных зарегистрированных ROI двух фасадов; изменения вне этих ROI отсутствуют.

Каждая сцена содержит собственные registered assets:

```json
{
  "sceneId": "SCN-AUR-COF-01-PRODUCT",
  "role": "PRODUCT",
  "status": "READY",
  "canvas": { "width": 1536, "height": 1024, "colorSpace": "sRGB", "format": "PNG_RGBA" },
  "registration": { "mode": "PIXEL_LOCKED", "x": 0, "y": 0, "scale": 1, "rotationDeg": 0 },
  "assets": {
    "background": { "src": "products/AUR-COF-01/SCN-PRODUCT-01/background.png" },
    "base": { "src": "products/AUR-COF-01/SCN-PRODUCT-01/base.png" }
  },
  "compositingOrder": ["background", "base", "BODY", "METAL", "STONE"]
}
```

Все `src` в collection manifest относительны к `/collections/collection_01/`.

## Группы опций

Frontend знает шесть типов зон:

- `BODY`;
- `METAL`;
- `STONE`;
- `HANDLE` — геометрия плюс независимая отделка;
- `UPHOLSTERY`;
- `GLASS`.

Группа отображается как управление только при `READY`, наличии слоя в текущей сцене и как минимум двух реально доступных вариантах. `FIXED` и единственный доступный вариант показываются как неизменяемое свойство, `N_A` скрывается. Внутренние `note`, blockers и инженерные статусы не выводятся в клиентский интерфейс; публично показываются только `customerNote`/`displayNote` либо нейтральный текст.

Пример READY-группы:

```json
{
  "id": "BODY",
  "status": "READY",
  "note": "Детерминированная визуальная замена",
  "options": {
    "B01": {
      "code": "B01",
      "label": "Орех натуральный",
      "enabled": true,
      "asset": {
        "src": "products/AUR-COF-01/SCN-PRODUCT-01/zones/BODY/B01.png",
        "width": 1536,
        "height": 1024,
        "sha256": "…"
      }
    }
  }
}
```

HANDLE использует `geometries.H0/HR/HB.options.HFxx`. `H0` всегда формирует `HF00` и не загружает handle-слой. Недоступные M03/HF03 остаются disabled до утверждения образцов SS-04.

## Требования к layered assets

- 8-bit PNG RGBA, sRGB;
- размер строго соответствует `scene.canvas`;
- одинаковая камера, crop и pixel origin внутри одной сцены;
- `registration.mode = PIXEL_LOCKED`, без trim и EXIF-поворота;
- background может быть непрозрачным, остальные слои сохраняют alpha;
- тени, отражения и AO не должны дублироваться в нескольких слоях;
- натуральный рисунок дерева и камня репрезентативен, но не фиксирует конкретный лист или слэб.

Frontend предварительно загружает весь новый stack и заменяет его атомарно. При ошибке используется только канонический `assets.background` этой же сцены; `sourceImage` остаётся резервом для старого контракта. Подмена интерьерной сцены предметным кадром запрещена.

## URL и обратная совместимость

Полная ссылка:

```text
?product=AUR-SID-01-R1&view=product&b=B01&m=M06&s=S02&h=HR&hf=HF06
```

Параметры:

- `product` — стабильный productId;
- `view=product|interior` — ракурс;
- `b`, `m`, `s` — основные материалы;
- `h`, `hf` — геометрия и отделка ручек; для fixed-scene вариантов используется только `h`;
- `u` — обивка;
- `g` — стекло;
- `embed=1` — режим встраивания.

Старые ссылки вида `?b=B01&m=M06&s=S02&h=HR&hf=HF06`, а также alias `product=AUR-SID-01`, продолжают открывать актуальную ревизию буфета.

## Embed и postMessage

В embed-режиме каталог остаётся доступен внутри панели. Событие отправляется только на точный `parentOrigin`, присутствующий в allowlist конфигурации; `*` не используется.

```js
window.addEventListener('message', (event) => {
  if (event.origin !== 'https://demo.example.ru') return;
  if (event.data?.type !== 'aurbrune:configuration-change') return;

  console.log(event.data.productId, event.data.configurationId, event.data.values, event.data.view);
});
```

Событие содержит `collectionId`, `productId`, `revisionId`, `configurationId`, текущие значения и ракурс.

## Добавление изделия

1. Добавить product в `products` и stable ID в `catalogOrder`.
2. Заполнить category, description, dimensions, status и availability.
3. Добавить предметную сцену и, если она реально существует, интерьерную.
4. Указать для каждой группы точный status и note.
5. Добавить defaults и только совместимые presets.
6. Выпустить registered assets через генератор.
7. Провести manifest/path/hash QA.
8. Проверить прямую URL-ссылку, reset, share, compare и embed event.

Требования к встраиванию описаны в [INTEGRATION_TZ.md](./INTEGRATION_TZ.md), публикация и rollback — в [DEPLOYMENT.md](./DEPLOYMENT.md), фактическая приёмка текущего выпуска — в [RELEASE_ACCEPTANCE_2026-07-21_SITE_R7.md](./RELEASE_ACCEPTANCE_2026-07-21_SITE_R7.md).
#   A U R B R U N E  
 #   A U R B R U N E  
 #   A U R B R U N E  
 