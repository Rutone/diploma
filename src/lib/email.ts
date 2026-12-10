import { prisma } from "./prisma";
import { claimJob } from "./domain/jobs";
import { oidcConfigured } from "./auth/oidc";

/**
 * Мэдэгдлийг и-мэйлээр хүргэх (FR-28).
 *
 * Мэдэгдэл эхлээд системийн дотор хадгалагдана (`notification`). Энэ
 * модуль `emailed_at` хоосон мэдэгдлүүдийг хэрэглэгч тус бүрээр нь
 * нэгтгэж НЭГ захидал болгон илгээгээд `emailed_at`-ийг тэмдэглэнэ.
 *
 * Илгээгч нь Resend-ийн HTTP API (нэмэлт сан шаардлагагүй). Дараах
 * орчны хувьсагч тохируулагдаагүй бол юу ч илгээхгүй — систем зөвхөн
 * дотоод мэдэгдэлтэйгээр хэвийн ажиллана:
 *
 *   RESEND_API_KEY   Resend-ийн API түлхүүр
 *   EMAIL_FROM       «ШУТИС Санал, санаачилга <noreply@...>» — баталгаажсан домэйн
 *   APP_URL          (заавал биш) захидал дахь холбоосын үндсэн хаяг
 *   EMAIL_TEST_TO    (заавал биш) бүх захидлыг энэ нэг хаяг руу илгээнэ
 *
 * ТУРШИЛТЫН ГОРИМД (жинхэнэ SSO холбогдоогүй) жишээ өгөгдлийн хаягууд
 * бодит ШУТИС-ийн хаягтай адил хэлбэртэй тул хэнд ч захидал явуулахгүй;
 * зөвхөн EMAIL_TEST_TO тохируулсан бол тэр хаяг руу туршилтаар илгээнэ.
 */

const MAX_AGE_MS = 2 * 86_400_000; // хоёр хоногоос хуучныг илгээхгүй
const BATCH = 100;

export function emailEnabled(): boolean {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return false;
  return oidcConfigured() || Boolean(process.env.EMAIL_TEST_TO);
}

export function appUrl(): string {
  const explicit = process.env.APP_URL?.replace(/\/+$/, "");
  if (explicit) return explicit;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Item = { id: number; title: string; body: string; href: string };

export function renderDigest(name: string, items: Item[], base: string) {
  const subject =
    items.length === 1
      ? `${items[0].title} — ШУТИС санал, санаачилга`
      : `${items.length} шинэ мэдэгдэл — ШУТИС санал, санаачилга`;

  const link = (i: Item) => `${base}/notifications/${i.id}`;
  const text = [
    `Сайн байна уу, ${name}.`,
    "",
    ...items.flatMap((i) => [`• ${i.title}`, i.body ? `  ${i.body}` : "", `  ${link(i)}`, ""]),
    "Бүх мэдэгдэл: " + `${base}/notifications`,
    "",
    "Энэ захидлыг ШУТИС-ийн «Санал, санаачилгын цахим платформ» автоматаар илгээв. Хариу бичих шаардлагагүй.",
  ]
    .filter((l, idx, a) => !(l === "" && a[idx - 1] === ""))
    .join("\n");

  const rows = items
    .map(
      (i) => `<tr><td style="padding:12px 0;border-bottom:1px solid #e5e7eb">
<a href="${escapeHtml(link(i))}" style="color:#0b3a75;font-weight:600;text-decoration:none">${escapeHtml(i.title)}</a>
${i.body ? `<div style="color:#4b5563;margin-top:4px">${escapeHtml(i.body)}</div>` : ""}
</td></tr>`
    )
    .join("");

  const html = `<!doctype html><html lang="mn"><body style="margin:0;background:#f5f6f8;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#111827">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e5e7eb;border-radius:8px">
<tr><td style="background:#0b2348;color:#fff;padding:14px 20px;font-weight:700;letter-spacing:.3px">ШУТИС · САНАЛ, САНААЧИЛГЫН ЦАХИМ ПЛАТФОРМ</td></tr>
<tr><td style="padding:20px">
<p style="margin:0 0 8px">Сайн байна уу, ${escapeHtml(name)}.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
<p style="margin:16px 0 0"><a href="${escapeHtml(base)}/notifications" style="color:#0b3a75">Бүх мэдэгдлийг харах</a></p>
</td></tr>
<tr><td style="padding:12px 20px;color:#6b7280;font-size:12px;border-top:1px solid #e5e7eb">Энэ захидлыг систем автоматаар илгээв. Хариу бичих шаардлагагүй.</td></tr>
</table></td></tr></table></body></html>`;

  return { subject, text, html };
}

async function send(to: string, msg: { subject: string; text: string; html: string }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [process.env.EMAIL_TEST_TO || to],
      ...msg,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

/**
 * Хүлээгдэж буй мэдэгдлийг илгээнэ. Нэг минутад нэгээс олон удаа
 * ажиллахгүй (бүх instance-ийн хэмжээнд). Илгээсэн захидлын тоог буцаана.
 */
export async function flushEmails(): Promise<number> {
  if (!emailEnabled()) return 0;
  if (!(await claimJob("email", 60_000))) return 0;

  const pending = await prisma.notification.findMany({
    where: {
      emailedAt: null,
      readAt: null,
      createdAt: { gte: new Date(Date.now() - MAX_AGE_MS) },
      user: { active: true, email: { contains: "@" } },
    },
    include: { user: { select: { email: true, name: true } } },
    orderBy: { createdAt: "asc" },
    take: BATCH,
  });
  if (pending.length === 0) return 0;

  // Эхлээд «илгээсэн» гэж тэмдэглэнэ — зэрэг ажилласан өөр instance
  // ижил мэдэгдлийг дахин илгээхгүй.
  const ids = pending.map((n) => n.id);
  await prisma.notification.updateMany({
    where: { id: { in: ids }, emailedAt: null },
    data: { emailedAt: new Date() },
  });

  const byUser = new Map<string, typeof pending>();
  for (const n of pending) byUser.set(n.userId, [...(byUser.get(n.userId) ?? []), n]);

  const base = appUrl();
  let sent = 0;
  for (const items of byUser.values()) {
    const { email, name } = items[0].user;
    try {
      await send(email, renderDigest(name, items, base));
      sent++;
    } catch (e) {
      console.error("[email] илгээж чадсангүй:", e instanceof Error ? e.message : e);
      // Дараагийн удаа дахин оролдохоор буцаана.
      await prisma.notification.updateMany({
        where: { id: { in: items.map((i) => i.id) } },
        data: { emailedAt: null },
      });
    }
  }
  return sent;
}
