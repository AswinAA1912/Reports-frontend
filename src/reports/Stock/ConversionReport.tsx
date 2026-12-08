import React, { useEffect, useState } from "react";
import {
    Box,
    Paper,
    Typography,
    Table,
    TableHead,
    TableBody,
    TableRow,
    TableCell,
    TableContainer,
    Button,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    IconButton,
    CircularProgress,
    FormControl,
    Select,
    MenuItem,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import PrintIcon from "@mui/icons-material/Print";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import dayjs from "dayjs";
import PageHeader, { ToggleMode } from "../../Layout/PageHeader";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import { exportToPDF } from "../../utils/exportToPDF";
import { exportToExcel } from "../../utils/exportToExcel";
import {
    ConversionReportService,
    ConversionAbstractData,
    ConversionExpandedRow,
    ConversionStaffAndAssetData,
} from "../../services/conversionReport.service";

const formatVal = (val: number | string | undefined | null): string => {
    if (val === undefined || val === null || val === "") return "";
    if (typeof val === "number") return val.toLocaleString();
    return String(val);
};

const ConversionReport: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");
    const currentMonthStart = dayjs().startOf("month").format("YYYY-MM-DD");

    // Toggle Mode: Abstract or Expanded
    const [toggleMode, setToggleMode] = useState<ToggleMode>("Abstract");

    // Filter Drawer States
    const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
    const [fromDate, setFromDate] = useState<string>(currentMonthStart);
    const [toDate, setToDate] = useState<string>(today);
    const [tempFromDate, setTempFromDate] = useState<string>(currentMonthStart);
    const [tempToDate, setTempToDate] = useState<string>(today);
    const [selectedVoucher, setSelectedVoucher] = useState<string>("All");
    const [tempVoucher, setTempVoucher] = useState<string>("All");

    // Data States
    const [loading, setLoading] = useState<boolean>(false);
    const [abstractData, setAbstractData] = useState<ConversionAbstractData | null>(null);
    const [expandedRows, setExpandedRows] = useState<ConversionExpandedRow[]>([]);

    // Row Item Expansion State (toggled via S.No arrow)
    const [expandedEntryIds, setExpandedEntryIds] = useState<Record<string, boolean>>({});

    // Modal Popup State for Staff Info Details (triggered on row click)
    const [selectedEntry, setSelectedEntry] = useState<ConversionExpandedRow | null>(null);
    const [dialogOpen, setDialogOpen] = useState<boolean>(false);
    const [staffData, setStaffData] = useState<ConversionStaffAndAssetData | null>(null);
    const [popupLoading, setPopupLoading] = useState<boolean>(false);

    const loadReportData = async () => {
        setLoading(true);
        try {
            if (toggleMode === "Abstract") {
                const abs = await ConversionReportService.getConversionAbstract({
                    Fromdate: fromDate,
                    Todate: toDate,
                    Voucher: selectedVoucher,
                });
                setAbstractData(abs);
            } else {
                const exp = await ConversionReportService.getConversionExpanded({
                    Fromdate: fromDate,
                    Todate: toDate,
                    Voucher: selectedVoucher,
                });
                setExpandedRows(exp);
            }
        } catch (err) {
            console.error("Failed to load conversion report data:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadReportData();
    }, [toggleMode, fromDate, toDate, selectedVoucher]);

    const handleToggleExpandEntry = (
        e: React.MouseEvent,
        entryId: string
    ) => {
        e.stopPropagation();
        setExpandedEntryIds((prev) => ({
            ...prev,
            [entryId]: !prev[entryId],
        }));
    };

    const handleRowClick = async (row: ConversionExpandedRow) => {
        setSelectedEntry(row);
        setDialogOpen(true);
        setPopupLoading(true);
        try {
            const details = await ConversionReportService.getConversionStaffAndAssetDetails(
                row.id
            );
            setStaffData(details);
        } catch (err) {
            console.error("Failed to load staff info details:", err);
        } finally {
            setPopupLoading(false);
        }
    };

    const handleApplyFilters = () => {
        setFromDate(tempFromDate);
        setToDate(tempToDate);
        setSelectedVoucher(tempVoucher);
        setDrawerOpen(false);
    };

    const handleExportExcel = () => {
        if (toggleMode === "Abstract" && abstractData) {
            const headers = ["Conversion Tonnage", "Input", "Output", "Wastage"];
            const data: any[][] = abstractData.tonnageSummary.map((r) => [
                r.category,
                r.input,
                r.output,
                r.wastage,
            ]);
            data.push(["", "", "", ""]);
            data.push(["Conversion Overview", "Value", "", ""]);
            data.push(["Total Conversion Entries", abstractData.overview.totalConversionEntries, "", ""]);
            data.push(["Total Input Quantity", abstractData.overview.totalInputQuantity, "", ""]);
            data.push(["Total Output Quantity", abstractData.overview.totalOutputQuantity, "", ""]);
            data.push(["Total Wastage", abstractData.overview.totalWastage, "", ""]);
            data.push(["Conversion Yield", abstractData.overview.conversionYield, "", ""]);
            data.push(["Total Durations (Sum or Avg)", abstractData.overview.totalDurations, "", ""]);
            data.push(["Total Staff involved", abstractData.overview.totalStaffInvolved, "", ""]);
            data.push(["Total Conversion Cost", abstractData.overview.totalConversionCost, "", ""]);
            data.push(["Average Cost per Tonnage", abstractData.overview.averageCostPerTonnage, "", ""]);
            exportToExcel("Conversion Report (Abstract)", headers, data);
        } else {
            const headers = [
                "Sno",
                "Date",
                "Vch.No",
                "Voucher",
                "Consumption",
                "From",
                "C.Tonnage",
                "Productions",
                "To",
                "P.Tonnage",
                "Conversion (Wastage)",
                "Diff",
                "Diff (%)",
                "Narration",
                "Staff Involved",
                "Staff MAN HOURS",
                "Assets Durations",
            ];
            const data: any[][] = [];
            expandedRows.forEach((row) => {
                data.push([
                    row.sno,
                    row.date,
                    row.vchNo,
                    row.voucher,
                    row.consumption,
                    row.from,
                    row.cTonnage,
                    row.productions,
                    row.to,
                    row.pTonnage,
                    row.conversionWastage,
                    row.diff,
                    row.diffPercent,
                    row.narration,
                    row.staffInvolved,
                    row.staffManHours,
                    row.assetsDurations,
                ]);
                if (expandedEntryIds[row.id]) {
                    row.items.forEach((it) => {
                        data.push([
                            "",
                            "",
                            "",
                            "",
                            it.consumption ?? "",
                            it.from ?? "",
                            it.cTonnage ?? "",
                            it.productions ?? "",
                            it.to ?? "",
                            it.pTonnage ?? "",
                            "",
                            "",
                            "",
                            "",
                            it.staffInvolved ?? "",
                            "",
                            "",
                        ]);
                    });
                }
            });
            exportToExcel("Conversion Report (Productions)", headers, data);
        }
    };

    const handleExportPDF = () => {
        if (toggleMode === "Abstract" && abstractData) {
            const headers = ["Metric", "Input / Value", "Output", "Wastage"];
            const data: any[][] = abstractData.tonnageSummary.map((r) => [
                r.category,
                r.input,
                r.output,
                r.wastage,
            ]);
            exportToPDF("Conversion Report (Abstract)", headers, data);
        } else {
            const headers = [
                "Sno",
                "Date",
                "Vch.No",
                "Voucher",
                "C.Tonnage",
                "P.Tonnage",
                "Diff",
                "Diff (%)",
            ];
            const data = expandedRows.map((r) => [
                r.sno,
                r.date,
                r.vchNo,
                r.voucher,
                r.cTonnage,
                r.pTonnage,
                r.diff,
                r.diffPercent,
            ]);
            exportToPDF("Conversion Report (Productions)", headers, data);
        }
    };

    const themeNavy = "#1E3A8A";
    const borderStyle = "1px solid #cbd5e1";

    return (
        <Box
            sx={{
                width: "100%",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                bgcolor: "#f8fafc",
                overflow: "hidden",
            }}
        >
            {/* Header with Abstract / Expanded toggle */}
            <PageHeader
                toggleMode={toggleMode}
                onToggleChange={(mode: ToggleMode) => setToggleMode(mode)}
                abstractLabel="Abstract"
                expandedLabel="Expanded"
                parentReportName="CONVERSION REPORT"
                onExportExcel={handleExportExcel}
                onExportPDF={handleExportPDF}
            />

            {/* Filter Drawer */}
            <ReportFilterDrawer
                open={drawerOpen}
                onToggle={() => {
                    setDrawerOpen((prev) => {
                        if (!prev) {
                            setTempFromDate(fromDate);
                            setTempToDate(toDate);
                            setTempVoucher(selectedVoucher);
                        }
                        return !prev;
                    });
                }}
                onClose={() => setDrawerOpen(false)}
                fromDate={tempFromDate}
                onFromDateChange={setTempFromDate}
                toDate={tempToDate}
                onToDateChange={setTempToDate}
                onApply={handleApplyFilters}
            >
                <Box sx={{ mt: 2 }}>
                    <Typography
                        sx={{
                            fontWeight: 700,
                            color: themeNavy,
                            fontSize: "0.85rem",
                            mb: 0.8,
                        }}
                    >
                        Voucher Filter
                    </Typography>
                    <FormControl size="small" fullWidth>
                        <Select
                            value={tempVoucher}
                            onChange={(e) => setTempVoucher(e.target.value)}
                            sx={{ bgcolor: "#fff", fontSize: "0.82rem" }}
                        >
                            <MenuItem value="All">All</MenuItem>
                            <MenuItem value="ON_G.ADJ - SJ">ON_G.ADJ - SJ</MenuItem>
                            <MenuItem value="ON_M.ADJ - SJ">ON_M.ADJ - SJ</MenuItem>
                        </Select>
                    </FormControl>
                </Box>
            </ReportFilterDrawer>

            {/* Main Content Area */}
            <Box
                sx={{
                    flex: 1,
                    minHeight: 0,
                    p: 1.5,
                    display: "flex",
                    flexDirection: "column",
                    overflowY: "auto",
                    overflowX: "hidden",
                }}
            >
                {loading ? (
                    <Box
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            height: "100%",
                        }}
                    >
                        <CircularProgress size={32} />
                    </Box>
                ) : toggleMode === "Abstract" ? (
                    /* ================= 1. ABSTRACT VIEW (Image 1) ================= */
                    <Box
                        sx={{
                            maxWidth: 680,
                            mx: "auto",
                            width: "100%",
                            display: "flex",
                            flexDirection: "column",
                            gap: 3,
                        }}
                    >
                        {/* Table 1: Conversion Tonnage */}
                        <Paper
                            sx={{
                                border: borderStyle,
                                borderRadius: 1.5,
                                overflow: "hidden",
                                boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                            }}
                        >
                            <Table size="small">
                                <TableHead>
                                    <TableRow sx={{ bgcolor: themeNavy }}>
                                        <TableCell
                                            sx={{
                                                color: "#fff",
                                                fontWeight: 700,
                                                fontSize: "0.85rem",
                                            }}
                                        >
                                            Conversion Tonnage
                                        </TableCell>
                                        <TableCell
                                            align="right"
                                            sx={{
                                                color: "#fff",
                                                fontWeight: 700,
                                                fontSize: "0.85rem",
                                            }}
                                        >
                                            Input
                                        </TableCell>
                                        <TableCell
                                            align="right"
                                            sx={{
                                                color: "#fff",
                                                fontWeight: 700,
                                                fontSize: "0.85rem",
                                            }}
                                        >
                                            Output
                                        </TableCell>
                                        <TableCell
                                            align="right"
                                            sx={{
                                                color: "#fff",
                                                fontWeight: 700,
                                                fontSize: "0.85rem",
                                            }}
                                        >
                                            Wastage
                                        </TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {(abstractData?.tonnageSummary || []).map((row, idx) => (
                                        <TableRow
                                            key={row.category}
                                            sx={{
                                                bgcolor: idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                                            }}
                                        >
                                            <TableCell
                                                sx={{
                                                    fontWeight: 600,
                                                    fontSize: "0.84rem",
                                                }}
                                            >
                                                {row.category}
                                            </TableCell>
                                            <TableCell
                                                align="right"
                                                sx={{ fontSize: "0.84rem", fontWeight: 500 }}
                                            >
                                                {formatVal(row.input)}
                                            </TableCell>
                                            <TableCell
                                                align="right"
                                                sx={{ fontSize: "0.84rem", fontWeight: 500 }}
                                            >
                                                {formatVal(row.output)}
                                            </TableCell>
                                            <TableCell
                                                align="right"
                                                sx={{ fontSize: "0.84rem", fontWeight: 600 }}
                                            >
                                                {formatVal(row.wastage)}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </Paper>

                        {/* Table 2: Conversion Overview */}
                        <Paper
                            sx={{
                                border: borderStyle,
                                borderRadius: 1.5,
                                overflow: "hidden",
                                boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                            }}
                        >
                            <Table size="small">
                                <TableHead>
                                    <TableRow sx={{ bgcolor: themeNavy }}>
                                        <TableCell
                                            sx={{
                                                color: "#fff",
                                                fontWeight: 700,
                                                fontSize: "0.85rem",
                                            }}
                                        >
                                            Conversion Overview
                                        </TableCell>
                                        <TableCell
                                            align="right"
                                            sx={{
                                                color: "#fff",
                                                fontWeight: 700,
                                                fontSize: "0.85rem",
                                            }}
                                        >
                                            Value
                                        </TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.84rem" }}>
                                            Total Conversion Entries
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                                            {abstractData?.overview.totalConversionEntries ?? 12}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                        <TableCell sx={{ fontSize: "0.84rem" }}>
                                            Total Input Quantity
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                                            {abstractData?.overview.totalInputQuantity.toLocaleString() ??
                                                "92,063"}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.84rem" }}>
                                            Total Output Quantity
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                                            {abstractData?.overview.totalOutputQuantity.toLocaleString() ??
                                                "91,221"}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                        <TableCell sx={{ fontSize: "0.84rem" }}>
                                            Total Wastage
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                                            {abstractData?.overview.totalWastage.toLocaleString() ??
                                                "842"}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.84rem" }}>
                                            Conversion Yield
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700, color: "#15803d" }}>
                                            {abstractData?.overview.conversionYield ?? "99%"}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                        <TableCell
                                            sx={{
                                                fontSize: "0.84rem",
                                                color: "#b91c1c",
                                                fontWeight: 600,
                                            }}
                                        >
                                            Total Durations (Sum or Avg)
                                        </TableCell>
                                        <TableCell
                                            align="right"
                                            sx={{ color: "#b91c1c", fontWeight: 600 }}
                                        >
                                            {abstractData?.overview.totalDurations ?? "-"}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.84rem" }}>
                                            Total Staff involved
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                                            {abstractData?.overview.totalStaffInvolved ?? 12}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                        <TableCell sx={{ fontSize: "0.84rem" }}>
                                            Total Conversion Cost
                                        </TableCell>
                                        <TableCell align="right">
                                            {abstractData?.overview.totalConversionCost ?? "-"}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.84rem" }}>
                                            Average Cost per Tonnage
                                        </TableCell>
                                        <TableCell align="right">
                                            {abstractData?.overview.averageCostPerTonnage ?? "-"}
                                        </TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>
                        </Paper>
                    </Box>
                ) : (
                    /* ================= 2. EXPANDED VIEW (PRODUCTIONS - Image 2) ================= */
                    <TableContainer
                        component={Paper}
                        sx={{
                            flex: 1,
                            minHeight: 0,
                            border: borderStyle,
                            borderRadius: 1.5,
                            overflowY: "auto",
                            overflowX: "hidden",
                            width: "100%",
                        }}
                    >
                        <Table
                            size="small"
                            stickyHeader
                            sx={{
                                width: "100%",
                                tableLayout: "fixed",
                                "& th, & td": {
                                    px: 0.6,
                                    boxSizing: "border-box",
                                },
                            }}
                        >
                            <TableHead>
                                <TableRow>
                                    <TableCell
                                        colSpan={17}
                                        sx={{
                                            bgcolor: themeNavy,
                                            color: "#fff",
                                            fontWeight: 700,
                                            textAlign: "center",
                                            py: 0.8,
                                            fontSize: "0.88rem",
                                        }}
                                    >
                                        PRODUCTIONS ({expandedRows.length} Entries)
                                    </TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", py: 0.7, width: "4%" }}>
                                        Sno
                                    </TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "6.5%" }}>
                                        Date
                                    </TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "9%" }}>
                                        Vch.No
                                    </TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "7%" }}>
                                        Voucher
                                    </TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "10%" }}>
                                        Consumption
                                    </TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "6%" }}>
                                        From
                                    </TableCell>
                                    <TableCell align="right" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "5%" }}>
                                        C.Tonnage
                                    </TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "10%" }}>
                                        Productions
                                    </TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "6%" }}>
                                        To
                                    </TableCell>
                                    <TableCell align="right" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "5%" }}>
                                        P.Tonnage
                                    </TableCell>
                                    <TableCell align="right" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "6%", lineHeight: 1.2 }}>
                                        Conversion (Wastage)
                                    </TableCell>
                                    <TableCell align="right" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "3.5%" }}>
                                        Diff
                                    </TableCell>
                                    <TableCell align="right" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "4%" }}>
                                        Diff (%)
                                    </TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "4%" }}>
                                        Narration
                                    </TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "6%", lineHeight: 1.2 }}>
                                        Staff Involved
                                    </TableCell>
                                    <TableCell align="center" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "4%", lineHeight: 1.2 }}>
                                        Staff MAN HOURS
                                    </TableCell>
                                    <TableCell align="center" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.7rem", width: "4%", lineHeight: 1.2 }}>
                                        Assets Durations
                                    </TableCell>
                                </TableRow>
                            </TableHead>

                            <TableBody>
                                {expandedRows.map((row, idx) => {
                                    const isRowExpanded = Boolean(expandedEntryIds[row.id]);
                                    return (
                                        <React.Fragment key={row.id}>
                                            {/* Parent Conversion Entry Row (Clean standard styling, not orange) */}
                                            <TableRow
                                                hover
                                                onClick={() => handleRowClick(row)}
                                                sx={{
                                                    cursor: "pointer",
                                                    bgcolor: isRowExpanded
                                                        ? "#eff6ff"
                                                        : idx % 2 === 0
                                                            ? "#ffffff"
                                                            : "#f8fafc",
                                                    "&:hover": { bgcolor: "#eff6ff" },
                                                }}
                                            >
                                                <TableCell
                                                    sx={{
                                                        fontSize: "0.76rem",
                                                        fontWeight: 600,
                                                        whiteSpace: "nowrap",
                                                        py: 0.6,
                                                    }}
                                                >
                                                    <Box
                                                        sx={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 0.25,
                                                        }}
                                                    >
                                                        <IconButton
                                                            size="small"
                                                            aria-label={`Expand row ${row.sno}`}
                                                            onClick={(e) =>
                                                                handleToggleExpandEntry(e, row.id)
                                                            }
                                                            sx={{ p: 0.25 }}
                                                        >
                                                            {isRowExpanded ? (
                                                                <ExpandMoreIcon fontSize="small" />
                                                            ) : (
                                                                <ChevronRightIcon fontSize="small" />
                                                            )}
                                                        </IconButton>
                                                        <span>{row.sno}</span>
                                                    </Box>
                                                </TableCell>
                                                <TableCell sx={{ fontSize: "0.72rem", wordBreak: "break-word" }}>
                                                    {row.date}
                                                </TableCell>
                                                <TableCell sx={{ fontSize: "0.72rem", fontWeight: 600, wordBreak: "break-word" }}>
                                                    {row.vchNo}
                                                </TableCell>
                                                <TableCell sx={{ fontSize: "0.72rem", wordBreak: "break-word" }}>
                                                    {row.voucher}
                                                </TableCell>
                                                <TableCell sx={{ fontSize: "0.76rem" }}>
                                                    {row.consumption}
                                                </TableCell>
                                                <TableCell sx={{ fontSize: "0.76rem" }}>
                                                    {row.from}
                                                </TableCell>
                                                <TableCell align="right" sx={{ fontSize: "0.76rem", fontWeight: 700, color: themeNavy }}>
                                                    {row.cTonnage}
                                                </TableCell>
                                                <TableCell sx={{ fontSize: "0.76rem" }}>
                                                    {row.productions}
                                                </TableCell>
                                                <TableCell sx={{ fontSize: "0.76rem" }}>
                                                    {row.to}
                                                </TableCell>
                                                <TableCell align="right" sx={{ fontSize: "0.76rem", fontWeight: 700, color: themeNavy }}>
                                                    {row.pTonnage}
                                                </TableCell>
                                                <TableCell align="right" sx={{ fontSize: "0.76rem" }}>
                                                    {row.conversionWastage}
                                                </TableCell>
                                                <TableCell
                                                    align="right"
                                                    sx={{
                                                        fontSize: "0.76rem",
                                                        fontWeight: 700,
                                                        color:
                                                            row.diff < 0
                                                                ? "#dc2626"
                                                                : row.diff > 0
                                                                    ? "#15803d"
                                                                    : "#0f172a",
                                                    }}
                                                >
                                                    {row.diff}
                                                </TableCell>
                                                <TableCell
                                                    align="right"
                                                    sx={{
                                                        fontSize: "0.76rem",
                                                        fontWeight: 600,
                                                        color: row.diffPercent < 0 ? "#dc2626" : "#0f172a",
                                                    }}
                                                >
                                                    {row.diffPercent}
                                                </TableCell>
                                                <TableCell sx={{ fontSize: "0.76rem" }}>
                                                    {row.narration}
                                                </TableCell>
                                                <TableCell sx={{ fontSize: "0.76rem" }}>
                                                    {row.staffInvolved}
                                                </TableCell>
                                                <TableCell align="center" sx={{ fontSize: "0.76rem" }}>
                                                    {row.staffManHours}
                                                </TableCell>
                                                <TableCell align="center" sx={{ fontSize: "0.76rem" }}>
                                                    {row.assetsDurations}
                                                </TableCell>
                                            </TableRow>

                                            {/* Expanded Sub-Items under this entry */}
                                            {isRowExpanded &&
                                                row.items.map((item, itemIdx) => (
                                                    <TableRow
                                                        key={`${row.id}-item-${itemIdx}`}
                                                        onClick={() => handleRowClick(row)}
                                                        sx={{
                                                            cursor: "pointer",
                                                            bgcolor: "#f1f5f9",
                                                            "&:hover": { bgcolor: "#e2e8f0" },
                                                        }}
                                                    >
                                                        <TableCell colSpan={4} sx={{ py: 0.45 }} />
                                                        <TableCell sx={{ fontSize: "0.74rem", py: 0.45 }}>
                                                            {item.consumption || ""}
                                                        </TableCell>
                                                        <TableCell sx={{ fontSize: "0.74rem", py: 0.45 }}>
                                                            {item.from || ""}
                                                        </TableCell>
                                                        <TableCell align="right" sx={{ fontSize: "0.74rem", py: 0.45 }}>
                                                            {item.cTonnage !== undefined ? item.cTonnage : ""}
                                                        </TableCell>
                                                        <TableCell sx={{ fontSize: "0.74rem", py: 0.45 }}>
                                                            {item.productions || ""}
                                                        </TableCell>
                                                        <TableCell sx={{ fontSize: "0.74rem", py: 0.45 }}>
                                                            {item.to || ""}
                                                        </TableCell>
                                                        <TableCell align="right" sx={{ fontSize: "0.74rem", py: 0.45 }}>
                                                            {item.pTonnage !== undefined ? item.pTonnage : ""}
                                                        </TableCell>
                                                        <TableCell colSpan={4} sx={{ py: 0.45 }} />
                                                        <TableCell sx={{ fontSize: "0.74rem", fontWeight: 600, py: 0.45 }}>
                                                            {item.staffInvolved || ""}
                                                        </TableCell>
                                                        <TableCell colSpan={2} sx={{ py: 0.45 }} />
                                                    </TableRow>
                                                ))}
                                        </React.Fragment>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </Box>

            {/* ================= 3. STAFF INFO DETAILS POPUP (Image 3) ================= */}
            <Dialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                maxWidth="md"
                fullWidth
                PaperProps={{ sx: { borderRadius: 2, minHeight: 460 } }}
            >
                <DialogTitle
                    sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        bgcolor: "#f8fafc",
                        py: 1.2,
                        borderBottom: borderStyle,
                    }}
                >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <BadgeOutlinedIcon sx={{ color: themeNavy }} />
                        <Typography sx={{ fontWeight: 800, color: themeNavy, fontSize: "1rem" }}>
                            Staff Info Details: {selectedEntry?.vchNo} ({selectedEntry?.voucher})
                        </Typography>
                    </Box>
                    <IconButton size="small" aria-label="Close" onClick={() => setDialogOpen(false)}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </DialogTitle>

                <DialogContent sx={{ p: 2, bgcolor: "#f1f5f9" }}>
                    {popupLoading ? (
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                height: 320,
                            }}
                        >
                            <CircularProgress size={30} />
                        </Box>
                    ) : staffData ? (
                        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                            {/* General Info & Staff Info Row */}
                            <Box
                                sx={{
                                    display: "flex",
                                    gap: 2,
                                    flexDirection: { xs: "column", md: "row" },
                                }}
                            >
                                {/* General Info Card */}
                                <Paper
                                    sx={{
                                        flex: 1,
                                        p: 2,
                                        border: borderStyle,
                                        borderRadius: 1.5,
                                    }}
                                >
                                    <Typography
                                        sx={{
                                            fontWeight: 800,
                                            fontSize: "0.85rem",
                                            color: themeNavy,
                                            mb: 1,
                                        }}
                                    >
                                        General Info
                                    </Typography>
                                    <Table size="small" sx={{ "& td": { fontSize: "0.78rem", py: 0.6 } }}>
                                        <TableBody>
                                            <TableRow>
                                                <TableCell sx={{ fontWeight: 600 }}>Date</TableCell>
                                                <TableCell>{staffData.generalInfo.date}</TableCell>
                                            </TableRow>
                                            <TableRow>
                                                <TableCell sx={{ fontWeight: 600 }}>Conversion Type</TableCell>
                                                <TableCell>{staffData.generalInfo.conversionType}</TableCell>
                                            </TableRow>
                                            <TableRow>
                                                <TableCell sx={{ fontWeight: 600 }}>Total In Qty</TableCell>
                                                <TableCell sx={{ fontWeight: 700 }}>
                                                    {staffData.generalInfo.totalInQty.toLocaleString()}
                                                </TableCell>
                                            </TableRow>
                                            <TableRow>
                                                <TableCell sx={{ fontWeight: 600 }}>Total Out Qty</TableCell>
                                                <TableCell sx={{ fontWeight: 700 }}>
                                                    {staffData.generalInfo.totalOutQty.toLocaleString()}
                                                </TableCell>
                                            </TableRow>
                                            <TableRow>
                                                <TableCell sx={{ fontWeight: 600 }}>Wastage</TableCell>
                                                <TableCell sx={{ fontWeight: 700 }}>
                                                    {staffData.generalInfo.wastage}
                                                </TableCell>
                                            </TableRow>
                                            <TableRow>
                                                <TableCell sx={{ fontWeight: 600 }}>Narration</TableCell>
                                                <TableCell>{staffData.generalInfo.narration}</TableCell>
                                            </TableRow>
                                            <TableRow>
                                                <TableCell sx={{ fontWeight: 600 }}>Staff Involved</TableCell>
                                                <TableCell sx={{ fontWeight: 700 }}>
                                                    {staffData.generalInfo.staffInvolved}
                                                </TableCell>
                                            </TableRow>
                                        </TableBody>
                                    </Table>
                                </Paper>

                                {/* Staff Info Card */}
                                <Paper
                                    sx={{
                                        flex: 1.3,
                                        p: 2,
                                        border: borderStyle,
                                        borderRadius: 1.5,
                                    }}
                                >
                                    <Typography
                                        sx={{
                                            fontWeight: 800,
                                            fontSize: "0.85rem",
                                            color: themeNavy,
                                            mb: 1,
                                        }}
                                    >
                                        Staff Info
                                    </Typography>
                                    <Table size="small" sx={{ "& th, & td": { fontSize: "0.78rem", py: 0.6 } }}>
                                        <TableHead>
                                            <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                                <TableCell sx={{ fontWeight: 700 }}>Staff Involved</TableCell>
                                                <TableCell align="center" sx={{ fontWeight: 700 }}>Start Time</TableCell>
                                                <TableCell align="center" sx={{ fontWeight: 700 }}>End Time</TableCell>
                                                <TableCell align="center" sx={{ fontWeight: 700 }}>Durations</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {staffData.staffInfo.map((s, idx) => (
                                                <TableRow key={idx}>
                                                    <TableCell sx={{ fontWeight: 600 }}>
                                                        {s.staffInvolved}
                                                    </TableCell>
                                                    <TableCell align="center">{s.startTime}</TableCell>
                                                    <TableCell align="center">{s.endTime}</TableCell>
                                                    <TableCell align="center" sx={{ fontWeight: 700 }}>
                                                        {s.durations}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </Paper>
                            </Box>

                            {/* Assets Info Card */}
                            <Paper sx={{ p: 2, border: borderStyle, borderRadius: 1.5 }}>
                                <Typography
                                    sx={{
                                        fontWeight: 800,
                                        fontSize: "0.85rem",
                                        color: themeNavy,
                                        mb: 1,
                                    }}
                                >
                                    Assets Info
                                </Typography>
                                <Table
                                    size="small"
                                    sx={{
                                        "& td": {
                                            fontSize: "0.78rem",
                                            py: 0.65,
                                            border: "1px solid #e2e8f0",
                                        },
                                    }}
                                >
                                    <TableBody>
                                        <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                            <TableCell sx={{ fontWeight: 700 }}>Asset Name</TableCell>
                                            <TableCell>{staffData.assetsInfo.assetName}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Start Time</TableCell>
                                            <TableCell>{staffData.assetsInfo.startTime}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>End Time</TableCell>
                                            <TableCell>{staffData.assetsInfo.endTime}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Duration</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>
                                                {staffData.assetsInfo.duration}
                                            </TableCell>
                                        </TableRow>
                                        <TableRow>
                                            <TableCell sx={{ fontWeight: 700 }}>Conversion Cost</TableCell>
                                            <TableCell>{staffData.assetsInfo.conversionCost}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Staff MAN HOURS</TableCell>
                                            <TableCell colSpan={5} sx={{ fontWeight: 700 }}>
                                                {staffData.assetsInfo.staffManHours}
                                            </TableCell>
                                        </TableRow>
                                    </TableBody>
                                </Table>
                            </Paper>
                        </Box>
                    ) : null}
                </DialogContent>

                <DialogActions sx={{ p: 1.5, bgcolor: "#f8fafc", borderTop: borderStyle }}>
                    <Button
                        size="small"
                        variant="outlined"
                        onClick={() => setDialogOpen(false)}
                        sx={{ textTransform: "none" }}
                    >
                        Close
                    </Button>
                    <Button
                        size="small"
                        variant="contained"
                        startIcon={<PrintIcon />}
                        onClick={() => window.print()}
                        sx={{ textTransform: "none", bgcolor: themeNavy }}
                    >
                        Print Details
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default ConversionReport;
