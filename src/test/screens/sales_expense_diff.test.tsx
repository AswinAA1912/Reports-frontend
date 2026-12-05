import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders, screen, fireEvent, waitFor, within } from "../test-utils";
import SalesExpenseDiff from "../../reports/Sales/SalesExpenseDiff";
import {
  SalesExpenseDiffService,
  calculateCoolieDiff,
  computeSignedExpenseValue,
  computeItemBags,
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

const sampleOnlineSalesCooliePayload = {
  Generalinfo: [
    {
      invoice_no: "ODS/000115/26-27",
      Batch: "B-01",
      Ledger_Date: "2026-12-05T00:00:00.000Z",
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
      Created_on: "2026-12-05T09:19:49.907Z",
      Created_By: "CIMBU",
    },
    {
      invoice_no: "ODS/000115/26-27",
      Batch: "B-02",
      Ledger_Date: "2026-12-05T00:00:00.000Z",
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
      Created_on: "2026-12-05T09:19:49.907Z",
      Created_By: "CIMBU",
    },
    {
      invoice_no: "OS/000200/26-27",
      Batch: "",
      Ledger_Date: "2026-12-05T00:00:00.000Z",
      Product_Id: 1800,
      Product_Name: "OTHER INVOICE PRODUCT 30KG",
      Godown_Name: "Main Location",
      Bill_Qty: 200,
      Rate: 135.33,
      Amount: 27066,
      Trans_Id: "546929",
      voucher_name: "ON_Sales",
      Retailer_Name: "Bala Traders, Chennai",
      Coolie: 15,
      NagalBrokerage: 0,
      Packing_CH: 0,
      Total_Invoice_value: 27066,
      Narration: "CASH BANK",
      Created_on: "2026-12-05T08:30:00.000Z",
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

  it("maps all 3 datasets via Trans_Id, calculates item Bags & 1% Cash Discount Actual/Invoice/Diff", () => {
    expect(computeSignedExpenseValue(45, 0)).toBe(45);
    expect(computeSignedExpenseValue(0, 45)).toBe(-45);
    expect(calculateCoolieDiff(55, 45)).toBe(10);
    expect(calculateCoolieDiff(15, -45)).toBe(60);
    expect(computeItemBags({ Product_Name: "KRISHNA ORID-DHALL 50KG", Bill_Qty: 100 })).toBe(2);
    expect(computeItemBags({ Product_Name: "CYCLE TOOR-DHALL 30KG", Bill_Qty: 90 })).toBe(3);

    expect(
      computeActualExpenseForAccount("Cash Discount @ 1%", [
        { Bill_Qty: 200, Rate: 135.33 } as any,
      ])
    ).toBe(270.66);
    expect(computeExpenseAccountDiff("Cash Discount @ 1%", 270.66, -270.66)).toBe(0);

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
    expect(inv1.Actual_Coolie).toBe(55);
    expect(inv1.Invoice_Coolie).toBe(45);
    expect(inv1.Diff).toBe(10);
    expect(inv1[getCostCenterColumnKey("Transport")]).toBe("NEW JRT பேட்டை");
    expect(inv1[getCostCenterColumnKey("Broker")]).toBe("Phone Order");
    // 1% of (100 * 116.02 + 90 * 100) = 1% of 20602 = 206.02
    expect(inv1[getExpenseActualColumnKey("Cash Discount @ 1%")]).toBe(206.02);
    expect(inv1[getExpenseAccountColumnKey("Cash Discount @ 1%")]).toBe(-270.66);
    expect(inv1[getExpenseDiffColumnKey("Cash Discount @ 1%")]).toBe(-64.64);

    // Second invoice matches 1% of (200 * 135.33 = 27066) = 270.66 vs CR 270.66 -> Diff 0
    const inv2 = built.abstractRows.find((r) => r.Trans_Id === "546929")!;
    expect(inv2[getExpenseActualColumnKey("Cash Discount @ 1%")]).toBe(270.66);
    expect(inv2[getExpenseAccountColumnKey("Cash Discount @ 1%")]).toBe(-270.66);
    expect(inv2[getExpenseDiffColumnKey("Cash Discount @ 1%")]).toBe(0);
  });

  it("shows only S.No, Stock Item Name, Bags, Qty on expand and adds Actual/Invoice/Diff columns in Main Table when Expense enabled", async () => {
    const apiSpy = vi
      .spyOn(SalesExpenseDiffService, "getOnlineSalesCoolie")
      .mockResolvedValue({
        data: sampleOnlineSalesCooliePayload,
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

    // Enable Transport & Cash Discount @ 1% in Column Settings -> Main Table gets Actual/Invoice/Diff for Cash Discount @ 1%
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
      expect(screen.getAllByText(/-₹64\.64/).length).toBeGreaterThan(0);

      // Expanded table remains strictly 4 columns
      expect(
        within(expandedTable)
          .getAllByRole("columnheader")
          .map((th) => th.textContent?.trim())
      ).toEqual(["S.No", "Stock Item Name", "Bags", "Qty"]);
    });
  });
});
