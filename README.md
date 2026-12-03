# `@svedum/mcp-yandex-wordstat`

MCP-сервер для [Яндекс Вордстата](https://wordstat.yandex.ru): частотность и
похожие запросы, динамика спроса, распределение по регионам. Работает по stdio —
в [Сведуме](https://svedum.ru), Cursor, Claude Desktop и любом MCP-клиенте.

Форк [askads/mcp-yandex-wordstat](https://github.com/askads/mcp-yandex-wordstat)
под схему входа Сведума (paste ключа, без телеметрии Ask Ads). Данные — через
Yandex Cloud Search API v2; OAuth Директа не нужен.

## Установка

```bash
npx -y @svedum/mcp-yandex-wordstat@0.1.0
```

### Сведум

Плагин каталога: **Персонализация → Подключения**. Вставьте один блок:

```json
{"apiKey":"AQVN…","folderId":"b1g…"}
```

или две строки: API-ключ и id каталога. Как получить — в
[документации AI Studio](https://yandex.cloud/ru/docs/ai-studio/operations/get-api-key):
сервисный аккаунт с ролью `search-api.webSearch.user`, API-ключ со scope
`yc.search-api.execute`, folder id из консоли Yandex Cloud.

### Внешний MCP-клиент

```json
{
  "mcpServers": {
    "yandex-wordstat": {
      "command": "npx",
      "args": ["-y", "@svedum/mcp-yandex-wordstat@0.1.0"],
      "env": {
        "WORDSTAT_API_KEY": "<Api-Key>",
        "WORDSTAT_FOLDER_ID": "<folder id, b1g…>"
      }
    }
  }
}
```

Без ключа сервер стартует, но инструменты данных вернут ошибку подключения.

## Инструменты

| Инструмент | Назначение |
|------------|------------|
| `top_requests` | Топ запросов с фразой и похожие запросы (30 дней) |
| `dynamics` | Динамика спроса (день / неделя / месяц) |
| `regions` | Распределение по регионам и индекс интереса |
| `list_regions` | Справочник регионов |
| `raw_request` | Произвольный POST к Search API Wordstat (только чтение) |

## Переменные окружения

| Переменная | Описание |
|------------|----------|
| `WORDSTAT_API_KEY` | API-ключ или paste Сведума (JSON / две строки) |
| `WORDSTAT_FOLDER_ID` | Id каталога (если ключ — обычная строка) |
| `YANDEX_SEARCH_API_KEY` / `YANDEX_SEARCH_FOLDER_ID` | Алиасы |

## Разработка

```bash
npm install
npm test
npm run build
npm start
```

## Происхождение и лицензия

Исходный код и идея инструментов —
[askads/mcp-yandex-wordstat](https://github.com/askads/mcp-yandex-wordstat),
автор Aleksandr Kovalko, лицензия **MIT** (см. [LICENSE](./LICENSE)).
Адаптация под вход Сведума — Svedum.
