import { prisma, type MemberType, type RequestStatus } from "../prisma";
import { requestCode, OPEN_STATUSES } from "./requests";

/**
 * ШУТИС-ийн «Өргөдөл, гомдол хүлээн авч, шийдвэрлэх журам» (А/106,
 * 2022-04-05, ШУТИС-ЧХ-ЖУ02)-ын бүртгэл, тайлан.
 *
 *   7.10 — хичээлийн жил бүр тайлагнана  → ЧХ-М011 «Тайлан»
 *   7.12 — нэгдсэн программд тэмдэглэж, цахим архив үүсгэнэ → ЧХ-М010 «Бүртгэл»
 *
 * Журам эдгээрийг гараар хөтлөхөөр төсөөлсөн. Платформ бүх хүсэлтийг аль
 * хэдийн нэг загвараар хадгалдаг тул хоёр маягтыг шууд гаргана.
 * Хичээлийн жил: 9-р сарын 1-нээс дараа оны 8-р сарын 31 хүртэл (УБ цаг).
 */

const UB_OFFSET_MS = 8 * 3600_000;

/** `startYear`-оор эхэлсэн хичээлийн жилийн [эхлэл, төгсгөл) — UTC агшин. */
export function academicYearRange(startYear: number): { from: Date; to: Date } {
  return {
    from: new Date(Date.UTC(startYear, 8, 1) - UB_OFFSET_MS),
    to: new Date(Date.UTC(startYear + 1, 8, 1) - UB_OFFSET_MS),
  };
}

/** Одоогийн хичээлийн жилийн эхэлсэн он (9-р сараас хойш бол энэ он). */
export function currentAcademicYear(now: Date = new Date()): number {
  const ub = new Date(now.getTime() + UB_OFFSET_MS);
  return ub.getUTCMonth() >= 8 ? ub.getUTCFullYear() : ub.getUTCFullYear() - 1;
}

export function academicYearLabel(startYear: number): string {
  return `${startYear}–${startYear + 1} оны хичээлийн жил`;
}

/** Журмын ЧХ-М011-ийн гурван бүлэг: суралцагч, багш ажилтан, бусад тал. */
export type ReportGroup = "STUDENT" | "EMPLOYEE" | "OTHER";

export const REPORT_GROUPS: { key: ReportGroup; label: string }[] = [
  { key: "STUDENT", label: "Суралцагч" },
  { key: "EMPLOYEE", label: "Багш, ажилтан" },
  { key: "OTHER", label: "Бусад тал" },
];

function groupOf(memberType: MemberType | null | undefined): ReportGroup {
  if (memberType === "STUDENT") return "STUDENT";
  if (memberType === "TEACHER" || memberType === "STAFF") return "EMPLOYEE";
  return "OTHER";
}

const ANSWERED: RequestStatus[] = ["ANSWERED", "CLOSED", "CONVERTED"];

async function loadYear(startYear: number) {
  const { from, to } = academicYearRange(startYear);
  return prisma.request.findMany({
    where: { submittedAt: { gte: from, lt: to } },
    include: {
      author: { select: { name: true, code: true, email: true, memberType: true, position: true, school: { select: { code: true, name: true } } } },
      category: { select: { name: true } },
      unit: { select: { name: true } },
      responses: { orderBy: { createdAt: "desc" }, take: 1 },
      statusHistory: { select: { toStatus: true, fromStatus: true } },
      _count: { select: { messages: true } },
    },
    orderBy: { submittedAt: "asc" },
  });
}

type YearRow = Awaited<ReturnType<typeof loadYear>>[number];

/** Нэгжээс модераторт буцаагдаж, өөр нэгжид шилжсэн эсэх (журмын «шилжүүлсэн»). */
function wasTransferred(r: YearRow): boolean {
  return r.statusHistory.some((h) => h.toStatus === "AT_MODERATOR" && h.fromStatus !== "SUBMITTED");
}

/** Хугацаа хэтрүүлсэн: хариу хугацаанаас хойш ирсэн, эсвэл одоо ч хэтэрсэн. */
function wasLate(r: YearRow): boolean {
  if (r.status === "OVERDUE") return true;
  return r.answeredAt !== null && r.answeredAt.getTime() > r.dueAt.getTime();
}

