/**
 * «Үр дүн» хуудасны санаачилгууд: хэрэгжсэн, хэрэгжиж буй, хэрэгжээгүй
 * ангилал тус бүрд 3.
 *
 * seed.ts-ээс дуудагдана (Vercel-ийн build дахь `--if-empty` алхамд ч).
 * Санаачилга бүрийг гарчгаар нь хайж, байхгүй бол л нэмнэ — дахин
 * ажиллуулахад давхардахгүй, бусад өгөгдөлд хүрэхгүй.
 *
 * Огноонууд тогтмол (2026 оны намрын улирал) тул хариу, явцын мэдээн дэх
 * огноотой зөрөхгүй. Босго, хамрах хүрээний N-ийг өгөгдлийн сангаас бодит
 * гишүүдээр тооцно.
 */

import type { MemberType, PrismaClient } from "../src/generated/prisma";
import { computeThreshold } from "../src/lib/rules/threshold";
import { collectUntilDate, initiativeResponseDueDate, type Break } from "../src/lib/rules/deadline";
import { endOfCivilDay, toCivilDate, type CivilDate } from "../src/lib/rules/dates";
import { TEST_ACCOUNTS } from "../src/lib/auth/test-accounts";

type Outcome = "ACCEPTED" | "SCHEDULED" | "EXPLAINED" | "DECLINED";
type Stage = "PLANNED" | "IN_PROGRESS" | "DONE";

type Spec = {
  title: string;
  summary: string;
  body: string;
  category: string;
  audience: "ALL" | "STUDENT";
  schoolCode?: string;
  publishedOn: CivilDate;
  thresholdOn: CivilDate;
  answeredOn: CivilDate;
  outcome: Outcome;
  dueOn?: CivilDate;
  answer: string;
  updates?: { stage: Stage; on: CivilDate; body: string }[];
};

