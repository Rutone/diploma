import Link from "next/link";

/**
 * 404 — хуудас олдсонгүй.
 *
 * Хаалттай хүсэлт болон нийтэд нээгдээгүй санаачилгад эрхгүй хүн хандахад
 * бас энэ хуудас гарна: «байгаа ч танд хаалттай» гэж хэлбэл тухайн
 * дугаартай хүсэлт байгаа нь задрах тул зориуд ялгахгүй (NFR-06).
 */
export default function NotFound() {
  return (
    <div className="mx-auto max-w-[620px]">
      <section className="card p-6 sm:p-8 text-center">
        <div className="state-code" aria-hidden>
          404
        </div>
        <h2 className="text-[20px] font-semibold mt-2">Хуудас олдсонгүй</h2>
        <p className="text-[14.5px] text-ink2 mt-2 leading-relaxed">
          Таны хайсан хуудас байхгүй, устсан, эсвэл танд харах эрх байхгүй байна. Хаалттай санал,
          гомдлыг зөвхөн илгээгч, хариуцсан нэгж, модератор харна.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/" className="btn btn-primary">
            Нүүр хуудас
          </Link>
          <Link href="/requests" className="btn btn-ghost">
            Миний санал, гомдол
          </Link>
        </div>
      </section>
    </div>
  );
}
