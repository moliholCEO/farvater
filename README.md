# Farvater Backend Lab

Учебная веб-лаборатория на базе станции «Фарватер». В ней можно проследить путь измерения от JSON-запроса и транзакции SQLite до графика в браузере, а также изучить регистрацию, сессии, роли и работу с объявлениями.

React, Vite, Tailwind CSS, Lucide, React Router и SVG-график станции отвечают за интерфейс. Flask, SQLAlchemy, Flask-Login и Werkzeug обслуживают REST API. Alembic управляет схемой SQLite. Waitress раздаёт API и собранный интерфейс с одного адреса, а Cloudflare Tunnel добавляет внешний HTTPS.

## Установка на Windows

Понадобятся Python 3.11 или новее, Node.js 24 LTS, pnpm 11 и PowerShell 7. Все команды, если не указан другой каталог, запускаются из корня проекта.

```powershell
py -m venv .venv
.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
pnpm --dir frontend install --frozen-lockfile
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

`.env` задаёт порты и путь к БД. Новая копия по умолчанию использует `backend/instance/farvater.sqlite3`. В уже настроенной учебной копии сохранён путь `.local/backend-demo.sqlite3`. `DATABASE_PATH` отсчитывается от корня проекта. `DATABASE_URL` имеет приоритет, если он задан. Для PyCharm выбирайте существующий интерпретатор `.venv\Scripts\python.exe` и корень проекта как рабочий каталог.

```powershell
.venv\Scripts\python.exe -m flask --app backend.main db-upgrade
.venv\Scripts\python.exe -m flask --app backend.main seed-demo
```

`db-upgrade` применяет миграции и заводит роли и восемь типов датчиков. `seed-demo` импортирует исходный демонстрационный архив через публичный экспорт, регистрирует датчики и добавляет учебное объявление. Исходные даты, показания и пропуски сохраняются. Повторный запуск пропускает уже существующее демоустройство по серийному номеру `FV-LAB-01`. Все 49 сеансов импорта помечаются как тестовые. Служебному автору объявления назначается случайный пароль, который не выводится.

### Создание администратора

Создайте администратора локально. Команда интерактивно попросит имя, почту и пароль. Имя и почта должны быть свободны, длина пароля от 10 до 128 символов.

```powershell
.venv\Scripts\python.exe -m flask --app backend.main create-admin
```

В браузере войдите с этой почтой. Ссылка «Управление» откроет сводку и разделы объявлений, устройств, датчиков, тестовых измерений и пользователей. Обычная регистрация создаёт роль `user`.

## Локальный запуск в Docker Compose

Сохраните в корневом `.env` параметры из `.env.example`, включая случайный пароль PostgreSQL в формате hex и постоянный `SECRET_KEY` длиной от 32 символов. Compose передаёт их при запуске. Приложение обращается к `postgres:5432` по внутренней сети Compose. Из браузера сайт доступен на [127.0.0.1:5517](http://127.0.0.1:5517), порт меняется через `APP_PORT`. PostgreSQL также доступен с хоста через `127.0.0.1` на `POSTGRES_PORT`.

```powershell
docker compose up -d --wait postgres
docker compose build app
docker compose run --rm --no-deps app python -m flask --app backend.main db-upgrade
docker compose up -d app
```

Для остановки используйте `docker compose stop`. Данные сохраняются в томе `postgres_data`. После инициализации тома смена `POSTGRES_PASSWORD` в `.env` сама по себе не меняет пароль в PostgreSQL. Если Flask запускается на хосте вместе с Vite, используйте в `.env` локальный `DATABASE_URL` с `127.0.0.1` и `POSTGRES_PORT`. Переменная в терминале имеет приоритет.

## Развёртывание одного контейнера на Vercel

Container Runtime доступен на Hobby в бета-версии. `Dockerfile.vercel` собирает Vite и кладёт его файлы в `dist` рядом с Flask. Gunicorn слушает `0.0.0.0:$PORT` от непривилегированного пользователя. Flask обслуживает и React Router, и `/api/…`, поэтому у проекта один контейнер и один домен. Compose используется для локального запуска. [Vercel Container Runtime](https://vercel.com/docs/functions/runtimes/container)

### Настройки импорта

1. Импортируйте GitHub-репозиторий `moliholCEO/farvater` после публикации текущего кода ветки `experiment/backend-demo`.
2. Выберите **Framework Preset → Container**, **Root Directory → корень репозитория**. Оставьте **Build Command**, **Install Command** и **Output Directory** без переопределений. Образ определяет все этапы сборки.
3. Укажите `experiment/backend-demo` в **Settings → Environments → Production → Branch Tracking**. Включите **Automatically expose System Environment Variables**.
4. Задайте переменные для Production. Для Preview используйте отдельную базу и секрет, если собираетесь развёртывать превью. [Окружения Vercel](https://vercel.com/docs/deployments/environments) · [Системные переменные](https://vercel.com/docs/environment-variables/system-environment-variables)

| Переменная | Настройка |
| --- | --- |
| `DATABASE_URL` | Строка подключения к PostgreSQL на VPS с проверяемым TLS. Хост и порт должны быть доступны из Vercel. Поддерживаются схемы `postgres://`, `postgresql://` и `postgresql+psycopg://`. |
| `SECRET_KEY` | Постоянный случайный секрет длиной от 32 символов. |
| `PORT` | `8080`, совпадает с портом Gunicorn. |
| `PUBLIC_HTTPS` | `1`, включает защищённые cookies. |
| `PUBLIC_HOSTS` | Дополнительные домены через запятую, без протокола и пути. Для доменов из системных переменных Vercel поле можно оставить пустым. |

