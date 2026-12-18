import {test} from "node:test";
import assert from "node:assert/strict";
import {addPreset,detailIssue} from "../src/components/dashboard/ProcedureFieldInputs";
import {rangeArrow} from "../src/components/dashboard/pet/LabTab";
import {lineTotal,validLine} from "../src/components/dashboard/VisitItems";
import {batches} from "../src/components/dashboard/StockBatch";

test("follow-up dates preserve calendar boundaries and exact day periods",()=>{
  assert.equal(addPreset("2024-02-29","1y"),"2025-02-28");
  assert.equal(addPreset("2026-08-31","6m"),"2027-02-28");
  assert.equal(addPreset("2026-12-31","8m"),"2027-08-31");
  for(const days of [10,14,21,28,30,84,90]){
    const next=addPreset("2026-12-31",days+"d");
    assert.equal(Date.parse(next)-Date.parse("2026-12-31"),days*86400000);
  }
});
test("lab flags handle inclusive limits, decimal commas and invalid ranges",()=>{
  assert.equal(rangeArrow("22.4","5.5 - 16.9"),"↑");
  assert.equal(rangeArrow("4,9","5,5 – 16,9"),"↓");
  for(const n of ["5.5","16.9","","pending"])assert.equal(rangeArrow(n,"5.5-16.9"),"");
  assert.equal(rangeArrow("20","10-5"),"");
});
test("medicine quantities and exclusions agree with line totals",()=>{
  const item={id:1,name:"A",unitPrice:"10.50",quantity:"0,25",unit:"მლ",excluded:false};
  assert.equal(lineTotal(item),2.63);
  assert.equal(lineTotal({...item,excluded:true}),0);
  assert.equal(validLine({...item,quantity:"-2"}),false);
  assert.equal(detailIssue({quantity:"0.5",unit:item.unit},"2026-01-01"),null);
  assert.equal(detailIssue({expiry:"2026-01-01"},"2026-01-02"),"expiredDrug");
});
test("only in-stock exact product matches qualify for a batch",()=>{
 const lot={id:1,name:"A",clinicalUnit:"ML",quantity:1,serial:"001",expiry:"2027-02-01",unitPrice:"3"};
 assert.deepEqual(batches([lot,{...lot,name:"A Plus"},{...lot,quantity:0},{...lot,clinicalUnit:"dose"},{...lot,expiry:"2026-12-17"}]," a ","2026-12-18","ml"),[lot]);
});

import {labGrid} from "../src/components/dashboard/pet/LabReport";
test("lab reprints preserve abnormal flags, extra columns and legacy notes",()=>{
  const data=labGrid("Marker | Result | Range | Unit\nA | 22.4 ↑ | 5–16 | x\nB | 3 ↓ | 4–8 | y");
  assert.deepEqual(data?.rows,[["A","22.4 ↑","5–16","x"],["B","3 ↓","4–8","y"]]);
  assert.equal(labGrid("legacy note\nsecond line"),null);
  assert.equal(labGrid("A | B\n1 | 2 | 3"),null);
});

import {presetQuantity,quantityPrice} from "../src/lib/utils/visitQuantity";
test("clinic quantity rules use measured kg, preserve fixed amounts and require review when precision is insufficient",()=>{
  assert.equal(presetQuantity("0.25","12,5კგ"),"3.125");
  assert.equal(presetQuantity("0.25","12 kg"),"3");
  assert.equal(presetQuantity("0.25","12 lb"),"");
  assert.equal(presetQuantity("0.025","12.35"),"");
  assert.equal(presetQuantity("0,25","4.5"),"1.125");
  assert.equal(presetQuantity(undefined,"2","0.5"),"0.5");
  assert.equal(presetQuantity("0.01",undefined,"1"),"");
  assert.equal(presetQuantity("0.001","0.25"),"");
  assert.equal(quantityPrice("8","1.125"),"9.00");
});

test("uncertain catalog prices require manual billing", () => {
  for (const price of ["15/125", "130+", "", " ", "-1", "Infinity", "1e4"]) {
    assert.equal(quantityPrice(price,"2"), "");
  }
  assert.equal(quantityPrice("0","2"),"0.00");
  assert.equal(quantityPrice("9.99","0,5"),"5.00");
  assert.equal(quantityPrice("10","0.0012"),"");
});

import {resultKey} from "../src/components/dashboard/pet/LabReport";
test("rapid test reports translate canonical and legacy results only",()=>{
  for(const value of ["დადებითი","Positive","Положительный"]) assert.equal(resultKey(value),"positive");
  for(const value of ["უარყოფითი","Negative","Отрицательный"]) assert.equal(resultKey(value),"negative");
  for(const value of ["", "12 ↑", "Not Positive"]) assert.equal(resultKey(value),null);
});
