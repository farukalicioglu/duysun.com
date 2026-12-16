import type { CurrentUser, Role, UserStatus } from "../env";

export interface UserRow {
  id: string;
  email: string;
  email_verified: number;
  username: string | null;
  role: Role;
  status: UserStatus;
  trusted: number;
  trust_mode: "auto" | "manual";
  created_at: string;
  license_accepted_at: string | null;
  deleted_at: string | null;
}

export function toCurrentUser(r: UserRow): CurrentUser {
  return {
    id: r.id,
    email: r.email,
    emailVerified: Boolean(r.email_verified),
    username: r.username,
    role: r.role,
    status: r.status,
    trusted: Boolean(r.trusted),
    createdAt: r.created_at,
  };
}

export async function getUserRow(db: D1Database, id: string): Promise<UserRow | null> {
  return db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();
}

export async function getUserByUsername(db: D1Database, username: string): Promise<UserRow | null> {
  return db
    .prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE AND status != 'deleted'")
    .bind(username)
    .first<UserRow>();
}

export function publicUser(r: { id: string; username: string | null; created_at: string }) {
  return { id: r.id, username: r.username, joined_at: r.created_at };
}