/* ═══ ЧХ-М011 — Тайлан ═══════════════════════════════════════════ */

export type ReportLine = {
  received: number;
  share: number; // хувь, бүх хүсэлтээс
  answered: number;
  transferred: number;
  late: number;
  pending: number;
  reapplied: number; // хариуг хангалтгүй гэж үзээд нийтийн санаачилга болгосон
};

export type AnnualReport = {
  startYear: number;
  total: number;
  byGroup: Record<ReportGroup, ReportLine>;
  totals: ReportLine;
  byCategory: { name: string; count: number; share: number }[];
  byKind: { complaint: number; suggestion: number };
  anonymous: number;
  onTimePct: number | null;
  avgDaysToAnswer: number | null;
  ratings: { satisfied: number; partly: number; unsatisfied: number };
};

function emptyLine(): ReportLine {
  return { received: 0, share: 0, answered: 0, transferred: 0, late: 0, pending: 0, reapplied: 0 };
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : 0);

export async function annualReport(startYear: number): Promise<AnnualReport> {
  const rows = await loadYear(startYear);
  const byGroup: Record<ReportGroup, ReportLine> = {
    STUDENT: emptyLine(),
    EMPLOYEE: emptyLine(),
    OTHER: emptyLine(),
  };
  const totals = emptyLine();
  const cats = new Map<string, number>();
  let answeredOnTime = 0;
  let answeredTotal = 0;
  let daysSum = 0;
  const ratings = { satisfied: 0, partly: 0, unsatisfied: 0 };

  for (const r of rows) {
    const line = byGroup[groupOf(r.author?.memberType)];
    for (const l of [line, totals]) {
      l.received++;
      if (ANSWERED.includes(r.status) && r.answeredAt) l.answered++;
      if (wasTransferred(r)) l.transferred++;
      if (wasLate(r)) l.late++;
      if (OPEN_STATUSES.includes(r.status)) l.pending++;
      if (r.status === "CONVERTED") l.reapplied++;
    }
    cats.set(r.category.name, (cats.get(r.category.name) ?? 0) + 1);

    if (r.answeredAt) {
      answeredTotal++;
      if (r.answeredAt.getTime() <= r.dueAt.getTime()) answeredOnTime++;
      daysSum += (r.answeredAt.getTime() - r.submittedAt.getTime()) / 86_400_000;
    }
    if (r.rating === 3) ratings.satisfied++;
    else if (r.rating === 2) ratings.partly++;
    else if (r.rating === 1) ratings.unsatisfied++;
  }

  for (const g of Object.values(byGroup)) g.share = pct(g.received, totals.received);
  totals.share = totals.received > 0 ? 100 : 0;

  return {
    startYear,
    total: rows.length,
    byGroup,
    totals,
    byCategory: [...cats.entries()]
      .map(([name, count]) => ({ name, count, share: pct(count, rows.length) }))
      .sort((a, b) => b.count - a.count),
    byKind: {
      complaint: rows.filter((r) => r.kind === "COMPLAINT").length,
      suggestion: rows.filter((r) => r.kind === "SUGGESTION").length,
    },
    anonymous: rows.filter((r) => r.anonymous).length,
    onTimePct: answeredTotal > 0 ? Math.round((answeredOnTime / answeredTotal) * 100) : null,
    avgDaysToAnswer: answeredTotal > 0 ? Math.round((daysSum / answeredTotal) * 10) / 10 : null,
    ratings,
  };
}

/* ═══ ЧХ-М010 — Бүртгэл ══════════════════════════════════════════ */

/** Журмын маягтын 20 баганын гарчиг — дарааллыг нь өөрчлөхгүй. */
export const REGISTRY_COLUMNS = [
  "№",
  "Бүртгэлийн дугаар",
  "Төрөл",
  "Овог, нэр",
  "Харьяалах нэгж",
  "Албан тушаал / суралцагчийн код",
  "Асуудлын бүлэг",
  "Хүлээн авсан эх үүсвэр",
  "Асуудлын төрөл",
  "Товч агуулга",
  "Хавсралтын тоо",
  "Хүлээн авсан огноо",
  "Утас",
  "Мэйл",
  "Гэрийн хаяг",
  "Шийдвэрлэсэн байдал",
  "Шийдвэрлэсэн огноо",
  "Шийдвэрлэсэн нэгж",
  "Хариу өгсөн хэлбэр",
  "Нэмэлт тайлбар",
] as const;

