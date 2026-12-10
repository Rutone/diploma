"use client";

import { useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { giveConsent, logout } from "@/app/actions";

/**
 * Хувийн мэдээлэл боловсруулах зөвшөөрөл — FR-02, NFR-05.
 *
 * «Хүний хувийн мэдээлэл хамгаалах тухай хууль»-ийн дагуу анх нэвтэрсэн
 * хэрэглэгч ямар мэдээлэл, юунд ашиглагдахыг мэдэж, зөвшөөрсний дараа л
 * системийг ашиглана. Журмын хуудсыг (нууцлалын бодлого) зөвшөөрөхөөс
 * өмнө уншиж болно. Сервер талд ч мөн шалгадаг (actions.ts).
 */
export function ConsentGate({ needed, children }: { needed: boolean; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!needed || path.startsWith("/policy")) return <>{children}</>;

  return (
    <div className="mx-auto max-w-[640px]">
      <section className="card p-5 sm:p-6 space-y-4" aria-labelledby="consent-title">
        <h2 id="consent-title" className="sec-title">
          Хувийн мэдээлэл боловсруулах зөвшөөрөл
        </h2>
        <p className="text-[14.5px] text-ink2 leading-relaxed">
          Та платформыг анх удаа ашиглаж байна. Үргэлжлүүлэхээс өмнө доорх мэдээлэлтэй танилцана
          уу.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-[14px] text-ink2 leading-relaxed">
          <li>
            ШУТИС-ийн нэгдсэн нэвтрэлтээс таны <strong>нэр, код, и-мэйл, харьяа сургууль, курс
            эсвэл албан тушаал</strong> ирнэ. Үүнийг зөвхөн дэмжих эрх, хамрах хүрээг тогтоох,
            хүсэлтийг хариуцах нэгжид хүргэх, мэдэгдэл илгээхэд ашиглана.
          </li>
          <li>
            Санаачилгыг <strong>дэмжигчдийн нэрс хэнд ч харагдахгүй</strong>, зөвхөн нийт тоо
            харагдана.
          </li>
          <li>
            Санал, гомдлыг зөвхөн <strong>та, хариуцсан нэгж, модератор</strong> харна. «Нэрээ
            нууцлах» сонголт хийвэл нэгжид таны нэр харагдахгүй.
          </li>
          <li>
            Мэдээллийг гуравдагч этгээдэд дамжуулахгүй. Хүсэлт, хариу нь ШУТИС-ийн өргөдөл, гомдлын
            журмын (А/106) дагуу архивлагдана.
          </li>
        </ul>
        <p className="text-[13.5px] text-ink3">
          Дэлгэрэнгүйг{" "}
          <a href="/policy#privacy" className="link">
            нууцлалын бодлого
          </a>
          -оос уншина уу.
        </p>
        {error && (
          <p role="alert" className="text-[13.5px]" style={{ color: "var(--bad)" }}>
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            className="btn btn-primary"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await giveConsent();
                if (r.ok) router.refresh();
                else setError(r.error ?? "Алдаа гарлаа. Дахин оролдоно уу.");
              })
            }
          >
            {pending ? "Хадгалж байна…" : "Танилцлаа, зөвшөөрч байна"}
          </button>
          <form action={logout}>
            <button type="submit" className="btn btn-ghost">
              Татгалзаж гарах
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
