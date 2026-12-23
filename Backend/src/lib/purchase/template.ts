import ExcelJS from "exceljs";

export const title = "BEN   /   사입 품목 일괄 등록";
export const headerRow = 6;
export const guides = [
  [
    "market",
    "시장명",
    "시장 필수",
    "매장이 있는 도매시장 이름을 적으세요. M열이 1688 또는 taobao이면 비워도 됩니다.",
    "완지아",
  ],
  [
    "shopNumber",
    "가게번호",
    "시장 필수",
    "시장 안에서 가게를 찾을 수 있게 층과 호수를 함께 적으세요. 앞자리 0도 유지됩니다.",
    "3F221",
  ],
  [
    "productNumber",
    "품번",
    "필수",
    "가게에서 사용하는 상품 번호를 원문 그대로 적으세요. 같은 상품의 색상과 사이즈는 한 행에 모으세요.",
    "22001#",
  ],
  [
    "unitPrice",
    "단가 · CNY",
    "필수",
    "판매 단위 1개의 위안화 가격입니다. 통화 기호와 쉼표 없이 0보다 큰 숫자를 소수 둘째 자리까지 입력하세요.",
    "35.50",
  ],
  [
    "sizes",
    "사이즈",
    "필수",
    "여러 사이즈는 | 로 구분하세요. 한 가지면 F만 입력하세요. 중복 없이 최대 50개입니다.",
    "S|M|L",
  ],
  [
    "colors",
    "색상",
    "필수",
    "색상 이름을 | 로 구분하세요. 한 가지면 이름만 적으세요. 중복 없이 최대 50개입니다.",
    "검정|아이보리",
  ],
  [
    "moq",
    "최소 주문 수량",
    "선택",
    "한 번에 주문할 수 있는 최소 수량을 1~100,000 사이 정수로 적으세요. 비워 두면 1입니다.",
    "10",
  ],
  [
    "leadTime",
    "납기",
    "선택",
    "주문부터 출고까지 걸리는 예상 기간을 단위와 함께 적으세요. 최대 100자입니다.",
    "주문 후 3~5일",
  ],
  [
    "memo",
    "고객 안내",
    "선택",
    "고객에게 보여 줄 소재, 포장, 주문 유의사항 등을 적으세요. 내부 정보는 제외하세요. 최대 2,000자입니다.",
    "개별 포장 가능",
  ],
  [
    "customerNos",
    "공개 대상",
    "필수",
    "고객관리의 실제 고객번호를 입력하세요. 여러 곳은 | 로 구분합니다. 전체 공개만 ALL을 단독 입력하세요.",
    "C001|C002",
  ],
  [
    "category",
    "카테고리",
    "선택",
    "apparel 의류 · shoes 신발 · bag 가방 · goods 잡화 · living 생활용품 · etc 기타 중 영문 코드만 적으세요.",
    "apparel",
  ],
  [
    "productName",
    "상품명",
    "선택",
    "고객이 쉽게 알아볼 수 있는 상품 이름을 100자 이내로 입력하세요.",
    "코튼 라운드 티셔츠",
  ],
  [
    "source",
    "구매처",
    "선택",
    "시장 매장은 market, 1688은 1688, 타오바오는 taobao입니다. 비우면 market입니다.",
    "market",
  ],
  [
    "productUrl",
    "온라인 상품 링크",
    "온라인 필수",
    "M열이 1688 또는 taobao라면 http:// 또는 https://로 시작하는 상품 상세 주소를 붙여 넣으세요.",
    "https://item.taobao.com/item.htm?id=123",
  ],
  [
    "saleUnit",
    "판매 단위",
    "선택",
    "pcs 낱장 · ea 개 · pair 쌍 · set 세트 · box 박스 중 영문 코드만 적으세요. 비우면 pcs입니다.",
    "pcs",
  ],
  [
    "boxQuantity",
    "박스당 수량",
    "박스 필수",
    "O열이 box이면 한 박스에 든 수량을 1~1,000,000 사이 정수로 적으세요. 다른 단위는 비워 두세요.",
    "24",
  ],
  [
    "optionGroups",
    "추가 옵션",
    "선택",
    "이름=값1|값2 형태로 적고 그룹은 ; 로 구분하세요. 최대 8그룹이며 사이즈·색상 포함 전체 조합은 500개까지입니다.",
    "소재=면|린넨;핏=기본|오버",
  ],
] as const;
export const extended = guides.map((g) => g[0]);
export const legacy = extended.slice(0, 9);