### Миграции на VPS перед первым запуском

После настройки PostgreSQL откройте checkout `experiment/backend-demo` на VPS. В Bash выполните следующий блок с URL именно целевой базы. Ввод скрыт, переменная живёт в подоболочке. Для миграции используйте роль с правами создания таблиц, функций и триггеров.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
(
  read -rsp 'VPS DATABASE_URL: ' DATABASE_URL
  printf '\n'
  case "$DATABASE_URL" in
    postgres://*|postgresql://*|postgresql+psycopg://*) ;;
    *) printf 'Expected a PostgreSQL URL.\n' >&2; exit 1 ;;
  esac
  export DATABASE_URL
  PUBLIC_HTTPS=0 .venv/bin/python -m flask --app backend.main db-upgrade
)
```

Миграции запускаются отдельной командой. При старте HTTP-контейнера база не меняется. Для проверки выполните `SELECT to_regclass('public.users'), version_num FROM public.alembic_version;`. Ожидается таблица `users` и ревизия `0002`. Ограничитель попыток входа действует в пределах экземпляра контейнера.

## Запуск разработки

Запустите Flask и Vite в двух терминалах с `PUBLIC_HTTPS=0` в `.env`. Flask слушает `127.0.0.1:5517`, а Vite открывает интерфейс на [127.0.0.1:5518](http://127.0.0.1:5518). Vite пересылает `/api` во Flask. Для быстрого запуска из PyCharm создайте конфигурацию Python по имени модуля `flask` с параметрами `--app backend.main run --host 127.0.0.1 --port 5517`.

```powershell
# Терминал 1
.venv\Scripts\python.exe -m flask --app backend.main run --host 127.0.0.1 --port 5517
# Терминал 2
pnpm --dir frontend dev
```

Чтобы остановить разработку, нажмите Ctrl+C в обоих терминалах. Чтобы проверить production-сборку локально, выполните `node build.cjs`, затем запустите `.venv\Scripts\python.exe -m backend.main` и откройте [127.0.0.1:5517](http://127.0.0.1:5517).

## Временный HTTPS-доступ

Возьмите 64-битный Windows `cloudflared` из официальной поставки и положите его в `.local/cloudflared.exe` либо установите в PATH. Быстрый туннель выдаёт временный публичный адрес, который меняется при перезапуске. Домашний компьютер и оба фоновых процесса должны оставаться включёнными. Для постоянного адреса можно настроить именованный Cloudflare Tunnel с собственным доменом. [Загрузки Cloudflare](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) · [Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

```powershell
node build.cjs
./scripts/start-https.ps1
```

Скрипт подготовит `SECRET_KEY`, если он отсутствует, применит миграции и выведет ссылку `https://….trycloudflare.com`. Через этот адрес доступны интерфейс и API. Скрипт запускает Waitress без Debug на loopback, задаёт точный разрешённый хост и включает `Secure` для cookies. Если порт занят другой копией сервера, остановите её или выберите свободный `BACKEND_PORT`. Встроенный скрипт использует Quick Tunnel. Именованный туннель можно направить на тот же порт и запустить Waitress вручную с `PUBLIC_HTTPS=1` и своим хостом в `PUBLIC_HOSTS`.

```powershell
./scripts/stop-https.ps1
```

