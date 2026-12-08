import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import dayjs from "dayjs";
import { renderWithProviders, screen, fireEvent, waitFor, within } from "../test-utils";
import TripwiseReport from "../../reports/Logistics/TripwiseReport";
import { SettingsService } from "../../services/reportSettings.services";
import * as pdfUtil from "../../utils/exportToPDF";
import * as excelUtil from "../../utils/exportToExcel";
import {
    TripwiseReportService,
    extractTripDetailedDatasets,
    extractGodownMasterNames,
    buildTripwiseReportData,
    buildDeliveryChallanFromTrip,
    buildStaffAndAssetFromTrip,
} from "../../services/tripwiseReport.service";

const sampleTripDetailedPayload = {
    success: true,
    message: "Data Found",
    data: {
        TripDetails: [
            {
                ST_Inv_Id: "23749",
                Branch_Id: 2,
                Inv_no: "MIA/001280/26-27",
                Trip_No: "4",
                Stock_Journal_date: "2026-12-01T00:00:00.000Z",
                Bill_type: "ARRIVAL",
                Stock_Journal_Voucher_type: "ON_M.INW - ADJ",
                Invoice_no: "",
                Narration: "MAHESH NARAYAN TRADING COMPANY (TN 32 AH 6489)",
                Vehicle_No: "TN 32 AH 6489",
                StartTime: "2026-12-01T05:09:19.747Z",
                EndTime: "2026-12-01T05:39:19.747Z",
                Trip_ST_KM: "100",
                Trip_EN_KM: "145",
                Trip_Tot_Kms: "45",
                Product_Id: 357,
                Product_Name: "5-STAR WHITEGRAM-AA 30KG",
                Godown_Id: "7",
                Batch_No: "051-261201",
                HSN_Code: "071310",
                Qty: 5010,
                Act_Qty: 5010,
                Rate: 140,
                Amt: 701400,
                Unit: "kg",
                Trans_Id: "23749",
                Godown_Name: "PURCHASE WAREHOUSE",
                Created_By: "A.KAVITHA",
            },
            {
                ST_Inv_Id: "23749",
                Branch_Id: 2,
                Inv_no: "MIA/001280/26-27",
                Trip_No: "4",
                Stock_Journal_date: "2026-12-01T00:00:00.000Z",
                Bill_type: "ARRIVAL",
                Stock_Journal_Voucher_type: "ON_M.INW - ADJ",
                Invoice_no: "",
                Narration: "MAHESH NARAYAN TRADING COMPANY (TN 32 AH 6489)",
                Vehicle_No: "TN 32 AH 6489",
                StartTime: "2026-12-01T05:09:19.747Z",
                EndTime: "2026-12-01T05:39:19.747Z",
                Trip_ST_KM: "100",
                Trip_EN_KM: "145",
                Trip_Tot_Kms: "45",
                Product_Id: 359,
                Product_Name: "999 WHITEGRAM-AA 30KG",
                Godown_Id: "7",
                Batch_No: "051-261201",
                HSN_Code: "071310",
                Qty: 5010,
                Act_Qty: 5010,
                Rate: 125,
                Amt: 626250,
                Unit: "kg",
                Trans_Id: "23749",
                Godown_Name: "PURCHASE WAREHOUSE",
                Created_By: "A.KAVITHA",
            },
            {
                ST_Inv_Id: "23750",
                Branch_Id: 2,
                Inv_no: "MO/001791/26-27",
                Trip_No: "2",
                Stock_Journal_date: "2026-12-01T00:00:00.000Z",
                Bill_type: "ARRIVAL",
                Stock_Journal_Voucher_type: "ON_M.OUTWARDS",
                Invoice_no: "",
                Narration: "",
                Vehicle_No: "TN 64 X 8246 (RAJA)",
                StartTime: "2026-12-01T05:14:00.257Z",
                EndTime: "2026-12-01T05:14:00.257Z",
                Trip_ST_KM: "0",
                Trip_EN_KM: "0",
                Trip_Tot_Kms: "0",
                Product_Id: 401,
                Product_Name: "CYCLE TOOR-DHALL 30KG",
                Godown_Id: "10",
                Batch_No: "091-261201",
                Qty: 4910,
                Act_Qty: 4910,
                Rate: 100,
                Amt: 491000,
                Unit: "kg",
                Trans_Id: "23750",
                Godown_Name: "Smt Mill",
                Created_By: "A.KAVITHA",
            },
            {
                ST_Inv_Id: "23817",
                Branch_Id: 2,
                Inv_no: "OSA/003534/26-27",
                Trip_No: "3",
                Stock_Journal_date: "2026-12-02T00:00:00.000Z",
                Bill_type: "SALES",
                Stock_Journal_Voucher_type: "ON_SALES",
                Invoice_no: "",
                Narration: "",
                Vehicle_No: "TN 58 AA 3659 / PRABHU",
                StartTime: "2026-12-02T08:47:00.000Z",
                EndTime: null,
                Trip_ST_KM: "0",
                Trip_EN_KM: "",
                Trip_Tot_Kms: "",
                Product_Id: 501,
                Product_Name: "DD-KARUPPU MOCHAI 30KG",
                Godown_Id: "10",
                Batch_No: "091-261117",
                Qty: 2915,
                Act_Qty: 2915,
                Rate: 102.02,
                Amt: 297388.3,
                Unit: "kg",
                Trans_Id: "23817",
                Godown_Name: "Smt Mill",
                Created_By: "SUNDAR",
            },
        ],
        StaffInfo: [
            {
                Trans_Id: "23749",
                Cost_Center_Name: "PALANICHAMY",
                Cost_Category: "Checked",
                Cost_Category_Allias: "Others3",
            },
            {
                Trans_Id: "23750",
                Cost_Center_Name: "M.KRISHANAN",
                Cost_Category: "Supervisor",
                Cost_Category_Allias: "Supervisor",
            },
            {
                Trans_Id: "23750",
                Cost_Center_Name: "MLM.RAJA",
                Cost_Category: "Load Man",
                Cost_Category_Allias: "Load Man",
            },
            {
                Trans_Id: "23817",
                Cost_Center_Name: null,
                Cost_Category: null,
                Cost_Category_Allias: null,
            },
        ],
    },
};

