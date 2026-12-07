import { describe, expect, it } from "vitest";

import { marginPercent, netProfitOf, profitOf, reportCsv, resolveRange, seriesOf, type Report } from "@/lib/reports";

describe("profit", () => {
  it("is revenue minus the purchase cost of the stock sold", () => {
    expect(profitOf(1000, 600)).toBe(400);
    expect(profitOf(701, 400.5)).toBe(300.5);
  });

  it("shows a loss as a negative figure", () => {
    expect(profitOf(500, 650)).toBe(-150);
  });

  it("net profit also takes off the expenses of the period", () => {
    expect(netProfitOf(1000, 600, 150)).toBe(250);
    expect(netProfitOf(1000, 600, 450.5)).toBe(-50.5);
  });

  it("gives the margin as a share of revenue, and none when nothing was sold", () => {
    expect(marginPercent(1000, 600)).toBe(40);
    expect(marginPercent(300, 200)).toBe(33.3);
    expect(marginPercent(0, 0)).toBeNull();
  });
});

describe("report period", () => {
  it("covers this month so far when no dates are chosen", () => {
    expect(resolveRange(undefined, undefined, "2026-12-05")).toEqual({ from: "2026-12-01", to: "2026-12-05" });
  });

  it("never runs into the future or backwards", () => {
    expect(resolveRange("2026-11-01", "2027-01-31", "2026-12-05")).toEqual({ from: "2026-11-01", to: "2026-12-05" });
    expect(resolveRange("2026-12-04", "2026-12-02", "2026-12-05")).toEqual({ from: "2026-12-02", to: "2026-12-02" });
  });

  it("covers at most 366 days", () => {
    expect(resolveRange("2020-01-01", "2026-12-05", "2026-12-05")).toEqual({ from: "2025-12-05", to: "2026-12-05" });
  });
});

describe("chart series", () => {
  it("counts days without sales as zero", () => {
    const { unit, points } = seriesOf([{ day: "2026-12-02", revenue: 1000, cost: 600, saleCount: 2 }], "2026-12-01", "2026-12-03");
    expect(unit).toBe("day");
    expect(points.map((p) => [p.key, p.revenue, p.profit, p.saleCount])).toEqual([
      ["2026-12-01", 0, 0, 0],
      ["2026-12-02", 1000, 400, 2],
      ["2026-12-03", 0, 0, 0],
    ]);
  });

  it("adds long periods up month by month", () => {
    const { unit, points } = seriesOf(
      [
        { day: "2026-09-10", revenue: 100, cost: 40, saleCount: 1 },
        { day: "2026-09-20", revenue: 200, cost: 80, saleCount: 1 },
        { day: "2026-11-01", revenue: 50, cost: 60, saleCount: 1 },
      ],
      "2026-09-01",
      "2026-11-30",
    );
    expect(unit).toBe("month");
    expect(points.map((p) => [p.label, p.revenue, p.profit])).toEqual([
      ["Sep 2026", 300, 180],
      ["Oct 2026", 0, 0],
      ["Nov 2026", 50, -10],
    ]);
  });
});

describe("spreadsheet download", () => {
  const report: Report = {
    from: "2026-12-01",
    to: "2026-12-05",
    totals: { revenue: 1000, cost: 600, saleCount: 2, itemsSold: 5 },
    byDay: [{ day: "2026-12-02", revenue: 1000, cost: 600, saleCount: 2 }],
    byBranch: [{ name: 'Kano, "Main"', revenue: 1000, cost: 600, saleCount: 2 }],
    byCashier: [{ name: "=HYPERLINK(1)", revenue: 1000, cost: 600, saleCount: 2 }],
    byPayment: [{ method: "bank_transfer", revenue: 1000, saleCount: 2 }],
    topProducts: [{ name: "Paracetamol", sku: "PCM-500", quantity: 5, revenue: 1000, cost: 600.5 }],
    expenses: { total: 150, byCategory: [{ category: "Fuel", amount: 150, count: 3 }] },
  };
  const csv = reportCsv(report, "All branches").split("\r\n");

  it("carries the totals and the profit", () => {
    expect(csv).toContain("Revenue (NGN),1000");
    expect(csv).toContain("Gross profit (NGN),400");
    expect(csv).toContain("Profit margin (%),40");
    expect(csv).toContain("Paracetamol,PCM-500,5,1000,600.50,399.50,40");
    expect(csv).toContain("Bank Transfer,2,1000");
    expect(csv).toContain("Expenses (NGN),150");
    expect(csv).toContain("Net profit (NGN),250");
    expect(csv).toContain("Fuel,3,150");
  });

  it("quotes names with commas and never lets a name run as a formula", () => {
    expect(csv).toContain('"Kano, ""Main""",2,1000,600,400,40');
    expect(csv).toContain("'=HYPERLINK(1),2,1000,600,400");
  });
});
