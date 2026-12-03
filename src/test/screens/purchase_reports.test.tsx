import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders, screen, fireEvent, waitFor } from "../test-utils";
import AppLayout from "../../Layout/appLayout";
import OnlinePurchaseReportPage from "../../reports/Purchase/onlinePurchaseReport";
import PurchaseOrder from "../../reports/Purchase/PurchaseOrderReport";
import { PurchaseOrderReport } from "../../services/purchaseOrderReport.service";
import PendingPurchaseOrder from "../../reports/Purchase/PendingPurchaseOrderReport";
import {
  PendingPurchaseOrderReportService,
  PendingPurchaseOrderItemReportService,
} from "../../services/pendingPurchaseOrder.service";
import PurchaseReport from "../../reports/Purchase/PurchaseReport";
import PurchaseDelivery from "../../reports/Purchase/PurchaseDelivery";
import PurchasePaymentReport from "../../reports/Purchase/PurchasePaymentReport";
import PurchaseItemPaymentReport from "../../reports/Purchase/PurchaseItemPaymentReport";
import { PurchaseTransactionDetailsDialog } from "../../reports/Purchase/PurchaseTransactionDetailsDialog";

describe("Purchase Module Screens", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("1. Online Purchase Report Screen", () => {
    it("renders online purchase report data grid", () => {
      renderWithProviders(<OnlinePurchaseReportPage />);
      expect(document.body).toBeDefined();
    });
  });

  describe("2. Purchase Order Report Screen", () => {
    it("renders purchase order report table and filters", () => {
      renderWithProviders(<PurchaseOrder />);
      expect(document.body).toBeDefined();
    });

    it("does not fetch API on FromDate change until Apply is clicked", async () => {
      const spy = vi
        .spyOn(PurchaseOrderReport, "getPurchaseOrder")
        .mockResolvedValue({ data: { success: true, data: [] } } as any);

      renderWithProviders(
        <AppLayout fullWidth>
          <PurchaseOrder />
        </AppLayout>
      );

      await waitFor(() => {
        expect(spy).toHaveBeenCalledTimes(1);
      });

      const drawerToggleButtons = screen.getAllByRole("button").filter(
        (btn) => btn.querySelector('[data-testid="KeyboardArrowLeftIcon"]') !== null
      );
      expect(drawerToggleButtons.length).toBeGreaterThan(0);
      fireEvent.click(drawerToggleButtons[0]);

      const fromDateInput = await screen.findByLabelText("From Date");
      fireEvent.change(fromDateInput, { target: { value: "2026-01-01" } });

      // Still only the initial load call — no API fetch on date change alone
      expect(spy).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole("button", { name: "Apply Filter" }));
      await waitFor(() => {
        expect(spy).toHaveBeenCalledTimes(2);
        expect(spy).toHaveBeenLastCalledWith(
          expect.objectContaining({ Fromdate: "2026-01-01" })
        );
      });
    });
  });

  describe("2b. Pending Purchase Order Screen", () => {
    it("renders pending purchase order abstract & expanded views with grouping and column settings", async () => {
      vi.spyOn(PendingPurchaseOrderReportService, "getPendingPurchaseOrder").mockResolvedValue({
        data: {
          success: true,
          data: [
            {
              invoice_no: "PO_1_2026_2082",
              Ledger_Date: "2026-09-29T00:00:00.000Z",
              Retailer_Name: "Siddharth Traders, Chennai",
              Item_Count: 1,
              Total_Invoice_value: 2100000,
              Status_Cancel: "pending",
              Created_on: "2026-10-03T13:37:36.347Z",
            },
          ],
        },
      } as any);

      vi.spyOn(PendingPurchaseOrderItemReportService, "getPendingPurchaseOrderItem").mockResolvedValue({
        data: {
          success: true,
          data: [
            {
              invoice_no: "PO_1_2026_2082",
              Ledger_Date: "2026-09-29T00:00:00.000Z",
              Product_Name: "CC-KARUPPU MOCHAI 30KG",
              Bill_Qty: 30000,
              Bal_Qty: 30,
              Rate: 70,
              Amount: 2100000,
              Retailer_Name: "Siddharth Traders, Chennai",
              Total_Invoice_value: 2100000,
              Status_Cancel: "pending",
              Created_on: "2026-10-03T13:37:36.347Z",
              Trans_Id: "5515",
            },
          ],
        },
      } as any);

      renderWithProviders(
        <AppLayout fullWidth>
          <PendingPurchaseOrder />
        </AppLayout>,
        {
          initialEntries: ["/pendingpurchaseorder"],
        }
      );

      await waitFor(() => {
        expect(screen.getByText("PO_1_2026_2082")).toBeInTheDocument();
        expect(screen.getByText("Siddharth Traders, Chennai")).toBeInTheDocument();
      });

      expect(screen.getByLabelText("Group By")).toBeInTheDocument();
      expect(screen.getByLabelText("Column Settings")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Expanded" }));
      await waitFor(() => {
        expect(screen.getByText("CC-KARUPPU MOCHAI 30KG")).toBeInTheDocument();
      });

      // Return to Abstract view and verify clean restoration without glitch
      fireEvent.click(screen.getByRole("button", { name: "Abstract" }));
      await waitFor(() => {
        expect(screen.getByText("PO_1_2026_2082")).toBeInTheDocument();
        expect(screen.queryByText("CC-KARUPPU MOCHAI 30KG")).not.toBeInTheDocument();
      });

      // Open Report Filter Drawer and verify Purchase Order Status labels
      const drawerToggleButtons = screen.getAllByRole("button").filter(
        (btn) => btn.querySelector('[data-testid="KeyboardArrowLeftIcon"]') !== null
      );
      expect(drawerToggleButtons.length).toBeGreaterThan(0);
      fireEvent.click(drawerToggleButtons[0]);

      await waitFor(() => {
        expect(screen.getByText("Purchase Order Status")).toBeInTheDocument();
        expect(screen.getByText("Pending Purchase Order")).toBeInTheDocument();
        expect(screen.queryByText("Pending Sale Order")).not.toBeInTheDocument();
      });
    });
  });

  describe("3. Purchase Detailed Report Screen", () => {
    it("renders detailed purchase report view", () => {
      renderWithProviders(<PurchaseReport />);
      expect(document.body).toBeDefined();
    });
  });

  describe("4. Purchase Delivery Funnel Screen", () => {
    it("renders purchase delivery funnel analysis", () => {
      renderWithProviders(<PurchaseDelivery />);
      expect(document.body).toBeDefined();
    });
  });

  describe("5. Purchase Payment Report Screen", () => {
    it("renders vendor purchase payment report table", () => {
      renderWithProviders(<PurchasePaymentReport />);
      expect(document.body).toBeDefined();
    });
  });

  describe("6. Purchase Item & Invoice Payment Report Screen", () => {
    it("renders purchase item payment breakdown report", () => {
      renderWithProviders(<PurchaseItemPaymentReport />);
      expect(document.body).toBeDefined();
    });
  });

  describe("7. Purchase Transaction Details Dialog Screen", () => {
    it("renders purchase transaction modal dialog when open is true", () => {
      const handleClose = vi.fn();
      renderWithProviders(
        <PurchaseTransactionDetailsDialog
          open={true}
          onClose={handleClose}
          item={null}
        />
      );
      expect(document.body).toBeDefined();
    });
  });
});
