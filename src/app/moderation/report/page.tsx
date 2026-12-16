import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { can, currentUser } from "@/lib/auth/session";
import {
  academicYearLabel,
  annualReport,
  currentAcademicYear,
  REPORT_GROUPS,
  type ReportLine,
} from "@/lib/domain/report";
import { Notice, StatTile } from "@/components/ui";
import { PrintButton } from "@/components/client";
import { BarList, SegmentedBar } from "@/components/charts";
import ChartTooltips from "@/components/chart-tooltip";
import { fmtLongDate, fmtNum } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Тайлан" };

const FIRST_YEAR = 2025;

const COLS: { key: keyof ReportLine; label: string; hint: string }[] = [
  { key: "received", label: "Ирсэн", hint: "Хичээлийн жилд бүртгэгдсэн" },
  { key: "share", label: "Хувь", hint: "Нийтээс эзлэх хувь" },
  { key: "answered", label: "Хариу өгсөн", hint: "Албан хариу өгсөн" },
  { key: "transferred", label: "Шилжүүлсэн", hint: "Нэгжээс буцаагдаж өөр нэгжид шилжсэн" },
  { key: "late", label: "Хугацаа хэтрүүлсэн", hint: "Хариу хугацаанаас хойш ирсэн эсвэл одоо хэтэрсэн" },
  { key: "pending", label: "Шатандаа", hint: "Шийдвэрлэгдэж буй" },
  { key: "reapplied", label: "Дахин хандсан", hint: "Хариуг хангалтгүй гэж үзээд нийтийн санаачилга болгосон" },
];

/**
 * ЧХ-М011 «Өргөдөл, гомдлын тайлан» (А/106-ийн 7.10) — хичээлийн жилээр.
 *
 * Журмын маягт гурван бүлгээр (суралцагч, багш ажилтан, бусад тал) ирсэн,
 * хариу өгсөн, шилжүүлсэн, хугацаа хэтрүүлсэн, шатандаа байгаа, дахин
 * хандсан тоог шаарддаг. Хэвлэхэд толгой, цэс, хөл нуугдана.
 */
