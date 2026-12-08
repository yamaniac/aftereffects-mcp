// Dev install: symlink panel/ into the user CEP extensions folder (no sudo). --remove to undo.
import { symlinkSync, rmSync, mkdirSync, lstatSync } from "node:fs";
const linked = (p) => { try { return lstatSync(p).isSymbolicLink(); } catch { return false; } };
const present = (p) => { try { lstatSync(p); return true; } catch { return false; } };
import { homedir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const src = resolve(dirname(fileURLToPath(import.meta.url)), "..", "panel");
const extDir = join(homedir(), "Library", "Application Support", "Adobe", "CEP", "extensions");
const dest = join(extDir, "com.aemcp.bridge");
if (process.argv.includes("--remove")) {
  if (linked(dest)) { rmSync(dest); console.log("removed", dest); }
  else console.log("nothing to remove");
} else {
  mkdirSync(extDir, { recursive: true });
  if (linked(dest)) rmSync(dest); // replace stale or moved link
  else if (present(dest)) { console.error("refusing: non-symlink exists at", dest); process.exit(1); }
  symlinkSync(src, dest);
  console.log("linked", dest, "->", src, "\nRestart After Effects, then Window > Extensions > AE MCP Bridge");
}