const SPECS: Spec[] = [
  /* ── Хэрэгжсэн ─────────────────────────────────────────────── */
  {
    title: "Шалгалтын дүн орох бүрд и-мэйлээр мэдэгдэл ирдэг болгох",
    summary:
      "Оюутны системд шалгалт, бие даалтын дүн орох бүрд тухайн оюутны сургуулийн и-мэйл рүү автоматаар мэдэгдэл илгээдэг болгохыг санал болгож байна.",
    body:
      "Одоогоор дүн орсон эсэхийг мэдэхийн тулд оюутны системд өдөр бүр нэвтэрч шалгах шаардлагатай. Дүн буруу орсон тохиолдолд оюутан үүнийг хожуу мэдэж, дүнгийн маргаан гаргах 3 хоногийн хугацаа нь өнгөрсөн байх нь олонтаа.\n\nСанал: багш дүн оруулах эсвэл засах бүрд оюутны сургуулийн и-мэйл рүү «Таны ... хичээлийн дүн орлоо» гэсэн мэдэгдэл автоматаар илгээх.\n\nИнгэснээр оюутан дүнгээ цаг алдалгүй шалгаж, алдааг хугацаанд нь засуулах боломжтой болно.",
    category: "DIGITAL",
    audience: "STUDENT",
    publishedOn: "2026-09-08",
    thresholdOn: "2026-09-25",
    answeredOn: "2026-10-08",
    outcome: "ACCEPTED",
    answer:
      "Санаачилгыг хүлээн авлаа. Оюутны мэдээллийн системд дүн оруулах, засах үйлдэл бүрд тухайн оюутны сургуулийн и-мэйл рүү мэдэгдэл илгээх функцийг хөгжүүлнэ. " +
      "Мэдэгдэлд хичээлийн нэр, дүнгийн төрөл, дүнгийн маргаан гаргах эцсийн хугацааг заана. Ажлыг 2026 оны намрын улирлын эцсийн шалгалтаас өмнө нэвтрүүлэхээр төлөвлөв.",
    updates: [
      {
        stage: "IN_PROGRESS",
        on: "2026-10-27",
        body: "Мэдэгдлийн функцийг хөгжүүлж дуусгаад МХТС-ийн 3 ангийн оюутан дээр туршиж байна. Туршилтын явцад и-мэйл спам хавтас руу орох асуудал илэрсэн тул илгээгч хаягийн тохиргоог засав.",
      },
      {
        stage: "DONE",
        on: "2026-11-18",
        body: "2026 оны 11-р сарын 18-наас эхлэн бүх сургуулийн оюутанд дүн орох бүрд и-мэйлээр мэдэгдэл очдог боллоо. Мэдэгдэлд дүнгийн маргаан гаргах эцсийн хугацаа заагддаг.",
      },
    ],
  },
  {
    title: "Төв номын сангийн уншлагын танхимд цахилгааны залгуур нэмэх",
    summary:
      "Төв номын сангийн 2, 3-р давхрын уншлагын танхимд зөөврийн компьютер цэнэглэх залгуур хүрэлцэхгүй байгаа тул ширээ бүрт залгуур суурилуулахыг хүсэж байна.",
    body:
      "Уншлагын 2 танхимд 120 суудал байгаа боловч ханан дахь залгуур нийт 14 ширхэг. Оюутнууд залгуурын ойролцоох суудлын төлөө өглөө эрт дараалж, зарим нь компьютерийн цэнэг дуусахад номын сангаас гарахад хүрдэг.\n\nСанал: ширээ бүрт 2 залгууртай цахилгааны блок суурилуулах.\n\nНомын санд бие даан суралцах оюутнуудын тоо жил бүр нэмэгдэж байгаа бөгөөд ихэнх даалгаврыг компьютер дээр гүйцэтгэдэг.",
    category: "LIBRARY",
    audience: "STUDENT",
    publishedOn: "2026-09-14",
    thresholdOn: "2026-10-01",
    answeredOn: "2026-10-13",
    outcome: "SCHEDULED",
    dueOn: "2026-11-30",
    answer:
      "Санаачилгыг дэмжиж байна. Аж ахуйн албатай хамтран 2, 3-р давхрын уншлагын танхимын цахилгааны шугамын ачааллыг шалгуулсан бөгөөд ширээ бүрт залгуур суурилуулах боломжтой гэж дүгнэв. " +
      "Ажлыг оюутнуудын хичээллэх цагт саад болохгүйгээр амралтын өдрүүдэд хийж, 2026 оны 11-р сарын 30-ны дотор дуусгана.",
    updates: [
      {
        stage: "IN_PROGRESS",
        on: "2026-11-02",
        body: "2-р давхрын уншлагын танхимын 60 суудалд залгуур суурилуулж дууслаа. 3-р давхрын ажлыг ирэх 2 амралтын өдөр хийнэ.",
      },
      {
        stage: "DONE",
        on: "2026-11-23",
        body: "2, 3-р давхрын уншлагын танхимын нийт 120 суудалд залгуур суурилуулж, цахилгааны аюулгүй байдлын шалгалтад тэнцлээ. Танхимууд хэвийн ажиллаж байна.",
      },
    ],
  },
  {
    title: "МХТС-ийн шалгалтын хуваарийг улирлын 12 дахь долоо хоногт нийтлэх",
    summary:
      "Улирлын эцсийн шалгалтын хуваарийг шалгалт эхлэхээс 1 долоо хоногийн өмнө биш, улирлын 12 дахь долоо хоногт нийтэлж, оюутнуудад бэлтгэх хугацаа олгохыг хүсэж байна.",
    body:
      "Өнгөрсөн улиралд шалгалтын хуваарь шалгалт эхлэхээс 5 хоногийн өмнө нийтлэгдсэн. Ажил хийдэг, хөдөөнөөс ирдэг оюутнууд ажлын болон замын төлөвлөгөөгөө гаргаж чадаагүй, зарим шалгалт нэг өдөр давхацсан.\n\nСанал: МХТС-ийн шалгалтын хуваарийг улирлын 12 дахь долоо хоногт нийтлэх, нэг өдөр нэг ангид 2-оос олон шалгалт товлохгүй байх.\n\nЭнэ нь нэмэлт зардалгүй, зөвхөн төлөвлөлтийн өөрчлөлт юм.",
    category: "GRADES",
    audience: "STUDENT",
    schoolCode: "МХТС",
    publishedOn: "2026-09-21",
    thresholdOn: "2026-09-29",
    answeredOn: "2026-10-09",
    outcome: "ACCEPTED",
    answer:
      "Санаачилгыг хүлээн авлаа. МХТС-ийн сургалтын албатай зөвшилцөж, 2026 оны намрын улирлаас эхлэн эцсийн шалгалтын хуваарийг улирлын 12 дахь долоо хоногт нийтлэхээр шийдвэрлэв. " +
      "Хуваарь гаргахдаа нэг ангид нэг өдөр 2-оос олон шалгалт товлохгүй байх зарчмыг баримтална.",
    updates: [
      {
        stage: "DONE",
        on: "2026-11-09",
        body: "МХТС-ийн намрын улирлын эцсийн шалгалтын хуваарь 11-р сарын 9-нд, шалгалт эхлэхээс 4 долоо хоногийн өмнө нийтлэгдлээ. Нэг ангид нэг өдөр 2-оос олон шалгалт давхцаагүй.",
      },
    ],
  },

  /* ── Хэрэгжиж буй ──────────────────────────────────────────── */
  {
    title: "Дотуур байрны Wi-Fi сүлжээг сайжруулах",
    summary:
      "Дотуур байрны өрөөнүүдэд Wi-Fi дохио сул, оройн цагаар бараг ажилладаггүй тул хандалтын цэгийн тоог нэмэгдүүлэхийг хүсэж байна.",
    body:
      "Дотуур байрны нэг давхарт нэг хандалтын цэг байгаа бөгөөд коридорын төгсгөлийн өрөөнүүдэд дохио хүрдэггүй. Орой 19:00–23:00 цагт олон оюутан зэрэг холбогдох үед хурд 1 Мбит/с-ээс доош унадаг тул цахим хичээл үзэх, даалгавар илгээх боломжгүй болдог.\n\nСанал: давхар бүрт хандалтын цэгийг 3 болгож нэмэгдүүлэх, байрны интернэтийн гадаад сувгийн хурдыг өргөтгөх.\n\nДотуур байрны оюутнуудын ихэнх нь гэртээ интернэтгүй тул энэ нь суралцах үндсэн нөхцөл юм.",
    category: "DIGITAL",
    audience: "STUDENT",
    publishedOn: "2026-10-05",
    thresholdOn: "2026-10-20",
    answeredOn: "2026-11-02",
    outcome: "SCHEDULED",
    dueOn: "2027-02-26",
    answer:
      "Санаачилгыг хүлээн авлаа. Мэдээллийн технологийн төв дотуур байрны 4 блокт дохионы хэмжилт хийж, давхар бүрт нэмэлт 2 хандалтын цэг шаардлагатай гэж тогтоов. " +
      "Тоног төхөөрөмжийн худалдан авалтыг 2026 оны 12-р сард хийж, суурилуулалтыг блок тус бүрээр үе шаттайгаар 2027 оны 2-р сарын 26-ны дотор дуусгана.",
    updates: [
      {
        stage: "PLANNED",
        on: "2026-11-11",
        body: "Хандалтын цэгийн худалдан авалтын тендер зарлагдлаа. Суурилуулалтыг 1, 2-р блокоос эхлүүлнэ.",
      },
      {
        stage: "IN_PROGRESS",
        on: "2026-12-08",
        body: "1, 2-р блокийн давхар бүрт нэмэлт хандалтын цэг суурилуулж дууслаа. Оройн цагийн дундаж хурд 1 Мбит/с-ээс 18 Мбит/с болж нэмэгдсэн. 3, 4-р блокийн ажлыг өвлийн амралтаар хийнэ.",
      },
    ],
  },
  {
    title: "Цайны газарт цагаан хоолны сонголт нэмэх",
    summary:
      "Хичээлийн байрны цайны газруудад өдөр бүр дор хаяж нэг цагаан хоолны сонголт санал болгохыг хүсэж байна.",
    body:
      "Одоогоор цайны газрын өдрийн цэсний бүх хоол махтай. Эрүүл мэндийн шалтгаанаар мах хэрэглэдэггүй, эсвэл цагаан хоолтон оюутан, багш, ажилтнууд хичээлийн байранд хооллох боломжгүй байна.\n\nСанал: хичээлийн байр бүрийн цайны газарт өдөр бүр нэг цагаан хоол, нэг салат санал болгох; цэсэнд хоолны найрлагыг тэмдэглэх.\n\nЭнэ нь бусад хоолны үнийг нэмэхгүйгээр хийх боломжтой өөрчлөлт юм.",
    category: "CATERING",
    audience: "ALL",
    publishedOn: "2026-10-12",
    thresholdOn: "2026-11-04",
    answeredOn: "2026-11-16",
    outcome: "ACCEPTED",
    answer:
      "Санаачилгыг хүлээн авлаа. Хичээлийн байрны цайны газрууд үйлчилгээ эрхлэгч байгууллагатай байгуулсан гэрээгээр ажилладаг тул гэрээнд «өдөр бүр дор хаяж нэг цагаан хоол» гэсэн нөхцөл нэмж өөрчлөлт оруулна. " +
      "Хоолны найрлагыг цэсэнд тэмдэглэх журмыг мөн нэвтрүүлнэ.",
    updates: [
      {
        stage: "PLANNED",
        on: "2026-11-24",
        body: "Цайны газрын үйлчилгээ эрхлэгчтэй гэрээний нэмэлт өөрчлөлтийн төслийг хэлэлцэж байна. Гэрээ батлагдмагц 1, 2-р хичээлийн байрнаас эхлүүлнэ.",
      },
    ],
  },
  {
    title: "Тэтгэлгийн сонгон шалгаруулалтын шалгуур, үр дүнг ил тод нийтлэх",
    summary:
      "Сургуулийн тэтгэлэг олгох шалгуур, оноо тооцох аргачлал, сонгогдсон оюутнуудын жагсаалтыг (хувийн мэдээллийг нууцалж) нийтэд ил болгохыг хүсэж байна.",
    body:
      "Тэтгэлэг хэнд, ямар шалгуураар олгогдсон нь оюутнуудад тодорхойгүй байдаг. Ижил голч дүнтэй оюутнуудын нэг нь тэтгэлэг авч, нөгөө нь авахгүй байх тохиолдол гардаг ч шалтгааныг тайлбарладаггүй.\n\nСанал: тэтгэлэг бүрийн шалгуур, оноо тооцох аргачлалыг зарлалтай хамт нийтлэх; сонгон шалгаруулалтын дараа оюутны кодоор жагсаалт, онооны задаргааг ил болгох.\n\nИл тод байдал нь тэтгэлгийн тогтолцоонд итгэх итгэлийг нэмэгдүүлнэ.",
    category: "FINANCE",
    audience: "STUDENT",
    publishedOn: "2026-10-19",
    thresholdOn: "2026-11-02",
    answeredOn: "2026-11-17",
    outcome: "ACCEPTED",
    answer:
      "Санаачилгыг хүлээн авлаа. Санхүү, эдийн засгийн алба тэтгэлэг бүрийн шалгуур, оноо тооцох аргачлалыг сургуулийн цахим хуудсанд байнга нийтэлнэ. " +
      "2027 оны хаврын улирлын тэтгэлгийн сонгон шалгаруулалтаас эхлэн үр дүнг оюутны кодоор, онооны задаргааны хамт нийтэлнэ. Хувийн мэдээллийг нийтлэхгүй.",
    updates: [
      {
        stage: "IN_PROGRESS",
        on: "2026-12-03",
        body: "Сургуулийн 6 төрлийн тэтгэлгийн шалгуур, оноо тооцох аргачлалыг нэгтгэн боловсруулж, цахим хуудсанд нийтлэхээр хуулийн зөвлөхөөр хянуулж байна.",
      },
    ],
  },

  /* ── Хэрэгжээгүй ───────────────────────────────────────────── */
  {
    title: "Улирлын эцсийн шалгалтыг бүрэн цахимаар авах",
    summary:
      "Улирлын эцсийн шалгалтыг танхимд биш, цахим сургалтын системээр гэрээсээ өгөх боломжтой болгохыг хүсэж байна.",
    body:
      "Шалгалтын долоо хоногт хөдөө орон нутаг, алслагдсан дүүргээс ирэх оюутнуудын зам тээврийн зардал, цаг хугацаа их гардаг. Цар тахлын үед шалгалтыг цахимаар амжилттай зохион байгуулж байсан туршлага бий.\n\nСанал: улирлын эцсийн шалгалтыг цахим сургалтын системээр, тогтоосон цагт гэрээсээ өгөх боломжтой болгох.\n\nИнгэснээр оюутнуудын зардал буурч, шалгалтын танхимын ачаалал багасна.",
    category: "GRADES",
    audience: "STUDENT",
    publishedOn: "2026-09-28",
    thresholdOn: "2026-10-14",
    answeredOn: "2026-10-28",
    outcome: "DECLINED",
    answer:
      "Санаачилгыг хэлэлцээд хэрэгжүүлэхгүй байхаар шийдвэрлэв. Гэрээсээ өгөх цахим шалгалтад оюутны биеийн байцаалтыг баталгаажуулах, бие даан гүйцэтгэж буйг хянах боломж хязгаарлагдмал бөгөөд цар тахлын үеийн шалгалтын дүнгийн шинжилгээгээр зөрчлийн эрсдэл өндөр байсан нь тогтоогдсон. " +
      "Харин хөдөө орон нутгаас суралцдаг оюутнуудын шалгалтыг аль болох нэг долоо хоногт багцалж товлохыг сургуулиудад чиглэл болгон хүргүүлэв.",
  },
  {
    title: "Дотуур байрны орох цагийг шөнийн 24:00 хүртэл сунгах",
    summary:
      "Дотуур байрны оройн орох цагийг 23:00-ээс 24:00 болгож сунгахыг хүсэж байна. Оройн ээлжийн хичээл, цагийн ажлаас болж оюутнууд хоцрох тохиолдол гардаг.",
    body:
      "Дотуур байрны хаалга 23:00 цагт хаагддаг. Оройн 21:20-д дуусдаг хичээлтэй, эсвэл цагийн ажил хийдэг оюутнууд нийтийн тээврийн ачааллаас болж хоцорч, жижүүртэй маргалдах, байрнаас хасагдах сануулга авах тохиолдол гардаг.\n\nСанал: орох цагийг 24:00 хүртэл сунгах, эсвэл цагийн ажилтай оюутанд тусгай зөвшөөрөл олгох.\n\nОюутны ихэнх нь насанд хүрсэн бөгөөд өөрийн цагийг хариуцах чадвартай.",
    category: "DORM",
    audience: "STUDENT",
    publishedOn: "2026-10-06",
    thresholdOn: "2026-10-22",
    answeredOn: "2026-11-05",
    outcome: "EXPLAINED",
    answer:
      "Дотуур байрны орох цагийг дотуур байрны дотоод журам болон харуул хамгаалалтын гэрээгээр тогтоодог тул бүх оюутанд нэгэн зэрэг 24:00 болгож сунгах боломжгүй байна. " +
      "Харин оройн ээлжийн хичээлтэй болон цагийн ажил хийдэг оюутан ажил олгогчийн тодорхойлолт, хичээлийн хуваарийг Оюутны хөгжлийн албанд ирүүлж, 24:00 хүртэл орох тусгай зөвшөөрөл авах боломжтой. Энэ тухай мэдээллийг байрны самбарт байршуулав.",
  },
  {
    title: "Сургалтын төлбөрийг 4 хуваан төлөх боломж олгох",
    summary:
      "Сургалтын төлбөрийг улирал бүр 2 биш, 4 хуваан төлөх боломж олгож, оюутны гэр бүлийн санхүүгийн ачааллыг бууруулахыг хүсэж байна.",
    body:
      "Одоогоор улирлын сургалтын төлбөрийн 50 хувийг улирал эхлэхээс өмнө, үлдсэнийг улирлын дундуур төлөх шаардлагатай. Нэг дор их хэмжээний мөнгө төлөх нь олон гэр бүлд хүндрэлтэй бөгөөд төлбөр төлж амжаагүй оюутан шалгалтад орох эрхээ хасуулдаг.\n\nСанал: улирлын төлбөрийг сар бүр 25 хувиар, 4 хуваан төлөх сонголт нэмэх.\n\nЭнэ нь төлбөрийн хоцрогдлыг бууруулж, сургууль хаяж буй оюутны тоог багасгана.",
    category: "FINANCE",
    audience: "STUDENT",
    publishedOn: "2026-10-13",
    thresholdOn: "2026-10-29",
    answeredOn: "2026-11-11",
    outcome: "DECLINED",
    answer:
      "Санаачилгыг хэлэлцээд хэрэгжүүлэхгүй байхаар шийдвэрлэв. Сургалтын төлбөрийн хуваарь нь сургуулийн жилийн төсөв, багш, ажилтны цалингийн санхүүжилттэй шууд холбоотой бөгөөд 4 хуваан төлүүлэх нь улирлын эхэн дэх санхүүжилтийн дутагдал үүсгэнэ. " +
      "Төлбөрийн хүндрэлтэй оюутан Санхүү, эдийн засгийн албанд хүсэлт гаргаж, хоёр дахь төлбөрийн хугацааг 30 хоногоор сунгуулах боломж хэвээр байна.",
  },
];

