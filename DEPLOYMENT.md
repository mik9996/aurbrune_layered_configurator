# Развёртывание и откат

## Фактический выпуск 21.07.2026

- публичный адрес: `http://88.218.168.97:8088/`;
- активный release: `/var/www/aurbrune-configurator-demo/releases/20260721-site-r7`;
- `current` указывает на этот release;
- `/` открывает главную AURBRUNE, `/configurator/brune-01/` — редактор BRUNE 01;
- старые ссылки с параметрами на корневом маршруте сохранены и проверены;
- Nginx, `/health`, `content/site.json`, `collections/index.json`, config, manifest и контрольные PNG проверены;
- главная страница, реестр трёх коллекций, каталог девяти предметов, библиотека материалов и раздел ателье опубликованы;
- каталог из 9 интерактивных изделий, горизонтальная лента выбора, предметные сцены и 7/7 интерьерных сцен `READY` проверены;
- отделки `BODY/METAL/STONE/UPHOLSTERY`, независимые `H0/HR/HB` и `HFxx` у буфета и тумб, URL-state, состояние по каждой модели, embed и mobile 390 × 844 проверены в браузере;
- горизонтального переполнения на мобильном экране нет, действующий `https://biznesvmeste.com/` отвечает `200`;
- на главной работают автоматическая смена hero-сцен с паузой, реальные фотореалистичные варианты материалов, responsive-каталог и выровненные ряды предметов;
- предыдущие releases `20260721-site-r6` и `20260721-site-r5` сохранены для быстрого отката; временные upload-архивы удалены.

Статус: `AURBRUNE_SITE_R7_LIVE / VISUAL_CONFIGURATION`.

Целевая директория тестового сервиса:

```text
/var/www/aurbrune-configurator-demo
```

Документ описывает рекомендуемое атомарное размещение через каталоги релизов и symlink `current`. Команды нужно выполнять только после проверки точного nginx root. Они не запускаются автоматически из репозитория.

## Рекомендуемая структура

```text
/var/www/aurbrune-configurator-demo/
├── current -> releases/20260720T180000Z
├── releases/
│   ├── 20260720T170000Z/
│   └── 20260720T180000Z/
└── shared/
```

Nginx должен обслуживать `/var/www/aurbrune-configurator-demo/current`. Каждый release содержит неизменяемый снимок `dist/`, включая `index.html`, `assets/`, `collections/`, `config/`, `fallback/` и `layers/`.

## 1. Подготовка локальной сборки

Из корня приложения:

```powershell
npm ci
npm run build
```

Обязательные проверки перед отправкой:

```powershell
Test-Path .\dist\index.html
Test-Path .\dist\config\config.json
Test-Path .\dist\collections\collection_01\manifest.json
Test-Path .\dist\layers\manifest.json
```

Для полноценного каталога все четыре проверки должны вернуть `True`. Если collection manifest отсутствует, можно публиковать только явно согласованный legacy fallback буфета `PILOT_VISUAL_ONLY`.

## 2. Создание release на сервере

Ниже предполагается, что готовая папка `dist/` уже передана на сервер, например в `/tmp/aurbrune-dist`. Не используйте `/tmp` как постоянное хранилище.

```bash
set -euo pipefail

APP_ROOT=/var/www/aurbrune-configurator-demo
RELEASE_ID="$(date -u +%Y%m%dT%H%M%SZ)"
RELEASE_DIR="$APP_ROOT/releases/$RELEASE_ID"

sudo install -d -m 0755 "$APP_ROOT/releases" "$APP_ROOT/shared" "$RELEASE_DIR"
sudo rsync -a --delete /tmp/aurbrune-dist/ "$RELEASE_DIR/"
sudo chown -R root:www-data "$RELEASE_DIR"
sudo find "$RELEASE_DIR" -type d -exec chmod 0755 {} \;
sudo find "$RELEASE_DIR" -type f -exec chmod 0644 {} \;
```

Не запускайте `rsync --delete` против самого `APP_ROOT`, `releases` или `current`. Целью должен быть только что созданный конкретный `RELEASE_DIR`.

## 3. Проверка release до переключения

```bash
test -s "$RELEASE_DIR/index.html"
test -s "$RELEASE_DIR/config/config.json"
test -s "$RELEASE_DIR/collections/collection_01/manifest.json"
test -s "$RELEASE_DIR/layers/manifest.json"

python3 -m json.tool "$RELEASE_DIR/config/config.json" >/dev/null
python3 -m json.tool "$RELEASE_DIR/collections/collection_01/manifest.json" >/dev/null
python3 -m json.tool "$RELEASE_DIR/layers/manifest.json" >/dev/null

grep -Eq '"status": "(PILOT_VISUAL_ONLY|VISUAL_DEMO_NOT_FOR_ORDER)"' "$RELEASE_DIR/collections/collection_01/manifest.json"
sudo nginx -t
```

Дополнительно проверьте наличие базовых файлов:

```bash
test -s "$RELEASE_DIR/layers/background.png"
test -s "$RELEASE_DIR/layers/base.png"
test -s "$RELEASE_DIR/layers/body/B01.png"
test -s "$RELEASE_DIR/layers/metal/M01.png"
test -s "$RELEASE_DIR/layers/stone/S01.png"
test -s "$RELEASE_DIR/layers/handles/HR/HF01.png"
test -s "$RELEASE_DIR/layers/handles/HB/HF01.png"
```

## 4. Атомарное переключение