const STATUS_TEXT: Record<RequestStatus, string> = {
  SUBMITTED: "Бүртгэсэн",
  ROUTED: "Нэгжид шилжүүлсэн",
  AT_MODERATOR: "Чиглүүлэлт хүлээж буй",
  IN_PROGRESS: "Шийдвэрлэж буй",
  ANSWERED: "Хариу өгсөн",
  OVERDUE: "Хугацаа хэтэрсэн",
  CLOSED: "Шийдвэрлэж хаасан",
  CONVERTED: "Нийтийн санаачилга болгосон",
};

const OUTCOME_TEXT: Record<string, string> = {
  ACCEPTED: "хүлээн авсан",
  EXPLAINED: "тайлбар өгсөн",
  SCHEDULED: "хугацаа товлосон",
  DECLINED: "татгалзсан",
};

function civil(d: Date | null): string {
  if (!d) return "";
  return new Date(d.getTime() + UB_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Бүртгэлийн мөрүүд. Нэрээ нууцалсан хүсэлтийн хувийн мэдээллийг
 * (нэр, код, мэйл) бүртгэлд ч гаргахгүй — нууцлалын амлалт файлд хүртэл
 * хүчинтэй. Утас, гэрийн хаягийг систем цуглуулдаггүй (өгөгдөл
 * хамгийн бага байх зарчим), иймд хоосон.
 */
export async function registryRows(startYear: number): Promise<string[][]> {
  const rows = await loadYear(startYear);
  return rows.map((r, i) => {
    const hidden = r.anonymous || !r.author;
    const last = r.responses[0];
    const notes: string[] = [];
    if (r.anonymous) notes.push("нэрээ нууцалсан");
    if (r.extended) notes.push("хугацааг нэг удаа сунгасан");
    if (wasTransferred(r)) notes.push("өөр нэгжид шилжүүлсэн");
    if (wasLate(r)) notes.push("хугацаа хэтэрсэн");
    if (r._count.messages > 0) notes.push(`${r._count.messages} мессеж`);
    if (r.rating) notes.push(`үнэлгээ ${r.rating}/3`);

    return [
      String(i + 1),
      requestCode(r),
      groupLabel(groupOf(r.author?.memberType)),
      hidden ? "Нууцалсан" : r.author!.name,
      hidden ? "" : (r.author!.school?.name ?? ""),
      hidden ? "" : r.author!.memberType === "STUDENT" ? r.author!.code : r.author!.position || r.author!.code,
      r.category.name,
      "Цахим платформ",
      r.kind === "COMPLAINT" ? "Гомдол" : "Санал (өргөдөл)",
      r.title,
      "0",
      civil(r.submittedAt),
      "",
      hidden ? "" : r.author!.email,
      "",
      STATUS_TEXT[r.status] + (last ? ` — ${OUTCOME_TEXT[last.outcome] ?? ""}` : ""),
      civil(r.answeredAt),
      r.unit?.name ?? "",
      r.answeredAt ? "Цахимаар" : "",
      notes.join("; "),
    ];
  });
}

function groupLabel(g: ReportGroup): string {
  return REPORT_GROUPS.find((x) => x.key === g)!.label;
}

/** RFC 4180 CSV. Excel кирилл үсгийг зөв уншихын тулд UTF-8 BOM-той. */
export function toCsv(header: readonly string[], rows: string[][]): string {
  const esc = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  // Томьёо мэт эхэлсэн нүдийг (=, +, -, @) Excel ажиллуулахгүйн тулд хашина.
  const safe = (v: string) => (/^[=+\-@]/.test(v) ? `'${v}` : v);
  const lines = [header, ...rows].map((r) => r.map((v) => esc(safe(v))).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}
