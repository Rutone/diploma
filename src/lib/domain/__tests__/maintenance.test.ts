import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import * as Initiatives from "@/lib/domain/initiatives";
import * as Requests from "@/lib/domain/requests";
import { runDailyCheck } from "@/lib/domain/timer";
import { claimJob } from "@/lib/domain/jobs";
import { mapClaims } from "@/lib/auth/oidc";
import { emailEnabled, renderDigest } from "@/lib/email";
import { resetDatabase, seedFixtures, type Fixtures } from "./fixtures";

/**
 * Production-д шаардлагатай арын ажил: цаг хэмжигчийн давхардалгүй
 * ажиллагаа, мэдэгдлийн цоорхой, жинхэнэ SSO-ийн claim, и-мэйл.
 */

let f: Fixtures;

beforeAll(async () => {
  f = await seedFixtures();
});

afterAll(async () => {
  await prisma.jobLock.deleteMany();
  await resetDatabase();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.notification.deleteMany();
});

describe("Ажлын түгжээ", () => {
  it("зэрэг 10 оролдлогоос зөвхөн нэг нь ажлыг эзэмшинэ", async () => {
    await prisma.jobLock.deleteMany();
    const results = await Promise.all(Array.from({ length: 10 }, () => claimJob("t", 60_000)));
    expect(results.filter(Boolean)).toHaveLength(1);
    // Хугацаа өнгөрөөгүй тул дахин эзэмшихгүй.
    expect(await claimJob("t", 60_000)).toBe(false);
    // Хугацаа өнгөрсөн мэт болговол дахин эзэмшинэ.
    await prisma.jobLock.update({ where: { key: "t" }, data: { ranAt: new Date(Date.now() - 120_000) } });
    expect(await claimJob("t", 60_000)).toBe(true);
  });
});

describe("Цаг хэмжигч", () => {
  it("хоёр шалгалт зэрэг ажилласан ч хугацаа хэтрэлтийн мэдэгдэл давхардахгүй", async () => {
    const res = await Requests.submitRequest(
      {
        authorId: f.mhtsStudents[10].id,
        kind: "COMPLAINT",
        categoryId: f.categories.dorm.id,
        title: "Байрны угаалгын өрөө ажиллахгүй",
        body: "Хоёрдугаар давхрын угаалгын өрөөний машинууд долоо хоног ажиллахгүй байна.",
      },
      5
    );
    if (!res.ok) throw new Error(res.error);
    await prisma.request.update({
      where: { id: res.value.id },
      data: { dueAt: new Date(Date.now() - 86_400_000) },
    });

    // runDailyCheck нь нэг процесст давхар ажиллахгүй тул «өөр instance»-ийг
    // хоёр дахь шалгалтыг эхнийх дууссаны дараа дахин дуудаж дуурайна.
    await runDailyCheck("auto");
    await runDailyCheck("auto");

    const toAuthor = await prisma.notification.count({
      where: { userId: f.mhtsStudents[10].id, kind: "OVERDUE" },
    });
    expect(toAuthor).toBe(1);
    const history = await prisma.statusHistory.count({
      where: { requestId: res.value.id, toStatus: "OVERDUE" },
    });
    expect(history).toBe(1);
  });

  it("модератор дээр хүлээгдэж буй хүсэлтийн хугацаа ойртоход модераторт сануулна", async () => {
    const res = await Requests.submitRequest(
      {
        authorId: f.mhtsStudents[11].id,
        kind: "SUGGESTION",
        categoryId: f.categories.other.id, // «Бусад» — нэгжгүй, модераторт очно
        title: "Кампусын дугуйн зогсоол нэмэх санал",
        body: "Гол байрны урд дугуйн зогсоол цөөн тул хажуугийн талбайд нэмж байрлуулах санал.",
      },
      5
    );
    if (!res.ok) throw new Error(res.error);
    // Хугацаа дуусахад 2 хоног үлдсэн
    await prisma.request.update({
      where: { id: res.value.id },
      data: { dueAt: new Date(Date.now() + 2 * 86_400_000) },
    });

    await runDailyCheck("auto");
    const n = await prisma.notification.count({
      where: { userId: f.moderator.id, kind: "DUE_SOON", href: `/moderation/requests/${res.value.id}` },
    });
    expect(n).toBe(1);

    // Дахин ажилласан ч өдөрт нэгээс олон сануулахгүй
    await runDailyCheck("auto");
    expect(
      await prisma.notification.count({
        where: { userId: f.moderator.id, kind: "DUE_SOON", href: `/moderation/requests/${res.value.id}` },
      })
    ).toBe(1);
  });

  it("санаачилгын албан хариу хоцроход гаргагч, дэмжигчид мэдэгдэнэ", async () => {
    const author = f.mhtsStudents[12];
    const created = await Initiatives.createInitiative({
      authorId: author.id,
      title: "Номын сангийн ажиллах цагийг сунгах",
      summary: "Шалгалтын үеэр номын сан 22 цаг хүртэл ажилладаг болгох санаачилга.",
      body: "Шалгалтын үеэр оюутнууд орой бие даан суралцах орчин хайдаг. Одоо номын сан 18 цагт хаагддаг тул олон оюутан гэртээ эсвэл кафед суралцахаас өөр аргагүй байдаг. Шалгалтын хоёр долоо хоногт 22 цаг хүртэл ажиллуулах санал.",
      categoryId: f.categories.other.id,
      scope: "UNIVERSITY",
      audience: "ALL",
    });
    if (!created.ok) throw new Error(created.error);
    const id = created.value;
    const fans = [f.mhtsStudents[13], f.mhtsStudents[14]];
    await prisma.initiative.update({
      where: { id },
      data: {
        status: "THRESHOLD_MET",
        scopeSizeN: 235,
        threshold: 25,
        supportCount: 2,
        unitId: f.units.surgalt.id,
        responseDueAt: new Date(Date.now() - 3_600_000),
      },
    });
    await prisma.support.createMany({ data: fans.map((u) => ({ initiativeId: id, userId: u.id })) });

    await runDailyCheck("auto");

    for (const u of [author, ...fans]) {
      expect(
        await prisma.notification.count({ where: { userId: u.id, kind: "OVERDUE", href: `/initiatives/${id}` } })
      ).toBe(1);
    }
  });

  it("автомат шалгалт юу ч өөрчлөөгүй бол аудитын бүртгэлд бичихгүй", async () => {
    await runDailyCheck("auto"); // өмнөх тестийн үлдэгдлийг цэвэрлэнэ
    const before = await prisma.auditLog.count({ where: { action: "DAILY_CHECK" } });
    await runDailyCheck("auto");
    expect(await prisma.auditLog.count({ where: { action: "DAILY_CHECK" } })).toBe(before);
    await runDailyCheck("admin");
    expect(await prisma.auditLog.count({ where: { action: "DAILY_CHECK" } })).toBe(before + 1);
  });
});

