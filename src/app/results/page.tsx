import type { Metadata } from "next";
import Link from "next/link";
import { resultsOverview, scheduleMissed, type ResultFilter } from "@/lib/domain/results";
import { RESPONSE_OUTCOMES } from "@/lib/labels";
import { Badge, Empty, ImplBadge, InitiativeBadge, StatTile } from "@/components/ui";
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
  { key: "answered", label: "Тайлбар, татгалзсан" },
];

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);

/**
 * «Үр дүн» — босго давсан санаачилга бүрт сургууль юу гэж хариулж, юу
 * хэрэгжүүлснийг нэг дор. Оюутнууд дуу хоолой нь үр дүнд хүрч байгааг
 * харснаар дараагийн санаачилгад итгэлтэй оролцоно.
 */
export default async function ResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ f?: string }>;
}) {
  const asked = (await searchParams).f;
  const f = FILTERS.find((x) => x.key === asked)?.key ?? "all";
  const { items, stats } = await resultsOverview(f);

  return (
    <div className="space-y-5">
      <h2 className="text-[19px] font-semibold">Таны дуу хоолой ямар үр дүнд хүрсэн бэ?</h2>

      {/* Доорх шүүлтүүр бүрт хэдэн санаачилга байгааг харуулна. */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <StatTile label="Бүгд" value={stats.reached} tone="blue" />
        <StatTile label="Хэрэгжсэн" value={stats.done} tone="green" />
        <StatTile label="Хэрэгжиж буй" value={stats.progress} tone="amber" />
        <StatTile label="Тайлбар, татгалзсан" value={stats.explained} />
      </div>

      {stats.waiting > 0 && (
        <p className="text-[13.5px] text-ink3">
          Өөр {fmtNum(stats.waiting)} санаачилга нэгжийн албан хариуг хүлээж байна —{" "}
          <Link href="/?tab=threshold" className="link">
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
            return (
              <article key={i.id} className="card p-4 sm:p-5 result-card">
                <div className="flex flex-wrap items-center gap-2">
                  {i.implStage ? (
                    <ImplBadge stage={i.implStage} />
                  ) : outcome ? (
                    <Badge tone={outcome.tone}>{outcome.label}</Badge>
                  ) : (
                    <InitiativeBadge status={i.status} />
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

                {answer ? (
                  <div className="result-answer" data-tone={outcome?.tone}>
                    <div className="text-[12.5px] text-ink3 mb-0.5">
                      Албан хариу · {i.unit?.name ?? "Хариуцсан нэгж"} · {fmtDate(answer.createdAt.toISOString())}
                    </div>
                    {clip(answer.body, 280)}
                  </div>
                ) : (
                  <p className="text-[14px] text-ink3">
                    {i.unit?.name ?? "Хариуцсан нэгж"}-ийн албан хариуг хүлээж байна.
                  </p>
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
