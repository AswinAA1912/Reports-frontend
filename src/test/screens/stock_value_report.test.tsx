import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, renderWithProviders, screen, waitFor } from "../test-utils";
import StockValueReport, {
    avgRate,
    buildStockValueGroups,
    flattenStockValueTree,
    sortStockValueGroups,
} from "../../reports/Stock/stockValueReport";
import {
    itemwisestockvaluereportservice,
    stockGroupingService,
    StockGroupConfig,
    stockWiseReport,
} from "../../services/stockValueReport.service";
import { SettingsService } from "../../services/reportSettings.services";

const sampleRows: stockWiseReport[] = [
    {
        Product_Id: "1",
        stock_item_name: "Sunflower Oil 1L",
        Trans_Date: "2026-12-03",
        Group_Name: "Oils",
        OB_Act_Qty: "0",
        Pur_Act_Qty: "0",
        Sal_Act_Qty: "0",
        Bal_Act_Qty: "0",
        OB_Bal_Qty: "5",
        Pur_Qty: "5",
        Sal_Qty: "0",
        Bal_Qty: "10",
        Brand: "Gold",
        Group_ST: "Oils",
        Bag: "",
        Stock_Group: "Oils",
        S_Sub_Group_1: "Refined",
        Grade_Item_Group: "",
        Item_Name_Modified: "",
        Date_Added: "",
        POS_Group: "",
        Active: "1",
        POS_Item_Name: "",
        Product_Rate: "120",
        Stock_Item: "Sunflower Oil 1L",
        Godown_Name: "Main Godown",
        CL_Rate: 120,
    },
    {
        Product_Id: "2",
        stock_item_name: "Groundnut Oil 1L",
        Trans_Date: "2026-12-03",
        Group_Name: "Oils",
        OB_Act_Qty: "0",
        Pur_Act_Qty: "0",
        Sal_Act_Qty: "0",
        Bal_Act_Qty: "0",
        OB_Bal_Qty: "2",
        Pur_Qty: "3",
        Sal_Qty: "0",
        Bal_Qty: "5",
        Brand: "Pure",
        Group_ST: "Oils",
        Bag: "",
        Stock_Group: "Oils",
        S_Sub_Group_1: "Cold Pressed",
        Grade_Item_Group: "",
        Item_Name_Modified: "",
        Date_Added: "",
        POS_Group: "",
        Active: "1",
        POS_Item_Name: "",
        Product_Rate: "200",
        Stock_Item: "Groundnut Oil 1L",
        Godown_Name: "Main Godown",
        CL_Rate: 200,
    },
    {
        Product_Id: "3",
        stock_item_name: "Toor Dal 1Kg",
        Trans_Date: "2026-12-03",
        Group_Name: "Pulses",
        OB_Act_Qty: "0",
        Pur_Act_Qty: "0",
        Sal_Act_Qty: "0",
        Bal_Act_Qty: "0",
        OB_Bal_Qty: "10",
        Pur_Qty: "10",
        Sal_Qty: "0",
        Bal_Qty: "20",
        Brand: "Farm",
        Group_ST: "Pulses",
        Bag: "",
        Stock_Group: "Pulses",
        S_Sub_Group_1: "Dal",
        Grade_Item_Group: "",
        Item_Name_Modified: "",
        Date_Added: "",
        POS_Group: "",
        Active: "1",
        POS_Item_Name: "",
        Product_Rate: "90",
        Stock_Item: "Toor Dal 1Kg",
        Godown_Name: "Main Godown",
        CL_Rate: 90,
    },
];

const sampleGroupConfig: StockGroupConfig[] = [
    { columnName: "Stock_Group", isGroupFilter: true, Level_Id: 1 },
    { columnName: "S_Sub_Group_1", isGroupFilter: true, Level_Id: 2 },
];

