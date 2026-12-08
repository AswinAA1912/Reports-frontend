import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderWithProviders, screen, fireEvent, waitFor, within } from "../test-utils";
import ConversionReport from "../../reports/Stock/ConversionReport";
import { SettingsService } from "../../services/reportSettings.services";

describe("ConversionReport Screen & Service", () => {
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

    it("renders Image 1 Abstract tables, Image 2 Expanded rows with S.No item expand, and Image 3 Staff Info Details popup on row click", async () => {
        renderWithProviders(<ConversionReport />, {
            initialEntries: ["/conversionReport"],
        });

        // 1. Abstract View (Image 1)
        await waitFor(() => {
            expect(screen.getByText("Conversion Tonnage")).toBeInTheDocument();
            expect(screen.getByText("Conversion Overview")).toBeInTheDocument();
        });

        expect(screen.getByText("Adj Tonnage")).toBeInTheDocument();
        expect(screen.getByText("5,146")).toBeInTheDocument();
        expect(screen.getByText("Wt.Chk Tonnage")).toBeInTheDocument();
        expect(screen.getByText("Cleaning Tonnage")).toBeInTheDocument();
        expect(screen.getByText("Atty Tonnage")).toBeInTheDocument();
        expect(screen.getByText("Diff tonnage")).toBeInTheDocument();
        expect(screen.getByText("92,063")).toBeInTheDocument();
        expect(screen.getByText("91,221")).toBeInTheDocument();
        expect(screen.getByText("99%")).toBeInTheDocument();

        // 2. Switch to Expanded View (Image 2)
        fireEvent.click(screen.getByRole("button", { name: "Expanded" }));

        await waitFor(() => {
            expect(screen.getByText(/PRODUCTIONS \(15 Entries\)/)).toBeInTheDocument();
            expect(screen.getByText("GA/002430/26-27")).toBeInTheDocument();
            expect(screen.getByText("MA/003502/26-27")).toBeInTheDocument();
        });

        // Child item rows must NOT be shown initially before expanding S.No arrow
        expect(screen.queryByText("DD GRAM-DHALL 50KG")).not.toBeInTheDocument();
        expect(screen.queryByText("VELMURUGAN")).not.toBeInTheDocument();

        // Click expand arrow in S.No column for row 4 -> item list expands, popup stays closed
        fireEvent.click(screen.getByRole("button", { name: "Expand row 4" }));

        await waitFor(() => {
            expect(screen.getByText("1000 Whitegram-AA 1Kg")).toBeInTheDocument();
            expect(screen.getByText("5-Star Whitegram-AA 1kg")).toBeInTheDocument();
            expect(screen.getByText("VELMURUGAN")).toBeInTheDocument();
        });
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

        // 3. Click a row -> opens Staff Info Details popup (Image 3)
        fireEvent.click(screen.getByText("GA/002422/26-27"));

        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getByText(/Staff Info Details: GA\/002422\/26-27/)).toBeInTheDocument();
        expect(within(dialog).getByText("General Info")).toBeInTheDocument();
        expect(within(dialog).getByText("Cleaning")).toBeInTheDocument();
        expect(within(dialog).getByText("5,000")).toBeInTheDocument();
        expect(within(dialog).getByText("4,900")).toBeInTheDocument();

        expect(within(dialog).getByText("Staff Info")).toBeInTheDocument();
        expect(within(dialog).getByText("Saravanan")).toBeInTheDocument();
        expect(within(dialog).getByText("Kumar")).toBeInTheDocument();
        expect(within(dialog).getByText("PAVAN KUMAR")).toBeInTheDocument();
        expect(within(dialog).getByText("UDAY KUMAR")).toBeInTheDocument();

        expect(within(dialog).getByText("Assets Info")).toBeInTheDocument();
        expect(within(dialog).getByText("Colour Sort")).toBeInTheDocument();
        expect(within(dialog).getByText("01:00")).toBeInTheDocument();
    });
});
