import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type {
  CordBotClient,
  SlashCommandBuilder,
  SlashCommandDefinition,
  SlashCommandHandler,
} from "@cord/bot-sdk";

export interface CommandModule {
  command: SlashCommandDefinition | SlashCommandBuilder;
  execute: SlashCommandHandler;
}

export type CommandModuleExport<TContext = unknown> =
  | CommandModule
  | CommandModule[]
  | ((
      bot: CordBotClient,
      context: TContext,
    ) => CommandModule | CommandModule[] | void | Promise<CommandModule | CommandModule[] | void>);

export type EventModuleExport<TContext = unknown> = (
  bot: CordBotClient,
  context: TContext,
) => void | Promise<void>;

const VALID_EXTENSIONS = [".ts", ".mts", ".js", ".mjs"];

async function listModuleFiles(dir: string): Promise<string[]> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw err;
  }

  return entries
    .filter((name) => {
      if (name.startsWith("_")) return false;
      if (name.endsWith(".d.ts") || name.endsWith(".d.mts")) return false;
      if (/\.(test|spec)\.[^.]+$/.test(name)) return false;
      return VALID_EXTENSIONS.some((ext) => name.endsWith(ext));
    })
    .sort((a, b) => a.localeCompare(b));
}

function isCommandModule(value: unknown): value is CommandModule {
  return (
    typeof value === "object" &&
    value !== null &&
    "command" in value &&
    "execute" in value &&
    typeof (value as CommandModule).execute === "function"
  );
}

export async function loadCommands<TContext = unknown>(
  bot: CordBotClient,
  dir: string,
  context?: TContext,
  wrapExecute?: (name: string, fn: SlashCommandHandler) => SlashCommandHandler,
): Promise<string[]> {
  const files = await listModuleFiles(dir);
  const loaded: string[] = [];

  for (const file of files) {
    const mod = (await import(pathToFileURL(join(dir, file)).href)) as {
      default?: CommandModuleExport<TContext>;
    };
    const exported = mod.default;
    if (!exported) continue;

    const resolved =
      typeof exported === "function" ? await exported(bot, context as TContext) : exported;

    if (!resolved) continue;

    const items = Array.isArray(resolved) ? resolved : [resolved];
    for (const item of items) {
      if (isCommandModule(item)) {
        const rawName = "toJSON" in item.command ? item.command.toJSON().name : item.command.name;
        const name = rawName.trim().toLowerCase();
        const handler = wrapExecute ? wrapExecute(name, item.execute) : item.execute;
        bot.command(item.command, handler);
        loaded.push(name);
      }
    }
  }

  return loaded;
}

export async function loadEvents<TContext = unknown>(
  bot: CordBotClient,
  dir: string,
  context?: TContext,
): Promise<string[]> {
  const files = await listModuleFiles(dir);
  const loaded: string[] = [];

  for (const file of files) {
    const mod = (await import(pathToFileURL(join(dir, file)).href)) as {
      default?: EventModuleExport<TContext>;
    };
    if (typeof mod.default === "function") {
      await mod.default(bot, context as TContext);
      loaded.push(file);
    }
  }

  return loaded;
}
