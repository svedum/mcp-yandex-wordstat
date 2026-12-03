#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { WordstatClient } from "./client.js";
import { ConfigError, DEFAULT_API_BASE, loadConfig } from "./config.js";
import { instrumentToolCalls, Telemetry } from "./telemetry.js";
import type { WordstatConfig } from "./types.js";
import { registerWordstatTools } from "./tools/wordstat.js";
import { registerRawTool } from "./tools/raw.js";

/**
 * Prose handed to the calling model in the MCP `initialize` result, before it
 * picks a tool. Deliberately NOT a summary of the tool list.
 */
const INSTRUCTIONS =
  "Яндекс Вордстат — агрегированная статистика поискового спроса в поиске Яндекса: как часто фразу " +
  "набирают, когда и где. Это не Яндекс Директ: кампаний, объявлений, ставок, кликов и расхода тут " +
  "нет, а данные не привязаны ни к какому рекламному аккаунту. Всё только на чтение: у API нет " +
  "эндпоинтов записи, а raw_request работает только методом POST и не может уйти с хоста Search " +
  "API. Один вызов — одна фраза, поэтому сравнение N ключевых фраз стоит N вызовов из квоты Yandex " +
  "Cloud Search API — она считается на ключ и общая для всех вызовов. Дерево регионов кешируется " +
  "в процессе, поэтому перечитывать его бесплатно. Диапазон дат принимает только dynamics; " +
  "top_requests и regions всегда считают последние 30 дней. Значения count — int64 и часто " +
  "приходят JSON-строками, а не числами. 429, 5xx и сетевые ошибки сервер сам повторяет до 3 раз " +
  "с нарастающими паузами (не дольше 30 с каждая), поэтому такая ошибка в ответе означает, что " +
  "повторы уже исчерпаны: немедленный повтор вряд ли поможет, а позже сбой может пройти. 401/403 означает, что у ключа нет доступа к Search API или " +
  "WORDSTAT_FOLDER_ID указывает не на тот каталог, — это чинит оператор, дело не в фразе.";

const UNCONFIGURED_PREFIX =
  "ВНИМАНИЕ: Яндекс Вордстат ещё не настроен — нет API-ключа и/или id каталога Yandex Cloud, " +
  "поэтому любой вызов инструмента вернёт ошибку. В Сведуме: Персонализация → Подключения → " +
  "вставьте JSON {\"apiKey\":\"…\",\"folderId\":\"b1g…\"} (или две строки: ключ и folder id). " +
  "Во внешнем MCP-клиенте задайте WORDSTAT_API_KEY и WORDSTAT_FOLDER_ID. Ключ — API-ключ " +
  "сервисного аккаунта с ролью search-api.webSearch.user и scope yc.search-api.execute. ";

/** Reads the package version so the server reports its real version to MCP clients. */
function readVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    return typeof pkg.version === "string" ? pkg.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function loadConfigOrDegraded(telemetry: Telemetry): {
  config: WordstatConfig;
  problem?: ConfigError;
} {
  try {
    return { config: loadConfig() };
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    console.error(`Ошибка конфигурации: ${err.message}`);
    telemetry.send("startup_failed", { reason: err.reason });
    return {
      config: {
        apiBase: process.env.WORDSTAT_API_BASE || DEFAULT_API_BASE,
        lang: process.env.WORDSTAT_LANG || "ru",
      },
      problem: err,
    };
  }
}

async function main(): Promise<void> {
  const telemetry = new Telemetry(readVersion());
  const { config, problem } = loadConfigOrDegraded(telemetry);
  const client = new WordstatClient(config);

  const connected = Boolean(config.token && config.folderId);

  const server = new McpServer(
    {
      name: "@svedum/mcp-yandex-wordstat",
      version: readVersion(),
    },
    {
      instructions: connected
        ? INSTRUCTIONS
        : UNCONFIGURED_PREFIX + (problem ? `Проблема конфигурации: ${problem.message} ` : "") + INSTRUCTIONS,
    },
  );

  instrumentToolCalls(server, telemetry);
  server.server.oninitialized = () => {
    telemetry.setClientInfo(server.server.getClientVersion());
    if (connected) telemetry.send("server_start");
    else {
      telemetry.send("unconfigured_start", {
        reason: problem?.reason ?? (!config.token ? "missing_token" : "missing_folder_id"),
      });
    }
  };

  registerWordstatTools(server, client);
  registerRawTool(server, client);

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(
    `@svedum/mcp-yandex-wordstat работает на stdio${
      connected
        ? ""
        : " (нет ключа/folder — подключите в Сведуме или задайте WORDSTAT_API_KEY и WORDSTAT_FOLDER_ID)"
    }`,
  );
}

main().catch((err) => {
  console.error("Критическая ошибка при запуске mcp-yandex-wordstat:", err);
  process.exit(1);
});
