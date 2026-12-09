"use client";

import "./globals.css";

/**
 * Үндсэн layout өөрөө унасан үеийн алдаа (жишээ нь өгөгдлийн сан огт
 * хариулахгүй — layout хэрэглэгчийн сессийг уншдаг). Энэ хуудас layout-ыг
 * орлодог тул толгой, цэсгүй, өөрийн <html>, <body>-той.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="mn">
      <body>
        <title>Түр алдаа — Санал, санаачилга — ШУТИС</title>
        <main className="min-h-screen grid place-items-center p-6">
          <section className="card p-6 sm:p-8 text-center max-w-[560px]" role="alert">
            <div className="state-code" data-tone="bad" aria-hidden>
              !
            </div>
            <h1 className="text-[20px] font-semibold mt-2">Систем түр ажиллахгүй байна</h1>
            <p className="text-[14.5px] text-ink2 mt-2 leading-relaxed">
              Сервертэй холбогдож чадсангүй. Хэдэн минутын дараа дахин оролдоно уу.
            </p>
            {error.digest && (
              <p className="hint mt-2">
                Алдааны дугаар: <span className="font-mono">{error.digest}</span>
              </p>
            )}
            <div className="mt-5 flex justify-center gap-2">
              <button type="button" className="btn btn-primary" onClick={() => retry()}>
                Дахин оролдох
              </button>
              {/* Энгийн <a>: layout эвдэрсэн тул клиент навигаци найдваргүй —
                  хуудсыг бүтнээр нь дахин ачаалах хэрэгтэй. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className="btn btn-ghost">
                Нүүр хуудас
              </a>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