const day = (on: CivilDate, hour = 11) => {
  // УБ цагаар тухайн өдрийн hour цаг (UTC+8).
  const [y, m, d] = on.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hour - 8, 0, 0));
};

export async function ensureResultInitiatives(prisma: PrismaClient): Promise<number> {
  const existing = await prisma.initiative.findMany({
    where: { title: { in: SPECS.map((s) => s.title) } },
    select: { title: true },
  });
  const have = new Set(existing.map((e) => e.title));
  const todo = SPECS.filter((s) => !have.has(s.title));
  if (todo.length === 0) return 0;

  const [categories, schools, breakRows, moderator] = await Promise.all([
    prisma.category.findMany(),
    prisma.school.findMany(),
    prisma.academicBreak.findMany(),
    prisma.user.findFirst({ where: { role: "MODERATOR" }, orderBy: { code: "asc" } }),
  ]);
  if (!moderator) throw new Error("Модератор олдсонгүй — эхлээд seed ажиллуулна уу.");
  const catBy = new Map(categories.map((c) => [c.code, c]));
  const schoolBy = new Map(schools.map((s) => [s.code, s]));
  const breaks: Break[] = breakRows.map((b) => ({
    name: b.name,
    startsOn: toCivilDate(b.startsOn),
    endsOn: toCivilDate(b.endsOn),
  }));
  const testCodes = TEST_ACCOUNTS.map((a) => a.code);

  let added = 0;
  for (const [i, s] of SPECS.entries()) {
    if (have.has(s.title)) continue;
    const category = catBy.get(s.category);
    if (!category?.unitId) throw new Error(`Ангилал ${s.category}-д нэгж алга.`);
    const school = s.schoolCode ? schoolBy.get(s.schoolCode)! : null;
    const memberTypes: MemberType[] = s.audience === "ALL" ? ["STUDENT", "TEACHER", "STAFF"] : ["STUDENT"];
    const scopeWhere = {
      active: true,
      memberType: { in: memberTypes },
      ...(school ? { schoolId: school.id } : {}),
    };

    // Хариу өгсөн ажилтан: тухайн нэгжийн туршилтын бүртгэл байвал тэр нь.
    const responder =
      (await prisma.user.findFirst({
        where: { role: "UNIT_STAFF", unitId: category.unitId, code: { in: testCodes } },
      })) ??
      (await prisma.user.findFirst({ where: { role: "UNIT_STAFF", unitId: category.unitId }, orderBy: { code: "asc" } }));
    if (!responder) throw new Error(`Нэгжийн ажилтан олдсонгүй (${s.category}).`);

    // Зохиогч — туршилтын бүртгэл биш, хамрах хүрээний энгийн оюутан.
    const author = await prisma.user.findFirst({
      where: { ...scopeWhere, memberType: "STUDENT", code: { notIn: testCodes } },
      orderBy: { code: "asc" },
      skip: 211 + i * 97,
    });
    if (!author) throw new Error("Зохиогч олдсонгүй.");

    const n = await prisma.user.count({ where: scopeWhere });
    const threshold = computeThreshold(n);
    const collectUntil = collectUntilDate(s.publishedOn, breaks);
    const responseDue = initiativeResponseDueDate(s.thresholdOn, breaks).dueOn;
    const answered = day(s.answeredOn, 15);
    const accepted = s.outcome === "ACCEPTED" || s.outcome === "SCHEDULED";
    const last = s.updates?.at(-1);

    const created = await prisma.initiative.create({
      data: {
        title: s.title,
        summary: s.summary,
        body: s.body,
        categoryId: category.id,
        scope: school ? "SCHOOL" : "UNIVERSITY",
        audience: s.audience,
        schoolId: school?.id ?? null,
        authorId: author.id,
        unitId: category.unitId,
        status: "ANSWERED",
        scopeSizeN: n,
        threshold,
        supportCount: threshold,
        createdAt: day(s.publishedOn, 9),
        submittedAt: day(s.publishedOn, 9),
        publishedAt: day(s.publishedOn, 14),
        collectUntil: endOfCivilDay(collectUntil),
        thresholdAt: day(s.thresholdOn, 20),
        responseDueAt: endOfCivilDay(responseDue),
        answeredAt: answered,
        implStage: accepted ? (last?.stage ?? "PLANNED") : null,
        implementedAt: last?.stage === "DONE" ? day(last.on, 16) : null,
        moderatorId: moderator.id,
        moderatedAt: day(s.publishedOn, 14),
      },
    });

    // Дэмжигчид — хамрах хүрээнээс, нийтэлснээс босго давсан өдөр хүртэл тараана.
    const pool = await prisma.user.findMany({
      where: { ...scopeWhere, id: { not: author.id } },
      select: { id: true },
      orderBy: { code: "asc" },
      skip: (i * 131) % 400,
      take: threshold * 5,
    });
    const chosen = pool.filter((_, k) => k % 5 === i % 5).slice(0, threshold);
    const from = day(s.publishedOn, 15).getTime();
    const to = day(s.thresholdOn, 20).getTime();
    await prisma.support.createMany({
      data: chosen.map((u, k) => ({
        initiativeId: created.id,
        userId: u.id,
        // Эхний өдрүүдэд олон, сүүлд цөөн — бодит тархалттай төстэй.
        createdAt: new Date(from + (to - from) * Math.pow((k + 1) / chosen.length, 1.6)),
      })),
    });
    if (chosen.length !== threshold) {
      await prisma.initiative.update({ where: { id: created.id }, data: { supportCount: chosen.length } });
    }

    await prisma.statusHistory.createMany({
      data: [
        {
          initiativeId: created.id,
          fromStatus: "DRAFT",
          toStatus: "IN_REVIEW",
          actorId: author.id,
          actorLabel: author.name,
          createdAt: day(s.publishedOn, 9),
        },
        {
          initiativeId: created.id,
          fromStatus: "IN_REVIEW",
          toStatus: "COLLECTING",
          actorId: moderator.id,
          actorLabel: moderator.name,
          reason: `N = ${n}, босго = ${threshold}, цуглуулах хугацаа ${collectUntil} хүртэл.`,
          createdAt: day(s.publishedOn, 14),
        },
        {
          initiativeId: created.id,
          fromStatus: "COLLECTING",
          toStatus: "THRESHOLD_MET",
          actorLabel: "систем",
          reason: `Дэмжлэг ${chosen.length}/${threshold}. Хариу өгөх хугацаа ${responseDue}.`,
          createdAt: day(s.thresholdOn, 20),
        },
        {
          initiativeId: created.id,
          fromStatus: "THRESHOLD_MET",
          toStatus: "ANSWERED",
          actorId: responder.id,
          actorLabel: responder.name,
          createdAt: answered,
        },
      ],
    });

    await prisma.response.create({
      data: {
        initiativeId: created.id,
        outcome: s.outcome,
        body: s.answer,
        dueDate: s.dueOn ? endOfCivilDay(s.dueOn) : null,
        responderId: responder.id,
        createdAt: answered,
      },
    });

    if (s.updates?.length) {
      await prisma.initiativeUpdate.createMany({
        data: s.updates.map((u) => ({
          initiativeId: created.id,
          stage: u.stage,
          body: u.body,
          authorId: responder.id,
          createdAt: day(u.on, 16),
        })),
      });
    }
    added++;
  }
  return added;
}
