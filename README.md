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

## Развёртывание на Vercel Services

В корне репозитория выберите пресет **Services** в настройках проекта Vercel. Корневой `vercel.json` публикует Vite на `/` и Flask на `/api` и `/api/...` под одним доменом. Vercel сохраняет префикс `/api`, который уже ожидают Flask и браузер. Для прямого открытия страниц React Router статические файлы имеют приоритет перед возвратом `index.html`. Связи `bindings` не нужны, поскольку запросы к Flask выполняет браузер через публичный маршрут. [Vercel Services](https://vercel.com/docs/services)

В настройках Environment Variables для Preview и Production задайте следующие имена.

| Переменная | Назначение |
| --- | --- |
| `DATABASE_URL` | Обязательная строка подключения к внешнему PostgreSQL. Поддерживаются схемы `postgres://`, `postgresql://` и `postgresql+psycopg://`. Используйте параметры TLS провайдера и отдельную базу для Preview. |
| `SECRET_KEY` | Обязательный постоянный случайный секрет для сессий, не короче 32 символов. |
| `PUBLIC_HOSTS` | Список дополнительных публичных доменов через запятую, без протокола и пути. Включите используемые домены, если они не представлены системными переменными Vercel. |

Включите **Automatically expose System Environment Variables**. Vercel задаёт `VERCEL`, `VERCEL_ENV`, `VERCEL_URL`, `VERCEL_BRANCH_URL` и `VERCEL_PROJECT_PRODUCTION_URL`. Для облачного запуска HTTPS-режим включается автоматически. `PUBLIC_HTTPS`, `DATABASE_PATH`, `BACKEND_PORT` и `FRONTEND_PORT` относятся к локальному запуску и туннелю. База SQLite с домашнего компьютера в облако не переносится. Vercel требует внешний PostgreSQL для постоянных данных. [Переменные Vercel](https://vercel.com/docs/environment-variables/system-environment-variables) · [Файловая система Vercel Functions](https://vercel.com/docs/functions/runtimes#file-system-support)

Перед первым запуском API укажите `DATABASE_URL` нужного окружения в локальной сессии и выполните миграции. Команды `create-admin` и `seed-demo` по-прежнему запускаются локально. Для миграций используйте прямое подключение, если провайдер предлагает отдельный URL без пулера. Миграции и заполнение данными не запускаются автоматически при обработке HTTP-запросов.

```powershell
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m flask --app backend.main db-upgrade
```

Запустите `vercel dev --local` из корня для локальной проверки обоих сервисов. Используйте локальную SQLite либо отдельную тестовую базу. Откройте `/`, `/history` и `/api/auth/me` по одному адресу, который напечатает CLI. У облачного Flask ограничитель попыток входа действует в пределах экземпляра функции.

В браузере войдите с этой почтой. Ссылка «Управление» откроет сводку и разделы объявлений, устройств, датчиков, тестовых измерений и пользователей. Обычная регистрация создаёт роль `user`.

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
