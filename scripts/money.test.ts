import { test } from "node:test";
import assert from "node:assert/strict";
import { axisTicks, money, monthEnd, monthName, parseMoney, parsePercent, periodSteps, shiftMonth, taxPart } from "../src/lib/utils/money";

test("money is grouped and drops zero cents", () => {
  assert.equal(money(123450, "₾"), "1 234.50 ₾");
  assert.equal(money(-100000000), "−1 000 000");
  assert.equal(money(0, "₾"), "0 ₾");
});

test("a salary splits into what is paid out and the budget's part", () => {
  assert.equal(parseMoney("1000"), 100000);
  assert.equal(parseMoney("99,99"), 9999);
  assert.equal(parseMoney("0"), null);
  assert.equal(parseMoney("1.234"), null);
  assert.equal(parsePercent(""), 0);
  assert.equal(parsePercent("4,5"), 4.5);
  assert.equal(parsePercent("101"), null);
  assert.equal(taxPart(100000, 20), 20000);
  assert.equal(taxPart(9999, 0.5), 50); // as the server rounds it
});

test("months and periods", () => {
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(monthEnd("2028-02"), "2028-02-29");
  assert.equal(monthName("2026-12", "en"), "December 2026");
  assert.equal(monthName("2026-12", "ka"), "დეკემბერი 2026");
  assert.equal(monthName("2026-05", "ka", "short"), "მაი");
  assert.deepEqual(periodSteps("2026-02-27", "2026-03-01", false), ["2026-02-27", "2026-02-28", "2026-03-01"]);
  assert.deepEqual(periodSteps("2025-11-15", "2026-01-02", true), ["2025-11", "2025-12", "2026-01"]);
});

test("axis steps are round and reach the top", () => {
  assert.deepEqual(axisTicks(0), [0]);
  assert.deepEqual(axisTicks(970), [0, 250, 500, 750, 1000]);
  assert.ok(axisTicks(3.2).at(-1)! >= 3.2);
});
