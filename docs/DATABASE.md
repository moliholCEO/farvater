# Модель данных Farvater Backend Lab

```mermaid
erDiagram
    ROLES ||--o{ USERS : "назначает роль"
    USERS ||--o{ LOGIN_SESSIONS : "открывает сессии"
    USERS ||--o{ POSTS : "создаёт объявления"
    DEVICES ||--o{ SENSORS : "несёт датчики"
    SENSOR_TYPES ||--o{ SENSORS : "определяет величину"
    DEVICES ||--o{ MEASUREMENT_BATCHES : "отправляет сеансы"
    MEASUREMENT_BATCHES ||--o{ MEASUREMENTS : "объединяет показания"
    SENSORS ||--o{ MEASUREMENTS : "даёт показания"
    ROLES {
        int id PK
        string name UK
    }
    USERS {
        int id PK
        int role_id FK
        string username
        string username_key UK
        string email UK
        string password_hash
        datetime created_at
        datetime updated_at
    }
    LOGIN_SESSIONS {
        string token_hash PK
        int user_id FK
        datetime expires_at
    }
    POSTS {
        int id PK
        int author_id FK
        string title
        text content
        datetime created_at
        datetime updated_at
        datetime published_at
    }
    DEVICES {
        int id PK
        string serial_number UK
        string name
        text description
        datetime created_at
        datetime updated_at
    }
    SENSOR_TYPES {
        int id PK
        string code UK
        string name
        string unit
        text description
    }
    SENSORS {
        int id PK
        int device_id FK
        int sensor_type_id FK
        string name
        datetime created_at
    }
    MEASUREMENT_BATCHES {
        int id PK
        int device_id FK
        datetime measured_at
        datetime received_at
        bool is_test
    }
    MEASUREMENTS {
        int id PK
        int batch_id FK
        int sensor_id FK
        float value
    }
```

## Таблицы и ограничения

| Таблица | Ответственность и ограничения |
| --- | --- |
| `roles` | Две уникальные роли справочника |
| `users` | Профиль, ссылка на роль, каноническая почта и хеш пароля. `username_key` обеспечивает регистронезависимую уникальность Unicode-имени |
| `login_sessions` | Хеш случайного идентификатора, пользователь и срок. Удаление записи сразу отзывает сессию |
| `devices` | Устройство с уникальным серийным номером |
| `sensor_types` | Код, единица и описание величины. Код уникален |
| `sensors` | Конкретный датчик на конкретном устройстве. Имена датчиков уникальны в пределах устройства |
| `measurement_batches` | Один сеанс с временем замера, временем получения и признаком теста. Пара `(device_id, measured_at)` уникальна |
| `measurements` | Одно числовое значение. Пара `(batch_id, sensor_id)` уникальна, значение ограничено конечным диапазоном |
| `posts` | Объявление, автор и даты. Поле `published_at` хранит момент публикации или `NULL` для черновика |

## Нормализация

В первой нормальной форме показание хранится одной строкой. Пакет из HTTP преобразуется в строки `measurements`, поэтому у устройства может быть любое число экземпляров датчика.

Во второй нормальной форме `value` зависит от пары сеанса и датчика. Время относится ко всему сеансу. Название и тип принадлежат датчику. По этой схеме каждая сущность обновляется независимо, а добавление нового типа ограничивается справочником и созданием датчика.

В третьей нормальной форме единица принадлежит типу датчика, роль принадлежит справочнику, имя автора принадлежит профилю. Они доступны через внешние ключи. Поля `device_id` у сеанса и у датчика выражают принадлежность двух сущностей. Строке измерения достаточно ссылок на эти сущности. `username_key` — материализованная форма для переносимого уникального Unicode-сравнения. Её обновляет приложение вместе с отображаемым именем.

## Целостность, время и перенос

- Flask проверяет принадлежность датчика устройству перед записью. Alembic создаёт триггеры SQLite и PostgreSQL, которые повторяют это условие при вставке и обновлении показания. Принадлежность датчика и сеанса, а также тип датчика фиксируются после создания. Так смена связей не может задним числом изменить смысл показаний.
- SQLite проверяет внешние ключи на каждом соединении. `NOT NULL`, `UNIQUE`, первичные ключи и индексы применяются миграциями. Используются индексы для времени замера, выборки по типу и устройству, истории отдельного датчика, времени публикации и срока сессий.
- Сеанс и его значения записываются одной транзакцией. Повторный запрос с той же парой устройства и времени возвращает `409`. Удаление устройства или датчика с историей запрещают внешние ключи.
- На границе Python применяется UTC с часовым поясом. SQLite хранит UTC без смещения, ORM восстанавливает его при чтении, JSON использует `Z`. Для отображения браузер использует свой локальный пояс.
- `DATABASE_URL` позволяет выбрать PostgreSQL и применить те же миграции с диалектом PostgreSQL. SQLite используется для текущего запуска и автоматической проверки. Для переноса строк нужен отдельный экспорт и импорт в порядке внешних ключей.
