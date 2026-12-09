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
import { fmtLongDate, fmtNum } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "А/106 тайлан" };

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

      <section className="card p-4 sm:p-5">
        <h3 className="sec-title">1. Хүсэлт гаргагчаар</h3>
        <div className="table-wrap mt-3">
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
        <p className="hint mt-2">
          «Бусад тал» — эцэг эх, асран хамгаалагч зэрэг (журмын 2.1). Платформд одоогоор зөвхөн
          ШУТИС-ийн SSO хэрэглэгч нэвтэрдэг тул энэ мөр хоосон байж болно.
        </p>
      </section>

      <div className="grid md:grid-cols-2 gap-4">
        <section className="card p-4 sm:p-5">
          <h3 className="sec-title">2. Асуудлын бүлгээр</h3>
          {rep.byCategory.length === 0 ? (
            <p className="text-[14px] text-ink3 mt-3">Энэ хичээлийн жилд хүсэлт бүртгэгдээгүй.</p>
          ) : (
            <div className="table-wrap mt-3">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Ангилал</th>
                    <th scope="col" className="num">Тоо</th>
                    <th scope="col" className="num">Хувь</th>
                  </tr>
                </thead>
                <tbody>
                  {rep.byCategory.map((c) => (
                    <tr key={c.name}>
                      <th scope="row">{c.name}</th>
                      <td className="num">{fmtNum(c.count)}</td>
                      <td className="num">{c.share}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card p-4 sm:p-5">
          <h3 className="sec-title">3. Төрөл, суваг, сэтгэл ханамж</h3>
          <table className="data-table mt-3">
            <tbody>
              <tr>
                <th scope="row">Гомдол</th>
                <td className="num">{fmtNum(rep.byKind.complaint)}</td>
              </tr>
              <tr>
                <th scope="row">Санал (өргөдөл)</th>
                <td className="num">{fmtNum(rep.byKind.suggestion)}</td>
              </tr>
              <tr>
                <th scope="row">Нэрээ нууцалсан</th>
                <td className="num">{fmtNum(rep.anonymous)}</td>
              </tr>
              <tr>
                <th scope="row">Суваг: цахим платформ</th>
                <td className="num">{rep.total > 0 ? "100%" : "—"}</td>
              </tr>
              <tr>
                <th scope="row">Сэтгэл хангалуун</th>
                <td className="num">{fmtNum(rep.ratings.satisfied)}</td>
              </tr>
              <tr>
                <th scope="row">Хэсэгчлэн хангалуун</th>
                <td className="num">{fmtNum(rep.ratings.partly)}</td>
              </tr>
              <tr>
                <th scope="row">Сэтгэл хангалуун бус</th>
                <td className="num">{fmtNum(rep.ratings.unsatisfied)}</td>
              </tr>
            </tbody>
          </table>
          <p className="hint mt-2">
            Цаас, и-мэйл, Google Form зэрэг бусад сувгаар ирсэн хүсэлт энэ тайланд орохгүй.
          </p>
        </section>
      </div>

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
