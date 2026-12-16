import type { Viewer } from "../env";
import { AppError, badRequest, conflict, notFound } from "../lib/errors";
import { newId, nowIso } from "../lib/ids";
import { auditStmt } from "./audit";
import { getPost } from "./posts";
import type { ReportCategory } from "./validation";

export async function createReport(
  db: D1Database,
  viewer: Viewer,
  postId: string,
  category: ReportCategory,
  note: string | null,
) {
  const p = await getPost(db, postId);
  if (!p || p.status !== "published") throw notFound();
  if (p.author_id === viewer.user.id) throw badRequest("Kendi kaydını raporlayamazsın.");
  const id = newId("r");
  try {
    await db
      .prepare(
        "INSERT INTO reports (id, post_id, reporter_id, category, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(id, postId, viewer.user.id, category, note?.trim() || null, nowIso())
      .run();
  } catch (e) {
    if (String(e).includes("UNIQUE")) throw conflict("Bu kayıt için açık bir raporun zaten var.");
    throw e;
  }
  return { id, status: "open" as const };
}

export async function resolveReport(
  db: D1Database,
  moderatorId: string,
  reportId: string,
  outcome: "actioned" | "dismissed",
  note: string | null,
) {
  const r = await db
    .prepare(
      "UPDATE reports SET status = ?, resolved_at = ?, resolved_by = ?, resolution_note = ? WHERE id = ? AND status = 'open'",
    )
    .bind(outcome, nowIso(), moderatorId, note?.trim() || null, reportId)
    .run();
  if (r.meta.changes === 0) throw new AppError(409, "conflict", "Rapor zaten kapatılmış veya bulunamadı.");
  await auditStmt(db, moderatorId, `report.${outcome}`, "report", reportId).run();
}

/** When a post is hidden, its open reports are closed as actioned. */
export async function closeReportsForPost(db: D1Database, moderatorId: string, postId: string) {
  await db
    .prepare(
      "UPDATE reports SET status = 'actioned', resolved_at = ?, resolved_by = ? WHERE post_id = ? AND status = 'open'",
    )
    .bind(nowIso(), moderatorId, postId)
    .run();
}
