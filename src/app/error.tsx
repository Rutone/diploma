"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Хуудас ачаалах үеийн гэнэтийн алдаа.
 *
 * Энэ хувилбарын Next.js алдааны хил дээр `retry()` өгдөг (хуучин `reset`).
 * Ихэвчлэн өгөгдлийн сантай түр холбогдож чадаагүйгээс үүсдэг тул дахин
 * оролдох товчийг эхэнд нь тавив. Серверийн алдааны дэлгэрэнгүй нь
 * үйлдвэрлэлийн орчинд хэрэглэгчид дамжихгүй — зөвхөн `digest` дугаар.
 */
export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-[620px]">
      <section className="card p-6 sm:p-8 text-center" role="alert">
        <div className="state-code" data-tone="bad" aria-hidden>
          !
        </div>
        <h2 className="text-[20px] font-semibold mt-2">Түр алдаа гарлаа</h2>
        <p className="text-[14.5px] text-ink2 mt-2 leading-relaxed">
          Хуудсыг ачаалж чадсангүй. Таны илгээсэн мэдээлэл алга болоогүй — хэсэг хугацааны дараа
          дахин оролдоно уу.
        </p>
        {error.digest && (
          <p className="hint mt-2">
            Алдааны дугаар: <span className="font-mono">{error.digest}</span>
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-primary" onClick={() => retry()}>
            Дахин оролдох
          </button>
          <Link href="/" className="btn btn-ghost">
            Нүүр хуудас
          </Link>
        </div>
      </section>
    </div>
  );
}
