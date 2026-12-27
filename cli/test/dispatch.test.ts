import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { HELP_ALIASES, HELP_COMMANDS } from "../src/help.ts";

const indexSrc = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
const mainSrc = indexSrc.slice(indexSrc.indexOf("async function main"));
const ringSrc = indexSrc.slice(indexSrc.indexOf("async function cmdRing"), indexSrc.indexOf("async function main"));

function hasCase(src: string, name: string): boolean {
  return new RegExp(`case "${name}":`).test(src);
}

describe("CLI command dispatch", () => {
  it("registers every documented command on main(), not inside another command", () => {
    assert.doesNotMatch(
      ringSrc,
      /ppsr/,
      'Put ppsr in main()\'s switch in cli/src/index.ts. Do not paste a new command into cmdRing or another subcommand switch.',
    );
    for (const cmd of HELP_COMMANDS) {
      if (cmd === "mcp" || cmd === "help") continue;
      assert.equal(
        hasCase(mainSrc, cmd),
        true,
        `Documented command "${cmd}" is missing from main()'s switch. Add case "${cmd}" in cli/src/index.ts. Do not paste it into cmdRing or another command.`,
      );
    }
    for (const alias of Object.keys(HELP_ALIASES)) {
      if (alias === "help") continue;
      assert.equal(
        hasCase(mainSrc, alias),
        true,
        `Alias "${alias}" is missing from main()'s switch. Add case "${alias}" next to case "${HELP_ALIASES[alias]}" in cli/src/index.ts.`,
      );
    }
  });

  it("keeps ring address on the ring status path", () => {
    assert.match(ringSrc, /case "address":/);
    assert.match(ringSrc, /falls through/);
    assert.match(ringSrc, /ringStatus\(\)/);
  });
});
