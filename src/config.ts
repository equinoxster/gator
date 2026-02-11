import fs from "fs";
import os from "os";
import path from "path";

export type Config = {
  dbUrl: string;
  currentUserName: string;
};

export function setUser(cfg: Config, userName: string): void {
  const updatedConfig: Config = {
    ...cfg,
    currentUserName: userName,
  };

  writeConfig(updatedConfig);
}

export function readConfig(): Config {
  const configPath = getConfigFilePath();
  const rawContents = fs.readFileSync(configPath, { encoding: "utf-8" });
  const parsed = JSON.parse(rawContents) as unknown;

  return validateConfig(parsed);
}

function getConfigFilePath(): string {
  const homeDir = os.homedir();
  return path.join(homeDir, ".gatorconfig.json");
}

function writeConfig(cfg: Config): void {
  const configPath = getConfigFilePath();
  const serialized = JSON.stringify(
    {
      db_url: cfg.dbUrl,
      current_user_name: cfg.currentUserName,
    },
    null,
    2,
  );

  fs.writeFileSync(configPath, serialized, { encoding: "utf-8" });
}

function validateConfig(rawConfig: unknown): Config {
  if (rawConfig === null || typeof rawConfig !== "object") {
    throw new Error("Config is not an object");
  }

  const maybeConfig = rawConfig as {
    db_url?: unknown;
    current_user_name?: unknown;
  };

  if (typeof maybeConfig.db_url !== "string") {
    throw new Error("Config db_url must be a string");
  }

  let currentUserName = "";
  if (typeof maybeConfig.current_user_name === "string") {
    currentUserName = maybeConfig.current_user_name;
  } else if (typeof maybeConfig.current_user_name !== "undefined") {
    throw new Error("Config current_user_name must be a string");
  }

  return {
    dbUrl: maybeConfig.db_url,
    currentUserName,
  };
}
