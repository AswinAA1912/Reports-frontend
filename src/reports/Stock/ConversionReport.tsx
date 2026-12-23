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
    Menu,
    Switch,
    Checkbox,
    FormControlLabel,
    TextField,
    Tooltip,
    ToggleButton,
    ToggleButtonGroup,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import SettingsIcon from "@mui/icons-material/Settings";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import {
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
    arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import dayjs from "dayjs";
import { toast } from "react-toastify";
import PageHeader, { ToggleMode } from "../../Layout/PageHeader";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import CommonPagination from "../../Components/CommonPagination";
import HeaderFilterMenu from "../../Components/HeaderFilterMenu";
import { SettingsService } from "../../services/reportSettings.services";
import { resolveCanonicalParentName } from "../../utils/reportParentRegistry";
import { exportToPDF } from "../../utils/exportToPDF";
import { exportToExcel } from "../../utils/exportToExcel";
import {
    ConversionReportService,
    ConversionExpandedRow,
    ConversionStaffAndAssetData,
    ProductionDetailedDatasets,
    buildConversionReportData,
    buildConversionStaffAndAsset,
} from "../../services/conversionReport.service";

const formatVal = (val: number | string | undefined | null): string => {
    if (val === undefined || val === null || val === "") return "";
    if (typeof val === "number") return val.toLocaleString();
    return String(val);
};

interface ConversionExpandedColumn {
    key: string;
    label: string;
    width: string;
    minWidth: number;
    align: "left" | "center" | "right";
    enabled: boolean;
    order: number;
}

const INITIAL_EXPANDED_COLUMNS: ConversionExpandedColumn[] = [
    { key: "sno", label: "Sno", width: "4%", minWidth: 64, align: "left", enabled: true, order: 0 },
    { key: "date", label: "Date", width: "6.5%", minWidth: 92, align: "left", enabled: true, order: 1 },
    { key: "vchNo", label: "Vch.No", width: "9%", minWidth: 120, align: "left", enabled: true, order: 2 },
    { key: "voucher", label: "Voucher", width: "7%", minWidth: 100, align: "left", enabled: true, order: 3 },
    { key: "consumption", label: "Consumption", width: "11.5%", minWidth: 130, align: "left", enabled: true, order: 4 },
    { key: "from", label: "From", width: "7%", minWidth: 100, align: "left", enabled: true, order: 5 },
    { key: "cTonnage", label: "C.Tonnage", width: "4.5%", minWidth: 72, align: "right", enabled: true, order: 6 },
    { key: "productions", label: "Productions", width: "11.5%", minWidth: 130, align: "left", enabled: true, order: 7 },
    { key: "to", label: "To", width: "7%", minWidth: 100, align: "left", enabled: true, order: 8 },
    { key: "pTonnage", label: "P.Tonnage", width: "4.5%", minWidth: 72, align: "right", enabled: true, order: 9 },
    { key: "conversionWastage", label: "Conversion (Wastage)", width: "5%", minWidth: 80, align: "right", enabled: true, order: 10 },
    { key: "diff", label: "Diff", width: "3.5%", minWidth: 58, align: "right", enabled: true, order: 11 },
    { key: "diffPercent", label: "Diff (%)", width: "4%", minWidth: 64, align: "right", enabled: true, order: 12 },
    { key: "staffInvolved", label: "Staff Involved", width: "7%", minWidth: 120, align: "left", enabled: true, order: 13 },
    { key: "staffManHours", label: "Staff MAN HOURS", width: "4%", minWidth: 95, align: "center", enabled: true, order: 14 },
    { key: "assetsDurations", label: "Assets Durations", width: "4%", minWidth: 95, align: "center", enabled: true, order: 15 },
];

const SKIPPED_DYNAMIC_KEYS = new Set([
    "id",
    "sno",
    "date",
    "vchNo",
    "voucher",
    "consumption",
    "from",
    "cTonnage",
    "productions",
    "to",
    "pTonnage",
    "conversionWastage",
    "diff",
    "diffPercent",
    "narration",
    "staffInvolved",
    "staffManHours",
    "assetsDurations",
    "items",
    "rawGeneral",
    "rawStaff",
    "durationMinutes",
    "startTime",
    "endTime",
    "totalCost",
]);

const generateConversionExpandedColumns = (
    datasets: ProductionDetailedDatasets
): ConversionExpandedColumn[] => {
    const existingKeys = new Set(INITIAL_EXPANDED_COLUMNS.map((c) => c.key));
    const extraCols: ConversionExpandedColumn[] = [];
    let order = INITIAL_EXPANDED_COLUMNS.length;

    const collectKeys = (list: Record<string, any>[]) => {
        list.forEach((item) => {
            Object.keys(item || {}).forEach((key) => {
                if (existingKeys.has(key) || SKIPPED_DYNAMIC_KEYS.has(key)) return;
                existingKeys.add(key);
                extraCols.push({
                    key,
                    label: key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
                    width: "8%",
                    minWidth: 120,
                    align: "left",
                    enabled: false,
                    order: order++,
                });
            });
        });
    };

    collectKeys(datasets.Generalinfo || []);
    collectKeys(datasets.Sourceinfo || []);
    collectKeys(datasets.Destinationinfo || []);
    collectKeys(datasets.StaffInfo || []);

    return [...INITIAL_EXPANDED_COLUMNS, ...extraCols];
};

const SortableColumnItem: React.FC<{
    col: ConversionExpandedColumn;
    onToggle: (key: string) => void;
}> = ({ col, onToggle }) => {
    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
        id: col.key,
    });

    return (
        <Box
            ref={setNodeRef}
            style={{
                transform: CSS.Transform.toString(transform),
                transition,
            }}
            sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                py: 0.35,
                px: 0.5,
                borderRadius: 1,
                "&:hover": { bgcolor: "#f8fafc" },
            }}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
                <IconButton size="small" {...attributes} {...listeners} sx={{ cursor: "grab", p: 0.25 }}>
                    <DragIndicatorIcon sx={{ fontSize: 16, color: "#64748b" }} />
                </IconButton>
                <Typography fontSize="0.76rem" noWrap>
                    {col.label}
                </Typography>
            </Box>
            <Switch size="small" checked={col.enabled} onChange={() => onToggle(col.key)} />
        </Box>
    );
};

