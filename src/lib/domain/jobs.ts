import { prisma } from "../prisma";

/**
 * Давтан ажлын түгжээ.
 *
 * Vercel дээр програм олон instance-аар зэрэг ажилладаг. Цаг хэмжигч,
 * и-мэйл илгээгч зэрэг ажлыг нэг агшинд хоёр instance зэрэг эхлүүлбэл
 * мэдэгдэл давхардана. Иймд ажил бүр `job_lock` хүснэгтийн нэг мөрийг
 * НЭГ SQL хэллэгээр «эзэмшинэ»: сүүлд ажилласнаас хойш `everyMs`
 * өнгөрсөн бол л мөрийг шинэчилж true буцаана. PostgreSQL мөрийн
 * түгжээгээр хоёр дахь оролдлого false авна.
 */
export async function claimJob(key: string, everyMs: number): Promise<boolean> {
  const seconds = Math.max(1, Math.floor(everyMs / 1000));
  const rows = await prisma.$queryRaw<{ key: string }[]>`
    INSERT INTO job_lock (key, ran_at) VALUES (${key}, now())
    ON CONFLICT (key) DO UPDATE SET ran_at = now()
      WHERE job_lock.ran_at < now() - make_interval(secs => ${seconds})
    RETURNING key`;
  return rows.length > 0;
}

export async function lastRun(key: string): Promise<Date | null> {
  const row = await prisma.jobLock.findUnique({ where: { key } });
  return row?.ranAt ?? null;
}
