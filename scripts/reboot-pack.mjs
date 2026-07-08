#!/usr/bin/env node
/**
 * Reboot Pack (FND-1) — captures a versioned, reproducible snapshot of the engine
 * so any environment can be rebuilt deterministically, and validates deploy
 * preconditions (region lock, required secrets present).
 *
 * Usage:
 *   node scripts/reboot-pack.mjs            # write reboot-pack.json manifest
 *   node scripts/reboot-pack.mjs --verify   # validate env + region, non-zero on failure
 *   node scripts/reboot-pack.mjs --deploy --env staging
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function gitSha() {
  try {
    return execSync("git rev-parse HEAD", { cwd: root }).toString().trim();
  } catch {
    return "unknown";
  }
}

function collectWorkspaceVersions() {
  const out = {};
  for (const group of ["packages", "apps"]) {
    const dir = join(root, group);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      const pkgPath = join(dir, name, "package.json");
      if (existsSync(pkgPath)) {
        const pkg = readJson(pkgPath);
        out[pkg.name] = pkg.version;
      }
    }
  }
  return out;
}

// Required secrets by concern (mirrors .env.example / config.ts).
const REQUIRED_SECRETS = [
  "DUKASTACK_API_KEYS",
  "MPESA_CONSUMER_KEY",
  "MPESA_CONSUMER_SECRET",
  "MPESA_PASSKEY",
  "MPESA_CALLBACK_TOKEN",
];

function buildManifest() {
  const rootPkg = readJson(join(root, "package.json"));
  return {
    name: "dukastack-reboot-pack",
    engineVersion: rootPkg.version,
    generatedFromSha: gitSha(),
    node: process.version,
    regionLock: "eu-west-1",
    workspaces: collectWorkspaceVersions(),
    requiredSecrets: REQUIRED_SECRETS,
    substrate: "medusa-v2-compatible (dukastack domain packages)",
  };
}

function verify() {
  const problems = [];
  const region = process.env.SUPABASE_REGION ?? "eu-west-1";
  if (region !== "eu-west-1") {
    problems.push(`Region must be eu-west-1 (got "${region}")`);
  }
  for (const key of REQUIRED_SECRETS) {
    if (!process.env[key]) problems.push(`Missing required secret: ${key}`);
  }
  if (problems.length > 0) {
    console.error("Reboot Pack verification FAILED:");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log("Reboot Pack verification passed: region locked, required secrets present.");
}

if (args.has("--verify")) {
  verify();
} else if (args.has("--deploy")) {
  verify();
  const manifest = buildManifest();
  console.log(
    `Deploying engine ${manifest.engineVersion} (${manifest.generatedFromSha.slice(0, 8)})`,
  );
  console.log(
    "Steps: build → run migrations → boot API/admin. (Infra-specific runner wires this.)",
  );
} else {
  const manifest = buildManifest();
  const outPath = join(root, "reboot-pack.json");
  writeFileSync(outPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`Wrote ${outPath}`);
  console.log(JSON.stringify(manifest, null, 2));
}
