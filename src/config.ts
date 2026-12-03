import type { WordstatConfig } from "./types.js";

/** Default Yandex Cloud Search API host. */
export const DEFAULT_API_BASE = "https://searchapi.api.cloud.yandex.net";

/**
 * A malformed environment variable. Thrown instead of exiting on the spot so
 * index.ts can carry the problem into the session (degraded start) and report
 * it; `reason` is the machine-readable code that ships with that ping (never a
 * variable's value). A *missing* variable is NOT a ConfigError — see loadConfig.
 */
export class ConfigError extends Error {
  readonly reason: string;

  constructor(message: string, reason: string) {
    super(message);
    this.name = "ConfigError";
    this.reason = reason;
  }
}

export interface ParsedCredentials {
  token?: string;
  folderId?: string;
}

/**
 * Svedum injects a single paste into WORDSTAT_API_KEY (`auth.token.env`).
 * Accept plain key + WORDSTAT_FOLDER_ID, JSON, or two lines (key\\nfolderId).
 */
export function parseApiKeyPaste(raw: string | undefined): ParsedCredentials {
  if (!raw) return {};
  const trimmed = raw.trim();
  if (!trimmed) return {};

  if (trimmed.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new ConfigError(
        "WORDSTAT_API_KEY выглядит как JSON, но разобрать его не удалось. Вставьте {\"apiKey\":\"…\",\"folderId\":\"b1g…\"} или две строки: ключ и id каталога.",
        "invalid_credentials_json",
      );
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new ConfigError(
        "WORDSTAT_API_KEY JSON должен быть объектом с apiKey и folderId.",
        "invalid_credentials_json",
      );
    }
    const record = parsed as Record<string, unknown>;
    const token =
      pickString(record.apiKey) ||
      pickString(record.api_key) ||
      pickString(record.WORDSTAT_API_KEY) ||
      pickString(record.key);
    const folderId =
      pickString(record.folderId) ||
      pickString(record.folder_id) ||
      pickString(record.WORDSTAT_FOLDER_ID);
    if (!token && !folderId) {
      throw new ConfigError(
        "В JSON WORDSTAT_API_KEY нет apiKey/folderId.",
        "invalid_credentials_json",
      );
    }
    return { token, folderId };
  }

  const lines = trimmed
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length >= 2) {
    return { token: lines[0], folderId: lines[1] };
  }
  return { token: trimmed };
}

function pickString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * Builds the client config from environment variables.
 *
 * Missing credentials are NOT an error here: the server starts anyway and the
 * check happens per tool call (CredentialsError in client.ts), so an
 * unconfigured install completes the MCP handshake.
 *
 *   WORDSTAT_API_KEY    Yandex Cloud Search API key, or Svedum paste
 *                       (JSON {apiKey,folderId} / two lines)
 *   WORDSTAT_FOLDER_ID  Yandex Cloud folder id (when the key is a plain string)
 *   YANDEX_SEARCH_API_KEY / YANDEX_SEARCH_FOLDER_ID — aliases
 *   WORDSTAT_LANG       Accept-Language (default ru)
 *   WORDSTAT_API_BASE   API root override
 */
export function loadConfig(): WordstatConfig {
  const timeoutMs = Number(process.env.WORDSTAT_TIMEOUT_MS);
  const maxRetries = Number(process.env.WORDSTAT_MAX_RETRIES);

  const fromPaste = parseApiKeyPaste(
    process.env.WORDSTAT_API_KEY || process.env.YANDEX_SEARCH_API_KEY || undefined,
  );
  const folderId =
    fromPaste.folderId ||
    process.env.WORDSTAT_FOLDER_ID ||
    process.env.YANDEX_SEARCH_FOLDER_ID ||
    undefined;

  return {
    // An empty string reads as absent, never as an empty credential.
    token: fromPaste.token || undefined,
    folderId: folderId || undefined,
    apiBase: process.env.WORDSTAT_API_BASE || DEFAULT_API_BASE,
    lang: process.env.WORDSTAT_LANG || "ru",
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 60_000,
    maxRetries: Number.isFinite(maxRetries) && maxRetries >= 0 ? maxRetries : 3,
  };
}
