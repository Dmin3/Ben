import ExcelJS from "exceljs";
import { productInput, type ProductInput } from "./schemas";
import { AppError } from "@/lib/http";
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { accounts, users } from "@/db/schema";

import {extended,legacy,title,headerRow} from "./template";
export {importTemplate} from "./template";
const split = (text:string) => text.split("|").map(v=>v.trim());

function fail(n:number,message:string):never {
  throw new AppError(400,"INVALID_IMPORT_ROW",n+"행: "+message);
}

async function resolveCustomers(requested:Set<string>) {
  const result=new Map<string,string>();
  if (!requested.size) return result;
  const no=sql<string>`coalesce(${accounts.customerNo},${accounts.code})`;
  const found=await getDb().select({no,id:accounts.id}).from(accounts)
    .innerJoin(users,eq(users.id,accounts.ownerUserId))
    .where(and(eq(users.systemRole,"USER"),inArray(no,[...requested])));
  for (const item of found) {
    if (result.has(item.no)) throw new AppError(400,"AMBIGUOUS_CUSTOMER","중복된 고객번호입니다.");
    result.set(item.no,item.id);
  }
  return result;
}

export async function parseWorkbook(file: File): Promise<ProductInput[]> {
  if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > 2 * 1024 * 1024 || !file.size)
    throw new AppError(400, "INVALID_WORKBOOK", "2MiB 이하 .xlsx 파일을 사용해 주세요.");
  const workbook = new ExcelJS.Workbook();
  try { await workbook.xlsx.load(await file.arrayBuffer()); }
  catch { throw new AppError(400, "INVALID_WORKBOOK", "엑셀 파일을 읽을 수 없습니다."); }
  const sheet = workbook.worksheets[0];
  const header = sheet?.getCell("A1").text === title ? headerRow : 1;
  if (!sheet || sheet.rowCount < header+1 || sheet.rowCount > header+100)
    throw new AppError(400, "IMPORT_LIMIT", "첫 시트에 헤더와 최대 100개 상품을 입력해 주세요.");
  const modern=header===headerRow || sheet.columnCount > legacy.length;
  const headers=modern ? extended : legacy;
  if (sheet.columnCount !== headers.length || headers.some((h,i)=>sheet.getRow(header).getCell(i+1).text.trim()!==h))
    throw new AppError(400,"INVALID_HEADERS",headers.join(", "));
  const rows: ProductInput[] = [];
  const targets: {n:number; row:ProductInput; numbers:string[]}[] = [];
  const requested = new Set<string>();
  for (let n = header+1; n <= sheet.rowCount; n++) {
    const row = sheet.getRow(n);
    if (!row.hasValues) continue;
    const values = headers.map((_, i) => {
      const cell = row.getCell(i + 1);
      if (cell.type === ExcelJS.ValueType.Formula)
        throw new AppError(400, "INVALID_CELL", n + "행: 수식 대신 값을 입력해 주세요.");
      if (cell.type === ExcelJS.ValueType.Hyperlink && headers[i]==="productUrl") return cell.hyperlink.trim();
      return cell.text.trim();
    });
    if(values.every(v=>!v))continue;
    const [market,shopNumber,productNumber,unitPrice,sizes,colors,moq,leadTime,memo,
      customerNos,category,productName,source,productUrl,saleUnit,boxQuantity,groups] = values;
    if(modern && !customerNos)fail(n,"J열에 고객번호 또는 전체 공개인 경우 ALL을 입력해 주세요.");
    if(!source||source==="market"){
      if(!market)fail(n,"A열에 시장명을 입력해 주세요.");
      if(!shopNumber)fail(n,"B열에 가게번호를 입력해 주세요.");
    }else if(!productUrl)fail(n,"N열에 온라인 상품 링크를 입력해 주세요.");
    const numbers = modern && customerNos !== "ALL" ? split(customerNos) : [];
    if (numbers.some(v=>!v || v==="ALL") || new Set(numbers).size!==numbers.length)
      fail(n,"고객번호 또는 ALL을 정확히 입력해 주세요.");
    numbers.forEach(v=>requested.add(v));
    const optionGroups=groups ? groups.split(";").map(group=>{
      const [name,list,...rest]=group.split("=");
      if (!list || rest.length) fail(n,"옵션은 이름=값1|값2 형식입니다.");
      return {name:name.trim(),values:split(list)};
    }) : undefined;
    if (saleUnit && !["pcs","ea","pair","set","box"].includes(saleUnit)) fail(n,"판매 단위를 확인해 주세요.");
    if (saleUnit==="box" && !boxQuantity) fail(n,"박스 입수가 필요합니다.");
    const parsed = productInput.safeParse({ market:market || undefined, shopNumber:shopNumber || undefined, productNumber, unitPrice,
      ...(modern ? {category:category || null, productName:productName || null, source:source || "market",
        productUrl:productUrl || null,saleUnit:saleUnit || "pcs",boxQuantity:boxQuantity ? Number(boxQuantity) : null,optionGroups,
        visibility:numbers.length ? "SELECTED":"ALL"} : {}),
      sizes: sizes.split("|").map(v => v.trim()), colors: colors.split("|").map(name => ({ name: name.trim() })),
      moq: moq ? Number(moq) : 1, leadTime: leadTime || null, memo: memo || null });
    if (!parsed.success) throw new AppError(400, "INVALID_IMPORT_ROW", n + "행: " + parsed.error.issues.map(i => i.path.join(".") + " " + i.message).join("; "));
    rows.push(parsed.data);
    if (numbers.length) targets.push({n,row:parsed.data,numbers});
  }
  const customers=await resolveCustomers(requested);
  for (const {n,row,numbers} of targets) {
    row.accountIds=numbers.map(number=>customers.get(number) ?? fail(n,"등록된 고객번호를 확인해 주세요."));
  }
  if (!rows.length) throw new AppError(400, "EMPTY_IMPORT", "등록할 상품이 없습니다.");
  return rows;
}
