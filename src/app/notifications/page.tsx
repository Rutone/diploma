import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/session";
import { listNotifications, unreadCount } from "@/lib/domain/notifications";
import { NOTIFICATION_KINDS } from "@/lib/labels";
import Link from "next/link";
import { Badge, Empty } from "@/components/ui";
import { readAllNotifications } from "@/app/actions";
import { relative } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Мэдэгдэл" };

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; filter?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/auth/login");

  const sp = await searchParams;
  const unreadOnly = sp.filter === "unread";
  const page = Math.max(1, Math.floor(Number(sp.page) || 1));

  const [{ items, pages, total }, unread] = await Promise.all([
    listNotifications(user.id, { page, unreadOnly }),
    unreadCount(user.id),
  ]);
  const href = (p: number, f = unreadOnly) => {
    const q = new URLSearchParams({ ...(f ? { filter: "unread" } : {}), ...(p > 1 ? { page: String(p) } : {}) });
    return q.size ? `/notifications?${q}` : "/notifications";
  };

  return (
    <div className="mx-auto max-w-[760px] space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-medium">Мэдэгдэл</h2>
          <p className="text-[13.5px] text-ink3 mt-0.5">
            {unread > 0 ? `${unread} уншаагүй мэдэгдэл` : "Бүх мэдэгдлийг уншсан"}
          </p>
        </div>
        {unread > 0 && (
          <form action={readAllNotifications}>
            <button type="submit" className="btn btn-ghost btn-sm">
              Бүгдийг уншсан болгох
            </button>
          </form>
        )}
      </div>

      <nav className="seg" aria-label="Шүүлтүүр">
        <Link href={href(1, false)} className="seg-item" data-active={!unreadOnly} aria-current={!unreadOnly ? "page" : undefined}>
          Бүгд
        </Link>
        <Link href={href(1, true)} className="seg-item" data-active={unreadOnly} aria-current={unreadOnly ? "page" : undefined}>
          Уншаагүй{unread > 0 ? ` (${unread})` : ""}
        </Link>
      </nav>

      {items.length === 0 ? (
        <Empty text={unreadOnly ? "Уншаагүй мэдэгдэл алга." : "Мэдэгдэл байхгүй байна."} />
      ) : (
        <div className="space-y-2">
          {items.map((n) => (
            <div
              key={n.id}
              className="card p-4"
              style={n.readAt ? undefined : { borderLeft: "3px solid var(--brand)" }}
            >
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <Badge tone={NOTIFICATION_KINDS[n.kind].tone}>
                  {NOTIFICATION_KINDS[n.kind].label}
                </Badge>
                <span className="text-[12.5px] text-ink3">{relative(n.createdAt.toISOString())}</span>
              </div>
              <div className="text-[14.5px] font-medium">
                {n.href ? (
                  // Энгийн <a>: route handler мэдэгдлийг уншсан болгодог тул
                  // <Link>-ийн prefetch үүнийг урьдчилан дуудах ёсгүй.
                  <a href={`/notifications/${n.id}`} className="link">
                    {n.title}
                  </a>
                ) : (
                  n.title
                )}
              </div>
              {n.body && <p className="text-[14px] text-ink2 mt-1 leading-relaxed">{n.body}</p>}
            </div>
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between gap-3 text-[13.5px]" aria-label="Хуудаслалт">
          {page > 1 ? (
            <Link href={href(page - 1)} className="btn btn-ghost btn-sm">← Шинэ</Link>
          ) : (
            <span />
          )}
          <span className="text-ink3">
            {page} / {pages} хуудас · нийт {total}
          </span>
          {page < pages ? (
            <Link href={href(page + 1)} className="btn btn-ghost btn-sm">Хуучин →</Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
