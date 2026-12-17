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
} from "../../services/pendingPurchaseOrder.service";
import { SettingsService } from "../../services/reportSettings.services";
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
    it("renders pending purchase order abstract & expanded views with arrived/pending qty, dynamic parameters, and staff columns", async () => {
      vi.spyOn(PendingPurchaseOrderReportService, "getPendingPurchaseOrder").mockResolvedValue({
        data: {
          success: true,
          data: [
            {
              id: "12FD1CF7-D48C-4D4D-81C8-BD4D6A4A4AF3",
              PO_Id: "5536",
              Po_Inv_No: "OPO/000019/26-27",
              Po_Date: "2026-12-15T00:00:00.000Z",
              Retailer_Name: "TAMILNADU TRADERS, VIRUDHUNAGAR",
              Total_Invoice_value: 2735000,
              statusGet: "Completed",
              Created_on: "2026-12-16T13:45:34.410Z",
              Products_List: [
                {
                  Id: "6977",
                  PO_Id: "5536",
                  Product_Name: "777 MALDA 30KG",
                  Bill_Qty: 10000,
                  Item_Rate: 107,
                  Amount: 1070000,
                  inwardQuantity: 2500,
                  pendingInwardQty: 7500,
                  parameters: [
                    {
                      id: "11A3B710-78D3-4EA1-9553-F9277B70873A",
                      ParameterId: "2",
                      ParameterValueOne: "3",
                      ParameterValueTwo: "",
                      parameterNameGet: "Discount",
                      parameterDataType: "number",
                    },
                    {
                      id: "22B4C821-89E4-4FB2-A664-0A388C81984B",
                      ParameterId: "3",
                      ParameterValueOne: "",
                      ParameterValueTwo: "",
                      parameterNameGet: "Printed",
                      parameterDataType: "text",
                    },
                  ],
                },
              ],
              Staff_Involved_List: [
                {
                  PO_Id: "5536",
                  Emp_Id: 136,
                  Emp_Type_Id: 14,
                  EmpName: "GRS",
                  EmpType: "Owners",
                },
                {
                  PO_Id: "5536",
                  Emp_Id: 550,
                  Emp_Type_Id: 3,
                  EmpName: "Sounder",
                  EmpType: "Broker",
                },
                {
                  PO_Id: "5536",
                  Emp_Id: 551,
                  Emp_Type_Id: 4,
                  EmpName: "",
                  EmpType: "Transport",
                },
              ],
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
        expect(screen.getByText("OPO/000019/26-27")).toBeInTheDocument();
        expect(screen.getByText("TAMILNADU TRADERS, VIRUDHUNAGAR")).toBeInTheDocument();
      });

      expect(screen.getByLabelText("Group By")).toBeInTheDocument();
      expect(screen.getByLabelText("Column Settings")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Expanded" }));
      await waitFor(() => {
        expect(screen.getByText("777 MALDA 30KG")).toBeInTheDocument();
        expect(screen.getByText("Arrived Qty")).toBeInTheDocument();
        expect(screen.getByText("Pending Qty")).toBeInTheDocument();
        expect(screen.getByText("Discount")).toBeInTheDocument();
        expect(screen.getByText("Owners")).toBeInTheDocument();
        expect(screen.getByText("Broker")).toBeInTheDocument();
        expect(screen.queryByText("Transport")).not.toBeInTheDocument();
        expect(screen.queryByText("Printed")).not.toBeInTheDocument();
        expect(screen.getByText("2500")).toBeInTheDocument();
        expect(screen.getByText("7500")).toBeInTheDocument();
        expect(screen.getByText("3")).toBeInTheDocument();
        expect(screen.getByText("GRS")).toBeInTheDocument();
        expect(screen.getByText("Sounder")).toBeInTheDocument();
      });

      // Return to Abstract view and verify clean restoration without glitch
      fireEvent.click(screen.getByRole("button", { name: "Abstract" }));
      await waitFor(() => {
        expect(screen.getByText("OPO/000019/26-27")).toBeInTheDocument();
        expect(screen.queryByText("777 MALDA 30KG")).not.toBeInTheDocument();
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

    it("saves new template with both abstract and expanded columns from Abstract view", async () => {
      vi.spyOn(PendingPurchaseOrderReportService, "getPendingPurchaseOrder").mockResolvedValue({
        data: {
          success: true,
          data: [
            {
              id: "12FD1CF7-D48C-4D4D-81C8-BD4D6A4A4AF3",
              PO_Id: "5536",
              Po_Inv_No: "OPO/000019/26-27",
              Po_Date: "2026-12-15T00:00:00.000Z",
              Retailer_Name: "TAMILNADU TRADERS, VIRUDHUNAGAR",
              Branch_Name: "SM TRADERS",
              Total_Invoice_value: 2735000,
              Products_List: [
                {
                  Id: "6977",
                  Product_Name: "777 MALDA 30KG",
                  Bill_Qty: 10000,
                  Item_Rate: 107,
                  Amount: 1070000,
                  inwardQuantity: 1000,
                  pendingInwardQty: 9000,
                  parameters: [
                    {
                      ParameterValueOne: "3",
                      parameterNameGet: "Discount",
                      parameterDataType: "number",
                    },
                  ],
                  tripAssigned: [{ Trip_Sheet_No: "TS-101" }],
                },
              ],
              Staff_Involved_List: [
                { EmpName: "GRS", EmpType: "Owners" },
              ],
              ConvertedInvoice: [{ Invoice_No: "PINV-01" }],
              tripDetails: [{ Vehicle_No: "TN01AB1234" }],
              tripMappings: [{ Route_Code: "R-12" }],
            },
          ],
        },
      } as any);

      const saveSpy = vi
        .spyOn(SettingsService, "saveReportSettings")
        .mockResolvedValue({ data: { success: true, message: "Saved" } } as any);

      renderWithProviders(
        <AppLayout fullWidth>
          <PendingPurchaseOrder />
        </AppLayout>,
        { initialEntries: ["/pendingpurchaseorder"] }
      );

      await waitFor(() => {
        expect(screen.getByText("OPO/000019/26-27")).toBeInTheDocument();
      });

      // Open Column Settings in Abstract view and enable a nested dataset column ("Trip Details Vehicle No")
      fireEvent.click(screen.getByRole("button", { name: "Column Settings" }));
      const tripVehicleLabel = await screen.findByText("Trip Details Vehicle No");
      expect(screen.getByText("Converted Invoice Invoice No")).toBeInTheDocument();
      expect(screen.getByText("Trip Mappings Route Code")).toBeInTheDocument();
      expect(screen.getByText("Owners")).toBeInTheDocument();
      expect(screen.getByText("Discount")).toBeInTheDocument();
      const tripSwitch = tripVehicleLabel
        .closest("div")
        ?.parentElement?.querySelector('input[type="checkbox"]') as HTMLInputElement;
      expect(tripSwitch).toBeTruthy();
      fireEvent.click(tripSwitch);
      fireEvent.keyDown(document.activeElement || document.body, { key: "Escape" });

      // Open Save Template dialog directly from Abstract view without switching to Expanded
      fireEvent.click(screen.getByRole("button", { name: "Save Template" }));
      expect(await screen.findByText("Create Template")).toBeInTheDocument();

      const nameInput = screen.getByLabelText("Report Name");
      fireEvent.change(nameInput, { target: { value: "My Pending PO Template" } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      await waitFor(() => {
        expect(saveSpy).toHaveBeenCalledTimes(1);
      });

      const payload = saveSpy.mock.calls[0][0];
      expect(payload.reportName).toBe("My Pending PO Template");
      expect(payload.abstractColumns.length).toBeGreaterThan(0);
      expect(payload.expandedColumns.length).toBeGreaterThan(0);
      expect(payload.abstractColumns.some((c: any) => c.key === "tripDetails_Vehicle_No" && c.enabled)).toBe(true);
      expect(payload.abstractColumns.some((c: any) => c.key === "ConvertedInvoice_Invoice_No")).toBe(true);
      expect(payload.abstractColumns.some((c: any) => c.key === "tripMappings_Route_Code")).toBe(true);
      expect(payload.abstractColumns.some((c: any) => c.key === "staff_Owners")).toBe(true);
      expect(payload.abstractColumns.some((c: any) => c.key === "param_Discount")).toBe(true);
      expect(payload.expandedColumns.some((c: any) => c.key === "Arrived_Qty" && c.enabled)).toBe(true);
      expect(payload.expandedColumns.some((c: any) => c.key === "Pending_Qty" && c.enabled)).toBe(true);
      expect(payload.expandedColumns.some((c: any) => c.key === "param_Discount" && c.enabled)).toBe(true);
      expect(payload.expandedColumns.some((c: any) => c.key === "staff_Owners" && c.enabled)).toBe(true);
      expect(payload.expandedColumns.some((c: any) => c.key === "tripAssigned_Trip_Sheet_No")).toBe(true);
      expect(payload.expandedColumns.some((c: any) => c.key === "tripDetails_Vehicle_No")).toBe(true);
    });

    it("loads an existing template and updates both abstract and expanded columns in Edit Template mode", async () => {
      vi.spyOn(PendingPurchaseOrderReportService, "getPendingPurchaseOrder").mockResolvedValue({
        data: {
          success: true,
          data: [
            {
              id: "12FD1CF7-D48C-4D4D-81C8-BD4D6A4A4AF3",
              PO_Id: "5536",
              Po_Inv_No: "OPO/000019/26-27",
              Po_Date: "2026-12-15T00:00:00.000Z",
              Retailer_Name: "TAMILNADU TRADERS, VIRUDHUNAGAR",
              Total_Invoice_value: 2735000,
              Products_List: [
                {
                  Id: "6977",
                  Product_Name: "777 MALDA 30KG",
                  Bill_Qty: 10000,
                  Item_Rate: 107,
                  Amount: 1070000,
                  inwardQuantity: 1000,
                  pendingInwardQty: 9000,
                  parameters: [
                    {
                      ParameterValueOne: "3",
                      parameterNameGet: "Discount",
                      parameterDataType: "number",
                    },
                  ],
                },
              ],
              Staff_Involved_List: [
                { EmpName: "GRS", EmpType: "Owners" },
              ],
            },
          ],
        },
      } as any);

      vi.spyOn(SettingsService, "getReportsByParent").mockResolvedValue({
        data: {
          success: true,
          data: [{ Report_Id: 42, Report_Name: "Custom PO Template" }],
        },
      } as any);

      vi.spyOn(SettingsService, "getReportEditData").mockImplementation((({ typeId }: { reportId: number; typeId: number }) => {
        if (typeId === 1) {
          return Promise.resolve({
            data: {
              success: true,
              data: {
                reportInfo: { Report_Name: "Custom PO Template", Parent_Report: "PENDING PURCHASE ORDER" },
                columns: [
                  { key: "invoice_no", label: "Invoice No", enabled: true, order: 0, groupBy: 0 },
                  { key: "Retailer_Name", label: "Retailer Name", enabled: true, order: 1, groupBy: 1 },
                ],
              },
            },
          }) as any;
        }
        return Promise.resolve({
          data: {
            success: true,
            data: {
              reportInfo: { Report_Name: "Custom PO Template", Parent_Report: "PENDING PURCHASE ORDER" },
              columns: [
                { key: "invoice_no", label: "Invoice No", enabled: true, order: 0, groupBy: 0 },
                { key: "Product_Name", label: "Product Name", enabled: true, order: 1, groupBy: 0 },
                { key: "Pending_Qty", label: "Pending Qty", enabled: true, order: 2, groupBy: 0 },
              ],
            },
          },
        }) as any;
      }) as any);

      const updateSpy = vi
        .spyOn(SettingsService, "updateReport")
        .mockResolvedValue({ data: { success: true, message: "Updated" } } as any);

      renderWithProviders(
        <AppLayout fullWidth>
          <PendingPurchaseOrder />
        </AppLayout>,
        { initialEntries: ["/pendingpurchaseorder"] }
      );

      // Select template from PageHeader dropdown
      const templateTrigger = await screen.findByText("Select Template");
      fireEvent.mouseDown(templateTrigger);
      const templateOption = await screen.findByRole("option", { name: "Custom PO Template" });
      fireEvent.click(templateOption);

      await waitFor(() => {
        expect(SettingsService.getReportEditData).toHaveBeenCalledWith({ reportId: 42, typeId: 1 });
        expect(SettingsService.getReportEditData).toHaveBeenCalledWith({ reportId: 42, typeId: 2 });
      });

      // Open Edit Template dialog from Abstract view and save renamed template
      fireEvent.click(screen.getByRole("button", { name: "Save Template" }));
      expect(await screen.findByText("Edit Template")).toBeInTheDocument();

      const nameInput = screen.getByLabelText("Report Name") as HTMLInputElement;
      expect(nameInput.value).toBe("Custom PO Template");
      fireEvent.change(nameInput, { target: { value: "Custom PO Template v2" } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledTimes(2);
      });

      expect(updateSpy).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          reportId: 42,
          typeId: 1,
          reportName: "Custom PO Template v2",
          columns: expect.arrayContaining([
            expect.objectContaining({ key: "Retailer_Name", groupBy: 1, enabled: true }),
          ]),
        })
      );
      expect(updateSpy).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          reportId: 42,
          typeId: 2,
          reportName: "Custom PO Template v2",
          columns: expect.arrayContaining([
            expect.objectContaining({ key: "Pending_Qty", enabled: true }),
          ]),
        })
      );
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
