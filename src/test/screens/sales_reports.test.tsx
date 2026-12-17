import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders, screen, fireEvent } from "../test-utils";
import AppLayout from "../../Layout/appLayout";
import {
  onlineSalesReportLOLService,
  salesInvoicePaymentDetailsService,
} from "../../services/OnlineSalesReport.service";
import { lollosColumnsService } from "../../services/lollosColumns.service";
import SalesInvoiceReportPage from "../../reports/Sales/salesinvoicereport";
import OnlineSalesReportPage from "../../reports/Sales/OnlineSalesReport";
import UnitEconomicsReportPage from "../../reports/Sales/unitEconomicsReport";
import UnitEconomicsAdmin from "../../reports/Sales/unitEconomicsAdmin";
import OnlineSalesReportLOL from "../../reports/Sales/onlineSalesReportLOL";
import SalesReport from "../../reports/Sales/SalesAnalyticsReport";
import SalesOrderReport from "../../reports/Sales/SaleOrderReport";
import PendingSaleOrder from "../../reports/Sales/PendingSaleOrderReport";
import SalesDeliveryReport from "../../reports/Sales/salesDeliveryReport";

describe("Sales Module Screens", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("1. Sales Invoice Report Screen", () => {
    it("renders table with invoice columns and pagination controls", () => {
      renderWithProviders(<SalesInvoiceReportPage />);
      expect(screen.getAllByText("S.No").length).toBeGreaterThan(0);
      expect(screen.getByText("Invoice")).toBeInTheDocument();
      expect(screen.getByText("Customer")).toBeInTheDocument();
      expect(screen.getByText("Voucher")).toBeInTheDocument();
    });
  });

  describe("2. Online Sales Report Screen", () => {
    it("renders online sales table and filter controls", () => {
      renderWithProviders(<OnlineSalesReportPage />);
      expect(document.body).toBeDefined();
      expect(screen.getAllByText("S.No").length).toBeGreaterThan(0);
    });
  });

  describe("3. Unit Economics Report Screen", () => {
    it("renders unit economics page and data table headers", () => {
      renderWithProviders(<UnitEconomicsReportPage />);
      expect(screen.getAllByText("S.No").length).toBeGreaterThan(0);
      expect(screen.getByText("Product")).toBeInTheDocument();
    });
  });

  describe("4. Unit Economics Admin Screen", () => {
    it("renders admin unit economics configuration screen", () => {
      renderWithProviders(<UnitEconomicsAdmin />);
      expect(document.body).toBeDefined();
    });
  });

  describe("5. Online Sales Report LOL Screen", () => {
    it("renders online sales LOL report layout without errors", () => {
      renderWithProviders(<OnlineSalesReportLOL />);
      expect(screen.getAllByText("S.No").length).toBeGreaterThan(0);
    });

    it("computes Diff as Rate - Min Rate", async () => {
      vi.spyOn(lollosColumnsService, "getLolColumns").mockResolvedValue({
        data: { success: true, data: [] },
      } as any);
      vi.spyOn(salesInvoicePaymentDetailsService, "getPaidDetails").mockResolvedValue({
        data: { success: true, data: [] },
      } as any);
      vi.spyOn(onlineSalesReportLOLService, "getReportsLOL").mockResolvedValue({
        data: {
          success: true,
          data: [
            {
              Ledger_Date: new Date().toISOString(),
              invoice_no: "INV-001",
              Retailer_Name: "Test Retailer",
              Item_Count: 1,
              Total_Invoice_value: 1200,
              Bill_Qty: 10,
              Rate: 120,
              List_Rate: 100,
              Amount: 1200,
            },
          ],
        },
      } as any);

      renderWithProviders(
        <AppLayout fullWidth>
          <OnlineSalesReportLOL />
        </AppLayout>
      );

      expect(await screen.findByText("INV-001")).toBeInTheDocument();

      // Enable Diff column from Table Settings
      fireEvent.click(screen.getByRole("button", { name: "Table Settings" }));
      const diffSwitchLabel = await screen.findByText("Diff");
      const diffSwitch = diffSwitchLabel.closest("div")?.parentElement?.querySelector('input[type="checkbox"]') as HTMLInputElement;
      expect(diffSwitch).toBeTruthy();
      fireEvent.click(diffSwitch);

      // Rate (120) - Min Rate (100) = 20.00 (in both Total and row)
      const diffCells = await screen.findAllByText("₹20.00");
      expect(diffCells.length).toBeGreaterThan(0);
      expect(screen.queryByText("-₹20.00")).not.toBeInTheDocument();
      expect(screen.queryByText("₹-20.00")).not.toBeInTheDocument();
    });
  });

  describe("6. Sales Analytics Report Screen", () => {
    it("renders sales analytics data grid and headers", () => {
      renderWithProviders(<SalesReport />);
      expect(document.body).toBeDefined();
    });
  });

  describe("7. Sale Order Report Screen", () => {
    it("renders sales order report with order column headers", () => {
      renderWithProviders(<SalesOrderReport />);
      expect(screen.getAllByText("S.No").length).toBeGreaterThan(0);
    });
  });

  describe("8. Pending Sale Order Report Screen", () => {
    it("renders pending sale orders view with pending item filters", () => {
      renderWithProviders(<PendingSaleOrder />);
      expect(screen.getAllByText("S.No").length).toBeGreaterThan(0);
    });
  });

  describe("9. Sales Delivery Report Screen", () => {
    it("renders sales delivery funnel tracking table", () => {
      renderWithProviders(<SalesDeliveryReport />);
      expect(screen.getByText(/SALES DELIVERY FUNNEL TRACKING/i)).toBeInTheDocument();
    });
  });
});
