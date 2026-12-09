import { describe, expect, it } from "vitest";
import { academicYearRange, currentAcademicYear, REGISTRY_COLUMNS, toCsv } from "@/lib/domain/report";

/** А/106 тайлангийн туслах функцууд — өгөгдлийн сангүй. */

describe("Хичээлийн жил", () => {
  it("9-р сарын 1-ний УБ-ийн 00:00-оос эхэлнэ", () => {
    const { from, to } = academicYearRange(2026);
    expect(from.toISOString()).toBe("2026-08-31T16:00:00.000Z");
    expect(to.toISOString()).toBe("2027-08-31T16:00:00.000Z");
  });

  it("8-р сарын 31-нд өмнөх, 9-р сарын 1-нд шинэ хичээлийн жил", () => {
    expect(currentAcademicYear(new Date("2026-08-31T15:59:00Z"))).toBe(2025);
    // УБ-ийн 9-р сарын 1, 00:00 = UTC 8-р сарын 31, 16:00
    expect(currentAcademicYear(new Date("2026-08-31T16:00:00Z"))).toBe(2026);
    expect(currentAcademicYear(new Date("2027-01-15T00:00:00Z"))).toBe(2026);
  });
});

describe("ЧХ-М010 CSV", () => {
  it("маягтын 20 багана", () => {
    expect(REGISTRY_COLUMNS).toHaveLength(20);
  });

  it("Excel-д зориулж BOM, таслал, хашилт, томьёо хаалт", () => {
    const csv = toCsv(["А", "Б"], [["Сургалт, бодлого", '«x» "y"'], ["=1+1", "-5"]]);
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe("А,Б");
    expect(lines[1]).toBe('"Сургалт, бодлого","«x» ""y"""');
    expect(lines[2]).toBe("'=1+1,'-5");
  });
});
