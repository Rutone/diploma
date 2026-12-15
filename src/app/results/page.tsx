import type { Metadata } from "next";
import Link from "next/link";
import { resultsOverview, scheduleMissed, type ResultFilter } from "@/lib/domain/results";
import { RESPONSE_OUTCOMES } from "@/lib/labels";
import { Badge, Empty, ImplBadge, StatTile } from "@/components/ui";
import { fmtDate, fmtNum } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Үр дүн",
  description:
    "Оюутан, багш, ажилтны дэмжсэн санаачилгад ШУТИС юу гэж хариулж, юу хэрэгжүүлснийг харуулна.",
};

const FILTERS: { key: ResultFilter; label: string }[] = [
  { key: "all", label: "Бүгд" },
  { key: "done", label: "Хэрэгжсэн" },
  { key: "progress", label: "Хэрэгжиж буй" },
  { key: "failed", label: "Хэрэгжээгүй" },
];

/** Хуучин холбоос: «Тайлбар, татгалзсан» шүүлтүүр «Хэрэгжээгүй»-д багтсан. */
const ALIASES: Record<string, ResultFilter> = { answered: "failed", expired: "failed" };

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

/**
 * «Үр дүн» — албан хариу гарсан санаачилга бүрт сургууль юу гэж хариулж, юу
 * хэрэгжүүлснийг, мөн босгод хүрээгүйг нэг дор. Явагдаж буй санаачилга нүүр
 * хуудсанд байна. Оюутнууд дуу хоолой нь үр дүнд хүрч байгааг
 * харснаар дараагийн санаачилгад итгэлтэй оролцоно.
 */
export default async function ResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ f?: string }>;
}) {
  const asked = (await searchParams).f;
  const f = FILTERS.find((x) => x.key === asked)?.key ?? (asked ? ALIASES[asked] : undefined) ?? "all";
  const { items, stats } = await resultsOverview(f);

  return (
    <div className="space-y-5">
      <h2 className="text-[19px] font-semibold">Таны дуу хоолой ямар үр дүнд хүрсэн бэ?</h2>

      {/* Доорх шүүлтүүр бүрт хэдэн санаачилга байгааг харуулна. */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <StatTile label="Бүгд" value={stats.all} tone="blue" />
        <StatTile label="Хэрэгжсэн" value={stats.done} tone="green" />
        <StatTile label="Хэрэгжиж буй" value={stats.progress} tone="amber" />
        <StatTile label="Хэрэгжээгүй" value={stats.failed} />
      </div>

      {stats.waiting > 0 && (
        <p className="text-[13.5px] text-ink3">
          Өөр {fmtNum(stats.waiting)} санаачилга босго давж, нэгжийн албан хариуг хүлээж байна —{" "}
          <Link href="/?tab=waiting" className="link">
            харах
          </Link>
          .
        </p>
      )}

      <nav className="seg" aria-label="Шүүлтүүр">
        {FILTERS.map((x) => (
          <Link
            key={x.key}
            href={x.key === "all" ? "/results" : `/results?f=${x.key}`}
            className="seg-item"
            data-active={x.key === f}
            aria-current={x.key === f ? "page" : undefined}
          >
            {x.label}
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <Empty
          text={
            f === "done"
              ? "Хэрэгжиж дууссан санаачилга хараахан алга."
              : "Энэ ангилалд санаачилга алга байна."
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((i) => {
            const answer = i.responses[0];
            const update = i.updates[0];
            const outcome = answer ? RESPONSE_OUTCOMES[answer.outcome] : null;
            const missed = scheduleMissed(i);
            const expired = i.status === "EXPIRED";
            return (
              <article key={i.id} className="card p-4 sm:p-5 result-card">
                <div className="flex flex-wrap items-center gap-2">
                  {i.implStage ? (
                    <ImplBadge stage={i.implStage} />
                  ) : expired ? (
                    <Badge tone="gray">Босго хүрээгүй</Badge>
                  ) : (
                    outcome && <Badge tone={outcome.tone}>{outcome.label}</Badge>
                  )}
                  <span className="text-[13px] text-ink3">{i.category.name}</span>
                  <span className="text-[13px] text-ink3">· {fmtNum(i.supportCount)} дэмжлэг</span>
                  {missed && <Badge tone="red">Товлосон хугацаа хэтэрсэн</Badge>}
                </div>

                <h3 className="card-title">
                  <Link href={`/initiatives/${i.id}${i.implStage ? "#progress" : ""}`} className="link">
                    {i.title}
                  </Link>
                </h3>

                {expired && (
                  <p className="text-[14px] text-ink3">
                    Цуглуулах хугацаанд {fmtNum(i.supportCount)} / {fmtNum(i.threshold)} дэмжлэг авч
                    {i.threshold > 0 && <> ({Math.round((i.supportCount / i.threshold) * 100)}%)</>}, босгод хүрээгүй тул
                    нэгжид шилжээгүй
                    {i.closedAt && <> · {fmtDate(i.closedAt.toISOString())}</>}.
                  </p>
                )}

                {answer && (
                  <div className="result-answer" data-tone={outcome?.tone}>
                    <div className="text-[12.5px] text-ink3 mb-0.5">
                      Албан хариу · {i.unit?.name ?? "Хариуцсан нэгж"} · {fmtDate(answer.createdAt.toISOString())}
                    </div>
                    {clip(answer.body, 280)}
                  </div>
                )}

                {update && (
                  <div className="result-answer" data-tone={update.stage === "DONE" ? "green" : update.stage === "STALLED" ? "red" : "amber"}>
                    <div className="text-[12.5px] text-ink3 mb-0.5">
                      Сүүлийн мэдээ · {fmtDate(update.createdAt.toISOString())}
                    </div>
                    {clip(update.body, 280)}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
