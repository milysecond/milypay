/** `milypay plates <combination> [--state VIC|WA|ALL] [--vehicle car|motorcycle|trailer]` */

export type PlateArgs = {
  combination: string;
  state: string;
  vehicleType?: string;
  /** Everything else (global flags like --api, --json) for parseArgs. */
  rest: string[];
};

const VALUE_FLAGS = new Set(["--base", "--base-url", "--rpc", "--rail", "--ring-asset"]);

/** Index of the `plates` command in argv (global flags may come first), or -1. */
export function platesCommandIndex(argv: string[]): number {
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (VALUE_FLAGS.has(a)) {
      i++;
      continue;
    }
    if (a.startsWith("-")) continue;
    return a === "plates" || a === "plate" ? i : -1;
  }
  return -1;
}

export function splitPlateArgs(argv: string[]): PlateArgs {
  let state = "VIC";
  let vehicleType: string | undefined;
  const positional: string[] = [];
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const [flag, inline] = a.includes("=") ? [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)] : [a, undefined];
    if (flag === "--state" || flag === "-s") state = String(inline ?? argv[++i] ?? state);
    else if (flag === "--vehicle" || flag === "--vehicle-type" || flag === "--vehicleType") vehicleType = String(inline ?? argv[++i] ?? "");
    else if (a.startsWith("-")) {
      rest.push(a);
      // global flags that take a value
      if (VALUE_FLAGS.has(a)) rest.push(String(argv[++i] ?? ""));
    } else positional.push(a);
  }
  // `milypay plates ONE SOL` -> ONESOL
  return { combination: positional.join(""), state: state.toUpperCase(), vehicleType: vehicleType || undefined, rest };
}

export function platesPath(combination: string, state = "VIC", vehicleType?: string): string {
  const qs = new URLSearchParams({ combination, state: state.toUpperCase() });
  if (vehicleType) qs.set("vehicleType", vehicleType.toLowerCase());
  return `/au-plates/check?${qs}`;
}