export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/auth/login");
  if (!can(user, "MODERATOR")) {
    return (
      <Notice tone="red" title="Эрх хүрэхгүй байна">
        Энэ хуудас зөвхөн модератор, админд зориулагдсан.
      </Notice>
    );
  }

  const nowYear = currentAcademicYear();
  const raw = Number((await searchParams).year);
  const year = Number.isInteger(raw) && raw >= FIRST_YEAR && raw <= nowYear ? raw : nowYear;
  const years = Array.from({ length: nowYear - FIRST_YEAR + 1 }, (_, i) => nowYear - i);

  const rep = await annualReport(year);
  const cell = (l: ReportLine, k: keyof ReportLine) =>
    k === "share" ? `${l.share}%` : fmtNum(l[k]);

  return (
    <div className="space-y-5 report">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[12.5px] uppercase tracking-wide text-ink3">ШУТИС-ЧХ-ЖУ02 · ЧХ-М011</p>
          <h2 className="text-[19px] font-semibold">Өргөдөл, гомдлын тайлан</h2>
          <p className="text-[13.5px] text-ink3 mt-0.5">
            {academicYearLabel(year)} · «Санал, санаачилгын цахим платформ»-оор ирсэн хүсэлт
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <nav className="seg" aria-label="Хичээлийн жил">
            {years.map((y) => (
              <Link
                key={y}
                href={`/moderation/report?year=${y}`}
                className="seg-item"
                data-active={y === year}
                aria-current={y === year ? "page" : undefined}
              >
                {y}–{String(y + 1).slice(2)}
              </Link>
            ))}
          </nav>
          {/* Энгийн <a>: файл татах route handler — prefetch хэрэггүй. */}
          <a href={`/moderation/report/registry?year=${year}`} className="btn btn-ghost btn-sm">
            ЧХ-М010 бүртгэл (CSV)
          </a>
          <PrintButton />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <StatTile label="Нийт ирсэн" value={rep.total} tone="blue" />
        <StatTile
          label="Хугацаандаа хариулсан"
          value={rep.onTimePct === null ? "—" : `${rep.onTimePct}%`}
          tone="green"
        />
        <StatTile
          label="Хариу өгөх дундаж хугацаа, хоног"
          value={rep.avgDaysToAnswer === null ? "—" : String(rep.avgDaysToAnswer)}
        />
        <StatTile label="Шатандаа байгаа" value={rep.totals.pending} tone="amber" />
      </div>

      {rep.total === 0 ? (
        <Notice tone="gray" title="Хүсэлт бүртгэгдээгүй">
          {academicYearLabel(year)}-д платформоор санал, гомдол ирээгүй байна.
        </Notice>
      ) : (
        <ChartTooltips>
          <div className="space-y-4">
            {/* ── 1. Хэн хандсан, хэрхэн шийдвэрлэсэн ── */}
            <section className="card p-4 sm:p-5">
              <h3 className="sec-title">1. Хүсэлт гаргагчаар</h3>
              <div className="grid md:grid-cols-2 gap-x-8 gap-y-5 mt-4">
                <div>
                  <h4 className="report-sub">Хэн хандсан</h4>
                  <SegmentedBar
                    label="Хүсэлт гаргагчийн бүлгээр: суралцагч, багш ажилтан, бусад тал"
                    parts={REPORT_GROUPS.map((g, i) => ({
                      label: g.label,
                      value: rep.byGroup[g.key].received,
                      slot: (i + 1) as 1 | 2 | 3,
                    }))}
                  />
                </div>
                <div>
                  <h4 className="report-sub">Хэрхэн шийдвэрлэсэн</h4>
                  <BarList
                    total={rep.totals.received}
                    rows={[
                      { label: "Хариу өгсөн", value: rep.totals.answered },
                      { label: "Шатандаа", value: rep.totals.pending, hint: "Шийдвэрлэгдэж буй" },
                      { label: "Шилжүүлсэн", value: rep.totals.transferred, hint: "Өөр нэгжид шилжсэн" },
                      { label: "Хугацаа хэтрүүлсэн", value: rep.totals.late, alert: true },
                      {
                        label: "Дахин хандсан",
                        value: rep.totals.reapplied,
                        hint: "Хариуг хангалтгүй гэж үзээд санаачилга болгосон",
                      },
                    ]}
                  />
                </div>
              </div>

              {/* Журмын ЧХ-М011 маягт яг энэ хүснэгтийг шаарддаг — хэвлэхэд ч хэрэгтэй. */}
              <div className="mt-6">
                <h4 className="report-sub">ЧХ-М011 маягтын хүснэгт</h4>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Бүлэг</th>
                        {COLS.map((c) => (
                          <th key={c.key} scope="col" title={c.hint} className="num">
                            {c.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {REPORT_GROUPS.map((g) => (
                        <tr key={g.key}>
                          <th scope="row">{g.label}</th>
                          {COLS.map((c) => (
                            <td key={c.key} className="num">
                              {cell(rep.byGroup[g.key], c.key)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th scope="row">Нийт</th>
                        {COLS.map((c) => (
                          <td key={c.key} className="num">
                            {cell(rep.totals, c.key)}
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
              <p className="hint mt-2">
                «Бусад тал» — эцэг эх, асран хамгаалагч зэрэг (журмын 2.1). Платформд одоогоор зөвхөн
                ШУТИС-ийн SSO хэрэглэгч нэвтэрдэг тул энэ бүлэг хоосон байж болно.
              </p>
            </section>

            <div className="grid md:grid-cols-2 gap-4 items-start">
              {/* ── 2. Асуудлын бүлэг ── */}
              <section className="card p-4 sm:p-5">
                <h3 className="sec-title">2. Асуудлын бүлгээр</h3>
                <div className="mt-4">
                  <BarList
                    total={rep.total}
                    rows={rep.byCategory.map((c) => ({ label: c.name, value: c.count }))}
                  />
                </div>
              </section>

              {/* ── 3. Төрөл, сэтгэл ханамж ── */}
              <section className="card p-4 sm:p-5">
                <h3 className="sec-title">3. Төрөл, сэтгэл ханамж</h3>
                <h4 className="report-sub mt-4">Хүсэлтийн төрөл</h4>
                <SegmentedBar
                  label="Хүсэлтийн төрөл: гомдол, санал"
                  parts={[
                    { label: "Гомдол", value: rep.byKind.complaint, slot: 1 },
                    { label: "Санал (өргөдөл)", value: rep.byKind.suggestion, slot: 2 },
                  ]}
                />
                <h4 className="report-sub mt-5">Хариунд өгсөн үнэлгээ</h4>
                <BarList
                  rows={[
                    { label: "Сэтгэл хангалуун", value: rep.ratings.satisfied },
                    { label: "Хэсэгчлэн хангалуун", value: rep.ratings.partly },
                    { label: "Сэтгэл хангалуун бус", value: rep.ratings.unsatisfied, alert: true },
                  ]}
                />
                <p className="hint mt-4">
                  Нэрээ нууцалсан {fmtNum(rep.anonymous)} · Бүх хүсэлт цахим платформоор ирсэн. Цаас,
                  и-мэйл, Google Form зэрэг бусад сувгаар ирсэн хүсэлт энэ тайланд орохгүй.
                </p>
              </section>
            </div>
          </div>
        </ChartTooltips>
      )}

      <Notice tone="gray" title="Тайлангийн тухай">
        Журмын 7.10-т заасны дагуу хичээлийн жил бүр (9-р сарын 1 – 8-р сарын 31) гаргана. Тоо
        бүр өгөгдлийн сангаас шууд тооцогдох тул гараар засварлах шаардлагагүй. ЧХ-М010
        бүртгэлийг татах бүр аудитын бүртгэлд тэмдэглэгдэнэ. Нэрээ нууцалсан хүсэлтийн хувийн
        мэдээлэл бүртгэлд ч гарахгүй.
      </Notice>

      <p className="hint print-only">Хэвлэсэн: {fmtLongDate()} · {user.name}</p>
    </div>
  );
}
