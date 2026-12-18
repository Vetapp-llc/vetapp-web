type Payee = Partial<Record<"name"|"surname"|"personal"|"account"|"bank"|"transfer"|"salary"|"percent", string>> & {fixed?:number;commission?:number;earnings?:number};
export async function payrollWorkbook(profiles: Payee[],from:string,to:string,unlinked:number,t:(key:keyof Payee|"fixedDue"|"total"|"payrollBasis"|"unlinked")=>string){
    const { Workbook } = (await import("exceljs")).default,
      wb = new Workbook(),
      ws = wb.addWorksheet("Payroll");
    const keys = [
      "name",
      "surname",
      "personal",
      "account",
      "bank",
      "transfer",
      "salary",
      "percent",
    ] as const;
    ws.addRow([...keys.map((k) => t(k)), t("fixedDue"), t("commission"), t("total")]);
    ws.views = [{ state: "frozen", ySplit: 1 }];
    ws.getRow(1).font = { bold: true };
    for (const p of profiles)
      ws.addRow([...keys.map((k) => k === "salary" || k === "percent" ? Number(p[k] || 0) : p[k] ?? ""),
        (p.fixed ?? 0) / 100, (p.commission ?? 0) / 100, (p.earnings ?? 0) / 100]);
    for (const col of [7, 8, 9, 10, 11]) ws.getColumn(col).numFmt = "0.00";
    const notes = wb.addWorksheet("Notes");
    notes.getColumn(1).width = 95;
    notes.addRow([from + " – " + to]);
    notes.addRow([t("payrollBasis")]);
    if (unlinked) {
      notes.addRow([t("unlinked") + " · " + unlinked]);
      notes.getRow(3).font = {bold:true,color:{argb:"FFBC320F"}};
    }
    ws.columns.forEach((col) => (col.width = 24));
    return wb;
}

// A header-only layout is read locally. Never copy formulas, links or a bank's sample rows into payroll.
export const paymentFields = ["name","surname","fullName","personal","account","bank","transfer","earnings","fixed","commission","from","to"] as const;
export type PaymentField = (typeof paymentFields)[number] | "";
export type PaymentColumn = { title:string; field: PaymentField };
export async function paymentHeaders(data:ArrayBuffer) {
  if (data.byteLength>1024*1024) return [];
  const { Workbook } = (await import("exceljs")).default;
  const wb=new Workbook();
  await wb.xlsx.load(data);
  const ws=wb.worksheets[0];
  if(!ws || wb.worksheets.length!==1 || ws.actualRowCount!==1 || ws.columnCount>48) return [];
  const headers=Array.from({length:ws.columnCount},(_,i)=>ws.getRow(1).getCell(i+1).value);
  if(!headers.every(x=>typeof x==="string" && x.trim() && x.length<=120))return [];
  return (headers as string[]).map(title=>({title,field:"" as PaymentField}));
}
export function validMapping(cols:PaymentColumn[]){
  const keys=cols.map(x=>x.field).filter(Boolean);
  return keys.includes("earnings") && keys.some(k=>["account","personal","transfer"].includes(k)) && new Set(keys).size===keys.length;
}
export async function paymentWorkbook(profiles:Payee[],cols:PaymentColumn[],from:string,to:string,invalid:string) {
  if(!validMapping(cols))throw Error(invalid);
  const {Workbook}=(await import("exceljs")).default;
  const wb=new Workbook(), ws=wb.addWorksheet("Payroll");
  ws.addRow(cols.map(c=>c.title));
  for (const p of profiles) {
    if((p.earnings??0)<0)throw Error(invalid);
    if(!p.earnings)continue;
    const values={...p,fullName:[p.name,p.surname].filter(Boolean).join(" "),from,to};
    ws.addRow(cols.map(({field})=>{
      if(!field)return "";
      if(field==="earnings"||field==="fixed"||field==="commission")return (values[field]??0)/100;
      const value=values[field]?.trim();
      if(!value)throw Error(invalid);
      return value;
    }));
  }
  if(ws.rowCount===1)throw Error(invalid);
  cols.forEach(({field},i)=>{
    const column=ws.getColumn(i+1);
    column.width=28;
    column.numFmt=["earnings","fixed","commission"].includes(field)?"0.00":"@";
  });
  return wb;
}
