import { NextResponse, type NextRequest } from "next/server";
import { can, currentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  currentAcademicYear,
  REGISTRY_COLUMNS,
  registryRows,
  toCsv,
} from "@/lib/domain/report";

/**
 * ЧХ-М010 «Өргөдөл, гомдлын бүртгэл»-ийг CSV-ээр татах (А/106-ийн 7.12).
 * Хувийн мэдээлэл агуулдаг тул зөвхөн модератор, админ; татсан бүрийг
 * аудитын бүртгэлд тэмдэглэнэ (NFR-07).
 */
export async function GET(req: NextRequest) {
  const user = await currentUser();
  if (!can(user, "MODERATOR")) {
    return new NextResponse("Эрх хүрэхгүй байна.", { status: 403 });
  }

  const raw = Number(req.nextUrl.searchParams.get("year"));
  const year = Number.isInteger(raw) && raw >= 2000 && raw <= 2100 ? raw : currentAcademicYear();

  const rows = await registryRows(year);
  await prisma.auditLog.create({
    data: {
      actorLabel: user!.name,
      action: "EXPORT_REGISTRY",
      entity: "request",
      detail: `ЧХ-М010 бүртгэл, ${year}–${year + 1} хичээлийн жил, ${rows.length} мөр`,
    },
  });

  const body = toCsv(REGISTRY_COLUMNS, rows);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="CHH-M010_burtgel_${year}-${year + 1}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
