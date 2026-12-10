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
                Month_No: 12,
                Invoice_Month: "December",
                Invoice_Year: 2026,
                Month_Year: "December 2026",
                Trip_type: "ARRIVAL",
                BillType: "MATERIAL INWARD",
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
                Month_No: 12,
                Invoice_Month: "December",
                Invoice_Year: 2026,
                Month_Year: "December 2026",
                Trip_type: "ARRIVAL",
                BillType: "MATERIAL INWARD",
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
                Trip_type: "ARRIVAL",
                BillType: "OTHER GODOWN",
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
                Trip_type: "SALES",
                BillType: "SALES",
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
        expect(trip23750.driverName).toBe("MLM.RAJA");
        expect(trip23750.tripNo).toBe("2");
        expect(trip23750.staffInvolved).toBe(2);
        expect(trip23750.staffNames).toEqual(["M.KRISHANAN"]);
        expect(trip23750.staffNamesDisplay).toBe("M.KRISHANAN");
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

        // Delivery Challan maps StaffInfo Cost_Category="Transport" by Do_Id to Transporter
        const salesRow = result.expandedRows.find((r) => r.type === "Sales")!;
        const challanWithTransport = buildDeliveryChallanFromTrip(salesRow, {
            TripDetails: [
                {
                    ST_Inv_Id: "24093",
                    Do_Id: "547744",
                    Trip_type: "SALES",
                    Invoice_no: "OT/014043/26-27",
                    Product_Name: "PERUVATTU WHITEPEAS 30KG",
                    Qty: 60,
                    Pack: "30.00",
                    Rate: 60,
                    Amt: 3600,
                },
            ],
            StaffInfo: [
                {
                    Id: "1862388",
                    Do_Id: "547744",
                    Trans_Id: "24093",
                    Cost_Center_Name: "AVM லாரி",
                    Cost_Category: "Transport",
                    Cost_Category_Allias: "Transport",
                },
                {
                    Id: "1862389",
                    Do_Id: "547744",
                    Trans_Id: "24093",
                    Cost_Center_Name: "GLM-10",
                    Cost_Category: "Load Man",
                    Cost_Category_Allias: "Load Man",
                },
                {
                    Id: "1862390",
                    Do_Id: "547745",
                    Trans_Id: "24093",
                    Cost_Center_Name: "GLM-10",
                    Cost_Category: "Load Man",
                    Cost_Category_Allias: "Load Man",
                },
                {
                    Id: "1862391",
                    Do_Id: "547746",
                    Trans_Id: "24093",
                    Cost_Center_Name: "MLM.PRABHU",
                    Cost_Category: "Load Man",
                    Cost_Category_Allias: "Load Man",
                },
            ],
        });
        expect(challanWithTransport.items[0].transporter).toBe("AVM லாரி");
        expect(challanWithTransport.loadMan).toBe("GLM-10, MLM.PRABHU");
        expect(challanWithTransport.packDetails).toEqual([{ packLabel: "30 KG", bags: 2 }]);

        // No_of_Stops and Created_By mapping (including null No_of_Stops -> "-" and Created_By across items)
        const stopsAndCreatedByCheck = buildTripwiseReportData({
            TripDetails: [
                {
                    ST_Inv_Id: "24009",
                    Trip_No: "2",
                    Trip_type: "SALES",
                    BillType: "SALES",
                    No_of_Stops: null,
                    Qty: 60,
                    Amt: 9061.2,
                    Created_By: "BALASUBRAMANIAN",
                },
            ],
            StaffInfo: [],
        });
        expect(stopsAndCreatedByCheck.expandedRows[0].noOfStops).toBe("-");
        expect(stopsAndCreatedByCheck.expandedRows[0].createdBy).toBe("BALASUBRAMANIAN");

        const explicitStopsCheck = buildTripwiseReportData({
            TripDetails: [
                {
                    ST_Inv_Id: "24010",
                    Trip_No: "3",
                    Trip_type: "SALES",
                    BillType: "SALES",
                    No_of_Stops: 5,
                    Qty: 60,
                    Amt: 9061.2,
                    Created_By: "",
                },
                {
                    ST_Inv_Id: "24010",
                    Trip_No: "3",
                    Trip_type: "SALES",
                    BillType: "SALES",
                    No_of_Stops: 5,
                    Qty: 30,
                    Amt: 4500,
                    Created_By: "BALASUBRAMANIAN",
                },
            ],
            StaffInfo: [],
        });
        expect(explicitStopsCheck.expandedRows[0].noOfStops).toBe(5);
        expect(explicitStopsCheck.expandedRows[0].createdBy).toBe("BALASUBRAMANIAN");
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
        expect(screen.queryByText(/110,735/)).not.toBeInTheDocument();

        // Overall Trip Overview is expanded initially; Inventory & Sales Trip Overview are closed until clicked
        expect(screen.getByText("Overall Trip Overview")).toBeInTheDocument();
        expect(screen.getByText("Inventory Trip Overview")).toBeInTheDocument();
        expect(screen.getByText("Sales Trip Overview")).toBeInTheDocument();
        expect(screen.getAllByText("Total Distance").length).toBe(1);
        expect(screen.getByText("45 km")).toBeInTheDocument();
        expect(screen.getByText("0:30")).toBeInTheDocument();

        // Expand Inventory Trip Overview -> shows Inventory details (45 km, 0:30, 14,930 kg)
        fireEvent.click(screen.getByText("Inventory Trip Overview"));
        expect(screen.getAllByText("Total Distance").length).toBe(2);
        expect(screen.getAllByText("14,930 kg").length).toBeGreaterThanOrEqual(2);

        // Expand Sales Trip Overview -> shows Sales details (2,915 kg, 0 km, 0:00)
        fireEvent.click(screen.getByText("Sales Trip Overview"));
        expect(screen.getAllByText("Total Distance").length).toBe(3);
        expect(await screen.findByText("0 km")).toBeInTheDocument();
        expect(screen.getByText("0:00")).toBeInTheDocument();
        expect(screen.getAllByText("2,915 kg").length).toBeGreaterThanOrEqual(2);

        // 2. Switch to Expanded View
        fireEvent.click(screen.getByRole("button", { name: "Expanded" }));

        await waitFor(() => {
            expect(screen.getByText("TN 32 AH 6489")).toBeInTheDocument();
            expect(screen.getByText("TN 64 X 8246 (RAJA)")).toBeInTheDocument();
            expect(screen.getByText("TN 58 AA 3659 / PRABHU")).toBeInTheDocument();
        });

        // Initial Expanded view should enable ONLY the 17 expected columns (including Trip Type and Bill Type)
        const table = screen.getByRole("table");
        const headerRows = within(table).getAllByRole("row");
        const columnHeaderCells = within(headerRows[1]).getAllByRole("columnheader");
        expect(columnHeaderCells.map((c) => c.textContent?.trim())).toEqual([
            "S.No",
            "Date",
            "Type",
            "Trip Type",
            "Bill Type",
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

        // Trip Type shows ARRIVAL, Bill Type shows MATERIAL INWARD, Trip No shows "4", & No Of Stops is centered
        const firstDataCells = within(headerRows[2]).getAllByRole("cell");
        expect(firstDataCells[3]).toHaveTextContent("ARRIVAL");
        expect(firstDataCells[4]).toHaveTextContent("MATERIAL INWARD");
        expect(firstDataCells[6]).toHaveTextContent("4");
        expect(columnHeaderCells[8]).toHaveStyle({ textAlign: "center" });
        expect(firstDataCells[8]).toHaveStyle({ textAlign: "center" });

        // CommonPagination should render on Expanded View
        expect(screen.getByText(/Showing 1–3 of 3/)).toBeInTheDocument();

        // Extra filter bar above header should be gone
        expect(screen.queryByPlaceholderText(/Search Inv No/i)).not.toBeInTheDocument();
        expect(screen.queryByText("All (3)")).not.toBeInTheDocument();

        // Staff Details in Expanded view should show only non-LoadMan names (LoadMan is shown as Driver Name)
        expect(screen.getByText("PALANICHAMY")).toBeInTheDocument();
        expect(screen.getByText("M.KRISHANAN")).toBeInTheDocument();
        expect(screen.getByText("MLM.RAJA")).toBeInTheDocument();
        expect(screen.queryByText("M.KRISHANAN, MLM.RAJA")).not.toBeInTheDocument();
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
        expect(within(settingsMenu).getByText("Trip Type")).toBeInTheDocument();
        expect(within(settingsMenu).getByText("Bill Type")).toBeInTheDocument();
        expect(within(settingsMenu).getByText("Product Name")).toBeInTheDocument();
        expect(within(settingsMenu).getByText("HSN Code")).toBeInTheDocument();
        expect(within(settingsMenu).getByText("Branch Id")).toBeInTheDocument();
        expect(within(settingsMenu).getByText("Checked")).toBeInTheDocument();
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

        // 3. Click an Arrival trip row -> calls tripDetailedChallan with TripId & renders Arrival 3-table Challan layout
        const challanSpy = vi
            .spyOn(TripwiseReportService, "getTripDetailedChallan")
            .mockResolvedValue({
                TripDetails: [
                    {
                        ST_Inv_Id: "23749",
                        Trip_No: "4",
                        Inv_no: "MIA/001280/26-27",
                        Stock_Journal_date: "2026-12-01T00:00:00.000Z",
                        Trip_type: "ARRIVAL",
                        Stock_Journal_Voucher_type: "MATERIAL INWARD",
                        BillType: "MATERIAL INWARD",
                        Vehicle_No: "TN 32 AH 6489",
                        Product_Name: "5-STAR WHITEGRAM-AA 30KG",
                        HSN_Code: "071310",
                        Qty: 6990,
                        Act_Qty: 6990,
                        Pack: "30.00",
                        Rate: 95,
                        Amt: 664050,
                        IGST: 0,
                        CGST: 0,
                        SGST: 0,
                        GST_Amt: 0,
                        Unit: "kg",
                        FROM_Godown: "Smt Mill",
                        To_Godown: "Main Godown",
                        Created_By: "VIJI",
                    },
                    {
                        ST_Inv_Id: "23749",
                        Trip_No: "4",
                        Inv_no: "MIA/001280/26-27",
                        Stock_Journal_date: "2026-12-01T00:00:00.000Z",
                        Trip_type: "ARRIVAL",
                        Stock_Journal_Voucher_type: "MATERIAL INWARD",
                        BillType: "MATERIAL INWARD",
                        Vehicle_No: "TN 32 AH 6489",
                        Product_Name: "999 WHITEGRAM-AA 30KG",
                        HSN_Code: "071310",
                        Qty: 3030,
                        Act_Qty: 3030,
                        Pack: "30.00",
                        Rate: 219.01,
                        Amt: 663600,
                        IGST: 0,
                        CGST: 0,
                        SGST: 0,
                        GST_Amt: 0,
                        Unit: "kg",
                        FROM_Godown: "Smt Mill",
                        To_Godown: "Main Godown",
                        Created_By: "VIJI",
                    },
                ],
                StaffInfo: [],
            });

        fireEvent.click(screen.getByText("TN 32 AH 6489"));

        const dialog = await screen.findByRole("dialog");
        await waitFor(() => {
            expect(challanSpy).toHaveBeenCalledWith("23749");
        });
        expect(within(dialog).getByText("5-STAR WHITEGRAM-AA 30KG")).toBeInTheDocument();
        expect(within(dialog).getByText("999 WHITEGRAM-AA 30KG")).toBeInTheDocument();
        expect(within(dialog).getAllByText("13,27,650").length).toBeGreaterThanOrEqual(2);

        // Delivery Challan summary table shows Trip No instead of ST Inv Id
        expect(within(dialog).queryByText("ST Inv Id")).not.toBeInTheDocument();
        const challanSummaryTable = within(dialog).getByText("Vehicle No").closest("table")!;
        expect(within(challanSummaryTable as HTMLElement).getByText("Trip No")).toBeInTheDocument();
        expect(within(challanSummaryTable as HTMLElement).getByText("Driver Name")).toBeInTheDocument();

        // Arrival Table 1 has Reason, Party, Address, Item, HSN, From Godown, To Godown, Qty, KGS, Rate, Amount + full popup scroll
        const challanItemsTable = within(dialog).getByText("From Godown").closest("table")!;
        expect(within(challanItemsTable as HTMLElement).getByText("Reason")).toBeInTheDocument();
        expect(within(challanItemsTable as HTMLElement).getByText("Party")).toBeInTheDocument();
        expect(within(challanItemsTable as HTMLElement).getByText("Address")).toBeInTheDocument();
        expect(within(challanItemsTable as HTMLElement).getByText("From Godown")).toBeInTheDocument();
        expect(within(challanItemsTable as HTMLElement).getByText("To Godown")).toBeInTheDocument();
        expect(within(challanItemsTable as HTMLElement).getByText("KGS")).toBeInTheDocument();
        expect(within(challanItemsTable as HTMLElement).getAllByText("Smt Mill").length).toBeGreaterThan(0);
        expect(within(challanItemsTable as HTMLElement).getAllByText("Main Godown").length).toBeGreaterThan(0);
        expect(within(challanItemsTable as HTMLElement).getAllByText("071310").length).toBeGreaterThan(0);
        const dialogContent = dialog.querySelector(".MuiDialogContent-root");
        expect(dialogContent).toHaveStyle({ overflow: "auto" });

        expect(within(dialog).getByText("HSN / SAC")).toBeInTheDocument();
        expect(within(dialog).getByText("Taxable Value")).toBeInTheDocument();
        expect(within(dialog).getByText(/Tax Amount \(in words\)/i)).toBeInTheDocument();
        expect(within(dialog).getByText("Prepared By")).toBeInTheDocument();
        expect(within(dialog).getByText("Grand Total")).toBeInTheDocument();
        expect(within(dialog).getByText("Pack Details")).toBeInTheDocument();
        expect(within(dialog).getByText("30 KG")).toBeInTheDocument();
        expect(within(dialog).getByText("Bags : 334")).toBeInTheDocument();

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
