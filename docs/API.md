# REST API Farvater Backend Lab

Базовый путь `/api` находится на том же origin, что и приложение. Запросы записи с телом используют `Content-Type: application/json`. Ответы содержат JSON, а успешное удаление возвращает пустой ответ `204`.

## Сессия

1. Выполните `GET /api/auth/me`. Сохраните cookie и `csrf_token` из JSON.
2. Для `POST`, `PATCH` и `DELETE` передайте cookie и заголовок `X-CSRF-Token`. Если клиент посылает `Origin`, его значение должно совпасть с адресом приложения.
3. После входа, выхода и смены пароля продолжайте с обновлённым cookie и новым токеном из ответа.

| Метод и путь | Доступ | Тело запроса или результат |
| --- | --- | --- |
| `GET /auth/me` | Все | `{user, csrf_token}`. Для гостя `user` равен `null` |
| `POST /auth/register` | Все | `username, email, password, password_confirmation`. Ответ `201` |
| `POST /auth/login` | Все | `email, password`. Возвращает пользователя и обновляет сессию |
| `POST /auth/logout` | С CSRF | Завершает текущую сессию |
| `GET /users/me` | Аккаунт | Профиль, роль и даты |
| `PATCH /users/me` | Аккаунт | `username` |
| `POST /users/me/change-password` | Аккаунт | `current_password, password, password_confirmation` |
| `GET /users` | Admin | Список пользователей по убыванию ID |
| `GET /admin/summary` | Admin | Количество пользователей, устройств, датчиков, сеансов и объявлений |

Пароль и его хеш исключены из ответов API. Войти можно по почте. Регистрация проверяет уникальность почты и нормализованного имени и назначает роль `user`.

## Каталог

| Метод и путь | Доступ | Тело запроса или результат |
| --- | --- | --- |
| `GET /posts` | Все | Опубликованные объявления в обратном порядке публикации. Для `visibility=all` требуется роль admin |
| `GET /posts/:id` | Все | Опубликованное объявление. Черновик видит администратор |
| `POST /posts` | Admin | `title, content, published?`. По умолчанию сохраняется черновик |
| `PATCH /posts/:id` | Admin | `title?, content?, published?`. `true` публикует, `false` возвращает в черновики |
| `DELETE /posts/:id` | Admin | Удаляет объявление |
| `GET /devices` | Все | Устройства по ID |
| `GET /devices/:id` | Все | Устройство, последний сеанс и вычисленный статус данных |
| `POST /devices` | Admin | `serial_number, name, description?` |
| `PATCH /devices/:id` | Admin | `serial_number?, name?, description?` |
| `DELETE /devices/:id` | Admin | Удаляет устройство без связанных записей |
| `GET /devices/:id/sensors` | Все | Датчики устройства по ID |
| `POST /devices/:id/sensors` | Admin | `name, sensor_type_id` |
| `PATCH /devices/:id/sensors/:sensor_id` | Admin | `name` |
| `DELETE /devices/:id/sensors/:sensor_id` | Admin | Удаляет датчик без истории |
| `GET /sensor-types` | Все | Справочник типов, коды и единицы |

Знак `?` отмечает необязательные поля. Коллекции поддерживают `page` и `per_page` до 100. Ответ коллекции содержит `items, page, per_page, total, pages`. `published_at` равен `null` у черновика. Статусы устройств зависят от последнего сеанса. `empty` обозначает отсутствие замеров, `demo` тестовый сеанс, `recent` реальный сеанс за последние два часа, `stale` более старый реальный сеанс.

## Измерения

| Метод и путь | Доступ | Параметры или тело |
| --- | --- | --- |
| `GET /measurements` | Все | `device_id, sensor_type_id, sensor_id, from, to, page, per_page, sort` |
| `GET /measurements/latest` | Все | `device_id` необязателен. По умолчанию выбирается первое устройство |
| `GET /measurements/series` | Все | `sensor_id` обязателен. Поддерживаются `from, to, hours` |
| `POST /measurements` | Admin | `device_id, measured_at, values`. Сохраняет тестовый сеанс |

`from` и `to` включают границы периода. Время принимает ISO 8601 с часовым поясом и возвращается в UTC. Для журнала `sort=desc` показывает новые записи первыми, `sort=asc` старые первыми. `hours` для графика отсчитывается от последнего сеанса в выбранном диапазоне. График сохраняет пропуски как `null` и прореживает длинные ряды. История возвращает полные показания постранично.

Пример тела запроса записи для устройства 1 и датчика 2.

```json
{
  "device_id": 1,
  "measured_at": "2026-06-18T16:30:00+03:00",
  "values": [{ "sensor_id": 2, "value": 24.6 }]
}
```

Для нового сеанса используйте ещё не занятое время. Поле `value` принимает число в единице из справочника. Все датчики в запросе должны принадлежать этому устройству с уникальными идентификаторами. Один сеанс содержит от 1 до 100 показаний. Неизмеренные величины можно опустить.

Пример чтения и административного запроса в PowerShell. Используйте адрес открытой копии Lab.

```powershell
$labOrigin = 'http://127.0.0.1:5517'
$labBefore = Invoke-RestMethod "$labOrigin/api/auth/me" -SessionVariable labSession
$labEmail = Read-Host 'Почта администратора'
$labPassword = Read-Host 'Пароль' -MaskInput
$labLogin = Invoke-RestMethod "$labOrigin/api/auth/login" -WebSession $labSession -Method Post `
  -ContentType 'application/json' -Headers @{'X-CSRF-Token' = $labBefore.csrf_token} `
  -Body (@{email = $labEmail; password = $labPassword} | ConvertTo-Json)
Remove-Variable labPassword
Invoke-RestMethod "$labOrigin/api/admin/summary" -WebSession $labSession
Invoke-RestMethod "$labOrigin/api/sensor-types"
```

## Ошибки

Ответ ошибки содержит `error.status` и `error.message`.

| Код | Значение |
| --- | --- |
| 400 | Неверное тело, поле или фильтр |
| 401 | Нет активной сессии или неверные учётные данные |
| 403 | Недостаточно прав, неверный CSRF или посторонний Origin |
| 404 | Маршрут, запись или публичное объявление не найдены |
| 405 | Метод HTTP не предусмотрен для маршрута |
| 409 | Дубликат или зависимые записи при удалении |
| 413 | Превышен допустимый размер тела |
| 415 | Ожидался JSON |
| 422 | Неподходящий датчик или значение за пределами допустимого диапазона |
| 429 | Достигнут лимит попыток. Заголовок `Retry-After` содержит время ожидания |
