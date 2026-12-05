import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders, screen, fireEvent, waitFor, within } from "../test-utils";
import StockDifferenceReport, {
    INITIAL_STOCK_DIFF_COLUMNS,
} from "../../reports/Stock/StockDifferenceReport";
import { StockDifferenceService } from "../../services/Stock Difference.service";
import { SettingsService } from "../../services/reportSettings.services";

const sampleRows = [
    {
        SD_Id: "SD-101",
        Stock_Date: "2026-12-03T00:00:00.000Z",
        Godown_Id: "1",
        Godown_Name: "Main Location",
        Product_Id: "P-10",
        Item_Name: "SHREE MOONG-DHALL 30KG",
        Stock_Group: "3.DHALL",
        Grade_Item_Group: "Grade A",
        System_Qty: 10,
        Actual_Qty: 11,
        Difference_Qty: 1,
        Remarks: "DIFFERENCE",
        Created_By: "12",
        Created_By_Name: "MADHAN",
        Created_At: "2026-12-03T10:30:00.000Z",
        Verified_Status: "Checked",
    },
    {
        SD_Id: "SD-102",
        Stock_Date: "2026-12-03T00:00:00.000Z",
        Godown_Id: "1",
        Godown_Name: "Main Location",
        Product_Id: "P-11",
        Item_Name: "ORID DHALL 30KG",
        Stock_Group: "3.DHALL",
        Grade_Item_Group: "Grade B",
        System_Qty: 5,
        Actual_Qty: 5,
        Difference_Qty: 0,
        Remarks: "MATCHED",
        Created_By: "12",
        Created_By_Name: "MADHAN",
        Created_At: "2026-12-03T11:00:00.000Z",
        Verified_Status: "Checked",
    },
];

describe("StockDifferenceReport Column Settings & Grouping Row Display", () => {
    beforeEach(() => {
        vi.clearAllMocks();

        vi.spyOn(StockDifferenceService, "getGodowns").mockResolvedValue({
            data: {
                data: [{ Godown_Id: 1, Godown_Name: "Main Location" }],
            },
        } as any);

        vi.spyOn(StockDifferenceService, "getReport").mockResolvedValue({
            data: {
                data: sampleRows,
            },
        } as any);

        vi.spyOn(SettingsService, "getMenuSP").mockResolvedValue({ data: { data: [] } } as any);
        vi.spyOn(SettingsService, "getReportList").mockResolvedValue({ data: { data: [] } } as any);
        vi.spyOn(SettingsService, "getReportsByParent").mockResolvedValue({ data: { data: [] } } as any);
    });

    it("keeps the 9 hardcoded columns enabled, moves remaining and dynamic API columns to Disabled Columns, and removes repetitive item count on group rows", async () => {
        const enabledDefaults = INITIAL_STOCK_DIFF_COLUMNS.filter((c) => c.enabled).map(
            (c) => c.label
        );
        expect(enabledDefaults).toEqual([
            "Godown",
            "Date",
            "Grade Item Group",
            "Item Name",
            "System Stock",
            "Manual Stock",
            "Difference",
            "Remarks",
            "Created Date-Time",
        ]);

        renderWithProviders(<StockDifferenceReport />);

        await waitFor(() => {
            expect(screen.getByText("SHREE MOONG-DHALL 30KG")).toBeInTheDocument();
        });

        // Grouping row should show group name and numeric sums, NOT repetitive row count ("2") in non-numeric cells
        const groupCell = screen.getByText("3.DHALL");
        const groupRow = groupCell.closest("tr") as HTMLTableRowElement;
        expect(groupRow).not.toBeNull();
        const groupCellsText = Array.from(groupRow.querySelectorAll("td")).map(
            (td) => td.textContent?.trim() || ""
        );
        // SNo(empty expand icon), Godown("3.DHALL"), Date(""), Grade(""), Item(""), System("15.0"), Actual("16.0"), Diff("1.0"), Remarks(""), CreatedAt("")
        expect(groupCellsText).toEqual([
            "",
            "3.DHALL",
            "",
            "",
            "",
            "15.0",
            "16.0",
            "1.0",
            "",
            "",
        ]);

        // Open Column Settings from PageHeader
        const columnSettingsBtn = screen.getByRole("button", { name: /Column Settings/i });
        expect(columnSettingsBtn).toBeInTheDocument();
        fireEvent.click(columnSettingsBtn);

        const menu = await screen.findByRole("menu");
        expect(within(menu).getByText("Configure Columns")).toBeInTheDocument();
        expect(within(menu).getByText("Enabled Columns (9)")).toBeInTheDocument();
        expect(within(menu).getByText(/Disabled Columns \(/)).toBeInTheDocument();

        // Both built-in secondary fields and dynamically discovered API fields appear under Disabled Columns
        expect(within(menu).getByText("Created By Name")).toBeInTheDocument();
        expect(within(menu).getByText("Stock Group")).toBeInTheDocument();
        expect(within(menu).getByText("Verified Status")).toBeInTheDocument();

        // Enable dynamic API column "Verified Status"
        const verifiedLabel = within(menu).getByText("Verified Status");
        const verifiedRowBox = verifiedLabel.closest("div");
        expect(verifiedRowBox).not.toBeNull();
        const verifiedSwitch = within(verifiedRowBox as HTMLElement).getByRole("checkbox");
        expect(verifiedSwitch).not.toBeChecked();

        fireEvent.click(verifiedSwitch);

        await waitFor(() => {
            expect(within(menu).getByText("Enabled Columns (10)")).toBeInTheDocument();
        });

        expect(screen.getAllByText("Verified Status").length).toBeGreaterThan(1);
        expect(screen.getAllByText("Checked").length).toBe(2);
    });
});