const ConversionReport: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");

    // Toggle Mode: Abstract or Expanded
    const [toggleMode, setToggleMode] = useState<ToggleMode>("Abstract");

    // Filter Drawer States
    const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
    const [fromDate, setFromDate] = useState<string>(today);
    const [toDate, setToDate] = useState<string>(today);
    const [tempFromDate, setTempFromDate] = useState<string>(today);
    const [tempToDate, setTempToDate] = useState<string>(today);
    const [selectedVoucher, setSelectedVoucher] = useState<string>("All");
    const [tempVoucher, setTempVoucher] = useState<string>("All");

    // Data States
    const [loading, setLoading] = useState<boolean>(false);
    const [datasets, setDatasets] = useState<ProductionDetailedDatasets>({
        Generalinfo: [],
        Sourceinfo: [],
        Destinationinfo: [],
        StaffInfo: [],
    });

    // Column Settings, Header Filter & Pagination States (Expanded View)
    const [expandedColumns, setExpandedColumns] = useState<ConversionExpandedColumn[]>(
        INITIAL_EXPANDED_COLUMNS
    );
    const [settingsAnchor, setSettingsAnchor] = useState<null | HTMLElement>(null);
    const [columnFilters, setColumnFilters] = useState<Record<string, string[] | undefined>>({});
    const [filterAnchor, setFilterAnchor] = useState<null | HTMLElement>(null);
    const [activeFilterCol, setActiveFilterCol] = useState<ConversionExpandedColumn | null>(null);
    const [page, setPage] = useState<number>(1);
    const [rowsPerPage, setRowsPerPage] = useState<number>(100);
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

    // Template States (Expanded View, matching TripwiseReport)
    const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
    const [isEditTemplate, setIsEditTemplate] = useState<boolean>(false);
    const [saveDialogOpen, setSaveDialogOpen] = useState<boolean>(false);
    const [reportName, setReportName] = useState<string>("");
    const [isMobileTemplate, setIsMobileTemplate] = useState<boolean>(false);
    const [parentReportName, setParentReportName] = useState<string>("CONVERSION REPORT");
    const [templateConfig, setTemplateConfig] = useState<any[] | null>(null);

    // Modal Popup State for Item Details & Staff Info (triggered on row click)
    const [selectedEntry, setSelectedEntry] = useState<ConversionExpandedRow | null>(null);
    const [dialogOpen, setDialogOpen] = useState<boolean>(false);
    const [popupTab, setPopupTab] = useState<"items" | "staff">("items");
    const [staffData, setStaffData] = useState<ConversionStaffAndAssetData | null>(null);
    const [popupLoading, setPopupLoading] = useState<boolean>(false);

    const loadReportData = async () => {
        setLoading(true);
        try {
            const resData = await ConversionReportService.getProductionDetailedReport({
                Fromdate: fromDate,
                Todate: toDate,
            });
            setDatasets(resData);
        } catch (err) {
            console.error("Failed to load conversion report data:", err);
            setDatasets({
                Generalinfo: [],
                Sourceinfo: [],
                Destinationinfo: [],
                StaffInfo: [],
            });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadReportData();
    }, [fromDate, toDate]);

    const { abstractData, expandedRows } = React.useMemo(
        () => buildConversionReportData(datasets, selectedVoucher),
        [datasets, selectedVoucher]
    );

    const applyTemplateCols = (
        baseCols: ConversionExpandedColumn[],
        templateCols: any[]
    ): ConversionExpandedColumn[] => {
        if (!templateCols || !templateCols.length) return baseCols;
        const baseMap = new Map(baseCols.map((c) => [c.key, c]));
        const usedKeys = new Set<string>();

        const mapped: ConversionExpandedColumn[] = templateCols
            .map((t: any, idx: number) => {
                const key = String(t.key || t.Field_Name || "");
                const base = baseMap.get(key);
                if (!base) return null;
                usedKeys.add(key);
                return {
                    ...base,
                    label: t.label || base.label,
                    enabled: t.enabled === true || Number(t.enabled) === 1,
                    order: t.order ?? idx,
                };
            })
            .filter(Boolean) as ConversionExpandedColumn[];

        const missing = baseCols
            .filter((b) => !usedKeys.has(b.key))
            .map((b, i) => ({
                ...b,
                enabled: false,
                order: mapped.length + i,
            }));

        return [...mapped, ...missing];
    };

    const loadTemplate = async (reportId: number, fallbackName = "") => {
        try {
            setLoading(true);
            setSelectedTemplateId(reportId);
            setIsEditTemplate(true);

            const res = await SettingsService.getReportEditData({
                reportId,
                typeId: 2,
            });
            const dataObj = res.data?.data || {};
            let templateCols: any[] = dataObj.columns || [];

            if (!templateCols.length) {
                const absRes = await SettingsService.getReportEditData({
                    reportId,
                    typeId: 1,
                });
                templateCols = absRes.data?.data?.columns || [];
            }

            const info = dataObj.reportInfo || {};
            if (info?.Report_Name || fallbackName) {
                setReportName(info?.Report_Name || fallbackName);
            }
            if (info?.Parent_Report) {
                setParentReportName(info.Parent_Report);
            }
            setIsMobileTemplate(
                info?.Mobile === 1 ||
                info?.Mobile === true ||
                info?.mobile === 1 ||
                info?.mobile === true
            );

            setTemplateConfig(templateCols);
            const generated = generateConversionExpandedColumns(datasets);
            setExpandedColumns(applyTemplateCols(generated, templateCols));

            const rawPreset = info?.Preset_Config;
            if (rawPreset) {
                try {
                    const parsed = typeof rawPreset === "string" ? JSON.parse(rawPreset) : rawPreset;
                    if (parsed?.selectedVoucher) {
                        setSelectedVoucher(parsed.selectedVoucher);
                        setTempVoucher(parsed.selectedVoucher);
                    }
                    if (parsed?.columnFilters && typeof parsed.columnFilters === "object") {
                        setColumnFilters(parsed.columnFilters);
                    }
                } catch {
                    // ignore invalid preset JSON
                }
            }
        } catch (err) {
            console.error("Failed to load template:", err);
            toast.error("Failed to load template ❌");
        } finally {
            setLoading(false);
        }
    };

    const handleClearTemplate = () => {
        setIsEditTemplate(false);
        setSelectedTemplateId(null);
        setReportName("");
        setIsMobileTemplate(false);
        setTemplateConfig(null);
        setSelectedVoucher("All");
        setTempVoucher("All");
        setColumnFilters({});
        const generated = generateConversionExpandedColumns(datasets);
        setExpandedColumns(generated);
    };

    const handleQuickSave = async () => {
        try {
            if (!reportName.trim()) {
                toast.error("Enter Report Name");
                return;
            }

            const userData = JSON.parse(localStorage.getItem("user") || "{}");
            const createdBy = Number(userData?.id || 0);

            const payloadColumns = expandedColumns.map((c) => ({
                key: c.key,
                label: c.label,
                enabled: c.enabled,
                order: c.order,
                groupBy: 0,
                dataType: c.align === "right" ? "decimal" : "nvarchar",
            }));

            const presetConfig = {
                selectedVoucher,
                columnFilters,
            };

            if (selectedTemplateId) {
                await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 1,
                    reportName: reportName.trim(),
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: payloadColumns,
                    presetConfig,
                });
                await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 2,
                    reportName: reportName.trim(),
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: payloadColumns,
                    presetConfig,
                });
                toast.success("Template Updated Successfully ✅");
            } else {
                await SettingsService.saveReportSettings({
                    reportName: reportName.trim(),
                    parentReport: resolveCanonicalParentName(
                        window.location.pathname,
                        parentReportName
                    ),
                    abstractSP: "externalAPI/productionDetailedReport",
                    expandedSP: "externalAPI/productionDetailedReport",
                    abstractColumns: payloadColumns,
                    expandedColumns: payloadColumns,
                    createdBy,
                    mobile: isMobileTemplate ? 1 : 0,
                    presetConfig,
                });
                toast.success("Template Saved Successfully ✅");
            }

            setSaveDialogOpen(false);
            setTimeout(() => {
                window.location.reload();
            }, 400);
        } catch (err) {
            console.error("Failed to save template:", err);
            toast.error("Failed to save template ❌");
        }
    };

    useEffect(() => {
        const generated = generateConversionExpandedColumns(datasets);
        if (templateConfig && templateConfig.length > 0) {
            setExpandedColumns(applyTemplateCols(generated, templateConfig));
            return;
        }
        setExpandedColumns((prev) => {
            const prevMap = new Map(prev.map((c) => [c.key, c]));
            return generated.map((col, idx) => {
                const existing = prevMap.get(col.key);
                return existing
                    ? { ...col, enabled: existing.enabled, order: existing.order }
                    : { ...col, order: idx };
            });
        });
    }, [datasets, templateConfig]);

    const enabledExpandedColumns = React.useMemo(
        () => [...expandedColumns].filter((c) => c.enabled).sort((a, b) => a.order - b.order),
        [expandedColumns]
    );

    const filteredExpandedRows = React.useMemo(() => {
        const activeEntries = Object.entries(columnFilters).filter(
            ([, selected]) => selected !== undefined
        );
        if (activeEntries.length === 0) return expandedRows;
        return expandedRows.filter((row) =>
            activeEntries.every(([key, selected]) => {
                const rawVal = (row as any)[key];
                const strVal = rawVal !== undefined && rawVal !== null ? String(rawVal) : "";
                return selected!.includes(strVal);
            })
        );
    }, [expandedRows, columnFilters]);

    const uniqueValuesForHeader = React.useMemo(() => {
        if (!activeFilterCol) return [];
        const vals = new Set<string>();
        expandedRows.forEach((row) => {
            const rawVal = (row as any)[activeFilterCol.key];
            if (rawVal !== undefined && rawVal !== null && String(rawVal) !== "") {
                vals.add(String(rawVal));
            }
        });
        return Array.from(vals).sort();
    }, [activeFilterCol, expandedRows]);

    const paginatedExpandedRows = React.useMemo(() => {
        const start = (page - 1) * rowsPerPage;
        return filteredExpandedRows.slice(start, start + rowsPerPage);
    }, [filteredExpandedRows, page, rowsPerPage]);

    useEffect(() => {
        setPage(1);
    }, [filteredExpandedRows.length]);

    const handleHeaderFilterClick = (
        e: React.MouseEvent<HTMLElement>,
        col: ConversionExpandedColumn
    ) => {
        if (col.key === "sno") return;
        setActiveFilterCol(col);
        setFilterAnchor(e.currentTarget);
    };

    const handleRowClick = (row: ConversionExpandedRow) => {
        setSelectedEntry(row);
        setPopupLoading(false);
        setStaffData(buildConversionStaffAndAsset(row));
        setPopupTab("items");
        setDialogOpen(true);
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
            filteredExpandedRows.forEach((row) => {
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
            const data = filteredExpandedRows.map((r) => [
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
                parentReportName={parentReportName}
                onReportChange={(template) => {
                    if (!template || !template.Report_Id) {
                        setIsMobileTemplate(false);
                        if (selectedTemplateId !== null) {
                            handleClearTemplate();
                        }
                        return;
                    }
                    setIsMobileTemplate(
                        template.Mobile === 1 ||
                        template.Mobile === true ||
                        template.mobile === 1 ||
                        template.mobile === true
                    );
                    loadTemplate(template.Report_Id, template.Report_Name || "");
                }}
                onQuickSave={(parentName) => {
                    setParentReportName(parentName || "CONVERSION REPORT");
                    if (!selectedTemplateId) {
                        setReportName("");
                        setIsMobileTemplate(false);
                    }
                    setSaveDialogOpen(true);
                }}
                onExportExcel={handleExportExcel}
                onExportPDF={handleExportPDF}
                settingsSlot={
                    toggleMode === "Expanded" ? (
                        <Tooltip title="Column Settings">
                            <IconButton
                                size="small"
                                onClick={(e) => setSettingsAnchor(e.currentTarget)}
                                sx={{
                                    height: 24,
                                    width: 24,
                                    backgroundColor: "#fff",
                                    borderRadius: 0.5,
                                }}
                            >
                                <SettingsIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    ) : null
                }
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
                            <Table
                                size="small"
                                sx={{
                                    "& thead th": {
                                        borderRight: "1px solid rgba(255, 255, 255, 0.22)",
                                        borderBottom: "1px solid rgba(255, 255, 255, 0.25)",
                                    },
                                    "& thead th:last-of-type": {
                                        borderRight: "none",
                                    },
                                    "& tbody td": {
                                        borderRight: "1px solid #e2e8f0",
                                        borderBottom: "1px solid #cbd5e1",
                                    },
                                    "& tbody td:last-of-type": {
                                        borderRight: "none",
                                    },
                                }}
                            >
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
                                    {(abstractData?.tonnageSummary || []).length === 0 ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={4}
                                                align="center"
                                                sx={{ py: 2, color: "#64748b", fontSize: "0.84rem" }}
                                            >
                                                No voucher type data available
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        (abstractData?.tonnageSummary || []).map((row, idx) => (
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
                                        ))
                                    )}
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

                                            }}
                                        >
                                            Total Durations (Sum or Avg)
                                        </TableCell>
                                        <TableCell
                                            align="right"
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
                    <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
                        <TableContainer
                            component={Paper}
                            sx={{
                                flex: 1,
                                minHeight: 0,
                                border: "1px solid #cbd5e1",
                                borderRadius: 1.5,
                                overflowY: "auto",
                                overflowX: "hidden",
                                width: "100%",
                                boxShadow: "0 1px 3px rgba(15, 23, 42, 0.08)",
                            }}
                        >
                            <Table
                                size="small"
                                stickyHeader
                                sx={{
                                    width: "100%",
                                    tableLayout: "fixed",
                                    borderCollapse: "separate",
                                    borderSpacing: 0,
                                    "& th, & td": {
                                        px: 0.6,
                                        boxSizing: "border-box",
                                    },
                                    "& thead th": {
                                        borderRight: "1px solid rgba(255, 255, 255, 0.22)",
                                        borderBottom: "1px solid rgba(255, 255, 255, 0.25)",
                                    },
                                    "& thead th:last-of-type": {
                                        borderRight: "none",
                                    },
                                    "& tbody td": {
                                        borderRight: "1px solid #e2e8f0",
                                        borderBottom: "1px solid #cbd5e1",
                                    },
                                    "& tbody td:last-of-type": {
                                        borderRight: "none",
                                    },
                                }}
                            >
                                <TableHead>
                                    <TableRow>
                                        <TableCell
                                            colSpan={enabledExpandedColumns.length}
                                            sx={{
                                                bgcolor: themeNavy,
                                                color: "#fff",
                                                fontWeight: 700,
                                                textAlign: "center",
                                                py: 0.9,
                                                fontSize: "0.88rem",
                                                letterSpacing: "0.02em",
                                            }}
                                        >
                                            PRODUCTIONS ({filteredExpandedRows.length} Entries)
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        {enabledExpandedColumns.map((col) => {
                                            const isFilterable = col.key !== "sno";
                                            const isFilterActive = columnFilters[col.key] !== undefined;
                                            return (
                                                <TableCell
                                                    key={col.key}
                                                    align={col.align}
                                                    onClick={
                                                        isFilterable
                                                            ? (e) => handleHeaderFilterClick(e, col)
                                                            : undefined
                                                    }
                                                    sx={{
                                                        bgcolor: themeNavy,
                                                        color: "#fff",
                                                        fontWeight: 700,
                                                        fontSize: "0.69rem",
                                                        py: 0.7,
                                                        width: enabledExpandedColumns.length <= 17 ? col.width : undefined,
                                                        whiteSpace: "normal",
                                                        wordBreak: "break-word",
                                                        lineHeight: 1.2,
                                                        cursor: isFilterable ? "pointer" : "default",
                                                        userSelect: "none",
                                                        "&:hover": isFilterable
                                                            ? { bgcolor: "#1e40af" }
                                                            : undefined,
                                                    }}
                                                >
                                                    <Box
                                                        sx={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: 0.4,
                                                        }}
                                                    >
                                                        <span>{col.label}</span>
                                                        {isFilterable && isFilterActive && (
                                                            <FilterAltIcon
                                                                sx={{
                                                                    fontSize: 13,
                                                                    color: "#fde047",
                                                                }}
                                                            />
                                                        )}
                                                    </Box>
                                                </TableCell>
                                            );
                                        })}
                                    </TableRow>
                                </TableHead>

                                <TableBody>
                                    {paginatedExpandedRows.map((row, idx) => {
                                        const displaySno = (page - 1) * rowsPerPage + idx + 1;
                                        const hasNarration = Boolean(
                                            row.narration &&
                                            row.narration.trim() !== "" &&
                                            row.narration.trim() !== "-"
                                        );
                                        return (
                                            <React.Fragment key={row.id}>
                                                <TableRow
                                                    hover
                                                    onClick={() => handleRowClick(row)}
                                                    sx={{
                                                        cursor: "pointer",
                                                        bgcolor: idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                                                        "&:hover": { bgcolor: "#eff6ff" },
                                                        ...(hasNarration
                                                            ? {
                                                                "& td": {
                                                                    borderBottom: "none !important",
                                                                    pb: 0.3,
                                                                },
                                                            }
                                                            : {}),
                                                    }}
                                                >
                                                    {enabledExpandedColumns.map((col) => {
                                                        if (col.key === "sno") {
                                                            return (
                                                                <TableCell
                                                                    key={col.key}
                                                                    sx={{
                                                                        fontSize: "0.76rem",
                                                                        fontWeight: 600,
                                                                        whiteSpace: "nowrap",
                                                                        py: 0.8,
                                                                    }}
                                                                >
                                                                    {displaySno}
                                                                </TableCell>
                                                            );
                                                        }
                                                        if (col.key === "diff") {
                                                            return (
                                                                <TableCell
                                                                    key={col.key}
                                                                    align="right"
                                                                    sx={{
                                                                        fontSize: "0.76rem",
                                                                        fontWeight: 700,
                                                                        py: 0.8,
                                                                        whiteSpace: "nowrap",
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
                                                            );
                                                        }
                                                        if (col.key === "diffPercent") {
                                                            return (
                                                                <TableCell
                                                                    key={col.key}
                                                                    align="right"
                                                                    sx={{
                                                                        fontSize: "0.76rem",
                                                                        fontWeight: 600,
                                                                        py: 0.8,
                                                                        whiteSpace: "nowrap",
                                                                        color: row.diffPercent < 0 ? "#dc2626" : "#0f172a",
                                                                    }}
                                                                >
                                                                    {row.diffPercent}
                                                                </TableCell>
                                                            );
                                                        }
                                                        const rawVal = (row as any)[col.key];
                                                        return (
                                                            <TableCell
                                                                key={col.key}
                                                                align={col.align}
                                                                sx={{
                                                                    fontSize: "0.71rem",
                                                                    py: 0.65,
                                                                    fontWeight:
                                                                        col.key === "vchNo" ||
                                                                            col.key === "cTonnage" ||
                                                                            col.key === "pTonnage"
                                                                            ? 700
                                                                            : 400,
                                                                    color:
                                                                        col.key === "cTonnage" || col.key === "pTonnage"
                                                                            ? themeNavy
                                                                            : undefined,
                                                                    whiteSpace: "normal",
                                                                    wordBreak: "break-word",
                                                                }}
                                                            >
                                                                {rawVal !== undefined && rawVal !== null && String(rawVal) !== ""
                                                                    ? String(rawVal)
                                                                    : ""}
                                                            </TableCell>
                                                        );
                                                    })}
                                                </TableRow>

                                                {hasNarration && (
                                                    <TableRow
                                                        onClick={() => handleRowClick(row)}
                                                        sx={{
                                                            cursor: "pointer",
                                                            bgcolor: idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                                                            "&:hover": { bgcolor: "#eff6ff" },
                                                        }}
                                                    >
                                                        <TableCell
                                                            colSpan={enabledExpandedColumns.length}
                                                            sx={{
                                                                pt: 0,
                                                                pb: 0.6,
                                                                pl: 4,
                                                                fontSize: "0.71rem",
                                                                color: "#475569",
                                                                whiteSpace: "normal",
                                                                wordBreak: "break-word",
                                                                borderBottom: "1px solid #cbd5e1",
                                                            }}
                                                        >
                                                            <Box component="span" sx={{ fontWeight: 700, mr: 0.75, color: themeNavy }}>
                                                                *
                                                            </Box>
                                                            {row.narration}
                                                        </TableCell>
                                                    </TableRow>
                                                )}
                                            </React.Fragment>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </TableContainer>

                        <CommonPagination
                            totalRows={filteredExpandedRows.length}
                            page={page}
                            rowsPerPage={rowsPerPage}
                            onPageChange={setPage}
                            onRowsPerPageChange={(rows) => {
                                setRowsPerPage(rows);
                                setPage(1);
                            }}
                        />

                        <HeaderFilterMenu
                            anchorEl={filterAnchor}
                            open={Boolean(filterAnchor) && Boolean(activeFilterCol)}
                            onClose={() => {
                                setFilterAnchor(null);
                                setActiveFilterCol(null);
                            }}
                            columnKey={activeFilterCol?.key}
                            columnLabel={activeFilterCol?.label}
                            options={uniqueValuesForHeader}
                            rows={expandedRows}
                            columnFilters={columnFilters}
                            selectedValues={
                                activeFilterCol ? columnFilters[activeFilterCol.key] : undefined
                            }
                            onFilterChange={(selected) => {
                                if (activeFilterCol) {
                                    setColumnFilters((prev) => ({
                                        ...prev,
                                        [activeFilterCol.key]: selected,
                                    }));
                                    setPage(1);
                                }
                            }}
                        />

                        {/* Column Settings Menu */}
                        <Menu
                            anchorEl={settingsAnchor}
                            open={Boolean(settingsAnchor)}
                            onClose={() => setSettingsAnchor(null)}
                            PaperProps={{ sx: { width: 320, maxHeight: 500, p: 1.5 } }}
                        >
                            <Typography fontSize="0.78rem" fontWeight={700} color={themeNavy} mb={0.75}>
                                Enabled Columns ({expandedColumns.filter((c) => c.enabled).length})
                            </Typography>
                            <DndContext
                                sensors={sensors}
                                collisionDetection={closestCenter}
                                onDragEnd={({ active, over }) => {
                                    if (!over || active.id === over.id) return;
                                    setExpandedColumns((prev) => {
                                        const enabledList = prev
                                            .filter((c) => c.enabled)
                                            .sort((a, b) => a.order - b.order);
                                        const oldIdx = enabledList.findIndex((c) => c.key === active.id);
                                        const newIdx = enabledList.findIndex((c) => c.key === over.id);
                                        if (oldIdx === -1 || newIdx === -1) return prev;
                                        const reordered = arrayMove(enabledList, oldIdx, newIdx);
                                        return prev.map((c) => {
                                            const idx = reordered.findIndex((r) => r.key === c.key);
                                            return idx !== -1 ? { ...c, order: idx } : c;
                                        });
                                    });
                                }}
                            >
                                <SortableContext
                                    items={enabledExpandedColumns.map((c) => c.key)}
                                    strategy={verticalListSortingStrategy}
                                >
                                    {enabledExpandedColumns.map((col) => (
                                        <SortableColumnItem
                                            key={col.key}
                                            col={col}
                                            onToggle={(key) =>
                                                setExpandedColumns((prev) =>
                                                    prev.map((c) =>
                                                        c.key === key ? { ...c, enabled: false } : c
                                                    )
                                                )
                                            }
                                        />
                                    ))}
                                </SortableContext>
                            </DndContext>

                            <Typography fontSize="0.78rem" fontWeight={700} color="#64748b" mt={1.5} mb={0.5}>
                                Disabled Columns ({expandedColumns.filter((c) => !c.enabled).length})
                            </Typography>
                            <Box sx={{ maxHeight: 210, overflowY: "auto" }}>
                                {expandedColumns
                                    .filter((c) => !c.enabled)
                                    .map((col) => (
                                        <Box
                                            key={col.key}
                                            sx={{
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                py: 0.25,
                                                px: 0.5,
                                            }}
                                        >
                                            <Typography fontSize="0.76rem">{col.label}</Typography>
                                            <Switch
                                                size="small"
                                                checked={false}
                                                onChange={() =>
                                                    setExpandedColumns((prev) =>
                                                        prev.map((c) =>
                                                            c.key === col.key ? { ...c, enabled: true } : c
                                                        )
                                                    )
                                                }
                                            />
                                        </Box>
                                    ))}
                            </Box>
                        </Menu>
                    </Box>
                )}
            </Box>

            {/* Save / Edit Template Dialog */}
            <Dialog
                open={saveDialogOpen}
                onClose={() => setSaveDialogOpen(false)}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle sx={{ fontWeight: 700, color: "#1E3A8A", fontSize: "1rem" }}>
                    {isEditTemplate ? "Edit Template" : "Create Template"}
                </DialogTitle>
                <DialogContent>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1 }}>
                        <TextField
                            autoFocus
                            fullWidth
                            size="small"
                            label="Report Name"
                            value={reportName}
                            onChange={(e) => setReportName(e.target.value)}
                        />
                        <FormControlLabel
                            control={
                                <Checkbox
                                    size="small"
                                    checked={isMobileTemplate}
                                    onChange={(e) => setIsMobileTemplate(e.target.checked)}
                                />
                            }
                            label="Mobile"
                            sx={{ m: 0, whiteSpace: "nowrap" }}
                        />
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setSaveDialogOpen(false)} color="inherit" size="small">
                        Cancel
                    </Button>
                    <Button
                        variant="contained"
                        size="small"
                        onClick={handleQuickSave}
                        sx={{ bgcolor: "#1E3A8A" }}
                    >
                        {isEditTemplate ? "Update" : "Save"}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* ================= 3. ITEM DETAILS & STAFF INFO POPUP ================= */}
            <Dialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                maxWidth={false}
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: 2,
                        minHeight: 650,
                        height: "92vh",
                        maxHeight: "92vh",
                        width: "96vw",
                        maxWidth: 1460,
                        display: "flex",
                        flexDirection: "column",
                    },
                }}
            >
                <DialogTitle
                    sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 1.5,
                        bgcolor: "#f8fafc",
                        py: 1.2,
                        borderBottom: borderStyle,
                    }}
                >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <BadgeOutlinedIcon sx={{ color: themeNavy }} />
                        <Typography sx={{ fontWeight: 800, color: themeNavy, fontSize: "1rem" }}>
                            {popupTab === "items" ? "Item Details" : "Staff Info Details"}: {selectedEntry?.vchNo} ({selectedEntry?.voucher})
                        </Typography>
                    </Box>

                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                        <ToggleButtonGroup
                            size="small"
                            exclusive
                            value={popupTab}
                            onChange={(_, val) => {
                                if (val) setPopupTab(val);
                            }}
                            sx={{
                                bgcolor: "#e2e8f0",
                                borderRadius: 1.5,
                                p: 0.3,
                                "& .MuiToggleButton-root": {
                                    textTransform: "none",
                                    fontWeight: 700,
                                    fontSize: "0.78rem",
                                    px: 1.75,
                                    py: 0.45,
                                    border: "none",
                                    borderRadius: "6px !important",
                                    color: "#475569",
                                    "&.Mui-selected": {
                                        bgcolor: themeNavy,
                                        color: "#ffffff",
                                        "&:hover": { bgcolor: "#1e40af" },
                                    },
                                },
                            }}
                        >
                            <ToggleButton value="items">Item Details</ToggleButton>
                            <ToggleButton value="staff">Staff Info</ToggleButton>
                        </ToggleButtonGroup>

                        <IconButton size="small" aria-label="Close" onClick={() => setDialogOpen(false)}>
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </Box>
                </DialogTitle>

                <DialogContent
                    sx={{
                        p: 2.5,
                        pt: "24px !important",
                        bgcolor: "#f1f5f9",
                        flex: 1,
                        minHeight: 0,
                        display: "flex",
                        flexDirection: "column",
                    }}
                >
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
                    ) : popupTab === "items" ? (
                        <Paper
                            sx={{
                                border: borderStyle,
                                borderRadius: 1.5,
                                overflow: "hidden",
                                bgcolor: "#ffffff",
                                flex: 1,
                                minHeight: 0,
                                display: "flex",
                                flexDirection: "column",
                            }}
                        >
                            <TableContainer sx={{ flex: 1, minHeight: 0 }}>
                                <Table
                                    size="small"
                                    stickyHeader
                                    sx={{
                                        "& thead tr:first-of-type th": {
                                            bgcolor: themeNavy,
                                            color: "#ffffff",
                                            fontWeight: 700,
                                            fontSize: "0.76rem",
                                            py: 0.9,
                                            borderRight: "1px solid rgba(255, 255, 255, 0.22)",
                                            top: 0,
                                            zIndex: 3,
                                        },
                                        "& thead tr:first-of-type th:last-of-type": {
                                            borderRight: "none",
                                        },
                                        "& thead tr:nth-of-type(2) th": {
                                            bgcolor: "#eff6ff",
                                            color: themeNavy,
                                            fontWeight: 800,
                                            fontSize: "0.78rem",
                                            py: 0.75,
                                            borderRight: "1px solid #cbd5e1",
                                            borderBottom: "2px solid #94a3b8",
                                            top: 34,
                                            zIndex: 2,
                                        },
                                        "& thead tr:nth-of-type(2) th:last-of-type": {
                                            borderRight: "none",
                                        },
                                        "& tbody td": {
                                            fontSize: "0.78rem",
                                            py: 0.75,
                                            borderRight: "1px solid #e2e8f0",
                                            borderBottom: "1px solid #cbd5e1",
                                        },
                                        "& tbody td:last-of-type": {
                                            borderRight: "none",
                                        },
                                    }}
                                >
                                    <TableHead>
                                        <TableRow>
                                            <TableCell align="center" sx={{ width: 52 }}>#</TableCell>
                                            <TableCell>Consumption</TableCell>
                                            <TableCell>From</TableCell>
                                            <TableCell align="right">C.Tonnage</TableCell>
                                            <TableCell>Productions</TableCell>
                                            <TableCell>To</TableCell>
                                            <TableCell align="right">P.Tonnage</TableCell>
                                            <TableCell>Staff Involved</TableCell>
                                        </TableRow>
                                        {selectedEntry && selectedEntry.items.length > 0 && (
                                            <TableRow>
                                                <TableCell colSpan={3}>
                                                    Total ({selectedEntry.items.length} Rows)
                                                </TableCell>
                                                <TableCell align="right">
                                                    {selectedEntry.cTonnage}
                                                </TableCell>
                                                <TableCell colSpan={2} />
                                                <TableCell align="right">
                                                    {selectedEntry.pTonnage}
                                                </TableCell>
                                                <TableCell />
                                            </TableRow>
                                        )}
                                    </TableHead>
                                    <TableBody>
                                        {!selectedEntry || selectedEntry.items.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={8} align="center" sx={{ py: 4, color: "#64748b" }}>
                                                    No item details available.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            selectedEntry.items.map((item, itemIdx) => (
                                                <TableRow
                                                    key={itemIdx}
                                                    hover
                                                    sx={{
                                                        bgcolor: itemIdx % 2 === 0 ? "#ffffff" : "#f8fafc",
                                                        "&:hover": { bgcolor: "#eff6ff" },
                                                    }}
                                                >
                                                    <TableCell align="center" sx={{ fontWeight: 600, color: "#64748b" }}>
                                                        {itemIdx + 1}
                                                    </TableCell>
                                                    <TableCell>{item.consumption || ""}</TableCell>
                                                    <TableCell>{item.from || ""}</TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 700, color: themeNavy }}>
                                                        {item.cTonnage !== undefined && item.cTonnage !== ""
                                                            ? item.cTonnage
                                                            : ""}
                                                    </TableCell>
                                                    <TableCell>{item.productions || ""}</TableCell>
                                                    <TableCell>{item.to || ""}</TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 700, color: themeNavy }}>
                                                        {item.pTonnage !== undefined && item.pTonnage !== ""
                                                            ? item.pTonnage
                                                            : ""}
                                                    </TableCell>
                                                    <TableCell sx={{ fontWeight: 600 }}>
                                                        {item.staffInvolved || ""}
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Paper>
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
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default ConversionReport;
