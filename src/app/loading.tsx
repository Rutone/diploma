/**
 * Хуудас шилжих үеийн түр дүрс.
 *
 * Хуудас бүр өгөгдлийн сангаас хэд хэдэн асуулга хийдэг (Vercel → Neon,
 * Сингапур) тул товч дарсны дараа хэсэг хоосон хүлээлгэхгүйн тулд картын
 * хэлбэртэй «араг яс» харуулна. Толгой, цэс layout-д тул хөдлөхгүй.
 */
export default function Loading() {
  return (
    <div className="space-y-3" role="status" aria-live="polite">
      <span className="sr-only">Ачаалж байна…</span>
      {[0, 1, 2].map((i) => (
        <div key={i} className="card p-5" aria-hidden>
          <div className="skeleton h-4 w-28" />
          <div className="skeleton h-5 w-3/4 mt-3" />
          <div className="skeleton h-3.5 w-full mt-3" />
          <div className="skeleton h-3.5 w-5/6 mt-2" />
        </div>
      ))}
    </div>
  );
}
