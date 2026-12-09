import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { can, currentUser } from "@/lib/auth/session";
import { actorNameFor, getRequest, requestCode } from "@/lib/domain/requests";
import { REQUEST_KINDS, REQUEST_STATUS } from "@/lib/labels";
import { Badge, Deadline, Notice, RequestBadge, ResponseBlock, Timeline } from "@/components/ui";
import { Countdown, RouteForm } from "@/components/client";
import { MessageThread } from "@/components/thread";
import { fmtDate } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Хүсэлт чиглүүлэх" };


/**
 * Модераторын хүсэлтийн дэлгэрэнгүй (FR-21).
 *
 * «Бусад» ангиллаар ирсэн эсвэл нэгжээс буцаагдсан хүсэлтийг бүтнээр нь
 * уншиж, хариуцах нэгжийг сонгоно. Мэдэгдэл ба модерацын самбараас энд ирнэ.
 * Илгээгчийн нэрийг харуулахгүй — чиглүүлэхэд агуулга хангалттай.
 */
export default async function ModerationRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isInteger(id)) notFound();

  const user = await currentUser();
  if (!user) redirect("/auth/login");
  if (!can(user, "MODERATOR")) notFound();

  const [r, units] = await Promise.all([
    getRequest(id),
    prisma.unit.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  if (!r) notFound();

  const kind = REQUEST_KINDS[r.kind];
  const needsRouting = r.status === "AT_MODERATOR" || (r.status === "OVERDUE" && r.unitId === null);
  const open = ["SUBMITTED", "ROUTED", "AT_MODERATOR", "IN_PROGRESS", "OVERDUE"].includes(r.status);
  const lastReturn = [...r.statusHistory].reverse().find((h) => h.toStatus === "AT_MODERATOR");

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
      <div className="space-y-4 min-w-0">
        <article className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <Badge tone={kind.tone}>{kind.label}</Badge>
            <RequestBadge status={r.status} />
            <span className="text-[13px] text-ink3 tabular-nums">{requestCode(r)}</span>
          </div>

          <h2 className="text-[21px] font-medium leading-snug">{r.title}</h2>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="text-[13px] text-ink3">{r.category.name}</span>
            <span className="text-[13px] text-ink3">
              {r.unit?.name ?? "Хариуцах нэгж тодорхойгүй"}
            </span>
            <span className="text-[13px] text-ink3">
              Илгээсэн {fmtDate(r.submittedAt.toISOString())}
            </span>
          </div>

          <hr className="my-4 border-line" />
          <div className="prose-body whitespace-pre-wrap">{r.body}</div>
        </article>

        {needsRouting && lastReturn?.reason && (
          <Notice tone="amber" title="Модераторт ирсэн шалтгаан">
            {lastReturn.reason}
          </Notice>
        )}

        {needsRouting ? (
          <section className="card p-4 sm:p-5">
            <h3 className="sec-title">Хариуцах нэгжид чиглүүлэх</h3>
            <p className="hint mt-1">
              Хариу өгөх хугацаа анх илгээсэн өдрөөс тоологдсоор байгаа тул цаг алдалгүй
              чиглүүлнэ үү.
            </p>
            <RouteForm id={r.id} units={units.map((u) => ({ id: u.id, name: u.name }))} />
          </section>
        ) : (
          <Notice tone="gray" title="Чиглүүлэх шаардлагагүй">
            Энэ хүсэлт одоо «{REQUEST_STATUS[r.status].label}» төлөвт байна
            {r.unit ? ` — ${r.unit.name} хариуцаж байна` : ""}.
          </Notice>
        )}

        {r.responses.map((resp) => (
          <ResponseBlock key={resp.id} r={{ ...resp, responder: null }} />
        ))}

        <MessageThread
          requestId={r.id}
          viewer="staff"
          messages={r.messages}
          request={r}
          unitName={r.unit?.name ?? null}
          canPost={!["CLOSED", "CONVERTED"].includes(r.status)}
        />
      </div>

      <aside className="space-y-3 lg:sticky lg:top-4">
        <div className="card p-4">
          <h3 className="sec-title mb-2">Хариу өгөх хугацаа</h3>
          <p className="text-[14px]">
            {open ? <Countdown iso={r.dueAt.toISOString()} /> : fmtDate(r.dueAt.toISOString())}
          </p>
          {open && (
            <div className="mt-2">
              <Deadline at={r.dueAt} />
            </div>
          )}
        </div>

        <div className="card p-4">
          <h3 className="sec-title mb-3">Түүх</h3>
          <Timeline
            items={r.statusHistory.map((h) => ({
              toStatus: h.toStatus,
              actorLabel: actorNameFor(r, h.actorId, h.actor?.name, h.actorLabel),
              reason: h.reason,
              createdAt: h.createdAt,
              label: REQUEST_STATUS[h.toStatus as keyof typeof REQUEST_STATUS]?.label ?? h.toStatus,
            }))}
          />
        </div>

        <Link href="/moderation" className="btn btn-ghost w-full">
          Модерацын самбар
        </Link>
      </aside>
    </div>
  );
}
