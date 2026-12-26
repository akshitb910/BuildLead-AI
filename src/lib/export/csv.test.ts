import { describe, expect, it } from "vitest";
import { buildCsvDocument, escapeCsvCell } from "./csv";

describe("CSV export utility", () => {
  it("escapes quotes, commas, and newlines per RFC-4180", () => {
    expect(escapeCsvCell('Hotel "Grand", Bengaluru')).toBe(
      '"Hotel ""Grand"", Bengaluru"'
    );
    expect(escapeCsvCell("Line 1\nLine 2")).toBe('"Line 1\nLine 2"');
  });

  it("neutralizes spreadsheet formula injection characters", () => {
    expect(escapeCsvCell("=SUM(A1:A10)")).toBe("'=SUM(A1:A10)");
    expect(escapeCsvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(escapeCsvCell("-1+1")).toBe("'-1+1");
    expect(escapeCsvCell("@HYPERLINK")).toBe("'@HYPERLINK");
  });

  it("serializes headers and rows cleanly with CRLF endings", () => {
    const csv = buildCsvDocument(
      ["Project", "Score"],
      [
        ["Grand Hotel", 92],
        ["City Hospital", null],
      ]
    );
    expect(csv).toBe("Project,Score\r\nGrand Hotel,92\r\nCity Hospital,\r\n");
  });
});
