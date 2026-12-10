import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { lastRun } from "@/lib/domain/jobs";

export const dynamic = "force-dynamic";

/**
 * Ажиллагааны шалгалт — UptimeRobot зэрэг хяналтын үйлчилгээ минут тутам
 * дуудна. Өгөгдлийн сан хариу өгөхгүй бол 503. Хувийн мэдээлэл агуулахгүй.
 */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const timer = await lastRun("timer");
    return NextResponse.json(
      { ok: true, db: "ok", timerLastRun: timer?.toISOString() ?? null },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ ok: false, db: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
