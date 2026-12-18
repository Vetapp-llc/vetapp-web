import {test} from "node:test";
import assert from "node:assert/strict";
import { Workbook } from "exceljs";
import { payrollWorkbook } from "../src/lib/utils/payroll";

test("payroll export keeps identifiers as text and amounts numeric", async () => {
  const wb = await payrollWorkbook([{name:"ანა",personal:"00123456789",account:"00000000000000001234",salary:"3000",percent:"10",fixed:150000,commission:800,earnings:150800}],"2026-04-16","2026-04-30",2,k=>k);
  const copy = new Workbook();
  await copy.xlsx.load(await wb.xlsx.writeBuffer());
  const sheet = copy.getWorksheet("Payroll")!;
  assert.equal(sheet.getCell("C2").value,"00123456789");
  assert.equal(sheet.getCell("D2").value,"00000000000000001234");
  assert.equal(sheet.getCell("I2").value,1500);
  assert.equal(sheet.getCell("J2").value,8);
  assert.equal(sheet.getCell("K2").value,1508);
  assert.equal(copy.getWorksheet("Notes")!.getCell("A3").value,"unlinked · 2");
});

import {paymentHeaders,paymentWorkbook,validMapping} from "../src/lib/utils/payroll";
test("bank layout preserves header order, text identifiers and numeric amount without copying sample records",async()=>{
  const source=new Workbook(),sheet=source.addWorksheet("Export");
  sheet.addRow(["ИНН","Получатель","Сумма"]);
  const cols=await paymentHeaders(await source.xlsx.writeBuffer());
  assert.equal(validMapping(cols),false);
  cols[0].field="personal";cols[1].field="fullName";cols[2].field="earnings";
  assert.equal(validMapping(cols),true);
  const exportBook=await paymentWorkbook([{personal:"00123",name:"A",surname:"B",earnings:12345},{earnings:0}],cols,"2026-01-01","2026-01-31","invalid");
  const copy=new Workbook();await copy.xlsx.load(await exportBook.xlsx.writeBuffer());
  const row=copy.worksheets[0].getRow(2);
  assert.deepEqual(row.values,[,"00123","A B",123.45]);
  assert.equal(copy.worksheets[0].rowCount,2);
  await assert.rejects(paymentWorkbook([{earnings:100}],cols,"","","invalid"),/invalid/);
  sheet.addRow(["not empty"]);
  assert.deepEqual(await paymentHeaders(await source.xlsx.writeBuffer()),[]);
});
