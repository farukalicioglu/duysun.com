export interface Bindings {
  DB: D1Database;
  ASSETS: Fetcher;
  ENVIRONMENT: "development" | "test" | "staging" | "production";
  BASE_URL: string;
  EMAIL_FROM: string;
  TURNSTILE_SITE_KEY: string;
  TURNSTILE_SECRET_KEY?: string;
  TRUST_THRESHOLD: string;
  BETTER_AUTH_SECRET: string;
  RESEND_API_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}

export type Role = "member" | "moderator" | "admin";
export type UserStatus = "active" | "suspended" | "deleted";

export interface CurrentUser {
  id: string;
  email: string;
  emailVerified: boolean;
  username: string | null;
  role: Role;
  status: UserStatus;
  trusted: boolean;
  createdAt: string;
}

export interface Viewer {
  user: CurrentUser;
  /** "session" = browser cookie, "token" = API bearer token */
  via: "session" | "token";
  scopes: Scope[];
  sessionCreatedAt?: string;
}

export type Scope = "read" | "write";

export interface Variables {
  viewer: Viewer | null;
  requestId: string;
}

export type AppEnv = { Bindings: Bindings; Variables: Variables };
