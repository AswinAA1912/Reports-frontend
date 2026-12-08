import React from "react";
import dayjs from "dayjs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders, screen, fireEvent, waitFor, within } from "../test-utils";
import SalesExpenseDiff from "../../reports/Sales/SalesExpenseDiff";
import {
  SalesExpenseDiffService,
  calculateCoolieDiff,
  computeSignedExpenseValue,
  computeItemBags,
  computeItemActualCoolie,
  computeActualExpenseForAccount,
  computeExpenseAccountDiff,
  buildSalesExpenseDiffData,
  extractOnlineSalesCoolieDatasets,
  getExpenseAccountColumnKey,
  getExpenseActualColumnKey,
  getExpenseDiffColumnKey,
  getCostCenterColumnKey,
} from "../../services/salesExpenseDiff.service";
import { SettingsService } from "../../services/reportSettings.services";

const todayIso = `${dayjs().format("YYYY-MM-DD")}T00:00:00.000Z`;

const sampleOnlineSalesCooliePayload = {
  Generalinfo: [
    {
      invoice_no: "ODS/000115/26-27",
      Batch: "B-01",
      Ledger_Date: todayIso,
      Product_Id: 1768,
      Product_Name: "KRISHNA ORID-DHALL 50KG",
      Godown_Name: "DD Sales",
      Bill_Qty: 100,
      Rate: 116.02,
      Amount: 11602,
      Trans_Id: "547053",
      voucher_name: "ON_D Sales_SM",
      Retailer_Name: "SRI MEENAKSHI TRADERS, VIRUDHUNAGAR (Local-Balaji)",
      Coolie: 30,
      NagalBrokerage: 0,
      Packing_CH: 0,
      Total_Invoice_value: 20602,
      Narration: "P/VILASAM NO BILL",
      Created_on: todayIso,
      Created_By: "CIMBU",
    },
    {
      invoice_no: "ODS/000115/26-27",
      Batch: "B-02",
      Ledger_Date: todayIso,
      Product_Id: 1769,
      Product_Name: "CYCLE TOOR-DHALL 30KG",
      Godown_Name: "DD Sales",
      Bill_Qty: 90,
      Rate: 100,
      Amount: 9000,
      Trans_Id: "547053",
      voucher_name: "ON_D Sales_SM",
      Retailer_Name: "SRI MEENAKSHI TRADERS, VIRUDHUNAGAR (Local-Balaji)",
      Coolie: 25,
      NagalBrokerage: 0,
      Packing_CH: 0,
      Total_Invoice_value: 20602,
      Narration: "P/VILASAM NO BILL",
      Created_on: todayIso,
      Created_By: "CIMBU",
    },
    {
      invoice_no: "OS/000200/26-27",
      Batch: "",
      Ledger_Date: todayIso,
      Product_Id: 1800,
      Product_Name: "OTHER INVOICE PRODUCT 30KG",
      Godown_Name: "Main Location",
      Bill_Qty: 300,
      Rate: 90.22,
      Amount: 27066,
      Trans_Id: "546929",
      voucher_name: "ON_Sales",
      Retailer_Name: "Bala Traders, Chennai",
      Coolie: 15,
      NagalBrokerage: 0,
      Packing_CH: 0,
      Total_Invoice_value: 27066,
      Narration: "CASH BANK",
      Created_on: todayIso,
      Created_By: "ADMIN",
    },
  ],
  Costcenter: [
    {
      Trans_Id: "547053",
      Cost_Center_Name: "NEW JRT பேட்டை",
      Cost_Category: "Transport",
      Cost_Category_Allias: "Transport",
    },
    {
      Trans_Id: "547053",
      Cost_Center_Name: "Phone Order",
      Cost_Category: "Broker",
      Cost_Category_Allias: "Broker",
    },
  ],
  Expenses: [
    {
      Trans_Id: "547053",
      Account_name: "Coolie",
      Sno: "1",
      Expence_Value_DR: 45,
      Expence_Value_CR: 0,
    },
    {
      Trans_Id: "547053",
      Account_name: "Cash Discount @ 1%",
      Sno: "2",
      Expence_Value_DR: 0,
      Expence_Value_CR: 270.66,
    },
    {
      Trans_Id: "546929",
      Account_name: "Coolie",
      Sno: "1",
      Expence_Value_DR: 0,
      Expence_Value_CR: 45,
    },
    {
      Trans_Id: "546929",
      Account_name: "Cash Discount @ 1%",
      Sno: "2",
      Expence_Value_DR: 0,
      Expence_Value_CR: 270.66,
    },
    {
      Trans_Id: "546929",
      Account_name: "",
      Sno: "3",
      Expence_Value_DR: 0,
      Expence_Value_CR: 0,
    },
  ],
};

