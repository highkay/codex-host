import { liveHarnessCommandPrompt, mergeLiveHarnessCommands } from "@codexhost/harness-adapter";
import { harnessCommandCatalogSchema } from "@codexhost/shared-contracts";
import type { HarnessCommandCatalog } from "@codexhost/shared-contracts";

/**
 * Commands the OmO engine reports but that only act in its native TUI or
 * replace surfaces the Host owns. The shared common exclusions already cover
 * the generic set (sessions, model, permissions, mcp, goal, loop, ...); these
 * are OmO-specific:
 * - `tui`, `keybindings`, `help` read or drive the TUI client itself.
 * - `answer` opens the TUI question prompt; Host dialogs already surface
 *   pending questions through the interaction channel.
 * - `handoff`, `ir`, `remote`, the `account`-family, `bug`, `feedback` need
 *   native login or terminal flows outside a conversation Turn.
 * - `computer` toggles the desktop-control subsystem from the TUI.
 */
const OMO_EXCLUDED_LIVE_COMMANDS: ReadonlySet<string> = new Set([
  "tui",
  "keybindings",
  "help",
  "answer",
  "handoff",
  "ir",
  "remote",
  "account",
  "gpt-account",
  "claude-account",
  "cursor-account",
  "bug",
  "feedback",
  "computer",
]);

const OMO_SKILL_COMMAND_PREFIX = "skill:";
const OMO_DYNAMIC_ID_PREFIX = "omo.slash.";

export interface OmoNativeCommand {
  name: string;
  description?: string;
  source?: string;
  syntax?: string;
}

export function parseOmoNativeCommands(response: unknown): OmoNativeCommand[] {
  const data =
    typeof response === "object" && response !== null
      ? (response as { data?: { commands?: unknown } }).data
      : undefined;
  if (!Array.isArray(data?.commands)) return [];
  return data.commands.flatMap((entry: unknown) => {
    if (typeof entry !== "object" || entry === null) return [];
    const record = entry as Record<string, unknown>;
    const name = typeof record.name === "string" ? record.name.trim().replace(/^\//u, "") : "";
    if (!name) return [];
    return [
      {
        name,
        ...(typeof record.description === "string" ? { description: record.description } : {}),
        ...(typeof record.source === "string" ? { source: record.source } : {}),
        ...(typeof record.syntax === "string" ? { syntax: record.syntax } : {}),
      },
    ];
  });
}

/** Built-ins plus the running Session's live commands. */
export function omoLiveCommandCatalog(
  builtIns: HarnessCommandCatalog,
  native: readonly OmoNativeCommand[] | null,
): HarnessCommandCatalog {
  return mergeLiveHarnessCommands(
    builtIns,
    OMO_DYNAMIC_ID_PREFIX,
    native?.map((command) => ({
      name: command.name,
      ...(command.description ? { description: command.description } : {}),
    })) ?? null,
    { names: OMO_EXCLUDED_LIVE_COMMANDS },
  );
}

/** Prompt text for a dynamic command, or null when the id is not dynamic. */
export function omoDynamicCommandPrompt(
  catalog: HarnessCommandCatalog,
  commandId: string,
  argumentText: string | undefined,
): string | null {
  if (commandId.startsWith(`${OMO_DYNAMIC_ID_PREFIX}${OMO_SKILL_COMMAND_PREFIX}`)) {
    const descriptor = catalog.commands.find(({ id }) => id === commandId);
    if (descriptor && descriptor.label.startsWith(OMO_SKILL_COMMAND_PREFIX)) {
      const text = typeof argumentText === "string" ? argumentText.trim() : "";
      const invocation = `$${descriptor.label}`;
      return text ? `${invocation} ${text}` : invocation;
    }
  }
  return liveHarnessCommandPrompt(catalog, OMO_DYNAMIC_ID_PREFIX, commandId, argumentText);
}

/** OmO has no curated built-in commands: the catalog starts empty. */
export const omoBuiltInCommandCatalog: HarnessCommandCatalog = harnessCommandCatalogSchema.parse({
  commands: [],
});
