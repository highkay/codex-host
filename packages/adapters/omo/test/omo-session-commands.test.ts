import { describe, expect, it } from "vitest";
import {
  omoBuiltInCommandCatalog,
  omoDynamicCommandPrompt,
  omoLiveCommandCatalog,
  parseOmoNativeCommands,
} from "../src/omo-session-commands.js";
import type { HarnessCommandCatalog } from "@codexhost/shared-contracts";

const nativeCatalog = (): HarnessCommandCatalog =>
  omoLiveCommandCatalog(omoBuiltInCommandCatalog, parseOmoNativeCommands(sampleResponse()));
function sampleResponse(): unknown {
  return {
    data: {
      commands: [
        {
          name: "todo",
          description: "Show or edit the todo list",
          source: "extension",
          syntax: "slash",
        },
        {
          name: "/reasoning",
          description: "Show or toggle reasoning",
          source: "extension",
          syntax: "slash",
        },
        {
          name: "skill:ulw-plan",
          description: "Planning consultant",
          source: "skill",
          syntax: "dollar",
        },
        {
          name: "keybindings",
          description: "TUI keybindings",
          source: "extension",
          syntax: "slash",
        },
        { name: "tui", description: "TUI stats", source: "extension", syntax: "slash" },
        { name: "", description: "nameless", source: "extension", syntax: "slash" },
        { name: "has space", description: "invalid", source: "extension", syntax: "slash" },
      ],
    },
  };
}

describe("omo session commands", () => {
  it("parses the native get_commands payload", () => {
    const parsed = parseOmoNativeCommands(sampleResponse());
    expect(parsed.map((command) => command.name)).toEqual([
      "todo",
      "reasoning",
      "skill:ulw-plan",
      "keybindings",
      "tui",
      "has space",
    ]);
  });

  it("merges native commands into a live catalog with dynamic ids", () => {
    const catalog = nativeCatalog();
    expect(catalog.commands.map((command) => command.id).sort()).toEqual(
      ["omo.slash.reasoning", "omo.slash.skill:ulw-plan", "omo.slash.todo"].sort(),
    );
    const todo = catalog.commands.find((command) => command.label === "todo");
    expect(todo?.invocation).toBe("/todo");
    expect(todo?.argumentMode).toBe("text");
    const skill = catalog.commands.find((command) => command.label === "skill:ulw-plan");
    expect(skill?.id).toBe("omo.slash.skill:ulw-plan");
  });

  it("excludes TUI-only and common policy commands", () => {
    const catalog = omoLiveCommandCatalog(omoBuiltInCommandCatalog, [
      ...parseOmoNativeCommands(sampleResponse()),
      { name: "sessions", source: "extension" },
      { name: "goal", source: "extension" },
      { name: "fast", source: "extension" },
    ]);
    const names = catalog.commands.map((command) => command.label);
    expect(names).not.toContain("keybindings");
    expect(names).not.toContain("tui");
    expect(names).not.toContain("sessions");
    expect(names).not.toContain("goal");
    expect(names).not.toContain("fast");
  });

  it("emits slash prompt text for extension commands with arguments", () => {
    const catalog = nativeCatalog();
    expect(omoDynamicCommandPrompt(catalog, "omo.slash.todo", "edit")).toBe("/todo edit");
    expect(omoDynamicCommandPrompt(catalog, "omo.slash.reasoning", undefined)).toBe("/reasoning");
  });

  it("emits dollar prompt text for skill commands", () => {
    const catalog = nativeCatalog();
    expect(omoDynamicCommandPrompt(catalog, "omo.slash.skill:ulw-plan", "fix the bug")).toBe(
      "$skill:ulw-plan fix the bug",
    );
    expect(omoDynamicCommandPrompt(catalog, "omo.slash.skill:ulw-plan", "  ")).toBe(
      "$skill:ulw-plan",
    );
  });

  it("returns null for unknown or non-dynamic ids", () => {
    const catalog = nativeCatalog();
    expect(omoDynamicCommandPrompt(catalog, "pi.compact", "x")).toBeNull();
    expect(omoDynamicCommandPrompt(catalog, "omo.slash.nothing", "x")).toBeNull();
    expect(omoDynamicCommandPrompt(catalog, "", undefined)).toBeNull();
  });
});
