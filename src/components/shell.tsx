"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { logout } from "@/app/actions";
import Footer from "./footer";
import {
  IconHome, IconFlag, IconBulb, IconMegaphone, IconBook, IconShield,
  IconMenu, IconClose, IconMoon, IconSun, IconUser, IconCalendar,
  IconLogout, IconChevronDown, IconArrowRight, IconLayers,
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
   Оюутны порталын (student.must.edu.mn) зүүн цэс шиг: цагаан самбарын
   дээд хэсэгт сургуулийн лого, доор нь дүрстэй мөрүүд ба сумтай бүлгүүд
   (дотроо цэгтэй дэд мөрүүд). Самбарыг хураахад зөвхөн дүрс үлдэнэ.   */

type NavLeaf = { href: string; label: string; count?: number };
type NavEntry =
  | { kind: "link"; key: string; label: string; icon: ReactNode; leaf: NavLeaf }
  | { kind: "group"; key: string; label: string; icon: ReactNode; children: NavLeaf[] };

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
  term,
  children,
}: {
  user: ShellUser;
  today: string;
  /** Хичээлийн жил, улирал — «2026-2027 Намар». */
  term: string;
  children: React.ReactNode;
}) {
  const path = usePathname();
  /** Гар утсан дээр зүүн цэс (хөшиг) нээлттэй эсэх. */
  const [open, setOpen] = useState(false);
  /** Хэрэглэгчийн гараар нээсэн/хаасан бүлгүүд. Тохируулаагүй бол идэвхтэй дэд мөртэй бүлэг нээлттэй. */
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  /** Толгойн хэрэглэгчийн цэс нээлттэй эсэх. */
  const [userMenu, setUserMenu] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);

  // Esc: гар утасны цэс болон хэрэглэгчийн цэсийг хаана. Гадна дарахад хэрэглэгчийн цэс хаагдана.
  useEffect(() => {
    if (!open && !userMenu) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setUserMenu(false);
      }
    }
    function onDown(e: PointerEvent) {
      if (userRef.current && !userRef.current.contains(e.target as Node)) setUserMenu(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, userMenu]);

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

  /**
   * Зүүн цэсийг хураах / задлах. Сэдвийн товчтой ижил зарчмаар DOM дээрх
   * data-sidebar нь цорын ганц эх сурвалж (layout.tsx-ийн BOOT_SCRIPT
   * ачаалахад сэргээнэ).
   */
  function toggleSidebar() {
    const root = document.documentElement;
    const collapse = root.getAttribute("data-sidebar") !== "collapsed";
    if (collapse) root.setAttribute("data-sidebar", "collapsed");
    else root.removeAttribute("data-sidebar");
    try {
      if (collapse) localStorage.setItem("sidebar", "collapsed");
      else localStorage.removeItem("sidebar");
    } catch {
      /* хувийн горимд хадгалагдахгүй байж болно */
    }
  }

  /** Бүлгийг дарахад: хураасан үед эхлээд цэсийг задлаад бүлгийг нээнэ. */
  function onGroupClick(key: string, isOpen: boolean) {
    const collapsed = document.documentElement.getAttribute("data-sidebar") === "collapsed";
    if (collapsed && window.matchMedia("(min-width: 1024px)").matches) {
      toggleSidebar();
      setToggled((t) => ({ ...t, [key]: true }));
    } else {
      setToggled((t) => ({ ...t, [key]: !isOpen }));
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
    { kind: "link", key: "home", label: "Нүүр", icon: <IconHome size={20} />, leaf: { href: "/", label: "Нүүр" } },
    // Дэмжсэн санаачилга юу болсныг хэн ч (нэвтрээгүй ч) харна — итгэлийн үндэс.
    { kind: "link", key: "results", label: "Үр дүн", icon: <IconFlag size={20} />, leaf: { href: "/results", label: "Үр дүн" } },
    ...(user
      ? [
          {
            kind: "group" as const,
            key: "participate",
            label: "Оролцоо",
            icon: <IconBulb size={20} />,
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
            icon: <IconMegaphone size={20} />,
            leaf: { href: "/notifications", label: "Мэдэгдэл", count: user.unread },
          },
        ]
      : []),
    {
      kind: "group",
      key: "info",
      label: "Мэдээлэл",
      icon: <IconBook size={20} />,
      children: [
        { href: "/stats", label: "Нээлттэй статистик" },
        { href: "/policy", label: "Журам, бодлого" },
      ],
    },
    ...(manage.length
      ? [{ kind: "group" as const, key: "manage", label: "Удирдлага", icon: <IconShield size={20} />, children: manage }]
      : []),
  ];

  const close = () => setOpen(false);

  return (
    <div className="shell">
      {/* Гарын товчлуураар ашиглагчид цэсийг алгасаж шууд агуулга руу очно (WCAG 2.4.1). */}
      <a href="#main" className="skip-link">
        Агуулга руу шилжих
      </a>

      {/* Гар утсан дээр цэс нээлттэй үед ард нь бараан хөшиг */}
      {open && <div className="side-overlay" onClick={close} aria-hidden />}

      {/* ── Зүүн цэс ── */}
      <aside className="sidebar" data-open={open} aria-label="Үндсэн цэс">
        <div className="side-head">
          {/* Сургуулийн лого — дарвал нүүр хуудас руу. Хураасан цэсэнд зөвхөн сүлд. */}
          <Link
            href="/"
            className="side-logo"
            aria-label="ШУТИС — нүүр хуудас руу очих"
            title="Нүүр хуудас"
            onClick={close}
          >
            <Image
              src="/logo-must.webp"
              alt="ШУТИС — Монгол Улсын Шинжлэх Ухаан Технологийн Их Сургууль"
              width={800}
              height={140}
              className="logo-full"
              priority
              unoptimized
            />
            <Image
              src="/logo-must-mark.webp"
              alt=""
              width={73}
              height={136}
              className="logo-mark"
              priority
              unoptimized
            />
          </Link>

          <button type="button" className="side-close" onClick={close} aria-label="Цэсийг хаах">
            <IconClose size={20} />
          </button>
        </div>

        <nav className="side-nav">
          {entries.map((e) => {
            if (e.kind === "link") {
              const active = leafActive(path, e.leaf.href);
              return (
                <Link
                  key={e.key}
                  href={e.leaf.href}
                  className="nav-item"
                  data-active={active}
                  aria-current={active ? "page" : undefined}
                  onClick={close}
                  title={e.label}
                >
                  <span className="nav-icon">{e.icon}</span>
                  <span className="side-label">{e.label}</span>
                  {!!e.leaf.count && <span className="nav-count">{e.leaf.count}</span>}
                </Link>
              );
            }

            const hasActive = e.children.some((c) => leafActive(path, c.href));
            const isOpen = toggled[e.key] ?? hasActive;
            const sum = e.children.reduce((a, c) => a + (c.count ?? 0), 0);

            return (
              <div key={e.key}>
                <button
                  type="button"
                  className="nav-item"
                  data-here={hasActive}
                  aria-expanded={isOpen}
                  aria-controls={`nav-sub-${e.key}`}
                  onClick={() => onGroupClick(e.key, isOpen)}
                  title={e.label}
                >
                  <span className="nav-icon">{e.icon}</span>
                  <span className="side-label">{e.label}</span>
                  {sum > 0 && <span className="nav-count nav-count-group">{sum}</span>}
                  <IconChevronDown className="nav-chevron" size={14} />
                </button>

                {isOpen && (
                  <div id={`nav-sub-${e.key}`} className="nav-sub">
                    {e.children.map((c) => {
                      const active = leafActive(path, c.href);
                      return (
                        <Link
                          key={c.href}
                          href={c.href}
                          className="nav-sub-item"
                          data-active={active}
                          aria-current={active ? "page" : undefined}
                          onClick={close}
                        >
                          <span className="nav-bullet" aria-hidden />
                          <span className="flex-1">{c.label}</span>
                          {!!c.count && <span className="nav-count">{c.count}</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Порталын доод мөрүүд шиг («2026-2027 Намар / Хичээлийн жил») */}
        <div className="side-foot">
          <div className="side-tile" title="Санал, санаачилгын цахим платформ">
            <span className="tile-icon">
              <IconLayers size={20} />
            </span>
            <div className="side-label leading-tight min-w-0">
              <div className="tile-main">Санал, санаачилга</div>
              <div className="tile-sub">Цахим платформ</div>
            </div>
          </div>
          <div className="side-tile" title={`${term} — хичээлийн жил`}>
            <span className="tile-icon">
              <IconCalendar size={20} />
            </span>
            <div className="side-label leading-tight min-w-0">
              <div className="tile-main">{term}</div>
              <div className="tile-sub">Хичээлийн жил</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Хураах товч нь aside-ийн ГАДНА (aside нь overflow-тай тул ирмэгээс гарсан хэсгийг таслана). */}
      <button
        type="button"
        className="side-toggle"
        onClick={toggleSidebar}
        aria-label="Зүүн цэсийг хураах / задлах"
        title="Зүүн цэсийг хураах / задлах"
      >
        <IconArrowRight size={14} />
      </button>

      {/* ── Баруун тал: толгой, гарчиг, агуулга, хөл ── */}
      <div className="shell-main">
        <header className="topbar">
          <button type="button" className="hdr-btn topbar-burger" onClick={() => setOpen(true)} aria-label="Цэс нээх">
            <IconMenu size={24} />
          </button>
          <Link href="/" className="topbar-logo" aria-label="ШУТИС — нүүр хуудас руу очих">
            <Image src="/logo-must-mark.webp" alt="" width={73} height={136} unoptimized />
          </Link>

          <div className="topbar-tools">
            <button
              type="button"
              className="hdr-btn"
              onClick={toggleTheme}
              aria-label="Гэрэлт / харанхуй горим солих"
              title="Гэрэлт / харанхуй горим солих"
            >
              <span className="only-light"><IconMoon size={26} /></span>
              <span className="only-dark"><IconSun size={26} /></span>
            </button>

            {user ? (
              <div className="user-menu" ref={userRef}>
                <button
                  type="button"
                  className="user-chip"
                  onClick={() => setUserMenu((o) => !o)}
                  aria-expanded={userMenu}
                  aria-haspopup="menu"
                  aria-label={`${user.short} — хэрэглэгчийн цэс`}
                  title={user.name}
                >
                  <IconUser size={22} />
                </button>
                {userMenu && (
                  <div className="user-drop" role="menu">
                    <div className="user-drop-head">
                      <span className="user-avatar" aria-hidden>
                        <IconUser size={22} />
                      </span>
                      <div className="min-w-0">
                        <div className="user-drop-name">{user.name}</div>
                        <div className="user-drop-meta">{user.meta}</div>
                      </div>
                    </div>
                    <form action={logout}>
                      <button type="submit" className="user-drop-item" role="menuitem">
                        <IconLogout size={18} />
                        Гарах
                      </button>
                    </form>
                  </div>
                )}
              </div>
            ) : (
              // Энгийн <a>: /auth/login нь cookie тавьдаг route handler тул <Link>-ийн
              // prefetch нэвтрэлтийн state-ийг дарж алдаа гаргана.
              <a href="/auth/login" className="btn btn-primary btn-sm">
                Нэвтрэх
              </a>
            )}
          </div>
        </header>

        {/* Хуудасны гарчиг + огноо — порталын цагаан toolbar шиг */}
        <div className="toolbar">
          <h1 className="toolbar-title">{titleFor(path)}</h1>
          <span className="toolbar-date">
            <IconCalendar size={15} />
            {today}
          </span>
        </div>

        <main id="main" tabIndex={-1} className="shell-content outline-none">
          <div className="mx-auto max-w-[1180px]">{children}</div>
        </main>

        <Footer note={isOfficer ? "удирдлагын эрхээр нэвтэрсэн" : undefined} />
      </div>
    </div>
  );
}
