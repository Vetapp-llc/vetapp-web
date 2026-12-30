import { test } from "node:test";
import assert from "node:assert/strict";
import type { ProcedureForm } from "../src/lib/hooks/useProcedureData";
import type { StockProduct } from "../src/lib/types/api";
import {
  ean13, generateBarcode, packBreakdown, packUnits, parseQuantity, presetDose, productByName, productName, productValues, quantityProblem,
  searchProducts, unitCost, withoutProduct,
} from "../src/lib/utils/stock";
import { sumUsage } from "../src/components/dashboard/views/StockReports";

const product = (over: Partial<StockProduct> = {}) => ({
  id: 1, category: "vaccine", subtype: "კომპლექსური ვაქცინა", procedureName: "", name: "Nobivac DHPPi", manufacturer: "MSD", barcode: "2000000000015",
  unit: "დოზა", packUnit: "ფლაკონი", packSize: 10, quantity: 50, minQuantity: 5, warnDays: 30, unitPrice: "20", serial: "A1", expiry: "2027-01-01", expiredQuantity: 0,
  ...over,
}) as StockProduct;

const vaccine = { tp: 1, fields: [{ column: "vac", kind: "select", options: ["კომპლექსური ვაქცინა"] }, { column: "vacn", kind: "select", depends_on: "vac" }] } as unknown as ProcedureForm;
const deworm = { tp: 12, fields: [{ column: "deh", kind: "select", options: ["Drontal", "სხვა"] }, { column: "vac", kind: "text" }] } as unknown as ProcedureForm;

test("five vials of ten doses are fifty doses, and one used leaves four vials and nine", () => {
  assert.equal(packUnits(5, 10), 50);
  assert.deepEqual(packBreakdown(50, 10), { packs: 5, rest: 0 });
  assert.deepEqual(packBreakdown(49, 10), { packs: 4, rest: 9 });
  assert.deepEqual(packBreakdown(0.3, 0.1), { packs: 3, rest: 0 });
  assert.equal(unitCost("100", 10), "10");
  assert.equal(unitCost("10", 3), "3.3333");
  assert.equal(unitCost("", 3), "");
});

test("quantities take a decimal comma and up to three decimals", () => {
  assert.equal(parseQuantity(" 0,5 "), 0.5);
  assert.equal(parseQuantity("1.125"), 1.125);
  for (const bad of ["", "0", "-1", "1.1234", "1e3", "abc", "Infinity"]) assert.equal(parseQuantity(bad), null);
});

test("generated barcodes are valid EAN-13 numbers", () => {
  for (let i = 0; i < 50; i++) {
    const code = generateBarcode();
    assert.match(code, /^20\d{11}$/);
    assert.equal(ean13(code)?.length, 95);
  }
  assert.equal(ean13("4006381333932"), null, "wrong check digit");
  // Encoded by hand from the EAN-13 tables: 4 | 006381 | 333931.
  assert.equal(ean13("4006381333931"),
    ["101", "0001101", "0100111", "0101111", "0111101", "0001001", "0110011", "01010", "1000010", "1000010", "1000010", "1110100", "1000010", "1100110", "101"].join(""));
  assert.equal(ean13("ABC"), null);
});

test("search finds a product by name, maker, kind or barcode", () => {
  const list = [product(), product({ id: 2, category: "deworm", subtype: "აბი", name: "Drontal", manufacturer: "Bayer", barcode: "" })];
  assert.deepEqual(searchProducts(list, "msd nobi").map((p) => p.id), [1]);
  assert.deepEqual(searchProducts(list, "2000000000015").map((p) => p.id), [1]);
  assert.deepEqual(searchProducts(list, "bayer", "vaccine"), []);
  assert.deepEqual(searchProducts(list, "", "deworm").map((p) => p.id), [2]);
});

test("a typed name picks a product only when it is certain", () => {
  const one = product();
  assert.equal(productByName([one], " nobivac dhppi "), one);
  assert.equal(productByName([one], "Nobivac DHPPi", "მლ"), undefined);
  assert.equal(productByName([one, product({ id: 2 })], "Nobivac DHPPi"), undefined);
  assert.equal(productByName([product({ quantity: 0 })], "Nobivac DHPPi"), undefined);
  assert.equal(productByName([one], ""), undefined);
});

test("picking a product fills in the form and removing it empties the form", () => {
  const filled = productValues(vaccine, product(), {});
  assert.deepEqual(filled, { ser: "A1", expiry: "2027-01-01", unit: "დოზა", quantity: "1", vac: "კომპლექსური ვაქცინა", vacn: "Nobivac DHPPi" });
  assert.equal(productName(vaccine, filled), "Nobivac DHPPi");
  const empty = withoutProduct(vaccine, { ...filled, date2: "2027-02-02" });
  assert.equal(productName(vaccine, empty), "");
  assert.equal(empty.date2, "2027-02-02");

  const own = productValues(deworm, product({ category: "deworm", subtype: "აბი", name: "Own brand", unit: "აბი" }), { quantity: "2" });
  assert.deepEqual([own.deh, own.vac, own.quantity], ["სხვა", "Own brand", "2"]);
  assert.equal(productName(deworm, own), "Own brand");
  assert.equal(productName(deworm, withoutProduct(deworm, own)), "");
});

test("no more can be used than there is, counting what the record already took", () => {
  const p = product({ quantity: 1 });
  assert.equal(quantityProblem(p, "1"), null);
  assert.equal(quantityProblem(p, "2"), "stock_short");
  assert.equal(quantityProblem(p, "2", 1), null);
  assert.equal(quantityProblem(p, "2", 0, true), null);
  assert.equal(quantityProblem(p, ""), "stock_invalid");
});

test("report rows add up without drifting", () => {
  const row = { period: "2026-01", productId: 1, name: "A", quantity: 0.1, times: 1 } as Parameters<typeof sumUsage>[0][number];
  const [total] = sumUsage([row, { ...row, period: "2026-02", quantity: 0.2 }], (r) => String(r.productId));
  assert.deepEqual([total.quantity, total.times], [0.3, 2]);
});

test("a preset's amount comes from one rule, and never from a guess", () => {
  const dosed = product({ category: "deworm", perKg: 0.2 });
  assert.deepEqual(presetDose({ perKg: "2" }, product(), ""), { dose: "2", quantity: "" });
  assert.deepEqual(presetDose({ perKg: "2" }, dosed, "10"), { dose: "2", quantity: "20" });
  assert.deepEqual(presetDose({ quantity: "1" }, dosed, "10"), { dose: undefined, quantity: "1" });
  assert.deepEqual(presetDose({}, dosed, "10"), { dose: "0.2", quantity: "2" });
  assert.deepEqual(presetDose({}, product(), ""), { dose: undefined, quantity: "1" });
});

test("the warehouse list can show what the shop or the procedures offer", () => {
  const list = [product({ place: "both" }), product({ id: 2, place: "shop" }), product({ id: 3, place: "procedures" })];
  assert.deepEqual(searchProducts(list, "", "", "shop").map((p) => p.id), [1, 2]);
  assert.deepEqual(searchProducts(list, "", "", "procedures").map((p) => p.id), [1, 3]);
  assert.equal(searchProducts(list, "").length, 3);
});
