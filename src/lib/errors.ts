import type { ContentfulStatusCode } from "hono/utils/http-status";

export type ErrorCode =
  | "validation_error"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "username_required"
  | "email_not_verified"
  | "account_suspended"
  | "internal_error";

export class AppError extends Error {
  constructor(
    public status: ContentfulStatusCode,
    public code: ErrorCode,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, "validation_error", message, details);
export const unauthorized = (message = "Giriş gerekli.") => new AppError(401, "unauthorized", message);
export const forbidden = (message = "Bu işlem için yetkiniz yok.") => new AppError(403, "forbidden", message);
export const notFound = (message = "Kayıt bulunamadı.") => new AppError(404, "not_found", message);
export const conflict = (message: string) => new AppError(409, "conflict", message);
export const rateLimited = (message = "Çok fazla istek. Lütfen daha sonra tekrar deneyin.") =>
  new AppError(429, "rate_limited", message);

export function errorBody(e: AppError) {
  return { error: { code: e.code, message: e.message, ...(e.details ? { details: e.details } : {}) } };
}
