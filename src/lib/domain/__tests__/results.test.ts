import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import * as Initiatives from "@/lib/domain/initiatives";
import { postImplementationUpdate, resultsOverview, scheduleMissed } from "@/lib/domain/results";
import { resetDatabase, seedFixtures, type Fixtures } from "./fixtures";

/**
 * «Үр дүн» — албан хариу гарсан санаачилга, хэрэгжилтийн явц.
 */

let f: Fixtures;

beforeAll(async () => {
  f = await seedFixtures();
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

let n = 0;
/** Босго давж Сургалтын албанд очсон санаачилга. */
async function reached() {
  n++;
  const created = await Initiatives.createInitiative({
    authorId: f.mhtsStudents[30 + n].id,
    title: `Хичээлийн хуваарийг эрт нийтлэх санаачилга ${n}`,
    summary: "Улирал эхлэхээс хоёр долоо хоногийн өмнө хичээлийн хуваарийг нийтлэх санаачилга.",
    body: "Хуваарь улирал эхлэхийн өмнөх өдөр гардаг тул оюутнууд ажил, гэр бүлийн төлөвлөгөөгөө гаргаж чаддаггүй. Хоёр долоо хоногийн өмнө нийтэлбэл цагийн ажил, тээвэр, хүүхэд асаргаагаа зохицуулах боломжтой болно. Энэ нь бусад их сургуульд хэвшсэн практик юм.",
    categoryId: f.categories.grades.id,
    scope: "UNIVERSITY",
    audience: "ALL",
  });
  if (!created.ok) throw new Error(created.error);
  const id = created.value;
  await prisma.initiative.update({
    where: { id },
    data: {
      status: "THRESHOLD_MET",
      scopeSizeN: 235,
      threshold: 25,
      supportCount: 2,
      thresholdAt: new Date(),
      unitId: f.units.surgalt.id,
      responseDueAt: new Date(Date.now() + 10 * 86_400_000),
    },
  });
  await prisma.support.createMany({
    data: [f.mhtsStudents[60 + n], f.mhtsStudents[80 + n]].map((u) => ({ initiativeId: id, userId: u.id })),
  });
  return id;
}

const staff = () => ({
  id: f.surgaltStaff.id,
  name: f.surgaltStaff.name,
  role: "UNIT_STAFF" as const,
  unitId: f.units.surgalt.id,
});

const answer = (id: number, outcome: "ACCEPTED" | "EXPLAINED" | "SCHEDULED" | "DECLINED", dueDate?: Date) =>
  Initiatives.answerInitiative(
    id,
    staff(),
    { outcome, body: "Сургалтын алба санаачилгыг хэлэлцэж дараах шийдвэр гаргав.", dueDate },
    10
  );

describe("Албан хариу ба хэрэгжилтийн эхлэл", () => {
  it("хүлээн авсан, товлосон хариу «Төлөвлөсөн» шатнаас эхэлнэ; тайлбар, татгалзал явцгүй", async () => {
    const a = await reached();
    const b = await reached();
    const c = await reached();
    expect((await answer(a, "ACCEPTED")).ok).toBe(true);
    expect((await answer(b, "SCHEDULED", new Date(Date.now() + 30 * 86_400_000))).ok).toBe(true);
    expect((await answer(c, "EXPLAINED")).ok).toBe(true);

    const rows = await prisma.initiative.findMany({ where: { id: { in: [a, b, c] } }, orderBy: { id: "asc" } });
    expect(rows.map((r) => r.implStage)).toEqual(["PLANNED", "PLANNED", null]);
  });
});

describe("Хэрэгжилтийн мэдээ", () => {
  it("хариуцсан нэгж «Хэрэгжсэн» гэж тайлагнахад огноо тэмдэглэгдэж, дэмжигчид мэдэгдэнэ", async () => {
    const id = await reached();
    await answer(id, "ACCEPTED");
    const fans = await prisma.support.findMany({ where: { initiativeId: id } });
    await prisma.notification.deleteMany();

    const r = await postImplementationUpdate(id, staff(), {
      stage: "DONE",
      body: "Хаврын улирлын хуваарийг 2-р сарын 1-нд, хичээл эхлэхээс 2 долоо хоногийн өмнө нийтэллээ.",
    });
    expect(r.ok).toBe(true);

    const init = await prisma.initiative.findUniqueOrThrow({ where: { id } });
    expect(init.implStage).toBe("DONE");
    expect(init.implementedAt).not.toBeNull();
    for (const s of fans) {
      expect(await prisma.notification.count({ where: { userId: s.userId, href: `/initiatives/${id}#progress` } })).toBe(1);
    }
  });

  it("өөр нэгж, энгийн гишүүн тайлагнах эрхгүй; модератор тайлагнаж болно", async () => {
    const id = await reached();
    await answer(id, "ACCEPTED");
    const body = "Ажлын төлөвлөгөөг баталж, хариуцах ажилтныг томиллоо.";

    const other = await postImplementationUpdate(
      id,
      { id: f.oyutanStaff.id, name: f.oyutanStaff.name, role: "UNIT_STAFF", unitId: f.units.oyutan.id },
      { stage: "IN_PROGRESS", body }
    );
    expect(other.ok).toBe(false);

    const member = f.mhtsStudents[5];
    const m = await postImplementationUpdate(
      id,
      { id: member.id, name: member.name, role: "MEMBER", unitId: null },
      { stage: "IN_PROGRESS", body }
    );
    expect(m.ok).toBe(false);

    const mod = await postImplementationUpdate(
      id,
      { id: f.moderator.id, name: f.moderator.name, role: "MODERATOR", unitId: null },
      { stage: "IN_PROGRESS", body }
    );
    expect(mod.ok).toBe(true);
  });

  it("тайлбарласан хариутай санаачилгад явц тайлагнахгүй; зогссон шалтгааныг дэлгэрэнгүй бичнэ", async () => {
    const explained = await reached();
    await answer(explained, "EXPLAINED");
    expect(
      (await postImplementationUpdate(explained, staff(), { stage: "IN_PROGRESS", body: "Ажил эхэллээ гэж бичих гэж оролдов." })).ok
    ).toBe(false);

    const id = await reached();
    await answer(id, "ACCEPTED");
    const short = await postImplementationUpdate(id, staff(), { stage: "STALLED", body: "Төсөв хүрэлцээгүй байна." });
    expect(short.ok).toBe(false);
    const long = await postImplementationUpdate(id, staff(), {
      stage: "STALLED",
      body: "Энэ оны төсөвт тусгагдаагүй тул ажил түр зогслоо. Ирэх оны төсвийн төсөлд 2-р сард оруулна.",
    });
    expect(long.ok).toBe(true);
  });
});

describe("Үр дүнгийн хуудас", () => {
  it("дууссан санаачилгыг (хариу гарсан, босго хүрээгүй) тоолж, шүүлтүүрээр ялгана", async () => {
    const waiting = await reached(); // хариу хүлээж буй — үр дүнд орохгүй
    // Босго хүрээгүй — «Хэрэгжээгүй»-д харагдана.
    const lapsed = await reached();
    await prisma.initiative.update({ where: { id: lapsed }, data: { status: "EXPIRED", thresholdAt: null, closedAt: new Date() } });
    const all = await resultsOverview("all");
    expect(all.stats.all).toBeGreaterThanOrEqual(8);
    expect(all.items.every((i) => i.status === "ANSWERED" || i.status === "EXPIRED")).toBe(true);
    expect(all.items.some((i) => i.id === waiting)).toBe(false);
    expect(all.stats.waiting).toBeGreaterThanOrEqual(1);
    expect(all.stats.done).toBeGreaterThanOrEqual(1);
    const done = await resultsOverview("done");
    expect(done.items.every((i) => i.implStage === "DONE")).toBe(true);
    const failed = await resultsOverview("failed");
    expect(failed.items.every((i) => i.status === "EXPIRED" || (i.status === "ANSWERED" && i.implStage === null))).toBe(true);
    expect(failed.items.some((i) => i.id === lapsed)).toBe(true);
    // Хуудасны 4 тоо нь шүүлтүүр бүрийн жагсаалттай таарна.
    const progress = await resultsOverview("progress");
    expect(all.stats.all).toBe(all.items.length);
    expect(all.stats.done).toBe(done.items.length);
    expect(all.stats.progress).toBe(progress.items.length);
    expect(all.stats.failed).toBe(failed.items.length);
  });

  it("товлосон хугацаа өнгөрсөн ч дуусаагүйг илрүүлнэ", () => {
    const past = new Date(Date.now() - 86_400_000);
    expect(scheduleMissed({ implStage: "IN_PROGRESS", responses: [{ outcome: "SCHEDULED", dueDate: past }] })).toBe(true);
    expect(scheduleMissed({ implStage: "DONE", responses: [{ outcome: "SCHEDULED", dueDate: past }] })).toBe(false);
    expect(scheduleMissed({ implStage: "PLANNED", responses: [{ outcome: "ACCEPTED", dueDate: null }] })).toBe(false);
  });
});
