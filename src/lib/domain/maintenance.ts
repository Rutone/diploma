import { claimJob } from "./jobs";
import { runDailyCheck } from "./timer";
import { flushEmails } from "../email";

/**
 * Хуудас үзэх бүрт хариу илгээгдсэний ДАРАА (`after()`) дуудагдах
 * арын ажил. Хэрэглэгчийн хүлээх хугацаанд нөлөөлөхгүй.
 *
 *   • Цаг хэмжигч — цагт нэг удаа. Vercel cron (CRON_SECRET) тохируулаагүй,
 *     эсвэл унасан үед ч хугацаа хэтрэлт, сануулга заавал ажиллана.
 *   • И-мэйл — минутад нэг удаа (тохируулсан үед).
 *
 * Instance бүр 30 секундэд нэгээс олон удаа өгөгдлийн сан руу хандахгүй;
 * олон instance-ийн хооронд `job_lock` нэг л ажиллагчийг сонгоно.
 */

const HOUR = 3_600_000;
let nextAt = 0;

export async function runMaintenance(): Promise<void> {
  const now = Date.now();
  if (now < nextAt) return;
  nextAt = now + 30_000;

  try {
    if (await claimJob("timer", HOUR)) await runDailyCheck("auto");
  } catch (e) {
    console.error("[maintenance] цаг хэмжигч:", e instanceof Error ? e.message : e);
  }
  try {
    await flushEmails();
  } catch (e) {
    console.error("[maintenance] и-мэйл:", e instanceof Error ? e.message : e);
  }
}
