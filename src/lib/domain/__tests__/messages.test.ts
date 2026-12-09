import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import * as Requests from "@/lib/domain/requests";
import { resetDatabase, seedFixtures, type Fixtures } from "./fixtures";

/**
 * Хаалттай хүсэлтийн харилцан яриа (А/106-ийн 7.3.2 — нэмэлт мэдээлэл
 * шаардах) болон нэрээ нууцалсан илгээгчийн нууцлал.
 */

let f: Fixtures;

beforeAll(async () => {
  f = await seedFixtures();
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

async function anonymousComplaint() {
  const author = f.mhtsStudents[2];
  const res = await Requests.submitRequest(
    {
      authorId: author.id,
      kind: "COMPLAINT",
      categoryId: f.categories.dorm.id,
      title: "Байрны өрөөний цонх хаагдахгүй байна",
      body: "Гуравдугаар байрны 214 тоот өрөөний цонх хаагдахгүй тул шөнө маш хүйтэн байна.",
      anonymous: true,
    },
    5
  );
  if (!res.ok) throw new Error(res.error);
  return { author, id: res.value.id };
}

const staffOf = (f: Fixtures) => ({
  id: f.oyutanStaff.id,
  name: f.oyutanStaff.name,
  role: "UNIT_STAFF",
  unitId: f.units.oyutan.id,
});

describe("Харилцан яриа", () => {
  it("нэгж асууж, илгээгч хариулна; тус бүр нөгөө талдаа мэдэгдэнэ", async () => {
    const { author, id } = await anonymousComplaint();

    const q = await Requests.postMessage(id, staffOf(f), {
      body: "Өрөөний дугаараа баталгаажуулна уу.",
      internal: false,
    });
    expect(q.ok).toBe(true);
    expect(
      await prisma.notification.count({ where: { userId: author.id, kind: "MESSAGE" } })
    ).toBe(1);

    const a = await Requests.postMessage(
      id,
      { id: author.id, name: author.name, role: "MEMBER", unitId: null },
      { body: "214 тоот, гуравдугаар байр.", internal: false }
    );
    expect(a.ok).toBe(true);
    expect(
      await prisma.notification.count({ where: { userId: f.oyutanStaff.id, kind: "MESSAGE" } })
    ).toBeGreaterThanOrEqual(1);
  });

  it("дотоод тэмдэглэл илгээгчид мэдэгдэхгүй; илгээгч дотоод тэмдэглэл бичиж чадахгүй", async () => {
    const { author, id } = await anonymousComplaint();
    const before = await prisma.notification.count({ where: { userId: author.id } });

    await Requests.postMessage(id, staffOf(f), { body: "Аж ахуйд шилжүүлэв.", internal: true });
    expect(await prisma.notification.count({ where: { userId: author.id } })).toBe(before);

    const r = await Requests.postMessage(
      id,
      { id: author.id, name: author.name, role: "MEMBER", unitId: null },
      { body: "Нууцаар бичих гэж оролдов.", internal: true }
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const m = await prisma.requestMessage.findUniqueOrThrow({ where: { id: r.value.id } });
    expect(m.internal).toBe(false);
  });

  it("хамааралгүй гишүүн мессеж бичих эрхгүй", async () => {
    const { id } = await anonymousComplaint();
    const other = f.mhtsStudents[3];
    const r = await Requests.postMessage(
      id,
      { id: other.id, name: other.name, role: "MEMBER", unitId: null },
      { body: "Би ч бас хэлье.", internal: false }
    );
    expect(r.ok).toBe(false);
  });

  it("хаагдсан хүсэлтэд мессеж бичихгүй", async () => {
    const { id } = await anonymousComplaint();
    await prisma.request.update({ where: { id }, data: { status: "CLOSED" } });
    const r = await Requests.postMessage(id, staffOf(f), { body: "Сайн байна уу.", internal: false });
    expect(r.ok).toBe(false);
  });
});

describe("Нэрээ нууцалсан илгээгч", () => {
  it("түүхэнд илгээгчийн өөрийн үйлдэл нэрээр биш нууц шошгоор гарна", async () => {
    const { author, id } = await anonymousComplaint();
    const r = await Requests.getRequest(id);
    expect(r).not.toBeNull();
    if (!r) return;

    const first = r.statusHistory[0];
    // actor холбоос нь жинхэнэ хэрэглэгч рүү заадаг ч харуулах нэр нууц байна.
    expect(first.actorId).toBe(author.id);
    expect(Requests.actorNameFor(r, first.actorId, first.actor?.name, first.actorLabel)).toBe(
      Requests.ANONYMOUS_LABEL
    );
    // Нэгжийн ажилтны үйлдэл нэрээрээ хэвээр.
    expect(
      Requests.actorNameFor(r, f.oyutanStaff.id, f.oyutanStaff.name, "x")
    ).toBe(f.oyutanStaff.name);
  });
});
