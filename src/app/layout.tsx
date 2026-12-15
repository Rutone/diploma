import type { Metadata } from "next";
import { after } from "next/server";
import { Inter } from "next/font/google";
import "./globals.css";
import { prisma } from "@/lib/prisma";
import { currentUser, userMeta } from "@/lib/auth/session";
import { shortName, fmtLongDate, fmtTerm } from "@/lib/format";
import Shell, { type ShellUser } from "@/components/shell";
import { ConsentGate } from "@/components/consent";
import { MEMBER_TYPES, ROLES } from "@/lib/labels";
import { unreadCount } from "@/lib/domain/notifications";
import { ACTIONABLE_STATUSES as REQUEST_ACTIONABLE } from "@/lib/domain/requests";
import { runMaintenance } from "@/lib/domain/maintenance";
import { appUrl } from "@/lib/email";

/**
 * Фонт — ШУТИС-ийн оюутны портал (student.must.edu.mn) Inter ашигладаг.
 *
 * `cyrillic-ext` ЗААВАЛ: монгол хэлний Ө, Ү, ө, ү үсгүүд Cyrillic Extended
 * хэсэгт (U+04AE, U+04E8 …) байдаг. Үүнгүй бол эдгээр үсэг өөр фонтоор
 * зурагдаж, үг дунд нь хэв маяг зөрнө.
 */
const inter = Inter({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Санал, санаачилгын цахим платформ — ШУТИС",
    template: "%s · Санал, санаачилга — ШУТИС",
  },
  applicationName: "Санал, санаачилгын цахим платформ",
  metadataBase: new URL(appUrl()),
  openGraph: {
    type: "website",
    locale: "mn_MN",
    siteName: "Санал, санаачилгын цахим платформ — ШУТИС",
    images: [{ url: "/logo-must.webp", alt: "ШУТИС" }],
  },
  description:
    "ШУТИС-ийн оюутан, багш, ажилтны санал, гомдлыг хариуцах нэгжид шууд хүргэж, нийтийн санаачилгад дэмжлэг цуглуулах веб систем.",
};

/**
 * Хуудас ачаалахаас өмнө сэдвийг тогтоож, анивчихаас сэргийлнэ. Сэдэв нь
 * React-ийн төлөвт биш, DOM дээр хадгалагддаг тул сервер ба хөтчийн
 * рендер зөрөхгүй.
 */
const BOOT_SCRIPT = `(function(){try{
var r=document.documentElement;
var t=localStorage.getItem('theme');
if(t==='dark'||t==='light'){r.setAttribute('data-theme',t);}
if(localStorage.getItem('sidebar')==='collapsed'){r.setAttribute('data-sidebar','collapsed');}
}catch(e){}})();`;

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Хариу илгээгдсэний дараа: цаг хэмжигч (цагт нэг), и-мэйл (минутад нэг).
  after(runMaintenance);

  const u = await currentUser();

  let desk: number | null = null;
  let queue: number | null = null;
  let unread = 0;

  if (u) {
    unread = await unreadCount(u.id);

    if (u.role === "UNIT_STAFF" && u.unitId) {
      desk = await prisma.request.count({
        where: { unitId: u.unitId, status: { in: REQUEST_ACTIONABLE } },
      });
    }
    if (u.role === "MODERATOR" || u.role === "ADMIN") {
      const [reviews, routing] = await Promise.all([
        prisma.initiative.count({ where: { status: "IN_REVIEW" } }),
        prisma.request.count({ where: { status: "AT_MODERATOR" } }),
      ]);
      queue = reviews + routing;
    }
  }

  const user: ShellUser = u
    ? {
        name: u.name,
        short: shortName(u.name),
        role: u.role,
        desk,
        queue,
        unread,
        meta:
          u.role !== "MEMBER"
            ? `${MEMBER_TYPES[u.memberType].label} · ${ROLES[u.role].label}`
            : userMeta(u),
      }
    : null;

  return (
    <html lang="mn" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body>
        <Shell user={user} today={fmtLongDate()} term={fmtTerm()}>
          <ConsentGate needed={Boolean(u && !u.consentAt)}>{children}</ConsentGate>
        </Shell>
      </body>
    </html>
  );
}
