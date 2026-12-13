import { test } from "node:test";
import assert from "node:assert/strict";
import { fiscalTotal, kopecks } from "../src/lib/utils/fiscal";

test("cash and split payment amounts are in kopecks", () => {
  assert.equal(kopecks("1000,05"), 100005);
  assert.equal(kopecks("2500.5"), 250050);
  assert.equal(fiscalTotal(["1000", "2500"], 0), 350000);
  assert.equal(fiscalTotal(["10.05", "10.05"], 10), 1809);
  assert.equal(fiscalTotal(["100.05"], 10), 9004);
});

test("reject malformed, empty or fully discounted receipts", () => {
  for (const input of ["", "-1", "1.555", "1e2", "12₽"]) assert.ok(Number.isNaN(kopecks(input)));
  assert.ok(Number.isNaN(fiscalTotal([], 0)));
  assert.ok(Number.isNaN(fiscalTotal(["1"], 100)));
  assert.ok(Number.isNaN(fiscalTotal(["0.01"], 99)));
});
