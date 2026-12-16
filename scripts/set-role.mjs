// Usage: node scripts/set-role.mjs <email> <member|moderator|admin> [--env local|staging|production]
// Makes the account a moderator/admin (and trusted). Runs `wrangler d1 execute` against the chosen database.
import { execFileSync } from "node:child_process";

const [email, role, ...rest] = process.argv.slice(2);
const envIdx = rest.indexOf("--env");
const target = envIdx >= 0 ? rest[envIdx + 1] : "local";
if (
  !email ||
  !["member", "moderator", "admin"].includes(role) ||
  !["local", "staging", "production"].includes(target)
) {
  console.error(
    "Usage: node scripts/set-role.mjs <email> <member|moderator|admin> [--env local|staging|production]",
  );
  process.exit(1);
}
if (!/^[^\s'@]+@[^\s'@]+$/.test(email)) {
  console.error("Invalid email");
  process.exit(1);
}
const trusted = role === "member" ? "" : ", trusted = 1, trust_mode = 'manual'";
const sql = `UPDATE users SET role = '${role}'${trusted} WHERE email = '${email}' COLLATE NOCASE AND status = 'active';
INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, meta, created_at)
  SELECT 'l_cli_' || hex(randomblob(8)), NULL, 'user.role_cli', 'user', id, '{"to":"${role}"}', strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM users WHERE email = '${email}' COLLATE NOCASE;
SELECT id, username, role, trusted FROM users WHERE email = '${email}' COLLATE NOCASE;`;
const args = ["wrangler", "d1", "execute", "DB", "--command", sql];
if (target === "local") args.push("--local");
else args.push("--remote", "--env", target);
execFileSync("npx", args, { stdio: "inherit" });