Параметры запущенной копии записываются в `.local/https-run.json`, журналы находятся в `.local/cloudflared.log` и `.local/https-app.log`. Другие сетевые службы не нужны. Публичный Quick Tunnel позволяет посетителям просматривать опубликованные данные и создавать обычные аккаунты. Через HTTP на loopback в HTTPS-режиме доступны чтение и проверки сервера. Для входа используйте внешний HTTPS-адрес, чтобы браузер принял защищённые cookies.

Скрипт выводит ссылку после проверки ответа приложения через Cloudflare. Ошибка `1033` снаружи означает, что Cloudflare не видит подключённый коннектор. В журнале видны результаты проверки исходящих подключений HTTP/2 и QUIC на порт 7844. Протокол можно выбрать параметром `-Protocol http2` или `-Protocol quic`. [Диагностика Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/troubleshooting/)

## REST API и проверка

Публичные GET-запросы позволяют изучить данные без регистрации. Для операций записи сначала выполните `GET /api/auth/me` и передайте полученный `csrf_token` в заголовке `X-CSRF-Token` с тем же cookie. После входа, выхода или смены пароля используйте новый токен из ответа. Примеры, тела запросов и правила фильтрации описаны в [справочнике API](docs/API.md).

```powershell
curl.exe "http://127.0.0.1:5517/api/measurements?per_page=5&sort=desc"
.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
node build.cjs
pnpm --dir frontend test:ui
```

Тесты API создают отдельные базы и применяют реальные миграции. Тест браузера сам поднимает отдельный сервер на свободном порту и создаёт временную SQLite-базу. На Windows он использует установленный Microsoft Edge. Переменная `LAB_BROWSER` позволяет выбрать другой канал Chromium, например `chrome`. На других системах установите Playwright Chromium командой `pnpm --dir frontend exec playwright install chromium`. Проверки браузера охватывают формы, публикацию, измерения, клавиатуру и шесть размеров экрана в обеих темах.

## Структура

```text
frontend/
  src/                 React-страницы, layouts, компоненты, контекст, hooks, API-клиент
  assets/              Исходное изображение буя и знак волны
  tests/               Сценарий Playwright
  theme.css            Цветовые роли обеих тем
backend/
  main.py              Flask factory, статика, заголовки и запуск Waitress
  config.py            .env, cookies, разрешённые хосты и настройки базы
  database.py          SQLAlchemy, UTC, настройки SQLite
  models.py            Связанные сущности
  commands.py          CLI миграций, администратора и импорта
  routes/              Аккаунты, каталог, объявления и измерения
  services/            Валидация, транзакции, CSRF, сессии и лимиты
  migrations/          Версии схемы Alembic
  tests/               Проверки API и целостности
  data/                Исходный журнал и режим источника
  export-readings.cjs  Публичные поля для импорта в SQLite
scripts/               Запуск и остановка HTTPS
docs/                  Спецификация API и схема данных
dist/                  Публичный результат Vite-сборки
```

Исходный статический экран сохранён как `frontend/station-preview.html` вместе со старыми скриптами для сравнения подходов. Рабочая точка входа Lab — `frontend/index.html`.

## Устройство приложения и границы

- Измерения хранятся в UTC. Интерфейс показывает время устройства посетителя. Давление хранится и записывается через API в гПа, а обзор и история показывают его в мм рт. ст.
- Пароли хешируются методом scrypt в Werkzeug. Flask-Login использует подписанный cookie и проверяет серверную запись сессии. Выход отзывает текущую сессию, смена пароля отзывает предыдущие сессии. Защита записи использует роли, проверку Origin, CSRF и проверку входных полей. React выводит объявления текстом, а политика CSP ограничивает активное содержимое. [Руководство Flask по веб-безопасности](https://flask.palletsprojects.com/en/stable/web-security/)
- Лимиты входа хранятся в памяти одного процесса Waitress, обнуляются при его перезапуске и действуют в пределах 15 минут. Сеансы сохраняются в SQLite. При сохранении `SECRET_KEY` они переживают перезапуск до своего срока истечения.
- Оборудование не подключено. Ввод через панель и API создаёт тестовые сеансы. История измерений защищена ссылочными ограничениями, поэтому удаление устройства или датчика с историей возвращает `409`.
- PostgreSQL можно подключить через `DATABASE_URL` после установки `psycopg` и выполнения миграций на отдельной БД. Перенос существующего SQLite-журнала и проверка на реальном экземпляре PostgreSQL остаются отдельными задачами. [Схема и нормализация](docs/DATABASE.md)
