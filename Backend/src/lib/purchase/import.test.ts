import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { parseWorkbook, importTemplate } from "./import";
async function workbook(
  value: string | { formula: string; result: number } = "35",
) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("상품");
  sheet.addRow([
    "market",
    "shopNumber",
    "productNumber",
    "unitPrice",
    "sizes",
    "colors",
    "moq",
    "leadTime",
    "memo",
  ]);
  sheet.addRow([
    "완지아",
    "3F221",
    "22001#",
    value,
    "F|XL",
    "블랙|진청",
    10,
    "3~5일",
    "메모",
  ]);
  return new File(
    [new Uint8Array(await book.xlsx.writeBuffer())],
    "products.xlsx",
  );
}
describe("Excel import contract", () => {
  it("reads custom options from the first worksheet", async () => {
    const rows = await parseWorkbook(await workbook());
    expect(rows[0].sizes).toEqual(["F", "XL"]);
    expect(rows[0].colors.map((c) => c.name)).toEqual(["블랙", "진청"]);
    expect(rows[0].moq).toBe(10);
  });
  it("rejects formulas rather than trusting cached amounts", async () => {
    await expect(
      parseWorkbook(await workbook({ formula: "1+1", result: 2 })),
    ).rejects.toMatchObject({ code: "INVALID_CELL" });
  });
  it("reports invalid row and corrupt file", async () => {
    await expect(
      parseWorkbook(await workbook("invalid")),
    ).rejects.toMatchObject({ code: "INVALID_IMPORT_ROW" });
    await expect(
      parseWorkbook(new File(["invalid"], "products.xlsx")),
    ).rejects.toMatchObject({ code: "INVALID_WORKBOOK" });
  });
});
it("round trips single-sheet help, excludes examples, checks actual row numbers and keeps older headers", async () => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(new Uint8Array(await importTemplate()).buffer);
  expect(book.worksheets).toHaveLength(1);
  const sheet = book.worksheets[0];
  expect(sheet.getCell("A4").text).toContain("도매시장");
  expect(sheet.getCell("K4").text).toContain("apparel");
  expect(sheet.getCell("Q6").text).toBe("optionGroups");
  const read = async () =>
    parseWorkbook(
      new File([new Uint8Array(await book.xlsx.writeBuffer())], "items.xlsx"),
    );
  await expect(read()).rejects.toMatchObject({ code: "EMPTY_IMPORT" });
  const input = [
    "완지아",
    "001",
    "0002",
    35.5,
    "S|L",
    "검정",
    1,
    "2일",
    "",
    "ALL",
    "apparel",
    "셔츠",
    "market",
    "",
    "pcs",
    "",
    "소재=면|린넨",
  ];
  sheet.getRow(7).values = input;
  expect(await read()).toMatchObject([
    {
      productNumber: "0002",
      category: "apparel",
      unitPrice: "35.5",
      visibility: "ALL",
    },
  ]);
  sheet.getCell("J7").value = null;
  await expect(read()).rejects.toThrow("7행");
  sheet.getRow(7).values = input;
  sheet.getRow(106).values = input;
  expect(await read()).toHaveLength(2);
  sheet.getRow(107).values = input;
  await expect(read()).rejects.toMatchObject({ code: "IMPORT_LIMIT" });
  const old = new ExcelJS.Workbook();
  const legacy = old.addWorksheet("사입 품목");
  legacy.addRow(sheet.getRow(6).values);
  legacy.addRow(input);
  expect(
    await parseWorkbook(
      new File([new Uint8Array(await old.xlsx.writeBuffer())], "old.xlsx"),
    ),
  ).toHaveLength(1);
});