export async function importTemplate() {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("사입 품목", {
    views: [
      {
        state: "frozen",
        ySplit: headerRow,
        showGridLines: false,
        topLeftCell: "A7",
        activeCell: "A7",
        zoomScale: 85,
      },
    ],
  });
  const paint = (
    cell: ExcelJS.Cell,
    bg: string,
    color: string,
    size = 11,
    bold = false,
  ) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF" + bg },
    };
    cell.font = {
      name: "맑은 고딕",
      size,
      bold,
      color: { argb: "FF" + color },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: "left",
      indent: 1,
      wrapText: true,
    };
  };
  for (const [i, height] of [36, 30, 29, 85, 42, 28].entries())
    sheet.getRow(i + 1).height = height;
  const bands = [
    [
      "A",
      "C",
      title,
      "7행부터 한 줄에 한 품목씩 입력하세요. 1~6행은 수정하지 마세요.",
    ],
    [
      "D",
      "F",
      "01   가격과 기본 옵션",
      "단가는 위안화 기준입니다. 사이즈와 색상은 쉼표 대신 | 를 사용하세요.",
    ],
    [
      "G",
      "J",
      "02   주문 조건과 공개 범위",
      "J열은 반드시 입력하세요. ALL을 적으면 모든 고객사에 공개됩니다.",
    ],
    [
      "K",
      "N",
      "03   상품 정보와 구매처",
      "시장 상품은 A·B열, 온라인 상품은 M·N열을 함께 입력하세요.",
    ],
    [
      "O",
      "Q",
      "04   판매 단위와 추가 옵션",
      "최대 100개 품목 · 2 MiB 이하의 .xlsx 파일 · 수식 없이 값만 입력",
    ],
  ];
  for (const [start, end, name, hint] of bands) {
    for (const n of [1, 2]) {
      sheet.mergeCells(start + n + ":" + end + n);
      const cell = sheet.getCell(start + n);
      cell.value = n === 1 ? name : hint;
      paint(
        cell,
        n === 1 ? "102C55" : "E2EDFF",
        n === 1 ? "FFFFFF" : "143669",
        n === 1 ? 14 : 11,
        n === 1,
      );
    }
  }
  guides.forEach(([key, label, need, help, example], i) => {
    const col = sheet.getColumn(i + 1);
    col.width = i === 16 || i === 13 ? 41 : 34;
    const at = (n: number) => sheet.getCell(n, i + 1);
    at(3).value = col.letter + "  " + label + "  ·  " + need;
    paint(
      at(3),
      need === "선택" ? "E0F3EC" : "FFEBD5",
      need === "선택" ? "14584A" : "893A0A",
      11,
      true,
    );
    at(4).value = help;
    paint(at(4), "F2F6FC", "20354E");
    at(5).value = "예시  " + example;
    paint(at(5), "E5F0FF", "174DA1", 10, true);
    at(6).value = key;
    at(6).note = help;
    paint(at(6), "19488D", "FFFFFF", 11, true);
    for (let n = 7; n <= 106; n++) {
      const c = at(n);
      c.numFmt =
        key === "unitPrice"
          ? "0.00"
          : key === "moq" || key === "boxQuantity"
            ? "0"
            : "@";
      c.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: n % 2 ? "FFFFFFFF" : "FFF3F7FD" },
      };
      c.border = {
        bottom: { style: "thin", color: { argb: "FFDCE5F1" } },
        right: { style: "thin", color: { argb: "FFDCE5F1" } },
      };
      const list = (
        {
          category: "apparel,shoes,bag,goods,living,etc",
          source: "market,1688,taobao",
          saleUnit: "pcs,ea,pair,set,box",
        } as Record<string, string>
      )[key];
      if (list)
        c.dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: ['"' + list + '"'],
          showErrorMessage: true,
          error: "목록에서 값을 선택하세요.",
        };
    }
  });
  return new Uint8Array(await book.xlsx.writeBuffer());
}
