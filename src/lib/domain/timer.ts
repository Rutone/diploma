import { prisma } from "../prisma";
import { isBreakDay, isDueSoon } from "../rules/deadline";
import { toCivilDate } from "../rules/dates";
import { getBreaks, getDeadlineParams, today } from "../settings";
import { notify, notifyMany, notifyRole, notifyUnit } from "./notifications";

/**
 * Цаг хэмжигч — тайлангийн FR-27, Зураг 3.6.
 *
 * Өдөр бүр шөнө 01:00 цагт автоматаар ажиллаж:
 *   1. хугацаа хэтэрсэн хүсэлтийг тэмдэглэн нэгж, модератор, удирдлагад мэдэгдэх
 *   2. хугацаа дуусахад 3 хоног үлдсэн хүсэлтийн талаар нэгжид сануулах
 *   3. цуглуулах хугацаа дууссан санаачилгыг хаах
 *   4. хичээлийн амралтын үед «Түр зогссон» дэд төлвийг тэмдэглэх
 *
 * ВАЖНО: санаачилгын `collectUntil`-ийг НИЙТЛЭХ үед амралтыг тооцож
 * гаргасан тул энд дахин ӨӨРЧЛӨХГҮЙ — ингэснээр амралтын өдрүүд давхар
 * тоологдохоос сэргийлнэ (Зураг 3.6-гийн тайлбар).
 */

export type TimerReport = {
  ranAt: string;
  requestsOverdue: number;
  requestsReminded: number;
  initiativesExpired: number;
  initiativesOverdue: number;
  initiativesPaused: number;
  initiativesResumed: number;
  sessionsRemoved: number;
  notificationsRemoved: number;
};

/** Хэн ажиллуулсан: Vercel cron, админ гараар, эсвэл хуудас үзэхэд автомат. */
export type TimerSource = "cron" | "admin" | "auto";

/** Давхар ажиллахаас сэргийлэх энгийн түгжээ (нэг процессын хэмжээнд). */
let running: Promise<TimerReport> | null = null;

export function runDailyCheck(source: TimerSource = "cron"): Promise<TimerReport> {
  if (running) return running;
  running = execute(source).finally(() => {
    running = null;
  });
  return running;
}