Сначала запомните текущий release:

```bash
APP_ROOT=/var/www/aurbrune-configurator-demo
readlink -f "$APP_ROOT/current" || true
```

Затем переключите symlink:

```bash
sudo ln -sfn "$RELEASE_DIR" "$APP_ROOT/current.next"
sudo mv -Tf "$APP_ROOT/current.next" "$APP_ROOT/current"
sudo systemctl reload nginx
```

`mv -T` атомарно заменяет ссылку на той же файловой системе. Активный каталог релиза не изменяется на месте.

## 5. Smoke-проверка

Подставьте фактический тестовый домен:

```bash
DEMO_URL=https://demo.example.ru

curl -fsS "$DEMO_URL/" >/dev/null
curl -fsS "$DEMO_URL/config/config.json" >/dev/null
curl -fsS "$DEMO_URL/collections/collection_01/manifest.json" >/dev/null
curl -fsS "$DEMO_URL/layers/manifest.json" >/dev/null
curl -fsSI "$DEMO_URL/layers/background.png" | head
```

В браузере необходимо проверить:

1. Каталог показывает девять productId, а ссылка без `product` открывает буфет;
2. Прямые ссылки изделий восстанавливают выбранный product и доступные опции;
3. у буфета смена BODY, METAL и STONE меняет только соответствующую зону;
4. у буфета H0 убирает ручки и формирует HF00;
5. у буфета HR и HB переключают геометрию, HF01/HF05/HF06 меняют только ручки;
6. у буфета M03 и HF03 недоступны;
7. 12 пресетов буфета дают ожидаемый код, а тумбы восстанавливают `H0/HR/HB` и независимый `HFxx` в предметном и интерьерном ракурсах;
8. сравнение и сброс доступны только интерактивному изделию; публикация ссылки работает у всех изделий;
9. URL и `view=product|interior` восстанавливают состояние после перезагрузки;
10. `?embed=1` скрывает оболочку, но оставляет доступ к каталогу;
11. внутренние blockers, `note`, «Требует подготовки» и «Ограничение» не появляются в клиентском интерфейсе;
12. производственный статус остаётся отдельным инженерным шлюзом и не смешивается с работоспособностью визуального конфигуратора.

## Nginx

Минимальный пример server block:

```nginx
server {
    listen 443 ssl http2;
    server_name demo.example.ru;

    root /var/www/aurbrune-configurator-demo/current;
    index index.html;

    location = /layers/manifest.json {
        add_header Cache-Control "no-cache, no-store, must-revalidate" always;
        try_files $uri =404;
    }

    location = /collections/collection_01/manifest.json {
        add_header Cache-Control "no-cache, no-store, must-revalidate" always;
        try_files $uri =404;
    }

    location = /config/config.json {
        add_header Cache-Control "no-cache, no-store, must-revalidate" always;
        try_files $uri =404;
    }

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        try_files $uri =404;
    }

    location /layers/ {
        add_header Cache-Control "public, max-age=3600" always;
        try_files $uri =404;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Имена слоёв сохраняют стабильные коды (`B01.png` и подобные), а frontend добавляет к URL первые 12 символов `sha256` из manifest. Это исключает показ устаревшего слоя после нового выпуска при сохранении удобных путей интеграции.

После любых изменений nginx:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## Откат

Откат не требует повторной сборки. Выберите предыдущий проверенный каталог:

```bash
APP_ROOT=/var/www/aurbrune-configurator-demo
ls -1dt "$APP_ROOT"/releases/*
```

Укажите точный release и проверьте его до переключения:

```bash
PREVIOUS_RELEASE=/var/www/aurbrune-configurator-demo/releases/20260720T170000Z

test -s "$PREVIOUS_RELEASE/index.html"
test -s "$PREVIOUS_RELEASE/config/config.json"
sudo nginx -t
```

Атомарно верните ссылку:

```bash
APP_ROOT=/var/www/aurbrune-configurator-demo
sudo ln -sfn "$PREVIOUS_RELEASE" "$APP_ROOT/current.next"
sudo mv -Tf "$APP_ROOT/current.next" "$APP_ROOT/current"
sudo systemctl reload nginx
readlink -f "$APP_ROOT/current"
```

После отката повторите smoke-проверку. Не удаляйте проблемный release до выяснения причины: он нужен для сравнения manifest, config и сетевых ошибок.

## Очистка старых релизов

Очистка выполняется отдельно и только после проверки активной ссылки. Сначала получите абсолютный текущий путь:

```bash
APP_ROOT=/var/www/aurbrune-configurator-demo
ACTIVE_RELEASE="$(readlink -f "$APP_ROOT/current")"
printf '%s\n' "$ACTIVE_RELEASE"
```

Рекомендуется хранить минимум три последних рабочих release. Удалять каталоги следует вручную по точному абсолютному пути, предварительно убедившись, что путь не совпадает с `ACTIVE_RELEASE`. Нельзя выполнять рекурсивное удаление по glob, переменной без проверки, самому `APP_ROOT` или каталогу `releases`.

## Что не хранить в приложении

- SSH-ключи и пароли;
- токены аналитики и приватные API-ключи;
- финансовые документы и персональные данные;
- исходные производственные CAD-файлы;
- внутренние образцы, которые не разрешены для публичного показа.

Layered-конфигуратор является публичным статическим frontend. Любые будущие цены, заявки и персональные данные должны обслуживаться отдельным защищённым backend API.
