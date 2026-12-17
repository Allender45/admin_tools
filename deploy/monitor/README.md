# Доработка мониторинга (проект «Безопасность» → admin_tools)

События: запуски процессов (WMI, SYSTEM) и вкладки браузера (расширение).
Цепочка: агент на ПК → приёмник на DC (`:8080/event`, требует `x-api-key`)
→ форвард в admin_tools `POST http://38.217.66.20:84/api/monitor-events`
→ таблица `monitor_events` в Postgres → вкладка «Мониторинг» на сайте.

Ключ везде один: `APP_USAGE_API_KEY` из `.env` admin_tools
(уже проставлен в `proc-upload.ps1`, `receiver.ps1`, `extension/background.js`).

## Файлы

| Файл | Куда положить | Что изменено |
|---|---|---|
| `receiver.ps1` | DC: `C:\Monitor\receiver.ps1`, перезапустить задачу `Monitor-Receiver` | Авторизация `x-api-key`; форвард в admin_tools; при недоступности admin_tools — резерв в `C:\Monitor\events\*.jsonl` |
| `proc-upload.ps1` | Тестовый ПК: `C:\MonitorAgent\proc-upload.ps1` (задача `Monitor-ProcUpload` подхватит сама) | Добавлен заголовок `x-api-key` |
| `packed/extension.crx`, `packed/update.xml` | DC: `C:\Monitor\ext\` | Расширение v1.1 с `x-api-key`; ID сохранён (`kocopl…`) |
| `set-ext-policy.ps1` | Запуск с DC, только если меняете ID | ID приведён к ключу; на тестовом ПК политика уже верная — повторный запуск не нужен |
| `Get-BrowserFiles.ps1`, `Target-Collect.ps1` | Локальные утилиты | Пароль удалён; `net use ... *` спросит его интерактивно |
| `pack-crx.py` | Сборка расширения | Ключ берётся из `packed/key.pem` (ID не меняется), версия — из manifest.json |
| `extension/` | Исходники расширения | `background.js`: заголовок `x-api-key`; `manifest.json`: версия 1.1 |

## Порядок выкладки на тестовый ПК

1. В admin_tools применена миграция `monitor_events` (уже сделано), приложение запущено на 38.217.66.20:84.
2. На DC: заменить `C:\Monitor\receiver.ps1`, скопировать `packed/extension.crx` и `packed/update.xml` в `C:\Monitor\ext\`, перезапустить задачу `Monitor-Receiver`.
3. На тестовом ПК: заменить `C:\MonitorAgent\proc-upload.ps1`.
4. Chrome на тестовом ПК сам подтянет расширение 1.1 по update.xml (можно ускорить: `chrome://extensions` → режим разработчика → «Обновить»).
5. Проверка: на сайте вкладка «Мониторинг» — события процессов и вкладок за сегодня.

## Проверка приёма без агентов

```
curl -X POST http://38.217.66.20:84/api/monitor-events \
  -H "Content-Type: application/json" -H "x-api-key: <APP_USAGE_API_KEY>" \
  -d "{\"agent\":\"proc\",\"pc\":\"TEST-PC\",\"events\":[{\"t\":\"2026-12-16 12:00:00\",\"type\":\"proc\",\"user\":\"RAZ\\test\",\"name\":\"notepad.exe\",\"pid\":1234}]}"
```