async function execute(source: TimerSource): Promise<TimerReport> {
  const now = new Date();
  const todayCivil = today();
  const [breaks, deadlines] = await Promise.all([getBreaks(), getDeadlineParams()]);
  const onBreak = isBreakDay(todayCivil, breaks);

  const report: TimerReport = {
    ranAt: now.toISOString(),
    requestsOverdue: 0,
    requestsReminded: 0,
    initiativesExpired: 0,
    initiativesOverdue: 0,
    initiativesPaused: 0,
    initiativesResumed: 0,
    sessionsRemoved: 0,
    notificationsRemoved: 0,
  };

  /* ── 1. Хугацаа хэтэрсэн санал, гомдол ───────────────────────── */

  const overdueRequests = await prisma.request.findMany({
    where: {
      status: { in: ["SUBMITTED", "ROUTED", "AT_MODERATOR", "IN_PROGRESS"] },
      dueAt: { lt: now },
    },
    include: { unit: true },
  });

  for (const r of overdueRequests) {
    const changed = await prisma.$transaction(async (tx) => {
      // Нөхцөлтэй шилжилт: зэрэг ажилласан өөр шалгалт аль хэдийн
      // шилжүүлсэн бол (count = 0) мэдэгдлийг давхар илгээхгүй.
      const { count } = await tx.request.updateMany({
        where: { id: r.id, status: r.status },
        data: { status: "OVERDUE" },
      });
      if (count === 0) return false;
      await tx.statusHistory.create({
        data: {
          requestId: r.id,
          fromStatus: r.status,
          toStatus: "OVERDUE",
          actorLabel: "систем",
          reason: `Хариу өгөх хугацаа ${toCivilDate(r.dueAt)}-нд дууссан.`,
        },
      });

      if (r.unitId) {
        await notifyUnit(
          r.unitId,
          {
            kind: "OVERDUE",
            title: "Хугацаа хэтэрсэн хүсэлт",
            body: `${r.title} — хугацаа ${toCivilDate(r.dueAt)}-нд дууссан.`,
            href: `/unit/requests/${r.id}`,
          },
          tx
        );
      }
      await notifyRole(
        "MODERATOR",
        {
          kind: "OVERDUE",
          title: "Хугацаа хэтэрсэн хүсэлт",
          body: `${r.unit?.name ?? "чиглүүлээгүй"} — ${r.title}`,
          href: `/moderation/requests/${r.id}`,
        },
        tx
      );
      if (r.authorId) {
        await notify(
          {
            userId: r.authorId,
            kind: "OVERDUE",
            title: "Таны хүсэлтэд хугацаандаа хариу ирээгүй",
            body: `${r.title}. Та үүнийг нийтийн санаачилга болгон хөрвүүлж болно.`,
            href: `/requests/${r.id}`,
          },
          tx
        );
      }
      return true;
    });
    if (changed) report.requestsOverdue++;
  }

  /* ── 2. 3 хоногийн сануулга ──────────────────────────────────── */

  // Нэгжид очоогүй (модератор дээр хүлээгдэж буй) хүсэлтийн хугацаа ч
  // дуусна — тэдгээрийн сануулгыг модераторуудад илгээнэ.
  const soonRequests = await prisma.request.findMany({
    where: {
      status: { in: ["SUBMITTED", "ROUTED", "AT_MODERATOR", "IN_PROGRESS"] },
      dueAt: { gte: now },
    },
    select: { id: true, title: true, dueAt: true, unitId: true },
  });

  for (const r of soonRequests) {
    if (!isDueSoon(toCivilDate(r.dueAt), todayCivil, deadlines.reminderDaysBefore)) continue;
    const href = r.unitId ? `/unit/requests/${r.id}` : `/moderation/requests/${r.id}`;

    // Сүүлийн 20 цагт сануулсан бол давтахгүй (цаг хэмжигч цагт нэг
    // ажилладаг ч өдөрт нэг л сануулга очно).
    const already = await prisma.notification.findFirst({
      where: {
        kind: "DUE_SOON",
        href,
        createdAt: { gte: new Date(now.getTime() - 20 * 3_600_000) },
      },
      select: { id: true },
    });
    if (already) continue;

    const input = {
      kind: "DUE_SOON" as const,
      title: r.unitId ? "Хариу өгөх хугацаа дуусахад ойрхон" : "Чиглүүлээгүй хүсэлтийн хугацаа дуусах гэж байна",
      body: `${r.title} — ${toCivilDate(r.dueAt)} хүртэл.`,
      href,
    };
    if (r.unitId) await notifyUnit(r.unitId, input);
    else await notifyRole("MODERATOR", input);
    report.requestsReminded++;
  }

  /* ── 3. Цуглуулах хугацаа дууссан санаачилга ─────────────────── */

  const expired = await prisma.initiative.findMany({
    where: {
      status: { in: ["COLLECTING", "PAUSED"] },
      collectUntil: { lt: now },
    },
  });

  for (const i of expired) {
    const changed = await prisma.$transaction(async (tx) => {
      const { count } = await tx.initiative.updateMany({
        where: { id: i.id, status: i.status },
        data: { status: "EXPIRED", closedAt: now },
      });
      if (count === 0) return false;
      await tx.statusHistory.create({
        data: {
          initiativeId: i.id,
          fromStatus: i.status,
          toStatus: "EXPIRED",
          actorLabel: "систем",
          reason: `Дэмжлэг ${i.supportCount}/${i.threshold}. Цуглуулах хугацаа дууссан.`,
        },
      });
      const supporters = await tx.support.findMany({
        where: { initiativeId: i.id },
        select: { userId: true },
      });
      await notifyMany(
        supporters.map((s) => s.userId).concat(i.authorId ? [i.authorId] : []),
        {
          kind: "STATUS_CHANGED",
          title: "Санаачилгын хугацаа дууслаа",
          body: `«${i.title}» — ${i.supportCount}/${i.threshold} дэмжлэгтэйгээр хаагдав.`,
          href: `/initiatives/${i.id}`,
        },
        tx
      );
      return true;
    });
    if (changed) report.initiativesExpired++;
  }

  /* ── 4. Хариу өгөх хугацаа хэтэрсэн санаачилга ───────────────── */

  const overdueInitiatives = await prisma.initiative.findMany({
    where: { status: "THRESHOLD_MET", responseDueAt: { lt: now } },
  });

  for (const i of overdueInitiatives) {
    const changed = await prisma.$transaction(async (tx) => {
      const { count } = await tx.initiative.updateMany({
        where: { id: i.id, status: "THRESHOLD_MET" },
        data: { status: "OVERDUE" },
      });
      if (count === 0) return false;
      await tx.statusHistory.create({
        data: {
          initiativeId: i.id,
          fromStatus: "THRESHOLD_MET",
          toStatus: "OVERDUE",
          actorLabel: "систем",
          reason: `Албан хариу өгөх хугацаа ${i.responseDueAt ? toCivilDate(i.responseDueAt) : "?"}-нд дууссан.`,
        },
      });
      if (i.unitId) {
        await notifyUnit(
          i.unitId,
          {
            kind: "OVERDUE",
            title: "Санаачилгад хугацаандаа хариу өгөөгүй",
            body: i.title,
            href: `/unit/initiatives/${i.id}`,
          },
          tx
        );
      }
      await notifyRole(
        "ADMIN",
        { kind: "OVERDUE", title: "Санаачилгын хариу хоцорлоо", body: i.title, href: `/initiatives/${i.id}` },
        tx
      );
      // Гаргагч, дэмжигчид хариу хоцорсныг мэдэх ёстой — тэд л хүлээж байгаа.
      const supporters = await tx.support.findMany({
        where: { initiativeId: i.id },
        select: { userId: true },
      });
      await notifyMany(
        supporters.map((s) => s.userId).concat(i.authorId ? [i.authorId] : []),
        {
          kind: "OVERDUE",
          title: "Санаачилгад хугацаандаа албан хариу ирээгүй",
          body: `«${i.title}» — хариуцсан нэгж хариу өгөх хугацаандаа амжаагүй. Модератор, удирдлагад мэдэгдсэн.`,
          href: `/initiatives/${i.id}`,
        },
        tx
      );
      return true;
    });
    if (changed) report.initiativesOverdue++;
  }

  /* ── 5. Амралтын «Түр зогссон» дэд төлөв ─────────────────────── */

  if (onBreak) {
    const { count } = await prisma.initiative.updateMany({
      where: { status: "COLLECTING" },
      data: { status: "PAUSED" },
    });
    report.initiativesPaused = count;
  } else {
    const { count } = await prisma.initiative.updateMany({
      where: { status: "PAUSED" },
      data: { status: "COLLECTING" },
    });
    report.initiativesResumed = count;
  }

  /* ── 6. Цэвэрлэгээ ───────────────────────────────────────────── */

  // Хугацаа нь дууссан сесс — хадгалах шаардлагагүй хувийн мэдээлэл.
  const sessions = await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
  report.sessionsRemoved = sessions.count;
  // Уншсанаас хойш жил болсон мэдэгдэл.
  const old = await prisma.notification.deleteMany({
    where: { readAt: { lt: new Date(now.getTime() - 365 * 86_400_000) } },
  });
  report.notificationsRemoved = old.count;

  // Цагт нэг удаагийн автомат шалгалт юу ч өөрчлөөгүй бол аудитын
  // бүртгэлийг дүүргэхгүй. Cron, админ гараар ажиллуулсныг үргэлж бичнэ.
  const changedAnything =
    report.requestsOverdue + report.requestsReminded + report.initiativesExpired +
      report.initiativesOverdue + report.initiativesPaused + report.initiativesResumed > 0;
  if (source !== "auto" || changedAnything) {
    await prisma.auditLog.create({
      data: {
        actorLabel: "систем",
        action: "DAILY_CHECK",
        entity: "timer",
        detail: JSON.stringify({ ...report, source }),
      },
    });
  }

  return report;
}