describe("Жинхэнэ SSO-ийн claim", () => {
  it("стандарт claim-уудыг системийн хэрэглэгч болгоно", () => {
    const c = mapClaims({
      sub: "abc-123",
      preferred_username: "b210910806",
      name: "Д. Азжаргал",
      email: "b210910806@must.edu.mn",
      member_type: "student",
      school: "мхтс",
      year: "4",
    });
    expect(c).toEqual({
      sub: "abc-123",
      code: "B210910806",
      name: "Д. Азжаргал",
      email: "b210910806@must.edu.mn",
      memberType: "STUDENT",
      schoolCode: "МХТС",
      position: "",
      year: 4,
    });
  });

  it("багш, ажилтныг ялгаж, sub эсвэл кодгүй бол татгалзана", () => {
    expect(mapClaims({ sub: "x", preferred_username: "t01", member_type: "teacher" })?.memberType).toBe("TEACHER");
    expect(mapClaims({ sub: "x", preferred_username: "s01", member_type: "staff", year: 3 })?.year).toBe(0);
    expect(mapClaims({ preferred_username: "s01" })).toBeNull();
    expect(mapClaims({ sub: "x" })).toBeNull();
  });
});

describe("И-мэйл", () => {
  it("туршилтын горимд бодит хаяг руу илгээхгүй", () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("EMAIL_FROM", "ШУТИС <noreply@example.com>");
    vi.stubEnv("OIDC_ISSUER", "");
    vi.stubEnv("EMAIL_TEST_TO", "");
    expect(emailEnabled()).toBe(false);
    vi.stubEnv("EMAIL_TEST_TO", "me@example.com");
    expect(emailEnabled()).toBe(true);
    vi.unstubAllEnvs();
  });

  it("захидлын агуулга HTML-ийг escape хийнэ", () => {
    const m = renderDigest(
      "Б. <Сувдаа>",
      [{ id: 7, title: "Хариу <ирлээ>", body: "a & b", href: "/requests/1" }],
      "https://x.test"
    );
    expect(m.subject).toContain("Хариу <ирлээ>");
    expect(m.html).toContain("Хариу &lt;ирлээ&gt;");
    expect(m.html).toContain("a &amp; b");
    expect(m.html).not.toContain("<Сувдаа>");
    expect(m.text).toContain("https://x.test/notifications/7");
  });
});
