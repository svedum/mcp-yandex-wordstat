import { test } from "node:test";
import assert from "node:assert/strict";

import { ConfigError, loadConfig, parseApiKeyPaste } from "./config.js";

function withEnv(vars: Record<string, string | undefined>, run: () => void): void {
  const saved = new Map(Object.keys(vars).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(vars)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    run();
  } finally {
    for (const [k, v] of saved) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test("a missing api key does not throw — the server must start degraded", () => {
  withEnv(
    {
      WORDSTAT_API_KEY: undefined,
      YANDEX_SEARCH_API_KEY: undefined,
      WORDSTAT_FOLDER_ID: "folder",
      YANDEX_SEARCH_FOLDER_ID: undefined,
    },
    () => {
      const config = loadConfig();
      assert.equal(config.token, undefined);
      assert.equal(config.folderId, "folder");
    },
  );
});

test("a missing folder id does not throw either", () => {
  withEnv(
    {
      WORDSTAT_API_KEY: "key",
      WORDSTAT_FOLDER_ID: undefined,
      YANDEX_SEARCH_FOLDER_ID: undefined,
    },
    () => {
      const config = loadConfig();
      assert.equal(config.token, "key");
      assert.equal(config.folderId, undefined);
    },
  );
});

test("with neither variable the config still loads, with defaults intact", () => {
  withEnv(
    {
      WORDSTAT_API_KEY: undefined,
      YANDEX_SEARCH_API_KEY: undefined,
      WORDSTAT_FOLDER_ID: undefined,
      YANDEX_SEARCH_FOLDER_ID: undefined,
      WORDSTAT_API_BASE: undefined,
    },
    () => {
      const config = loadConfig();
      assert.equal(config.token, undefined);
      assert.equal(config.folderId, undefined);
      assert.equal(config.apiBase, "https://searchapi.api.cloud.yandex.net");
    },
  );
});

test("an empty value is treated as absent, not as an empty credential", () => {
  withEnv({ WORDSTAT_API_KEY: "", WORDSTAT_FOLDER_ID: "" }, () => {
    const config = loadConfig();
    assert.equal(config.token, undefined);
    assert.equal(config.folderId, undefined);
  });
});

test("a fully configured server loads without throwing", () => {
  withEnv({ WORDSTAT_API_KEY: "key", WORDSTAT_FOLDER_ID: "folder" }, () => {
    const config = loadConfig();
    assert.equal(config.token, "key");
    assert.equal(config.folderId, "folder");
  });
});

test("JSON paste carries both credentials in WORDSTAT_API_KEY", () => {
  withEnv(
    {
      WORDSTAT_API_KEY: JSON.stringify({ apiKey: "AQVN-key", folderId: "b1gfolder" }),
      WORDSTAT_FOLDER_ID: undefined,
      YANDEX_SEARCH_FOLDER_ID: undefined,
    },
    () => {
      const config = loadConfig();
      assert.equal(config.token, "AQVN-key");
      assert.equal(config.folderId, "b1gfolder");
    },
  );
});

test("two-line paste carries key and folder id", () => {
  withEnv(
    {
      WORDSTAT_API_KEY: "AQVN-key\nb1gfolder",
      WORDSTAT_FOLDER_ID: undefined,
      YANDEX_SEARCH_FOLDER_ID: undefined,
    },
    () => {
      const config = loadConfig();
      assert.equal(config.token, "AQVN-key");
      assert.equal(config.folderId, "b1gfolder");
    },
  );
});

test("YANDEX_SEARCH_* aliases work for external clients", () => {
  withEnv(
    {
      WORDSTAT_API_KEY: undefined,
      WORDSTAT_FOLDER_ID: undefined,
      YANDEX_SEARCH_API_KEY: "search-key",
      YANDEX_SEARCH_FOLDER_ID: "b1gsearch",
    },
    () => {
      const config = loadConfig();
      assert.equal(config.token, "search-key");
      assert.equal(config.folderId, "b1gsearch");
    },
  );
});

test("malformed JSON paste throws ConfigError", () => {
  assert.throws(() => parseApiKeyPaste("{not-json"), (err: unknown) => {
    assert.ok(err instanceof ConfigError);
    assert.equal(err.reason, "invalid_credentials_json");
    return true;
  });
});