describe("Stock Value Report Logic & UI", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("calculates avgRate of all items in a group", () => {
        expect(avgRate(sampleRows.slice(0, 2))).toBe(160);
        expect(avgRate(sampleRows)).toBeCloseTo((120 + 200 + 90) / 3, 5);
        expect(avgRate([])).toBe(0);
    });

    it("builds stable group paths, sorts groups/items asc & desc, and flattens expanded state", () => {
        const tree = buildStockValueGroups(sampleRows, sampleGroupConfig, false);
        expect(tree.map((g) => g.id)).toEqual(["0:Oils", "0:Pulses"]);
        expect(tree[0].children.map((c) => c.id)).toEqual([
            "0:Oils > 1:Cold Pressed",
            "0:Oils > 1:Refined",
        ]);

        // Sort by Rate_Avg descending -> Oils (160) before Pulses (90), Cold Pressed (200) before Refined (120)
        const sortedDesc = sortStockValueGroups(tree, {
            key: "Rate_Avg",
            direction: "desc",
        });
        expect(sortedDesc.map((g) => g.key)).toEqual(["Oils", "Pulses"]);
        expect(sortedDesc[0].children.map((c) => c.key)).toEqual([
            "Cold Pressed",
            "Refined",
        ]);

        // Sort by Rate_Avg ascending -> Pulses (90) before Oils (160)
        const sortedAsc = sortStockValueGroups(tree, {
            key: "Rate_Avg",
            direction: "asc",
        });
        expect(sortedAsc.map((g) => g.key)).toEqual(["Pulses", "Oils"]);

        // Flattening with only Oils -> Cold Pressed expanded leaves Pulses and Refined collapsed
        const flattened = flattenStockValueTree(sortedDesc, {
            "0:Oils": true,
            "0:Oils > 1:Cold Pressed": true,
        });

        expect(
            flattened.map((r) =>
                r.kind === "group"
                    ? `G:${r.depth}:${r.node.key}:${r.rateAvg}`
                    : `I:${r.depth}:${r.item.stock_item_name}:${r.rate}`
            )
        ).toEqual([
            "G:0:Oils:160",
            "G:1:Cold Pressed:200",
            "I:2:Groundnut Oil 1L:200",
            "G:1:Refined:120",
            "G:0:Pulses:90",
        ]);
    });

    it("uses natural numeric sorting for numbered group names (1, 2, ..., 10, 11)", () => {
        const numberedRows: stockWiseReport[] = [
            { ...sampleRows[0], Product_Id: "10", Stock_Group: "10.Moong" },
            { ...sampleRows[0], Product_Id: "2", Stock_Group: "2.Desi cp" },
            { ...sampleRows[0], Product_Id: "1", Stock_Group: "1.BEANS" },
            { ...sampleRows[0], Product_Id: "11", Stock_Group: "11.PEAS" },
            { ...sampleRows[0], Product_Id: "9", Stock_Group: "9.Mochai" },
        ];
        const cfg: StockGroupConfig[] = [
            { columnName: "Stock_Group", isGroupFilter: true, Level_Id: 1 },
        ];
        const built = buildStockValueGroups(numberedRows, cfg, false);
        expect(built.map((g) => g.key)).toEqual([
            "1.BEANS",
            "2.Desi cp",
            "9.Mochai",
            "10.Moong",
            "11.PEAS",
        ]);
        const sortedDesc = sortStockValueGroups(built, { key: "Name", direction: "desc" });
        expect(sortedDesc.map((g) => g.key)).toEqual([
            "11.PEAS",
            "10.Moong",
            "9.Mochai",
            "2.Desi cp",
            "1.BEANS",
        ]);
    });

    it("renders Rate Avg instead of Items, aligns expanded groups/items in same table, and saves expanded state in template", async () => {
        vi.spyOn(stockGroupingService, "getGroupingConfig").mockResolvedValue({
            data: { success: true, data: sampleGroupConfig },
        } as any);
        vi.spyOn(itemwisestockvaluereportservice, "getItemwiseReports").mockResolvedValue({
            data: { success: true, data: sampleRows },
        } as any);
        const saveSpy = vi
            .spyOn(SettingsService, "saveReportSettings")
            .mockResolvedValue({ data: { success: true, reportId: 99 } } as any);

        renderWithProviders(<StockValueReport />, {
            initialEntries: ["/stockValue"],
        });

        // Header checks: Rate Avg present, Items removed
        await waitFor(() => {
            expect(screen.getByText("Rate Avg")).toBeInTheDocument();
            expect(screen.getByText("Oils")).toBeInTheDocument();
        });
        expect(screen.queryByText("Items")).not.toBeInTheDocument();
        expect(screen.getByText("Pulses")).toBeInTheDocument();

        // Expand Oils -> shows Cold Pressed & Refined in same table
        fireEvent.click(screen.getByText("Oils"));
        await waitFor(() => {
            expect(screen.getByText("Refined")).toBeInTheDocument();
            expect(screen.getByText("Cold Pressed")).toBeInTheDocument();
        });

        // Expand Refined -> shows Sunflower Oil 1L in same table (no nested table headers)
        fireEvent.click(screen.getByText("Refined"));
        await waitFor(() => {
            expect(screen.getByText("Sunflower Oil 1L")).toBeInTheDocument();
        });
        expect(screen.getAllByRole("columnheader").length).toBe(5);

        // Open Save Template dialog via PageHeader '+' button
        const saveBtn = screen.getByRole("button", { name: "Save Template" });
        fireEvent.click(saveBtn);

        await waitFor(() => {
            expect(screen.getByText("Save as Template")).toBeInTheDocument();
        });
        expect(screen.getByText("2 group(s)")).toBeInTheDocument();

        const nameInput = screen.getByLabelText("Template Name");
        fireEvent.change(nameInput, { target: { value: "Oils Refined Expanded" } });

        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => {
            expect(saveSpy).toHaveBeenCalledTimes(1);
        });

        const payload = saveSpy.mock.calls[0][0];
        expect(payload.reportName).toBe("Oils Refined Expanded");
        expect(payload.presetConfig.expandedGroupPaths).toEqual(
            expect.arrayContaining(["0:Oils", "0:Oils > 1:Refined"])
        );
        expect(localStorage.getItem("template_stockValue_99")).toBeNull();
    });

    it("loads saved template in StockValueReport and restores expanded groups", async () => {
        vi.spyOn(stockGroupingService, "getGroupingConfig").mockResolvedValue({
            data: { success: true, data: sampleGroupConfig },
        } as any);
        vi.spyOn(itemwisestockvaluereportservice, "getItemwiseReports").mockResolvedValue({
            data: { success: true, data: sampleRows },
        } as any);
        vi.spyOn(SettingsService, "getReportsByParent").mockResolvedValue({
            data: {
                success: true,
                data: [{ Report_Id: 55, Report_Name: "Saved Oils View" }],
            },
        } as any);
        vi.spyOn(SettingsService, "getReportEditData").mockResolvedValue({
            data: {
                success: true,
                data: {
                    reportInfo: {
                        Report_Id: 55,
                        Report_Name: "Saved Oils View",
                        Preset_Config: JSON.stringify({
                            toggleMode: "Abstract",
                            expanded: { "0:Oils": true, "0:Oils > 1:Refined": true },
                            expandedGroupPaths: ["0:Oils", "0:Oils > 1:Refined"],
                            selectedFilters: {},
                            selectedLevel2ByType: {},
                            stockFilter: "hasValues",
                        }),
                    },
                    columns: [],
                },
            },
        } as any);

        renderWithProviders(<StockValueReport />, {
            initialEntries: ["/stockValue"],
        });

        await waitFor(() => {
            expect(screen.getByText("Select Template")).toBeInTheDocument();
        });

        // Open template dropdown in PageHeader and select "Saved Oils View"
        fireEvent.mouseDown(screen.getByText("Select Template"));
        await waitFor(() => {
            expect(screen.getByText("Saved Oils View")).toBeInTheDocument();
        });
        fireEvent.click(screen.getByText("Saved Oils View"));

        // Restored expanded groups should reveal Sunflower Oil 1L automatically
        await waitFor(() => {
            expect(screen.getByText("Sunflower Oil 1L")).toBeInTheDocument();
        });
        // Groundnut Oil 1L under collapsed "Cold Pressed" remains hidden
        expect(screen.queryByText("Groundnut Oil 1L")).not.toBeInTheDocument();
    });
});
