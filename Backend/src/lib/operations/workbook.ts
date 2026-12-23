import ExcelJS from "exceljs";
export async function workbook(
  name: string,
  headers: string[],
  rows: unknown[][],
  amountCols: number[],
) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.addRow(headers);
  sheet.getRow(1).height = 25;
  sheet.getRow(1).eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF184B94" },
    };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle" };
  });
  headers.forEach((h, i) => {
    const col = sheet.getColumn(i + 1);
    col.width = /내용|사유|항목/.test(h) ? 42 : 24;
    if (amountCols.includes(i + 1)) col.numFmt = "#,##0.00;[Red]-#,##0.00;0.00";
  });
  for (const row of rows)
    sheet.addRow(
      row.map((v, i) =>
        v == null ? null : amountCols.includes(i + 1) ? Number(v) : String(v),
      ),
    );
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: headers.length },
  };
  return new Response(new Uint8Array(await book.xlsx.writeBuffer()), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        "attachment; filename=\"export.xlsx\"; filename*=UTF-8''" +
        encodeURIComponent(name + ".xlsx"),
      "Cache-Control": "private, no-store",
    },
  });
}
