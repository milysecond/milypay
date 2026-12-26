// Australian personal property security-interest and vehicle encumbrance CLI path builders.
// Public copy rule: keep descriptions generic; never name upstream suppliers or providers.

function digitsOnly(s: string): string {
  return s.replace(/\D/g, "");
}

function flagValue(argv: string[], flag: string): string | undefined {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === flag) return argv[i + 1];
    if (argv[i].startsWith(flag + "=")) return argv[i].slice(flag.length + 1);
  }
  return undefined;
}

function positionals(argv: string[], valueFlags: Set<string>): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (valueFlags.has(a)) {
      i++;
      continue;
    }
    if (a.startsWith("--")) continue;
    out.push(a);
  }
  return out;
}

export type PpsrCommand =
  | { kind: "json"; path: string }
  | { kind: "certificate"; path: string; out?: string };

const ORG_FLAGS = new Set(["--acn", "--abn", "--arbn", "--arsn"]);
const SERIAL_FLAGS = new Set(["--vin", "--serial", "--type"]);
const TOKEN_FLAGS = new Set(["--token", "--out"]);

export function resolvePpsrCommand(rest: string[], envToken?: string): PpsrCommand {
  const sub = String(rest[0] || "catalogue").toLowerCase();
  const tail = rest.slice(1);

  if (sub === "catalogue" || sub === "catalog" || sub === "list") {
    return { kind: "json", path: "/au-ppsr" };
  }

  if (sub === "sample" || sub === "examples") {
    return { kind: "json", path: "/au-ppsr/sample" };
  }

  if (sub === "organisation" || sub === "organization" || sub === "org") {
    const acn = flagValue(tail, "--acn");
    const abn = flagValue(tail, "--abn");
    const arbn = flagValue(tail, "--arbn");
    const arsn = flagValue(tail, "--arsn");
    const pos = positionals(tail, ORG_FLAGS);

    const qs = new URLSearchParams();
    if (acn) qs.set("acn", digitsOnly(acn));
    else if (abn) qs.set("abn", digitsOnly(abn));
    else if (arbn) qs.set("arbn", digitsOnly(arbn));
    else if (arsn) qs.set("arsn", digitsOnly(arsn));
    else if (pos[0]) {
      const d = digitsOnly(pos[0]);
      if (d.length === 9) qs.set("acn", d);
      else if (d.length === 11) qs.set("abn", d);
      else throw new Error("Organisation number must be a 9-digit ACN or 11-digit ABN (or pass --arbn / --arsn)");
    } else {
      throw new Error("Usage: milypay ppsr organisation <acn|abn> | --acn <9d> | --abn <11d> | --arbn <9d> | --arsn <9d>");
    }
    return { kind: "json", path: `/au-ppsr/organisation?${qs}` };
  }

  if (sub === "serial" || sub === "vin") {
    const vinFlag = flagValue(tail, "--vin");
    const serialFlag = flagValue(tail, "--serial");
    const typeFlag = flagValue(tail, "--type")?.toLowerCase();
    const pos = positionals(tail, SERIAL_FLAGS);

    const qs = new URLSearchParams();
    if (vinFlag) {
      qs.set("vin", vinFlag.trim());
    } else if (serialFlag) {
      if (!typeFlag || !["chassis", "hin", "aircraft"].includes(typeFlag)) {
        throw new Error("When using --serial, pass --type chassis|hin|aircraft");
      }
      qs.set("serial", serialFlag.trim());
      qs.set("type", typeFlag);
    } else if (pos[0]) {
      if (typeFlag && typeFlag !== "vin") {
        if (!["chassis", "hin", "aircraft"].includes(typeFlag)) {
          throw new Error("--type must be vin, chassis, hin, or aircraft");
        }
        qs.set("serial", pos[0].trim());
        qs.set("type", typeFlag);
      } else {
        qs.set("vin", pos[0].trim());
      }
    } else {
      throw new Error("Usage: milypay ppsr serial <vin> | <serial> --type chassis|hin|aircraft");
    }
    return { kind: "json", path: `/au-ppsr/serial?${qs}` };
  }

  if (sub === "registration" || sub === "reg") {
    const pos = positionals(tail, new Set());
    const num = digitsOnly(pos[0] || "");
    if (num.length !== 15) {
      throw new Error("Usage: milypay ppsr registration <15-digit registration number>");
    }
    return { kind: "json", path: `/au-ppsr/registration?number=${encodeURIComponent(num)}` };
  }

  if (sub === "status" || sub === "search") {
    const pos = positionals(tail, TOKEN_FLAGS);
    const id = pos[0]?.trim();
    const token = flagValue(tail, "--token") || envToken;
    if (!id || !token) {
      throw new Error("Usage: milypay ppsr status <searchId> --token <buyer token>");
    }
    const qs = new URLSearchParams({ token });
    return { kind: "json", path: `/au-ppsr/searches/${encodeURIComponent(id)}?${qs}` };
  }

  if (sub === "certificate" || sub === "cert") {
    const pos = positionals(tail, TOKEN_FLAGS);
    const id = pos[0]?.trim();
    const cert = pos[1]?.trim();
    const token = flagValue(tail, "--token") || envToken;
    const out = flagValue(tail, "--out");
    if (!id || !cert || !token) {
      throw new Error("Usage: milypay ppsr certificate <searchId> <certificateNumber> --token <buyer token> [--out file.pdf]");
    }
    const qs = new URLSearchParams({ token });
    return {
      kind: "certificate",
      path: `/au-ppsr/searches/${encodeURIComponent(id)}/certificates/${encodeURIComponent(cert)}?${qs}`,
      out,
    };
  }

  throw new Error("Usage: milypay ppsr [catalogue|sample|organisation|serial|registration|status|certificate] …");
}
