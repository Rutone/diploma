import { prisma, type ImplStage, type Prisma, type Role } from "../prisma";
import { notifyMany } from "./notifications";
import { IMPL_STAGES } from "../labels";
import type { DomainResult } from "./initiatives";

/**
 * «Үр дүн» — дэмжлэг авсан санаачилгад сургууль юу гэж хариулж, юу
 * хэрэгжүүлснийг олон нийтэд тайлагнах.
 *
 * Оюутнууд санаачилга дэмжсэний дараа юу болсныг харж чадахгүй бол
 * платформд итгэх итгэл суларна. Иймд нэгж албан хариу өгснөөр ажил
 * дуусахгүй: «хүлээн авсан» эсвэл «хугацаа товлосон» хариутай
 * санаачилгын хэрэгжилтийн явцыг (Төлөвлөсөн → Хэрэгжиж буй →
 * Хэрэгжсэн, эсвэл Түр зогссон) нэгж тайлагнаж, мэдээ бүр нийтэд ил,
 * засварлагдахгүй хадгалагдана. Дэмжигч бүрт мэдэгдэл очно.
 */

export const UPDATE_LIMITS = { min: 20, max: 3000 } as const;

const ok = <T>(value: T): DomainResult<T> => ({ ok: true, value });
const fail = (error: string): DomainResult<never> => ({ ok: false, error });

export async function postImplementationUpdate(
  initiativeId: number,
  user: { id: string; name: string; role: Role; unitId: string | null },
  input: { stage: ImplStage; body: string }
): Promise<DomainResult<number>> {
  const init = await prisma.initiative.findUnique({
    where: { id: initiativeId },
    select: { id: true, title: true, status: true, unitId: true, implStage: true, authorId: true },
  });
  if (!init) return fail("Санаачилга олдсонгүй.");
  if (init.status !== "ANSWERED" || !init.implStage)
    return fail("Зөвхөн хүлээн авсан, эсвэл хугацаа товлосон санаачилгын хэрэгжилтийг тайлагнана.");

  const isUnit = user.role === "UNIT_STAFF" && user.unitId !== null && user.unitId === init.unitId;
  const isOversight = user.role === "MODERATOR" || user.role === "ADMIN";
  if (!isUnit && !isOversight) return fail("Энэ санаачилгын хэрэгжилтийг тайлагнах эрх танд алга.");

  if (!(input.stage in IMPL_STAGES)) return fail("Хэрэгжилтийн шат буруу байна.");
  const body = input.body.trim();
  if (body.length < UPDATE_LIMITS.min)
    return fail(`Юу хийснээ дор хаяж ${UPDATE_LIMITS.min} тэмдэгтээр тодорхой бичнэ үү.`);
  if (body.length > UPDATE_LIMITS.max)
    return fail(`Мэдээ ${UPDATE_LIMITS.max} тэмдэгтээс урт байж болохгүй.`);
  if (input.stage === "STALLED" && body.length < 50)
    return fail("Хэрэгжилт зогссон шалтгааныг дэлгэрэнгүй (50+ тэмдэгт) тайлбарлана уу.");

  const id = await prisma.$transaction(async (tx) => {
    const u = await tx.initiativeUpdate.create({
      data: { initiativeId, stage: input.stage, body, authorId: user.id },
    });
    await tx.initiative.update({
      where: { id: initiativeId },
      data: {
        implStage: input.stage,
        implementedAt: input.stage === "DONE" ? new Date() : null,
      },
    });

    const supporters = await tx.support.findMany({ where: { initiativeId }, select: { userId: true } });
    await notifyMany(
      supporters.map((s) => s.userId).concat(init.authorId ? [init.authorId] : []),
      {
        kind: "STATUS_CHANGED",
        title:
          input.stage === "DONE"
            ? "Дэмжсэн санаачилга тань хэрэгжлээ"
            : `Дэмжсэн санаачилгын хэрэгжилт: ${IMPL_STAGES[input.stage].label}`,
        body: `«${init.title}»`,
        href: `/initiatives/${initiativeId}#progress`,
      },
      tx
    );
    return u.id;
  });

  return ok(id);
}

/* ═══ Нийтийн «Үр дүн» хуудас ════════════════════════════════════ */

export const resultInclude = {
  category: { select: { name: true } },
  unit: { select: { name: true } },
  responses: { orderBy: { createdAt: "desc" }, take: 1 },
  updates: { orderBy: { createdAt: "desc" }, take: 1 },
} satisfies Prisma.InitiativeInclude;

export type ResultCard = Prisma.InitiativeGetPayload<{ include: typeof resultInclude }>;

export type ResultFilter = "all" | "done" | "progress" | "failed";

/**
 * Дууссан санаачилгын үр дүн: хэрэгжсэн, хэрэгжиж буй, хэрэгжээгүй.
 * «Хэрэгжээгүй» нь татгалзсан, тайлбар өгсөн, босго хүрээгүй гурвыг нэг дор
 * харуулна — бүтэлгүйтсэн санаачилгыг нуухгүй. Явагдаж буй санаачилга
 * (дэмжлэг цуглуулж буй, хариу хүлээж буй) нүүр хуудсанд харагдана.
 */
export async function resultsOverview(filter: ResultFilter = "all") {
  const answered: Prisma.InitiativeWhereInput = { status: "ANSWERED" };
  const failed: Prisma.InitiativeWhereInput = {
    OR: [{ ...answered, implStage: null }, { status: "EXPIRED" }],
  };
  const byFilter: Record<ResultFilter, Prisma.InitiativeWhereInput> = {
    all: { status: { in: ["ANSWERED", "EXPIRED"] } },
    done: { ...answered, implStage: "DONE" },
    progress: { ...answered, implStage: { in: ["PLANNED", "IN_PROGRESS", "STALLED"] } },
    failed,
  };

  const [items, allN, doneN, progressN, failedN, waitingN] = await Promise.all([
    prisma.initiative.findMany({
      where: byFilter[filter],
      include: resultInclude,
      // Хэрэгжсэн → хариу авсан → хугацаа дууссан, тус бүр шинэ нь эхэндээ.
      orderBy: [
        { implementedAt: { sort: "desc", nulls: "last" } },
        { answeredAt: { sort: "desc", nulls: "last" } },
        { closedAt: { sort: "desc", nulls: "last" } },
        { id: "desc" },
      ],
      take: 100,
    }),
    prisma.initiative.count({ where: byFilter.all }),
    prisma.initiative.count({ where: byFilter.done }),
    prisma.initiative.count({ where: byFilter.progress }),
    prisma.initiative.count({ where: byFilter.failed }),
    prisma.initiative.count({ where: { status: { in: ["THRESHOLD_MET", "OVERDUE"] } } }),
  ]);

  return {
    items,
    stats: {
      all: allN,
      done: doneN,
      progress: progressN,
      /** Татгалзсан, тайлбар өгсөн, босго хүрээгүй — «failed» шүүлтүүртэй ижил нөхцөл. */
      failed: failedN,
      /** Босго давсан ч хариу хүлээж буй — нүүрний «Хариу хүлээж буй» таб. */
      waiting: waitingN,
    },
  };
}

/** Товлосон хугацаа өнгөрсөн ч хэрэгжээгүй эсэх — нийтэд анхааруулна. */
export function scheduleMissed(r: { implStage: ImplStage | null; responses: { outcome: string; dueDate: Date | null }[] }): boolean {
  const last = r.responses[0];
  return Boolean(
    r.implStage && r.implStage !== "DONE" && last?.outcome === "SCHEDULED" && last.dueDate && last.dueDate.getTime() < Date.now()
  );
}
