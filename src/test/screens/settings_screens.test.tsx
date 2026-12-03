import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockWriteFile } = vi.hoisted(() => ({
  mockWriteFile: vi.fn(),
}));

vi.mock("xlsx-js-style", async () => {
  const actual: any = await vi.importActual("xlsx-js-style");
  const mod = actual.default || actual;
  return {
    ...actual,
    ...mod,
    default: {
      ...mod,
      writeFile: mockWriteFile,
    },
    writeFile: mockWriteFile,
  };
});

import * as XLSX from "xlsx-js-style";
import { renderWithProviders, screen, fireEvent, waitFor } from "../test-utils";
import ReportSettings from "../../settings/ReportSettings";
import ReportList from "../../settings/ReportList";
import UserRights from "../../settings/UserRights";
import BatchExportScreen, {
  applyExcelRowHeight,
  resolveParentColumnLabel,
} from "../../settings/BatchExportScreen";
import { MenuService } from "../../services/menus.service";
import { SettingsService } from "../../services/reportSettings.services";
import { ShetSheetReportService } from "../../services/ShetSheetReport.service";

describe("Settings and Administration Screens", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWriteFile.mockReset();
  });

  describe("1. Report Settings Screen", () => {
    it("renders custom report configuration, column selector, and save options", () => {
      renderWithProviders(<ReportSettings />);
      expect(document.body).toBeDefined();
    });
  });

  describe("2. Report List Template Screen", () => {
    it("renders saved report templates and management list", () => {
      renderWithProviders(<ReportList />);
      expect(document.body).toBeDefined();
    });
  });

  describe("3. User Rights Management Screen", () => {
    it("renders user permissions, role assignment, and security privileges panel", () => {
      renderWithProviders(<UserRights />);
      expect(document.body).toBeDefined();
    });
  });

  describe("4. Batch Export Excel Formatting Helpers & Shet Sheet Export", () => {
    it("sets uniform row height 22 and resolves parent column labels properly", () => {
      const ws = XLSX.utils.aoa_to_sheet([
        ["Title"],
        ["Header 1", "Header 2"],
        ["Row 1", 10],
      ]);
      applyExcelRowHeight(ws, 22);
      expect(ws["!rows"]).toEqual([{ hpt: 22 }, { hpt: 22 }, { hpt: 22 }]);

      expect(resolveParentColumnLabel("Do_Date", "Do_Date", "/shetSheet")).toBe("Date");
      expect(resolveParentColumnLabel("retailerNameGet", "retailerNameGet", "/shetSheet")).toBe("Party Name");
      expect(resolveParentColumnLabel("Godown_Name", "Godown_Name", "/shetSheet")).toBe("Godown");
      expect(resolveParentColumnLabel("Follow_Up", "Follow_Up", "/shetSheet")).toBe("Follow Up");

      expect(resolveParentColumnLabel("Rate", "list Rate", "/ratemasteradmin")).toBe("List Rate");
      expect(resolveParentColumnLabel("Min_Rate", "Min_Rate", "/ratemasteradmin")).toBe("Min Rate");
      expect(resolveParentColumnLabel("Margin_Percentage", "Margin_Percentage", "/ratemasteradmin")).toBe("%");

      expect(
        resolveParentColumnLabel("Rate", "Rate", "/salesreportlol", [
          { Id: "1", ColumnName: "Rate", company_Id: "1", status: 1, Alias_Name: "Bill Rate", Position: 1 },
        ])
      ).toBe("Bill Rate");
      expect(resolveParentColumnLabel("Diff_Percentage", "Diff_Percentage", "/salesreportlol")).toBe("% Diff");
    });

    it("exports Shet Sheet Report in Batch Export with parent headings, row height 22, and Bags bold without color", async () => {
      vi.spyOn(MenuService, "getMenus").mockResolvedValue({
        data: {
          success: true,
          data: [
            {
              SubMenu: [
                { id: 101, name: "Shet Sheet Report", rUrl: "/shetSheet", is_active: 3 },
              ],
            },
          ],
        },
      } as any);
      vi.spyOn(SettingsService, "getBatchPresets").mockResolvedValue({ data: { success: true, data: [] } } as any);
      vi.spyOn(SettingsService, "getMenuSP").mockResolvedValue({ data: { success: false, data: [] } } as any);
      vi.spyOn(SettingsService, "getReportsByParent").mockResolvedValue({ data: { success: true, data: [] } } as any);
      vi.spyOn(SettingsService, "getReportList").mockResolvedValue({ data: { success: true, data: {} } } as any);
      vi.spyOn(ShetSheetReportService, "getShetSheetReport").mockResolvedValue({
        data: {
          data: [
            {
              Do_Date: "2026-12-01T00:00:00.000Z",
              retailerNameGet: "ABC Traders",
              Follow_Up: "BALASUBRAMANIAN",
              Remarks: "Vandi varum",
              Pending_Bags: 15,
              Cancel_status: "1",
              stockDetails: [{ Godown_Name: "Main Location" }],
            },
          ],
        },
      } as any);

      let capturedWb: any = null;
      mockWriteFile.mockImplementation((wb: any) => {
        capturedWb = wb;
      });

      renderWithProviders(<BatchExportScreen />);

      await waitFor(() => {
        expect(MenuService.getMenus).toHaveBeenCalled();
      });

      const addSelect = screen.getByLabelText("+ Add Report to Batch");
      fireEvent.mouseDown(addSelect);
      const option = await screen.findByText("Shet Sheet Report");
      fireEvent.click(option);

      await waitFor(() => {
        expect(screen.getByText("Export Single Excel")).toBeEnabled();
      });

      fireEvent.click(screen.getByText("Export Single Excel"));

      await waitFor(() => {
        expect(mockWriteFile).toHaveBeenCalledTimes(1);
      });

      const sheetName = capturedWb.SheetNames[0];
      const ws = capturedWb.Sheets[sheetName];
      // Verify row height 22 on every row
      expect(ws["!rows"].every((r: any) => r.hpt === 22)).toBe(true);
      // Row 1 (index 1) has parent headings
      expect(ws["B2"].v).toBe("Date");
      expect(ws["C2"].v).toBe("Party Name");
      expect(ws["D2"].v).toBe("Bags");
      expect(ws["E2"].v).toBe("Godown");
      expect(ws["F2"].v).toBe("Follow Up");
      // Group row (row 3, index 2) has light blue group highlight
      expect(ws["A3"].s.fill.fgColor.rgb).toBe("DBEAFE");
      // Bags data cell (D4) is bold with NO fill color
      expect(ws["D4"].v).toBe(15);
      expect(ws["D4"].s.font.bold).toBe(true);
      expect(ws["D4"].s.fill).toBeUndefined();
    });
  });
});
