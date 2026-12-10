-- Давтан ажлын (цаг хэмжигч, и-мэйл илгээгч) сүүлд ажилласан агшин.
-- Олон serverless instance зэрэг ажиллахад нэг л нь ажлыг «эзэмшинэ».
CREATE TABLE "job_lock" (
    "key" TEXT NOT NULL,
    "ran_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "job_lock_pkey" PRIMARY KEY ("key")
);
