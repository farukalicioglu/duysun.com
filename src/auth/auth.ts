import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import type { Bindings } from "../env";
import { newId } from "../lib/ids";
import { validateUsername } from "../lib/text";
import { mailTemplates, sendEmail } from "../services/email";

const ID_PREFIX: Record<string, string> = { user: "u", session: "s", account: "a", verification: "v" };

/** Better Auth instance. Created per request because bindings are request-scoped on Workers. */
export function createAuth(env: Bindings) {
  const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const secure = env.BASE_URL.startsWith("https://");
  return betterAuth({
    appName: "Duysun",
    baseURL: env.BASE_URL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    trustedOrigins: [env.BASE_URL],
    rateLimit: { enabled: false }, // own D1-based limits (src/services/ratelimit.ts)
    telemetry: { enabled: false },
    advanced: {
      useSecureCookies: secure,
      cookiePrefix: "duysun",
      ipAddress: { disableIpTracking: true },
      database: { generateId: ({ model }) => newId(ID_PREFIX[model] ?? "x") },
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure },
    },
    user: {
      modelName: "users",
      fields: { emailVerified: "email_verified", createdAt: "created_at", updatedAt: "updated_at" },
      additionalFields: {
        username: { type: "string", required: false, input: true, fieldName: "username" },
        role: { type: "string", required: false, input: false, defaultValue: "member", fieldName: "role" },
        status: {
          type: "string",
          required: false,
          input: false,
          defaultValue: "active",
          fieldName: "status",
        },
        trusted: {
          type: "boolean",
          required: false,
          input: false,
          defaultValue: false,
          fieldName: "trusted",
        },
        trustMode: {
          type: "string",
          required: false,
          input: false,
          defaultValue: "auto",
          fieldName: "trust_mode",
        },
        licenseAcceptedAt: { type: "string", required: false, input: true, fieldName: "license_accepted_at" },
      },
    },
    session: {
      modelName: "sessions",
      fields: {
        userId: "user_id",
        expiresAt: "expires_at",
        ipAddress: "ip_address",
        userAgent: "user_agent",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    account: {
      modelName: "auth_accounts",
      fields: {
        accountId: "account_id",
        providerId: "provider_id",
        userId: "user_id",
        accessToken: "access_token",
        refreshToken: "refresh_token",
        idToken: "id_token",
        accessTokenExpiresAt: "access_token_expires_at",
        refreshTokenExpiresAt: "refresh_token_expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
      // Google can only be linked explicitly from /account after a fresh login (kapsam §4).
      accountLinking: { enabled: true, disableImplicitLinking: true, trustedProviders: [] },
    },
    verification: {
      modelName: "verification_tokens",
      fields: { expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at" },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await sendEmail(env, { to: user.email, ...mailTemplates.reset(url) });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 3600,
      sendVerificationEmail: async ({ user, url }) => {
        await sendEmail(env, { to: user.email, ...mailTemplates.verify(url) });
      },
    },
    socialProviders: googleEnabled
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID!,
            clientSecret: env.GOOGLE_CLIENT_SECRET!,
            prompt: "select_account",
          },
        }
      : {},
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const row = await env.DB.prepare("SELECT status FROM users WHERE id = ?")
              .bind(session.userId)
              .first<{ status: string }>();
            if (!row || row.status !== "active") {
              throw new APIError("FORBIDDEN", { message: "Bu hesap askıya alınmış veya silinmiş." });
            }
            return { data: session };
          },
        },
      },
      user: {
        create: {
          before: async (user) => {
            const u = user as typeof user & { username?: string | null };
            if (u.username) {
              const v = validateUsername(u.username);
              if (!v.ok) throw new APIError("BAD_REQUEST", { message: v.error });
              return { data: { ...user, username: v.value } };
            }
            return { data: { ...user, username: null } };
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