describe("TripwiseReport Service & Screen (Real API Datasets, Zero Mock Data)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.setItem("AUTH_ID", "test-token");
        localStorage.setItem(
            "user",
            JSON.stringify({ id: 1, uniqueName: "admin", UserTypeId: "1" })
        );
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

    it("computes Abstract overall metrics, maps StaffInfo via Trans_Id === ST_Inv_Id, and builds Challan items", () => {
        const datasets = extractTripDetailedDatasets(sampleTripDetailedPayload);
        const result = buildTripwiseReportData(datasets, "All Godown");

        expect(result.godownOptions).toEqual(["All Godown", "PURCHASE WAREHOUSE", "Smt Mill"]);
        expect(result.abstractMetrics.materialInwardsTonnage).toBe(10020);
        expect(result.abstractMetrics.otherGodownTonnage).toBe(4910);
        expect(result.abstractMetrics.inventoryTripSheetTonnage).toBe(14930);
        expect(result.abstractMetrics.salesTripSheetTonnage).toBe(2915);
        expect(result.abstractMetrics.totalTonnage).toBe(17845);
        expect(result.abstractMetrics.totalTrips).toBe(3);
        expect(result.abstractMetrics.totalItems).toBe(4);
        expect(result.abstractMetrics.totalDistanceKm).toBe(45);
        expect(result.abstractMetrics.totalStaffInvolved).toBe(3);
        expect(result.abstractMetrics.totalStaffAssignments).toBe(3);
        expect(result.abstractMetrics.totalDuration).toBe("0:30");

        const trip23750 = result.expandedRows.find((r) => r.transId === "23750")!;
        expect(trip23750.driverName).toBe("RAJA");
        expect(trip23750.tripNo).toBe("2");
        expect(trip23750.staffInvolved).toBe(2);
        expect(trip23750.staffNames).toEqual(["M.KRISHANAN", "MLM.RAJA"]);
        expect(trip23750.staffNamesDisplay).toBe("M.KRISHANAN, MLM.RAJA");
        expect(trip23750.staffSummary).toBe("Supervisor: M.KRISHANAN, Load Man: MLM.RAJA");

        const trip23749 = result.expandedRows.find((r) => r.transId === "23749")!;
        const challan = buildDeliveryChallanFromTrip(trip23749);
        expect(challan.challanNo).toBe("MIA/001280/26-27");
        expect(challan.items).toHaveLength(2);
        expect(challan.items[0].item).toBe("5-STAR WHITEGRAM-AA 30KG");
        expect(challan.items[1].item).toBe("999 WHITEGRAM-AA 30KG");
        expect(challan.grandTotal).toBe(1327650);

        const staffAsset = buildStaffAndAssetFromTrip(trip23750);
        expect(staffAsset.staffInfo).toHaveLength(2);
        expect(staffAsset.staffInfo[0].staffName).toBe("M.KRISHANAN");
        expect(staffAsset.staffInfo[1].category).toBe("Load Man");

        // Godown master extraction (ignores empty names and duplicates)
        const godownNames = extractGodownMasterNames({
            data: [
                { Godown_Id: "0", Godown_Name: "" },
                { Godown_Id: "1", Godown_Name: "Main Location" },
                { Godown_Id: "10", Godown_Name: "Smt Mill" },
                { Godown_Id: "50", Godown_Name: "V.V Ac Godown" },
                { Godown_Id: "51", Godown_Name: "V.V Ac Godown" },
            ],
        });
        expect(godownNames).toEqual(["Main Location", "Smt Mill", "V.V Ac Godown"]);

        // Godown filter check
        const smtMillOnly = buildTripwiseReportData(datasets, "Smt Mill");
        expect(smtMillOnly.abstractMetrics.totalTrips).toBe(2);
        expect(smtMillOnly.abstractMetrics.totalTonnage).toBe(7825);
    });

    it("loads day-wise by default, renders Expanded without extra top filter bar, shows only staff names with HeaderFilter enabled, and hides company header & print button", async () => {
        const getSpy = vi
            .spyOn(TripwiseReportService, "getTripDetailedReport")
            .mockResolvedValue(extractTripDetailedDatasets(sampleTripDetailedPayload));
        const godownSpy = vi
            .spyOn(TripwiseReportService, "getGodownMaster")
            .mockResolvedValue(["Main Location", "PURCHASE WAREHOUSE", "Smt Mill"]);

        const today = dayjs().format("YYYY-MM-DD");
        const pdfSpy = vi.spyOn(pdfUtil, "exportToPDF").mockResolvedValue(undefined);
        const excelSpy = vi.spyOn(excelUtil, "exportToExcel").mockImplementation(() => {});

        renderWithProviders(<TripwiseReport />, {
            initialEntries: ["/tripwiseReport"],
        });

        // 1. Day-wise report loading defaults Fromdate & Todate to today and loads godown masters
        await waitFor(() => {
            expect(getSpy).toHaveBeenCalledWith({ Fromdate: today, Todate: today });
            expect(godownSpy).toHaveBeenCalled();
            expect(screen.getByText("14,930 kg")).toBeInTheDocument();
        });
        // Open Filter Drawer and verify searchable Godown dropdown is rendered
        const drawerToggle = document.querySelector("[data-testid='KeyboardArrowLeftIcon']")?.closest("button");
        expect(drawerToggle).toBeTruthy();
        fireEvent.click(drawerToggle!);
        expect(await screen.findByPlaceholderText("Search Godown Filter...")).toBeInTheDocument();
        // Close Filter Drawer cleanly
        fireEvent.click(drawerToggle!);
        expect(screen.getByText("10,020 kg")).toBeInTheDocument();
        expect(screen.getByText("4,910 kg")).toBeInTheDocument();
        expect(screen.getByText("2,915 kg")).toBeInTheDocument();
        expect(screen.getAllByText("17,845 kg").length).toBeGreaterThanOrEqual(2);
        expect(screen.getByText("45 km")).toBeInTheDocument();
        expect(screen.getByText("0:30")).toBeInTheDocument();
        expect(screen.queryByText(/110,735/)).not.toBeInTheDocument();

        // 2. Switch to Expanded View
        fireEvent.click(screen.getByRole("button", { name: "Expanded" }));

        await waitFor(() => {
            expect(screen.getByText("TN 32 AH 6489")).toBeInTheDocument();
            expect(screen.getByText("TN 64 X 8246 (RAJA)")).toBeInTheDocument();
            expect(screen.getByText("TN 58 AA 3659 / PRABHU")).toBeInTheDocument();
        });

        // Initial Expanded view should enable ONLY the exact 15 columns
        const table = screen.getByRole("table");
        const headerRows = within(table).getAllByRole("row");
        const columnHeaderCells = within(headerRows[1]).getAllByRole("columnheader");
        expect(columnHeaderCells.map((c) => c.textContent?.trim())).toEqual([
            "S.No",
            "Date",
            "Type",
            "Driver Name",
            "Trip No",
            "Staff Inv.",
            "No Of Stops",
            "Vehicle",
            "Total Kgs",
            "Start Time",
            "End Time",
            "Duration",
            "Start Kms",
            "End Kms",
            "Distance",
        ]);
        expect(within(table).queryByText("Voucher Type")).not.toBeInTheDocument();
        expect(within(table).queryByText("Total Amount")).not.toBeInTheDocument();

        // Trip No shows API Trip_No ("4") & No Of Stops column is centered
        const firstDataCells = within(headerRows[2]).getAllByRole("cell");
        expect(firstDataCells[4]).toHaveTextContent("4");
        expect(columnHeaderCells[6]).toHaveStyle({ textAlign: "center" });
        expect(firstDataCells[6]).toHaveStyle({ textAlign: "center" });

        // CommonPagination should render on Expanded View
        expect(screen.getByText(/Showing 1–3 of 3/)).toBeInTheDocument();

        // Extra filter bar above header should be gone
        expect(screen.queryByPlaceholderText(/Search Inv No/i)).not.toBeInTheDocument();
        expect(screen.queryByText("All (3)")).not.toBeInTheDocument();

        // Staff Details in Expanded view should show only names (no category prefix like Taken:/Checked:/Load Man:)
        expect(screen.getByText("PALANICHAMY")).toBeInTheDocument();
        expect(screen.getByText("M.KRISHANAN, MLM.RAJA")).toBeInTheDocument();
        expect(screen.queryByText("Checked: PALANICHAMY")).not.toBeInTheDocument();
        expect(screen.queryByText("Supervisor: M.KRISHANAN")).not.toBeInTheDocument();

        // HeaderFilter should be enabled on column headers (e.g. Type column -> filter to Sales)
        fireEvent.click(screen.getByText("Type"));
        const filterMenu = await screen.findByRole("menu");
        expect(within(filterMenu).getByPlaceholderText(/Search/i)).toBeInTheDocument();
        // Close menu cleanly with Escape
        fireEvent.keyDown(filterMenu, { key: "Escape", code: "Escape" });

        // Column Settings should show Enabled Columns (with drag handles) and Disabled Columns
        const settingsBtn = await screen.findByLabelText("Column Settings");
        fireEvent.click(settingsBtn);
        const settingsMenu = await screen.findByRole("menu");
        expect(within(settingsMenu).getByText("Enabled Columns")).toBeInTheDocument();
        expect(within(settingsMenu).getByText("Disabled Columns")).toBeInTheDocument();
        expect(within(settingsMenu).getByLabelText("Reorder Trip No")).toBeInTheDocument();

        // Toggle Disabled column "Voucher Type" ON -> appears in Expanded table
        const voucherSwitchLabel = within(settingsMenu).getByText("Voucher Type");
        const voucherSwitch = within(voucherSwitchLabel.parentElement!.parentElement!).getByRole("checkbox");
        fireEvent.click(voucherSwitch);
        await waitFor(() => {
            expect(within(table).getByText("Voucher Type")).toBeInTheDocument();
        });
        expect(table).toHaveStyle({ tableLayout: "auto" });
        const voucherHeaderCell = within(table).getByText("Voucher Type").closest("th");
        expect(voucherHeaderCell).toHaveStyle({ minWidth: "140px", whiteSpace: "nowrap" });
        fireEvent.keyDown(settingsMenu, { key: "Escape", code: "Escape" });

        // Export Menu (PDF & Excel) should export enabled Expanded columns
        const exportBtn = screen.getByLabelText("Export");
        fireEvent.click(exportBtn);
        const exportMenuPdf = await screen.findByRole("menu");
        fireEvent.click(within(exportMenuPdf).getByText("Export as PDF"));
        expect(pdfSpy).toHaveBeenCalledTimes(1);

        fireEvent.click(exportBtn);
        const exportMenuExcel = await screen.findByRole("menu");
        fireEvent.click(within(exportMenuExcel).getByText("Export as Excel"));
        expect(excelSpy).toHaveBeenCalledTimes(1);

        // 3. Click a trip row -> opens Delivery Challan without company header or Print Details button
        fireEvent.click(screen.getByText("TN 32 AH 6489"));

        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getByText("5-STAR WHITEGRAM-AA 30KG")).toBeInTheDocument();
        expect(within(dialog).getByText("999 WHITEGRAM-AA 30KG")).toBeInTheDocument();
        expect(within(dialog).getByText("Total (2 Items)")).toBeInTheDocument();
        expect(within(dialog).getByText("13,27,650.00")).toBeInTheDocument();

        // Total row should appear right below TableHead and above item rows
        const challanItemsTable = within(dialog).getByText("HSN").closest("table")!;
        expect(within(challanItemsTable as HTMLElement).getAllByText("071310").length).toBeGreaterThan(0);
        const challanTableContainer = challanItemsTable.closest(".MuiTableContainer-root");
        const dialogContent = dialog.querySelector(".MuiDialogContent-root");
        expect(dialogContent).toHaveStyle({ overflow: "hidden" });
        expect(challanTableContainer).toHaveStyle({ overflowY: "auto" });
        const challanRows = within(challanItemsTable as HTMLElement).getAllByRole("row");
        expect(challanRows[1]).toHaveTextContent("Total (2 Items)");
        expect(challanRows[2]).toHaveTextContent("5-STAR WHITEGRAM-AA 30KG");

        expect(within(dialog).queryByText("S.M TRADERS")).not.toBeInTheDocument();
        expect(within(dialog).queryByText(/GSTIN:/)).not.toBeInTheDocument();
        expect(within(dialog).queryByText(/FSSAI No:/)).not.toBeInTheDocument();
        expect(within(dialog).queryByText(/Staff Mapped:/)).not.toBeInTheDocument();
        expect(within(dialog).queryByRole("button", { name: /Print Details/i })).not.toBeInTheDocument();

        // 4. Switch to Staff & Assets Info tab -> Assets Info uses Trip No instead of Inv No, General Info has No of Stops
        fireEvent.click(within(dialog).getByRole("button", { name: /Staff & Assets Info/i }));
        expect(within(dialog).getByText("Staff Info")).toBeInTheDocument();
        expect(within(dialog).getByText("PALANICHAMY")).toBeInTheDocument();
        expect(within(dialog).getByText("Checked")).toBeInTheDocument();
        const generalInfoCard = within(dialog).getByText("General Info").closest(".MuiPaper-root")!;
        expect(within(generalInfoCard as HTMLElement).getByText("No of Stops")).toBeInTheDocument();
        expect(within(generalInfoCard as HTMLElement).queryByText(/Inv\. No/i)).not.toBeInTheDocument();
        expect(within(generalInfoCard as HTMLElement).queryByText("No of Items")).not.toBeInTheDocument();
        const assetsCard = within(dialog).getByText("Assets Info").closest(".MuiPaper-root")!;
        expect(within(assetsCard as HTMLElement).getByText("Trip No")).toBeInTheDocument();
        expect(within(assetsCard as HTMLElement).getByText("4")).toBeInTheDocument();
        expect(within(assetsCard as HTMLElement).queryByText("Inv. No")).not.toBeInTheDocument();
        expect(within(dialog).queryByRole("button", { name: /Print Details/i })).not.toBeInTheDocument();
    });
});
