"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { logout } from "@/app/actions";
import Footer from "./footer";
import {
  IconMenu, IconClose, IconMoon, IconSun, IconUser, IconCalendar,
  IconLogout, IconChevronDown,
} from "./icons";
import type { Role } from "@/lib/prisma";

export type ShellUser = {
  name: string;
  short: string;
  role: Role;
  meta: string;
  /** Нэгжийн хариуцагчид — шийдвэрлэх хүлээгдэж буй хүсэлтийн тоо. */
  desk: number | null;
  /** Модератор — хянах хүлээгдэж буй санаачилга + чиглүүлэх хүсэлт. */
  queue: number | null;
  /** Уншаагүй мэдэгдэл (FR-28). */
  unread: number;
} | null;

const TITLES: [RegExp, string][] = [
  [/^\/$/, "Нүүр"],
  [/^\/initiatives\/new$/, "Санаачилга дэвшүүлэх"],
  [/^\/initiatives\//, "Санаачилга"],
  [/^\/requests\/new$/, "Санал, гомдол илгээх"],
  [/^\/requests/, "Миний санал, гомдол"],
  [/^\/unit/, "Нэгжийн самбар"],
  [/^\/moderation\/report/, "А/106 тайлан"],
  [/^\/moderation/, "Модерацын самбар"],
  [/^\/admin/, "Админ самбар"],
  [/^\/notifications/, "Мэдэгдэл"],
  [/^\/stats/, "Нээлттэй статистик"],
  [/^\/results/, "Үр дүн"],
  [/^\/policy/, "Журам, бодлого"],
  [/^\/auth/, "Нэвтрэх"],
];

function titleFor(path: string) {
  for (const [re, t] of TITLES) if (re.test(path)) return t;
  return "Санал, санаачилга";
}

/* ── Цэсний бүтэц ────────────────────────────────────────────────────
   Цагаан толгойн доор зүүн талд хар хөх босоо цэс: том үсэгтэй
   холбоосууд, сумтай бүлэг нь доороо дэлгэгдэнэ. Идэвхтэй мөрийн зүүн
   талд шар зураас. Гар утсан дээр дээд мөрөнд "Цэс" товчоор нээгдэнэ.  */

type NavLeaf = { href: string; label: string; count?: number };
type NavEntry =
  | { kind: "link"; key: string; label: string; leaf: NavLeaf }
  | { kind: "group"; key: string; label: string; children: NavLeaf[] };

/** Дэд мөр идэвхтэй эсэх. `/requests` нь `/requests/new`-ийг агуулдаг тул тусгайлна. */
function leafActive(path: string, href: string): boolean {
  if (href === "/") return path === "/" || (path.startsWith("/initiatives/") && path !== "/initiatives/new");
  if (href === "/requests") return path === "/requests" || (path.startsWith("/requests/") && path !== "/requests/new");
  if (href === "/moderation") return path === "/moderation" || path.startsWith("/moderation/requests/");
  return path === href || path.startsWith(href + "/");
}

export default function Shell({
  user,
  today,
  children,
}: {
  user: ShellUser;
  today: string;
  children: React.ReactNode;
}) {
  const path = usePathname();
  /** Гар утсан дээрх цэс нээлттэй эсэх. */
  const [mobileOpen, setMobileOpen] = useState(false);
  /**
   * Хэрэглэгчийн гараар нээсэн/хаасан бүлгүүд. Тохируулаагүй бүлэг нь
   * идэвхтэй хуудсаа агуулж байвал нээлттэй харагдана.
   */
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>({});

  // Гар утсан дээр Esc дарахад цэсийг хаана.
  useEffect(() => {
    if (!mobileOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  function closeAll() {
    setMobileOpen(false);
  }

  /**
   * Сэдвийг React-ийн төлөвт хадгалахгүй — DOM дээрх data-theme нь цорын
   * ганц эх сурвалж. Ингэснээр серверийн рендер ба хөтчийн хооронд зөрүү
   * гарахгүй, дүрсийг CSS өөрөө сольж харуулна.
   */
  function toggleTheme() {
    const root = document.documentElement;
    const set = root.getAttribute("data-theme");
    const isDark =
      set === "dark" ||
      (!set && window.matchMedia("(prefers-color-scheme: dark)").matches);
    const next = isDark ? "light" : "dark";
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* хувийн горимд хадгалагдахгүй байж болно */
    }
  }

  const isOfficer = user && user.role !== "MEMBER";

  const manage: NavLeaf[] = [
    ...(user && user.desk !== null ? [{ href: "/unit", label: "Нэгжийн самбар", count: user.desk }] : []),
    ...(user && (user.role === "MODERATOR" || user.role === "ADMIN")
      ? [
          { href: "/moderation", label: "Модерацын самбар", count: user.queue ?? 0 },
          { href: "/moderation/report", label: "А/106 тайлан, бүртгэл" },
        ]
      : []),
    ...(user && user.role === "ADMIN" ? [{ href: "/admin", label: "Админ самбар" }] : []),
  ];

  const entries: NavEntry[] = [
    { kind: "link", key: "home", label: "Нүүр", leaf: { href: "/", label: "Нүүр" } },
    // Дэмжсэн санаачилга юу болсныг хэн ч (нэвтрээгүй ч) харна — итгэлийн үндэс.
    { kind: "link", key: "results", label: "Үр дүн", leaf: { href: "/results", label: "Үр дүн" } },
    ...(user
      ? [
          {
            kind: "group" as const,
            key: "participate",
            label: "Оролцоо",
            children: [
              { href: "/initiatives/new", label: "Санаачилга дэвшүүлэх" },
              { href: "/requests/new", label: "Санал, гомдол илгээх" },
              { href: "/requests", label: "Миний санал, гомдол" },
            ],
          },
          {
            kind: "link" as const,
            key: "notifications",
            label: "Мэдэгдэл",
            leaf: { href: "/notifications", label: "Мэдэгдэл", count: user.unread },
          },
        ]
      : []),
    {
      kind: "group",
      key: "info",
      label: "Мэдээлэл",
      children: [
        { href: "/stats", label: "Нээлттэй статистик" },
        { href: "/policy", label: "Журам, бодлого" },
      ],
    },
    ...(manage.length
      ? [{ kind: "group" as const, key: "manage", label: "Удирдлага", children: manage }]
      : []),
  ];

  return (
    <div className="shell">
      {/* ── Толгой: лого + системийн нэр ── */}
      {/* Гарын товчлуураар ашиглагчид цэсийг алгасаж шууд агуулга руу очно (WCAG 2.4.1). */}
      <a href="#main" className="skip-link">
        Агуулга руу шилжих
      </a>
      <header className="site-head">
        <div className="site-wrap site-head-row">
          <Link href="/" className="head-logo" aria-label="ШУТИС — нүүр хуудас руу очих" title="Нүүр хуудас">
            <Image
              src="/logo-must.webp"
              alt="ШУТИС — Монгол Улсын Шинжлэх Ухаан Технологийн Их Сургууль"
              width={800}
              height={140}
              priority
              unoptimized
            />
          </Link>

          <div className="head-title">
            <span className="head-title-main">санал, санаачилгын</span>{" "}
            <span className="head-title-sub">цахим платформ</span>
          </div>
        </div>
      </header>

      <div className="shell-body">
        {/* ── Зүүн талын хар хөх цэс ── */}
        <nav className="sidenav" aria-label="Үндсэн цэс">
          <div className="sidenav-inner">
            <button
              type="button"
              className="sidenav-burger"
              onClick={() => setMobileOpen((o) => !o)}
              aria-expanded={mobileOpen}
              aria-controls="sidenav-list"
              aria-label={mobileOpen ? "Цэсийг хаах" : "Цэс нээх"}
            >
              {mobileOpen ? <IconClose size={22} /> : <IconMenu size={22} />}
              <span>Цэс</span>
            </button>

            {/* Дээд хэсэг: хэрэглэгч, сэдэв солих, гарах / нэвтрэх */}
            <div className="sidenav-tools">
              {user ? (
                <div className="sidenav-user" title={user.meta}>
                  <IconUser size={18} />
                  <span>{user.short}</span>
                </div>
              ) : (
                // Энгийн <a>: /auth/login нь cookie тавьдаг route handler тул <Link>-ийн
                // prefetch нэвтрэлтийн state-ийг дарж алдаа гаргана.
                <a href="/auth/login" className="sidenav-login">
                  Нэвтрэх
                </a>
              )}

              <button
                className="sidenav-icon"
                onClick={toggleTheme}
                aria-label="Гэрэлт / харанхуй горим солих"
                title="Гэрэлт / харанхуй горим солих"
              >
                <span className="only-light"><IconMoon size={20} /></span>
                <span className="only-dark"><IconSun size={20} /></span>
              </button>

              {user && (
                <form action={logout}>
                  <button className="sidenav-icon" type="submit" title="Гарах" aria-label="Гарах">
                    <IconLogout size={20} />
                  </button>
                </form>
              )}
            </div>

            <ul id="sidenav-list" className="sidenav-list" data-open={mobileOpen}>
              {entries.map((e) => {
                if (e.kind === "link") {
                  return (
                    <li key={e.key}>
                      <Link
                        href={e.leaf.href}
                        className="sidenav-item"
                        data-active={leafActive(path, e.leaf.href)}
                        aria-current={leafActive(path, e.leaf.href) ? "page" : undefined}
                        onClick={closeAll}
                      >
                        <span className="sidenav-label">{e.label}</span>
                        {!!e.leaf.count && <span className="nav-count">{e.leaf.count}</span>}
                      </Link>
                    </li>
                  );
                }

                const hasActive = e.children.some((c) => leafActive(path, c.href));
                const isOpen = groupOpen[e.key] ?? hasActive;
                const sum = e.children.reduce((a, c) => a + (c.count ?? 0), 0);

                return (
                  <li key={e.key}>
                    <button
                      type="button"
                      className="sidenav-item"
                      data-active={hasActive && !isOpen}
                      aria-expanded={isOpen}
                      aria-controls={`sidenav-sub-${e.key}`}
                      onClick={() => setGroupOpen((g) => ({ ...g, [e.key]: !isOpen }))}
                    >
                      <span className="sidenav-label">{e.label}</span>
                      {sum > 0 && !isOpen && <span className="nav-count">{sum}</span>}
                      <IconChevronDown className="sidenav-caret" size={14} />
                    </button>

                    {isOpen && (
                      <div id={`sidenav-sub-${e.key}`} className="sidenav-sub">
                        {e.children.map((c) => (
                          <Link
                            key={c.href}
                            href={c.href}
                            className="sidenav-sub-item"
                            data-active={leafActive(path, c.href)}
                            aria-current={leafActive(path, c.href) ? "page" : undefined}
                            onClick={closeAll}
                          >
                            <span>{c.label}</span>
                            {!!c.count && <span className="nav-count">{c.count}</span>}
                          </Link>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

          </div>
        </nav>

        {/* ── Үндсэн хэсэг ── */}
        <main id="main" tabIndex={-1} className="shell-main px-4 sm:px-8 py-6 sm:py-7 outline-none">
          <div className="mx-auto max-w-[1180px]">
            {/* Хуудасны гарчиг + огноо */}
            <div className="page-head">
              <h1 className="text-[19px] font-semibold">{titleFor(path)}</h1>
              <span className="page-stat page-date">
                <IconCalendar size={15} />
                {today}
              </span>
            </div>

            {children}
          </div>
        </main>
      </div>

      <Footer note={isOfficer ? "удирдлагын эрхээр нэвтэрсэн" : undefined} />
    </div>
  );
}