describe("Sales Expense Diff Screen & 3-Dataset Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(SettingsService, "getMenuSP").mockResolvedValue({
      data: { success: true, data: [] },
    } as any);
    vi.spyOn(SettingsService, "getReportList").mockResolvedValue({
      data: { success: true, data: [] },
    } as any);
    vi.spyOn(SettingsService, "getReportsByParent").mockResolvedValue({
      data: { success: true, data: [] },
    } as any);
  });

  it("calculates Actual Coolie as Bags*Coolie, maps all 3 datasets via Trans_Id, and computes 1% Cash Discount Diff", () => {
    expect(computeSignedExpenseValue(45, 0)).toBe(45);
    expect(computeSignedExpenseValue(0, 45)).toBe(-45);
    expect(calculateCoolieDiff(135, 45)).toBe(-90);
    expect(calculateCoolieDiff(150, -45)).toBe(-195);
    expect(computeItemBags({ Product_Name: "KRISHNA ORID-DHALL 50KG", Bill_Qty: 100 })).toBe(2);
    expect(computeItemBags({ Product_Name: "CYCLE TOOR-DHALL 30KG", Bill_Qty: 90 })).toBe(3);
    expect(
      computeItemActualCoolie({
        Product_Name: "PHOENIX MOONG 30KG",
        Bill_Qty: 1500,
        Coolie: 15,
      })
    ).toBe(750);

    expect(
      computeActualExpenseForAccount("Cash Discount @ 1%", [
        { Bill_Qty: 300, Rate: 90.22 } as any,
      ])
    ).toBe(270.66);
    expect(computeExpenseAccountDiff("Cash Discount @ 1%", 270.66, -270.66)).toBe(0);
    expect(computeExpenseAccountDiff("Cash Discount @ 1%", 1740.3, 0)).toBe(-1740.3);

    const datasets = extractOnlineSalesCoolieDatasets({
      data: sampleOnlineSalesCooliePayload,
    });
    const built = buildSalesExpenseDiffData(datasets);

    expect(built.abstractRows).toHaveLength(2);
    expect(built.costCenterCategories).toEqual(["Transport", "Broker"]);
    expect(built.expenseAccounts).toEqual(["Cash Discount @ 1%"]);

    const inv1 = built.abstractRows.find((r) => r.Trans_Id === "547053")!;
    expect(inv1.Item_Count).toBe(2);
    expect(inv1.Bags).toBe(5);
    // Bags * Coolie: (2 * 30) + (3 * 25) = 60 + 75 = 135
    expect(inv1.Actual_Coolie).toBe(135);
    expect(inv1.Invoice_Coolie).toBe(45);
    expect(inv1.Diff).toBe(-90);
    expect(inv1[getCostCenterColumnKey("Transport")]).toBe("NEW JRT பேட்டை");
    expect(inv1[getCostCenterColumnKey("Broker")]).toBe("Phone Order");
    // 1% of (100 * 116.02 + 90 * 100) = 1% of 20602 = 206.02
    expect(inv1[getExpenseActualColumnKey("Cash Discount @ 1%")]).toBe(206.02);
    expect(inv1[getExpenseAccountColumnKey("Cash Discount @ 1%")]).toBe(-270.66);
    expect(inv1[getExpenseDiffColumnKey("Cash Discount @ 1%")]).toBe(64.64);

    // Second invoice: 300 / 30 = 10 bags * 15 coolie = 150, 1% of (300 * 90.22 = 27066) = 270.66
    const inv2 = built.abstractRows.find((r) => r.Trans_Id === "546929")!;
    expect(inv2.Actual_Coolie).toBe(150);
    expect(inv2.Invoice_Coolie).toBe(-45);
    expect(inv2.Diff).toBe(-195);
    expect(inv2[getExpenseActualColumnKey("Cash Discount @ 1%")]).toBe(270.66);
    expect(inv2[getExpenseAccountColumnKey("Cash Discount @ 1%")]).toBe(-270.66);
    expect(inv2[getExpenseDiffColumnKey("Cash Discount @ 1%")]).toBe(0);
  });

  it("shows Bags*Coolie Actual Coolie, Voucher column, and saves Template cleanly when Cash Discount @ 1% is enabled", async () => {
    const apiSpy = vi
      .spyOn(SalesExpenseDiffService, "getOnlineSalesCoolie")
      .mockResolvedValue({
        data: sampleOnlineSalesCooliePayload,
      } as any);

    const saveSpy = vi
      .spyOn(SettingsService, "saveReportSettings")
      .mockResolvedValue({
        data: { success: true, reportId: 901 },
      } as any);

    renderWithProviders(<SalesExpenseDiff />, {
      initialEntries: ["/salesExpenseDiff"],
    });

    await waitFor(() => {
      expect(apiSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText("ODS/000115/26-27")).toBeInTheDocument();
      expect(screen.getByText("OS/000200/26-27")).toBeInTheDocument();
    });

    const initialHeaders = screen
      .getAllByRole("columnheader")
      .map((th) => th.textContent?.trim());
    expect(initialHeaders).toEqual([
      "S.No",
      "Date",
      "Invoice",
      "Customer",
      "Count",
      "Voucher",
      "Amount",
      "Actual Coolie",
      "Invoice Coolie",
      "Diff",
      "Narration",
    ]);

    // Bags * Coolie values appear in Main Table (135.00 and 150.00)
    expect(screen.getByText(/135\.00/)).toBeInTheDocument();
    expect(screen.getByText(/150\.00/)).toBeInTheDocument();

    // Expand ODS/000115/26-27 -> ONLY the 4 columns (S.No, Stock Item Name, Bags, Qty)
    fireEvent.click(screen.getByText("ODS/000115/26-27"));

    await waitFor(() => {
      expect(screen.getByText("KRISHNA ORID-DHALL 50KG")).toBeInTheDocument();
      expect(screen.getByText("CYCLE TOOR-DHALL 30KG")).toBeInTheDocument();
    });

    const expandedTable = screen.getByText("KRISHNA ORID-DHALL 50KG").closest("table")!;
    expect(
      within(expandedTable)
        .getAllByRole("columnheader")
        .map((th) => th.textContent?.trim())
    ).toEqual(["S.No", "Stock Item Name", "Bags", "Qty"]);

    // Enable Transport & Cash Discount @ 1% in Column Settings
    fireEvent.click(screen.getByRole("button", { name: /Column Settings/i }));
    const menu = await screen.findByRole("menu");

    const enableSwitchByLabel = (labelText: string) => {
      const label = within(menu).getByText(labelText);
      const rowBox = label.closest("div")!.parentElement!;
      fireEvent.click(within(rowBox).getByRole("checkbox"));
    };

    enableSwitchByLabel("Transport");
    enableSwitchByLabel("Cash Discount @ 1%");
    fireEvent.keyDown(menu, { key: "Escape" });

    await waitFor(() => {
      const mainTable = screen.getByText("ODS/000115/26-27").closest("table")!;
      const mainHeaders = within(mainTable)
        .getAllByRole("columnheader")
        .filter((th) => th.closest("table") === mainTable)
        .map((th) => th.textContent?.trim());
      expect(mainHeaders).toContain("Transport");
      expect(mainHeaders).toContain("Actual Cash Discount @ 1%");
      expect(mainHeaders).toContain("Invoice Cash Discount @ 1%");
      expect(mainHeaders).toContain("Cash Discount @ 1% Diff");

      expect(screen.getByText("NEW JRT பேட்டை")).toBeInTheDocument();
      expect(screen.getAllByText(/206\.02/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/-₹270\.66/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/₹64\.64/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/-₹90\.00/).length).toBeGreaterThan(0);
    });

    // Save Template with Cash Discount @ 1% enabled
    fireEvent.click(screen.getByRole("button", { name: /Save Template/i }));
    const nameInput = await screen.findByLabelText("Report Name");
    fireEvent.change(nameInput, { target: { value: "Coolie Cash Disc Template" } });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledTimes(1);
    });

    const savedPayload = saveSpy.mock.calls[0][0];
    expect(savedPayload.reportName).toBe("Coolie Cash Disc Template");
    expect(savedPayload.parentReport).toBe("SALES EXPENSE DIFF");
    expect(savedPayload.expandedColumns.length).toBeGreaterThan(0);

    const cashDiscCol = savedPayload.abstractColumns.find(
      (c: any) => c.label === "Cash Discount @ 1%"
    );
    expect(cashDiscCol).toBeDefined();
    expect(cashDiscCol.key).toBe("exp__Cash_Discount_1");
    expect(cashDiscCol.enabled).toBe(1);
  });

  it("restores readable labels and switches to auto table layout when loading a saved Discount template", async () => {
    vi.spyOn(SalesExpenseDiffService, "getOnlineSalesCoolie").mockResolvedValue({
      data: sampleOnlineSalesCooliePayload,
    } as any);

    vi.spyOn(SettingsService, "getReportsByParent").mockResolvedValue({
      data: {
        success: true,
        data: [{ Report_Id: 77, Report_Name: "Discount", Parent_Report: "SALES EXPENSE DIFF" }],
      },
    } as any);

    // Backend often returns key-like strings as label in editreport
    vi.spyOn(SettingsService, "getReportEditData").mockResolvedValue({
      data: {
        success: true,
        data: {
          reportInfo: { Report_Id: 77, Report_Name: "Discount" },
          columns: [
            { key: "sno", label: "sno", enabled: 1, order: 0 },
            { key: "Ledger_Date", label: "Ledger_Date", enabled: 1, order: 1 },
            { key: "invoice_no", label: "invoice_no", enabled: 1, order: 2 },
            { key: "Retailer_Name", label: "Retailer_Name", enabled: 1, order: 3 },
            { key: "Item_Count", label: "Item_Count", enabled: 1, order: 4 },
            { key: "voucher_name", label: "voucher_name", enabled: 1, order: 5 },
            { key: "Total_Invoice_value", label: "Total_Invoice_value", enabled: 1, order: 6 },
            { key: "exp__Cash_Discount_1", label: "exp__Cash_Discount_1", enabled: 1, order: 7 },
            { key: "Narration", label: "Narration", enabled: 1, order: 8 },
            { key: "Actual_Coolie", label: "Actual_Coolie", enabled: 0, order: 9 },
            { key: "Invoice_Coolie", label: "Invoice_Coolie", enabled: 0, order: 10 },
            { key: "Diff", label: "Diff", enabled: 0, order: 11 },
          ],
        },
      },
    } as any);

    renderWithProviders(<SalesExpenseDiff />, {
      initialEntries: ["/salesExpenseDiff"],
    });

    await waitFor(() => {
      expect(screen.getByText("ODS/000115/26-27")).toBeInTheDocument();
    });

    // Open template dropdown in PageHeader and select "Discount"
    const comboboxes = screen.getAllByRole("combobox");
    fireEvent.mouseDown(comboboxes[1]);
    const option = await screen.findByRole("option", { name: "Discount" });
    fireEvent.click(option);

    await waitFor(() => {
      const mainTable = screen.getByText("ODS/000115/26-27").closest("table")!;
      const headers = within(mainTable)
        .getAllByRole("columnheader")
        .map((th) => th.textContent?.trim());
      expect(headers).toEqual([
        "S.No",
        "Date",
        "Invoice",
        "Customer",
        "Count",
        "Voucher",
        "Amount",
        "Actual Cash Discount @ 1%",
        "Invoice Cash Discount @ 1%",
        "Cash Discount @ 1% Diff",
        "Narration",
      ]);

      // Uses auto tableLayout even at 11 columns when Cash Discount @ 1% is enabled
      expect(window.getComputedStyle(mainTable).tableLayout).toBe("auto");
    });
  });
});
