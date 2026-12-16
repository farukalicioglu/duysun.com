import { z } from "zod";
import { badRequest } from "../lib/errors";
import {
  CONTENT_MAX,
  canonicalLanguage,
  charLength,
  normalizeContent,
  parseTags,
  TAG_MAX_COUNT,
  TAG_MAX_LENGTH,
  validHttpUrl,
} from "../lib/text";

export const ROOT_TYPES = ["question", "announcement", "information"] as const;
export type RootType = (typeof ROOT_TYPES)[number];
export type PostType = RootType | "reply";

/** Raw input shape accepted by both the JSON API and web forms. */
export const postInputSchema = z.object({
  content: z.string({ error: "İçerik gerekli." }),
  type: z.string().nullish(),
  language: z.string().nullish(),
  tags: z.union([z.array(z.string()), z.string()]).nullish(),
  source_url: z.string().nullish(),
  ai_assisted: z.union([z.boolean(), z.string()]).nullish(),
  parent_id: z.string().nullish(),
});
export type PostInputRaw = z.input<typeof postInputSchema>;

export interface PostInput {
  content: string;
  type: RootType | null;
  language: string | null;
  tags: string[];
  sourceUrl: string | null;
  aiAssisted: boolean;
  parentId: string | null;
}

export type FieldErrors = Record<string, string>;

export function validatePostInput(raw: unknown, opts: { allowParent: boolean }): PostInput {
  const parsed = postInputSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: FieldErrors = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0] ?? "body")] = issue.message;
    throw badRequest("Geçersiz istek.", errors);
  }
  const r = parsed.data;
  const errors: FieldErrors = {};

  const content = normalizeContent(r.content);
  if (!content) errors.content = "İçerik boş olamaz.";
  else if (charLength(content) > CONTENT_MAX)
    errors.content = `İçerik en fazla ${CONTENT_MAX} karakter olabilir.`;

  let type: RootType | null = null;
  if (r.type && r.type !== "") {
    if ((ROOT_TYPES as readonly string[]).includes(r.type)) type = r.type as RootType;
    else if (r.type !== "reply") errors.type = "Tür question, announcement veya information olmalı.";
  }

  let language: string | null = null;
  if (r.language && r.language.trim() !== "") {
    language = canonicalLanguage(r.language);
    if (!language) errors.language = "Dil geçerli bir BCP 47 kodu olmalı (ör. tr, en, de).";
  }

  const rawTags = Array.isArray(r.tags) ? r.tags : r.tags ? [r.tags] : [];
  const tags = parseTags(rawTags.flatMap((t) => t.split(/[,\s]+/)));
  if (tags.length > TAG_MAX_COUNT) errors.tags = `En fazla ${TAG_MAX_COUNT} etiket eklenebilir.`;
  else if (tags.some((t) => charLength(t) > TAG_MAX_LENGTH))
    errors.tags = `Her etiket en fazla ${TAG_MAX_LENGTH} karakter olabilir.`;
  else if (rawTags.some((t) => t.trim() !== "") && tags.length === 0) errors.tags = "Etiketler geçersiz.";

  let sourceUrl: string | null = null;
  if (r.source_url && r.source_url.trim() !== "") {
    sourceUrl = validHttpUrl(r.source_url);
    if (!sourceUrl) errors.source_url = "Kaynak bağlantısı geçerli bir http(s) adresi olmalı.";
  }

  const aiAssisted = r.ai_assisted === true || r.ai_assisted === "on" || r.ai_assisted === "true";

  let parentId: string | null = null;
  if (r.parent_id && r.parent_id.trim() !== "") {
    if (!opts.allowParent) errors.parent_id = "Bu işlemde parent_id kullanılamaz.";
    else parentId = r.parent_id.trim();
  }

  if (Object.keys(errors).length > 0) throw badRequest("Doğrulama hatası.", errors);
  return { content, type, language, tags, sourceUrl, aiAssisted, parentId };
}

export const REPORT_CATEGORIES = ["spam", "harassment", "personal_data", "misleading", "other"] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];
export const REPORT_LABELS: Record<ReportCategory, string> = {
  spam: "Spam",
  harassment: "Taciz",
  personal_data: "Kişisel veri",
  misleading: "Yanıltıcı içerik",
  other: "Diğer",
};

export const reportSchema = z.object({
  category: z.enum(REPORT_CATEGORIES, { error: "Geçerli bir rapor kategorisi seçin." }),
  note: z.string().max(500, "Not en fazla 500 karakter olabilir.").nullish(),
});

export const tokenSchema = z.object({
  name: z.string().trim().min(1, "Ad gerekli.").max(60, "Ad en fazla 60 karakter."),
  scopes: z
    .array(z.enum(["read", "write"]))
    .min(1, "En az bir kapsam seçin.")
    .default(["read", "write"]),
  expires_in_days: z.coerce.number().int().min(1).max(365).default(90),
});

export function parseOrThrow<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const r = schema.safeParse(raw);
  if (!r.success) {
    const errors: FieldErrors = {};
    for (const issue of r.error.issues) errors[String(issue.path[0] ?? "body")] = issue.message;
    throw badRequest("Doğrulama hatası.", errors);
  }
  return r.data;
}
