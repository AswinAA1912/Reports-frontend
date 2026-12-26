import React, { useState, useEffect, useMemo, useCallback } from "react";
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
    ToggleButton,
    ToggleButtonGroup,
    Chip,
    Alert,
    Menu,
    Switch,
    Tooltip,
    Collapse,
    TextField,
    Checkbox,
    FormControlLabel,
} from "@mui/material";
import { toast } from "react-toastify";
import { SettingsService } from "../../services/reportSettings.services";
import { resolveCanonicalParentName } from "../../utils/reportParentRegistry";
import CloseIcon from "@mui/icons-material/Close";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import FilterListIcon from "@mui/icons-material/FilterList";
import SettingsIcon from "@mui/icons-material/Settings";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { DndContext, closestCenter } from "@dnd-kit/core";
import {
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
    arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import dayjs from "dayjs";
import PageHeader, { ToggleMode } from "../../Layout/PageHeader";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import { HeaderFilterMenu } from "../../Components/HeaderFilterMenu";
import { NumericalFilterMenu } from "../../Components/NumericalFilterMenu";
import { SortableHeaderLabel } from "../../Components/SortableHeaderLabel";
import CommonPagination from "../../Components/CommonPagination";
import { useNumericalFilter } from "../../hooks/useNumericalFilter";
import { exportToPDF } from "../../utils/exportToPDF";
import { exportToExcel } from "../../utils/exportToExcel";
import {
    TripwiseReportService,
    TripDetailedDatasets,
    TripSheetExpandedRow,
    TripOverviewMetrics,
    DeliveryChallanData,
    StaffAndAssetData,
    buildTripwiseReportData,
    buildDeliveryChallanFromTrip,
    buildStaffAndAssetFromTrip,
    getTripwiseStaffCategoryColumnKey,
    isTripwiseStaffCategoryColumnKey,
} from "../../services/tripwiseReport.service";

const formatNumber = (value: number, maxDecimals = 2): string =>
    Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: maxDecimals > 0 && value % 1 !== 0 ? 2 : 0,
        maximumFractionDigits: maxDecimals,
    });

const formatCurrency = (value: number): string =>
    Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

interface TripwiseExpandedColumn {
    key: string;
    label: string;
    width: string;
    minWidth: number;
    align: "left" | "center" | "right";
    enabled: boolean;
    order: number;
    numeric?: boolean;
}

const DEFAULT_FIXED_COL_KEYS = new Set([
    "sno",
    "date",
    "type",
    "tripType",
    "billType",
    "driverName",
    "tripNo",
    "staffNamesDisplay",
    "noOfStops",
    "vehicleNo",
    "totalKgs",
    "startTime",
    "endTime",
    "duration",
    "startKms",
    "endKms",
    "distance",
]);

const INITIAL_EXPANDED_COLUMNS: TripwiseExpandedColumn[] = [
    { key: "sno", label: "S.No", width: "3%", minWidth: 46, align: "left", enabled: true, order: 0 },
    { key: "date", label: "Date", width: "5.5%", minWidth: 92, align: "left", enabled: true, order: 1 },
    { key: "type", label: "Type", width: "4.5%", minWidth: 74, align: "left", enabled: true, order: 2 },
    { key: "tripType", label: "Trip Type", width: "5.5%", minWidth: 90, align: "left", enabled: true, order: 3 },
    { key: "billType", label: "Bill Type", width: "8%", minWidth: 130, align: "left", enabled: true, order: 4 },
    { key: "driverName", label: "Driver Name", width: "7.5%", minWidth: 115, align: "left", enabled: true, order: 5 },
    { key: "tripNo", label: "Trip No", width: "4.5%", minWidth: 68, align: "center", enabled: true, order: 6 },
    { key: "staffNamesDisplay", label: "Staff Inv.", width: "10.5%", minWidth: 140, align: "left", enabled: true, order: 7 },
    { key: "noOfStops", label: "No Of Stops", width: "5%", minWidth: 90, align: "center", enabled: true, order: 8, numeric: true },
    { key: "vehicleNo", label: "Vehicle", width: "9.5%", minWidth: 135, align: "left", enabled: true, order: 9 },
    { key: "totalKgs", label: "Total Kgs", width: "6.5%", minWidth: 90, align: "right", enabled: true, order: 10, numeric: true },
    { key: "startTime", label: "Start Time", width: "5.5%", minWidth: 86, align: "center", enabled: true, order: 11 },
    { key: "endTime", label: "End Time", width: "5.5%", minWidth: 86, align: "center", enabled: true, order: 12 },
    { key: "duration", label: "Duration", width: "4.5%", minWidth: 74, align: "center", enabled: true, order: 13 },
    { key: "startKms", label: "Start Kms", width: "5%", minWidth: 78, align: "center", enabled: true, order: 14 },
    { key: "endKms", label: "End Kms", width: "5%", minWidth: 76, align: "center", enabled: true, order: 15 },
    { key: "distance", label: "Distance", width: "5.5%", minWidth: 78, align: "center", enabled: true, order: 16 },
    { key: "invNo", label: "Inv. No", width: "10%", minWidth: 140, align: "left", enabled: false, order: 17 },
    { key: "voucherType", label: "Voucher Type", width: "10%", minWidth: 140, align: "left", enabled: false, order: 18 },
    { key: "godownName", label: "Godown", width: "12%", minWidth: 160, align: "left", enabled: false, order: 19 },
    { key: "staffInvolved", label: "Staff Count", width: "6%", minWidth: 95, align: "center", enabled: false, order: 20, numeric: true },
    { key: "totalAmount", label: "Total Amount", width: "9%", minWidth: 115, align: "right", enabled: false, order: 21, numeric: true },
    { key: "narration", label: "Narration", width: "14%", minWidth: 190, align: "left", enabled: false, order: 22 },
    { key: "createdBy", label: "Created By", width: "9%", minWidth: 120, align: "left", enabled: false, order: 23 },
];

const SKIPPED_DYNAMIC_TRIP_KEYS = new Set([
    "id",
    "transId",
    "sNo",
    "sno",
    "date",
    "type",
    "tripType",
    "billType",
    "driverName",
    "tripNo",
    "staffInvolved",
    "staffDetails",
    "staffNames",
    "staffNamesDisplay",
    "staffSummary",
    "noOfStops",
    "vehicleNo",
    "totalKgs",
    "totalActKgs",
    "totalAmount",
    "itemCount",
    "startTime",
    "endTime",
    "duration",
    "durationMinutes",
    "startKms",
    "endKms",
    "distance",
    "numericDistance",
    "cost",
    "godownName",
    "fromGodown",
    "toGodown",
    "narration",
    "createdBy",
    "invNo",
    "voucherType",
    "rawItems",
    // Exact raw API aliases already mapped to curated base columns above
    "Stock_Journal_date",
    "Trip_type",
    "Bill_type",
    "BillType",
    "Trip_No",
    "Vehicle_No",
    "Inv_no",
    "Stock_Journal_Voucher_type",
    "Godown_Name",
    "FROM_Godown",
    "To_Godown",
    "TO_Godown",
    "No_of_Stops",
    "Narration",
    "Created_By",
    "Qty",
    "Amt",
    "StartTime",
    "EndTime",
    "Trip_ST_KM",
    "Trip_EN_KM",
    "Trip_Tot_Kms",
]);

const generateTripwiseExpandedColumns = (
    rows: TripSheetExpandedRow[],
    staffCategories: string[] = []
): TripwiseExpandedColumn[] => {
    const existingKeys = new Set(INITIAL_EXPANDED_COLUMNS.map((c) => c.key));

    const staffCatCols: TripwiseExpandedColumn[] = [];
    staffCategories.forEach((cat) => {
        const key = getTripwiseStaffCategoryColumnKey(cat);
        if (existingKeys.has(key)) return;
        existingKeys.add(key);
        staffCatCols.push({
            key,
            label: cat,
            width: "10%",
            minWidth: 130,
            align: "left",
            enabled: false,
            order: INITIAL_EXPANDED_COLUMNS.length + staffCatCols.length,
        });
    });

    const dynamicApiCols: TripwiseExpandedColumn[] = [];
    rows.forEach((row) => {
        if (!row || typeof row !== "object") return;
        Object.entries(row).forEach(([key, val]) => {
            if (
                SKIPPED_DYNAMIC_TRIP_KEYS.has(key) ||
                existingKeys.has(key) ||
                isTripwiseStaffCategoryColumnKey(key)
            ) {
                return;
            }
            if (val !== null && typeof val === "object") return;
            existingKeys.add(key);
            const isIdLike = /(^|_)Id$/i.test(key) || key === "Created_By";
            const isNum = !isIdLike && typeof val === "number";
            const formattedLabel =
                key === "BillType"
                    ? "BillType"
                    : key
                        .replace(/_/g, " ")
                        .replace(/\b\w/g, (c) => c.toUpperCase());
            dynamicApiCols.push({
                key,
                label: formattedLabel,
                width: "10%",
                minWidth: isNum ? 105 : 140,
                align: isNum ? "right" : "left",
                enabled: false,
                order:
                    INITIAL_EXPANDED_COLUMNS.length +
                    staffCatCols.length +
                    dynamicApiCols.length,
                numeric: isNum,
            });
        });
    });

    return [...INITIAL_EXPANDED_COLUMNS, ...staffCatCols, ...dynamicApiCols];
};

const mergeTripwiseExpandedColumns = (
    generatedCols: TripwiseExpandedColumn[],
    currentCols: TripwiseExpandedColumn[]
): TripwiseExpandedColumn[] => {
    return generatedCols.map((col) => {
        const existing = currentCols.find((c) => c.key === col.key);
        return existing
            ? {
                ...col,
                enabled: existing.enabled,
                order: existing.order,
            }
            : col;
    });
};

const SortableColumnItem: React.FC<{
    column: TripwiseExpandedColumn;
    showFilter: boolean;
    onToggle: (key: string) => void;
}> = ({ column, showFilter, onToggle }) => {
    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
        id: column.key,
    });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
    };

    return (
        <Box
            ref={setNodeRef}
            style={style}
            display="flex"
            alignItems="center"
            gap={1}
            px={1}
            mb={0.8}
        >
            <IconButton
                size="small"
                {...listeners}
                {...attributes}
                sx={{ cursor: "grab" }}
                aria-label={`Reorder ${column.label}`}
            >
                <DragIndicatorIcon fontSize="small" />
            </IconButton>

            <Box display="flex" alignItems="center" gap={0.8} sx={{ flex: 1 }}>
                <Typography fontSize="0.75rem">{column.label}</Typography>
                {showFilter && (
                    <Tooltip title="Header filter enabled">
                        <FilterAltIcon fontSize="small" color="action" />
                    </Tooltip>
                )}
            </Box>

            <Switch
                size="medium"
                checked={column.enabled}
                disabled={column.key === "sno"}
                onChange={() => onToggle(column.key)}
                sx={{
                    "& .MuiSwitch-switchBase.Mui-checked": {
                        color: "#1E3A8A",
                    },
                    "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track": {
                        backgroundColor: "#b5b9c4",
                    },
                    "& .MuiSwitch-track": {
                        backgroundColor: "#CBD5E1",
                    },
                }}
            />
        </Box>
    );
};

const TripwiseReport: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");

    // Toggle Mode: Abstract or Expanded
    const [toggleMode, setToggleMode] = useState<ToggleMode>("Abstract");

    // Expanded Columns State (only the 15 requested columns enabled initially)
    const [expandedColumns, setExpandedColumns] = useState<TripwiseExpandedColumn[]>(
        INITIAL_EXPANDED_COLUMNS
    );
    const [settingsAnchor, setSettingsAnchor] = useState<null | HTMLElement>(null);

    // Template States
    const [saveDialogOpen, setSaveDialogOpen] = useState<boolean>(false);
    const [reportName, setReportName] = useState<string>("");
    const [isMobileTemplate, setIsMobileTemplate] = useState<boolean>(false);
    const [parentReportName, setParentReportName] = useState<string>("TRIPWISE REPORT");
    const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
    const [isEditTemplate, setIsEditTemplate] = useState<boolean>(false);
    const [templateConfig, setTemplateConfig] = useState<any[] | null>(null);

    // Pagination States for Expanded View
    const [page, setPage] = useState<number>(1);
    const [rowsPerPage, setRowsPerPage] = useState<number>(100);

    // Abstract Overview Accordion States
    const [overallOverviewExpanded, setOverallOverviewExpanded] = useState<boolean>(true);
    const [inventoryOverviewExpanded, setInventoryOverviewExpanded] = useState<boolean>(false);
    const [salesOverviewExpanded, setSalesOverviewExpanded] = useState<boolean>(false);

    // Filter Drawer States (Day-wise default: today -> today)
    const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
    const [fromDate, setFromDate] = useState<string>(today);
    const [toDate, setToDate] = useState<string>(today);
    const [tempFromDate, setTempFromDate] = useState<string>(today);
    const [tempToDate, setTempToDate] = useState<string>(today);
    const [selectedGodown, setSelectedGodown] = useState<string>("All Godown");
    const [tempGodown, setTempGodown] = useState<string>("All Godown");

    // Header Filter States for Expanded View
    const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({});
    const [headerFilterAnchor, setHeaderFilterAnchor] = useState<null | HTMLElement>(null);
    const [activeHeaderKey, setActiveHeaderKey] = useState<string | null>(null);
    const [activeHeaderLabel, setActiveHeaderLabel] = useState<string>("");
    const [headerDateFrom, setHeaderDateFrom] = useState<string>(today);
    const [headerDateTo, setHeaderDateTo] = useState<string>(today);

    // Raw API Datasets & Status
    const [loading, setLoading] = useState<boolean>(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [godownMasterNames, setGodownMasterNames] = useState<string[]>([]);
    const [datasets, setDatasets] = useState<TripDetailedDatasets>({
        TripDetails: [],
        StaffInfo: [],
    });

    // Modal Popup State for Row Click
    const [selectedTrip, setSelectedTrip] = useState<TripSheetExpandedRow | null>(null);
    const [dialogOpen, setDialogOpen] = useState<boolean>(false);
    const [popupTab, setPopupTab] = useState<"challan" | "staff">("challan");
    const [challanData, setChallanData] = useState<DeliveryChallanData | null>(null);
    const [challanLoading, setChallanLoading] = useState<boolean>(false);
    const [staffData, setStaffData] = useState<StaffAndAssetData | null>(null);

    const loadReportData = useCallback(async () => {
        setLoading(true);
        setErrorMessage(null);
        try {
            const responseData = await TripwiseReportService.getTripDetailedReport({
                Fromdate: fromDate,
                Todate: toDate,
            });
            setDatasets(responseData);
        } catch (err: any) {
            console.error("Failed to load tripwise data:", err);
            setDatasets({ TripDetails: [], StaffInfo: [] });
            setErrorMessage(
                err?.response?.data?.message ||
                err?.message ||
                "Failed to load Trip Detailed Report data."
            );
        } finally {
            setLoading(false);
        }
    }, [fromDate, toDate]);

    useEffect(() => {
        loadReportData();
    }, [loadReportData]);

    useEffect(() => {
        let active = true;
        TripwiseReportService.getGodownMaster()
            .then((names) => {
                if (active) setGodownMasterNames(names);
            })
            .catch((err) => {
                console.error("Failed to load godown masters:", err);
            });
        return () => {
            active = false;
        };
    }, []);

    const { abstractMetrics, expandedRows, godownOptions, staffCategories } = useMemo(
        () => buildTripwiseReportData(datasets, selectedGodown),
        [datasets, selectedGodown]
    );

    const applyTemplateCols = useCallback(
        (cols: TripwiseExpandedColumn[], tmplCols: any[] | null): TripwiseExpandedColumn[] => {
            if (!tmplCols || tmplCols.length === 0) return cols;
            const tmplMap = new Map<string, any>();
            tmplCols.forEach((tc: any) => {
                const k = tc.key || tc.Field_Name;
                if (k) tmplMap.set(k, tc);
            });
            return cols.map((col, idx) => {
                const tc = tmplMap.get(col.key);
                if (!tc) {
                    return { ...col, enabled: false, order: idx + tmplCols.length };
                }
                return {
                    ...col,
                    enabled: tc.enabled === true || Number(tc.enabled) === 1,
                    order: tc.order !== undefined ? Number(tc.order) : idx,
                };
            });
        },
        []
    );

    useEffect(() => {
        const generated = generateTripwiseExpandedColumns(expandedRows, staffCategories);
        setExpandedColumns((prev) => {
            const merged = mergeTripwiseExpandedColumns(generated, prev);
            return templateConfig ? applyTemplateCols(merged, templateConfig) : merged;
        });
    }, [expandedRows, staffCategories, templateConfig, applyTemplateCols]);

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
            const generated = generateTripwiseExpandedColumns(expandedRows, staffCategories);
            setExpandedColumns(applyTemplateCols(generated, templateCols));

            const rawPreset = info?.Preset_Config;
            if (rawPreset) {
                try {
                    const parsed = typeof rawPreset === "string" ? JSON.parse(rawPreset) : rawPreset;
                    if (parsed?.selectedGodown) {
                        setSelectedGodown(parsed.selectedGodown);
                        setTempGodown(parsed.selectedGodown);
                    }
                    if (parsed?.columnFilters && typeof parsed.columnFilters === "object") {
                        setColumnFilters(parsed.columnFilters);
                    }
                    if (parsed?.rangeFilter && typeof parsed.rangeFilter === "object") {
                        setNumRangeFilter(parsed.rangeFilter);
                    }
                } catch {
                    // ignore invalid preset JSON
                }
            }
        } catch (err) {
            console.error("Failed to load template:", err);
            toast.error("Failed to load template");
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
        setSelectedGodown("All Godown");
        setTempGodown("All Godown");
        setColumnFilters({});
        setNumRangeFilter({});
        const generated = generateTripwiseExpandedColumns(expandedRows, staffCategories);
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
                dataType: c.numeric ? "decimal" : "nvarchar",
            }));

            const presetConfig = {
                selectedGodown,
                columnFilters,
                rangeFilter: numRangeFilter,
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
                    abstractSP: "externalAPI/tripDetailedReport",
                    expandedSP: "externalAPI/tripDetailedReport",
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

    const godownDropdownOptions = useMemo(() => {
        const merged = new Set<string>();
        godownMasterNames.forEach((g) => {
            if (g && g !== "All Godown") merged.add(g);
        });
        godownOptions.forEach((g) => {
            if (g && g !== "All Godown") merged.add(g);
        });
        return [
            { label: "All Godown", value: "" },
            ...Array.from(merged)
                .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
                .map((name) => ({ label: name, value: name })),
        ];
    }, [godownMasterNames, godownOptions]);

    const columnFilteredRows = useMemo(() => {
        const activeEntries = Object.entries(columnFilters);
        if (activeEntries.length === 0) return expandedRows;
        return expandedRows.filter((row) =>
            activeEntries.every(([key, selected]) => {
                if (key === "staffNamesDisplay") {
                    if (selected.length === 0) return false;
                    if (row.staffNames.length === 0) return selected.includes("-");
                    return row.staffNames.some((name) => selected.includes(name));
                }
                const rawVal = (row as any)[key];
                const cellVal =
                    rawVal === undefined || rawVal === null || String(rawVal).trim() === ""
                        ? "-"
                        : String(rawVal);
                return selected.includes(cellVal);
            })
        );
    }, [expandedRows, columnFilters]);

    const enabledExpandedColumns = useMemo(
        () =>
            expandedColumns
                .filter((c) => c.enabled)
                .sort((a, b) => a.order - b.order),
        [expandedColumns]
    );

    const useFixedTableLayout = useMemo(
        () =>
            enabledExpandedColumns.length <= 17 &&
            enabledExpandedColumns.every((c) => DEFAULT_FIXED_COL_KEYS.has(c.key)),
        [enabledExpandedColumns]
    );

    const numericColumnKeys = useMemo(
        () => expandedColumns.filter((c) => c.numeric).map((c) => c.key),
        [expandedColumns]
    );

    const {
        sortConfig: numSortConfig,
        rangeFilter: numRangeFilter,
        setRangeFilter: setNumRangeFilter,
        filterAnchor: numFilterAnchor,
        setFilterAnchor: setNumFilterAnchor,
        activeHeader: numActiveHeader,
        getMinMax: getNumMinMax,
        handleSort: handleNumSort,
        openFilter: openNumFilter,
        clearRangeFilter: clearNumRangeFilter,
        filteredAndSortedData: filteredExpandedRows,
    } = useNumericalFilter(columnFilteredRows, numericColumnKeys);

    useEffect(() => {
        setPage(1);
    }, [fromDate, toDate, selectedGodown, columnFilters, numRangeFilter]);

    const paginatedExpandedRows = useMemo(() => {
        const startIndex = (page - 1) * rowsPerPage;
        return filteredExpandedRows.slice(startIndex, startIndex + rowsPerPage);
    }, [filteredExpandedRows, page, rowsPerPage]);

    const headerFilterOptions = useMemo(() => {
        if (!activeHeaderKey || activeHeaderKey === "date") return [];
        const activeOthers = Object.entries(columnFilters).filter(
            ([k, vals]) => k !== activeHeaderKey && Array.isArray(vals)
        );
        const filteredRows = activeOthers.length === 0
            ? expandedRows
            : expandedRows.filter((row) =>
                  activeOthers.every(([k, vals]) => {
                      if (k === "staffNamesDisplay") {
                          if (row.staffNames.length === 0) return vals!.includes("-");
                          return row.staffNames.some((n) => vals!.includes(n));
                      }
                      const rawVal = (row as any)[k];
                      const val =
                          rawVal === undefined || rawVal === null || String(rawVal).trim() === ""
                              ? "-"
                              : String(rawVal);
                      return vals!.includes(val);
                  })
              );

        const set = new Set<string>();
        filteredRows.forEach((row) => {
            if (activeHeaderKey === "staffNamesDisplay") {
                if (row.staffNames.length === 0) {
                    set.add("-");
                } else {
                    row.staffNames.forEach((n) => set.add(n));
                }
            } else {
                const rawVal = (row as any)[activeHeaderKey];
                const val =
                    rawVal === undefined || rawVal === null || String(rawVal).trim() === ""
                        ? "-"
                        : String(rawVal);
                set.add(val);
            }
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
    }, [expandedRows, activeHeaderKey, columnFilters]);

    const handleOpenHeaderFilter = (
        e: React.MouseEvent<HTMLElement>,
        key: string,
        label: string
    ) => {
        setActiveHeaderKey(key);
        setActiveHeaderLabel(label);
        if (key === "date") {
            setHeaderDateFrom(fromDate);
            setHeaderDateTo(toDate);
        }
        setHeaderFilterAnchor(e.currentTarget);
    };

    const handleRowClick = async (row: TripSheetExpandedRow) => {
        setSelectedTrip(row);
        setChallanData(buildDeliveryChallanFromTrip(row));
        setStaffData(buildStaffAndAssetFromTrip(row));
        setPopupTab("challan");
        setDialogOpen(true);

        const tripIdParam = row.transId || row.id;
        if (!tripIdParam) return;
        setChallanLoading(true);
        try {
            const challanDataset = await TripwiseReportService.getTripDetailedChallan(tripIdParam);
            if (challanDataset?.TripDetails && challanDataset.TripDetails.length > 0) {
                setChallanData(buildDeliveryChallanFromTrip(row, challanDataset));
            }
        } catch (err) {
            console.error("Failed to load tripDetailedChallan:", err);
        } finally {
            setChallanLoading(false);
        }
    };

    const handleApplyFilters = () => {
        setFromDate(tempFromDate);
        setToDate(tempToDate);
        setSelectedGodown(tempGodown);
        setDrawerOpen(false);
    };

    const buildOverviewExportRows = (label: string, m: TripOverviewMetrics): any[][] => [
        [label, m.totalTrips, `${formatNumber(m.totalTonnage)} kg`],
        ["  Total Trips", "-", m.totalTrips],
        ["  Total Trip Tonnage", "-", `${formatNumber(m.totalTonnage)} kg`],
        ["  Total Stock Value", "-", `Rs. ${formatCurrency(m.totalAmount)}`],
        [
            "  Total Distance",
            "-",
            m.totalDistanceKm > 0 ? `${formatNumber(m.totalDistanceKm)} km` : "0 km",
        ],
        [
            "  Total Staff Involved",
            "-",
            `${m.totalStaffInvolved}${m.totalStaffAssignments > 0 ? ` (${m.totalStaffAssignments} entries)` : ""
            }`,
        ],
        ["  Total Durations (Sum)", "-", m.totalDuration],
        ["  Total Trip Cost", "-", m.totalTripCost],
        ["  Average Cost per Tonnage", "-", m.averageCostPerTonnage],
    ];

    const buildAbstractExportData = () => {
        const headers = ["Metric", "Trips", "Value / Tonnage"];
        const rows: any[][] = [
            [
                "Inventory Trip Sheet Tonnage",
                abstractMetrics.inventoryTrips,
                `${formatNumber(abstractMetrics.inventoryTripSheetTonnage)} kg`,
            ],
            [
                "Material Inwards",
                abstractMetrics.materialInwardsTrips,
                `${formatNumber(abstractMetrics.materialInwardsTonnage)} kg`,
            ],
            [
                "Other Godown",
                abstractMetrics.otherGodownTrips,
                `${formatNumber(abstractMetrics.otherGodownTonnage)} kg`,
            ],
            [
                "Sales Trip Sheet Tonnage",
                abstractMetrics.salesTrips,
                `${formatNumber(abstractMetrics.salesTripSheetTonnage)} kg`,
            ],
            [
                "Total Tonnage",
                abstractMetrics.totalTrips,
                `${formatNumber(abstractMetrics.totalTonnage)} kg`,
            ],
            ...buildOverviewExportRows(
                "Overall Trip Overview",
                abstractMetrics.overallOverview
            ),
            ...buildOverviewExportRows(
                "Inventory Trip Overview",
                abstractMetrics.inventoryOverview
            ),
            ...buildOverviewExportRows("Sales Trip Overview", abstractMetrics.salesOverview),
        ];
        return { headers, rows };
    };

    const buildExpandedExportData = () => {
        const headers = enabledExpandedColumns.map((col) => col.label);
        const rows = filteredExpandedRows.map((row, idx) =>
            enabledExpandedColumns.map((col) => {
                if (col.key === "sno") return idx + 1;
                if (col.key === "totalKgs") return formatNumber(row.totalKgs);
                if (col.key === "totalAmount") return formatCurrency(row.totalAmount);
                return (row as any)[col.key] ?? "-";
            })
        );
        return { headers, rows };
    };

    const handleExportExcel = () => {
        if (toggleMode === "Abstract") {
            const { headers, rows } = buildAbstractExportData();
            exportToExcel(`Tripwise Report Abstract (${fromDate} to ${toDate})`, headers, rows);
            return;
        }
        const { headers, rows } = buildExpandedExportData();
        exportToExcel(`Tripwise Report Expanded (${fromDate} to ${toDate})`, headers, rows);
    };

    const handleExportPDF = async () => {
        if (toggleMode === "Abstract") {
            const { headers, rows } = buildAbstractExportData();
            await exportToPDF(`Tripwise Report Abstract (${fromDate} to ${toDate})`, headers, rows);
            return;
        }
        const { headers, rows } = buildExpandedExportData();
        await exportToPDF(`Tripwise Report Expanded (${fromDate} to ${toDate})`, headers, rows);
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
            {/* Header with Abstract / Expanded toggle, Export PDF/Excel & Column Settings */}
            <PageHeader
                toggleMode={toggleMode}
                onToggleChange={(mode: ToggleMode) => setToggleMode(mode)}
                abstractLabel="Abstract"
                expandedLabel="Expanded"
                parentReportName="TRIPWISE REPORT"
                onExportPDF={handleExportPDF}
                onExportExcel={handleExportExcel}
                onReportChange={(template) => {
                    if (!template || !template.Report_Id) {
                        handleClearTemplate();
                        return;
                    }
                    setIsEditTemplate(true);
                    setSelectedTemplateId(template.Report_Id);
                    setReportName(template.Report_Name || "");
                    setIsMobileTemplate(
                        template.Mobile === 1 ||
                        template.Mobile === true ||
                        template.mobile === 1 ||
                        template.mobile === true
                    );
                    loadTemplate(template.Report_Id, template.Report_Name || "");
                }}
                onQuickSave={(parentName) => {
                    setParentReportName(parentName || "TRIPWISE REPORT");
                    if (!selectedTemplateId) {
                        setReportName("");
                        setIsMobileTemplate(false);
                    }
                    setSaveDialogOpen(true);
                }}
                settingsSlot={
                    toggleMode === "Expanded" ? (
                        <Tooltip title="Column Settings">
                            <IconButton
                                size="small"
                                aria-label="Column Settings"
                                onClick={(e) => setSettingsAnchor(e.currentTarget)}
                                sx={{
                                    height: 24,
                                    width: 24,
                                    backgroundColor: "#fff",
                                    borderRadius: 0.5,
                                }}
                            >
                                <SettingsIcon sx={{ fontSize: 18 }} />
                            </IconButton>
                        </Tooltip>
                    ) : undefined
                }
            />

            {/* Filter Drawer with From Date, To Date & Searchable Godown Master Dropdown */}
            <ReportFilterDrawer
                open={drawerOpen}
                onToggle={() => {
                    setDrawerOpen((prev) => {
                        if (!prev) {
                            setTempFromDate(fromDate);
                            setTempToDate(toDate);
                            setTempGodown(selectedGodown);
                        }
                        return !prev;
                    });
                }}
                onClose={() => setDrawerOpen(false)}
                fromDate={tempFromDate}
                onFromDateChange={setTempFromDate}
                toDate={tempToDate}
                onToDateChange={setTempToDate}
                dropdownLabel="Godown Filter"
                dropdownValue={tempGodown === "All Godown" ? "" : tempGodown}
                dropdownOptions={godownDropdownOptions}
                dropdownSearchable={true}
                onDropdownChange={(val) => setTempGodown(val ? String(val) : "All Godown")}
                onApply={handleApplyFilters}
            />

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
                {errorMessage && (
                    <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setErrorMessage(null)}>
                        {errorMessage}
                    </Alert>
                )}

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
                    /* ================= 1. ABSTRACT VIEW ================= */
                    <Box
                        sx={{
                            maxWidth: 680,
                            mx: "auto",
                            width: "100%",
                            display: "flex",
                            flexDirection: "column",
                            gap: 2.5,
                        }}
                    >
                        <Paper
                            sx={{
                                border: borderStyle,
                                borderRadius: 1.5,
                                overflow: "hidden",
                                boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                            }}
                        >
                            <Box
                                sx={{
                                    bgcolor: themeNavy,
                                    color: "#fff",
                                    py: 1.1,
                                    px: 2,
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                }}
                            >
                                <Typography sx={{ fontWeight: 700, fontSize: "1rem" }}>
                                    {selectedGodown}
                                </Typography>
                                <Typography sx={{ fontSize: "0.78rem", opacity: 0.9 }}>
                                    {dayjs(fromDate).format("DD-MM-YYYY")} to{" "}
                                    {dayjs(toDate).format("DD-MM-YYYY")}
                                </Typography>
                            </Box>

                            <Table size="small">
                                <TableBody>
                                    <TableRow sx={{ bgcolor: "#f1f5f9" }}>
                                        <TableCell sx={{ fontWeight: 700, fontSize: "0.85rem" }}>
                                            Inventory Trip Sheet Tonnage ({abstractMetrics.inventoryTrips} trips)
                                        </TableCell>
                                        <TableCell
                                            align="right"
                                            sx={{ fontWeight: 700, fontSize: "0.85rem" }}
                                        >
                                            {formatNumber(abstractMetrics.inventoryTripSheetTonnage)} kg
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ pl: 4, fontSize: "0.82rem", color: "#475569" }}>
                                            Material Inwards ({abstractMetrics.materialInwardsTrips} trips)
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontSize: "0.82rem" }}>
                                            {formatNumber(abstractMetrics.materialInwardsTonnage)} kg
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ pl: 4, fontSize: "0.82rem", color: "#475569" }}>
                                            Other Godown ({abstractMetrics.otherGodownTrips} trips)
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontSize: "0.82rem" }}>
                                            {formatNumber(abstractMetrics.otherGodownTonnage)} kg
                                        </TableCell>
                                    </TableRow>
                                    <TableRow sx={{ bgcolor: "#f1f5f9" }}>
                                        <TableCell sx={{ fontWeight: 700, fontSize: "0.85rem" }}>
                                            Sales Trip Sheet Tonnage ({abstractMetrics.salesTrips} trips)
                                        </TableCell>
                                        <TableCell
                                            align="right"
                                            sx={{ fontWeight: 700, fontSize: "0.85rem" }}
                                        >
                                            {formatNumber(abstractMetrics.salesTripSheetTonnage)} kg
                                        </TableCell>
                                    </TableRow>
                                    <TableRow sx={{ bgcolor: "#e2e8f0" }}>
                                        <TableCell
                                            sx={{
                                                fontWeight: 800,
                                                fontSize: "0.9rem",
                                                color: themeNavy,
                                            }}
                                        >
                                            Total Tonnage ({abstractMetrics.totalTrips} trips)
                                        </TableCell>
                                        <TableCell
                                            align="right"
                                            sx={{
                                                fontWeight: 800,
                                                fontSize: "0.9rem",
                                                color: themeNavy,
                                            }}
                                        >
                                            {formatNumber(abstractMetrics.totalTonnage)} kg
                                        </TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>
                        </Paper>

                        {/* Additional Summary (Expandable Inventory & Sales Trip Overviews) */}
                        <Paper
                            sx={{
                                border: borderStyle,
                                borderRadius: 1.5,
                                overflow: "hidden",
                                boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                            }}
                        >
                            <Box sx={{ bgcolor: themeNavy, color: "#fff", py: 1, px: 2 }}>
                                <Typography sx={{ fontWeight: 700, fontSize: "0.92rem" }}>
                                    Additional Summary
                                </Typography>
                            </Box>

                            {[
                                {
                                    title: "Overall Trip Overview",
                                    metrics: abstractMetrics.overallOverview,
                                    expanded: overallOverviewExpanded,
                                    onToggle: () => setOverallOverviewExpanded((p) => !p),
                                },
                                {
                                    title: "Inventory Trip Overview",
                                    metrics: abstractMetrics.inventoryOverview,
                                    expanded: inventoryOverviewExpanded,
                                    onToggle: () => setInventoryOverviewExpanded((p) => !p),
                                },
                                {
                                    title: "Sales Trip Overview",
                                    metrics: abstractMetrics.salesOverview,
                                    expanded: salesOverviewExpanded,
                                    onToggle: () => setSalesOverviewExpanded((p) => !p),
                                },
                            ].map((section, secIdx) => (
                                <Box
                                    key={section.title}
                                    sx={{
                                        borderTop: secIdx > 0 ? borderStyle : "none",
                                    }}
                                >
                                    <Box
                                        role="button"
                                        tabIndex={0}
                                        aria-expanded={section.expanded}
                                        onClick={section.onToggle}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") {
                                                e.preventDefault();
                                                section.onToggle();
                                            }
                                        }}
                                        sx={{
                                            bgcolor: "#f1f5f9",
                                            px: 1.5,
                                            py: 1,
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "space-between",
                                            cursor: "pointer",
                                            userSelect: "none",
                                            "&:hover": { bgcolor: "#e2e8f0" },
                                        }}
                                    >
                                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.8 }}>
                                            {section.expanded ? (
                                                <ExpandMoreIcon sx={{ fontSize: 18, color: themeNavy }} />
                                            ) : (
                                                <ChevronRightIcon sx={{ fontSize: 18, color: themeNavy }} />
                                            )}
                                            <Typography sx={{ fontWeight: 700, fontSize: "0.84rem", color: "#0f172a" }}>
                                                {section.title}
                                            </Typography>
                                        </Box>
                                        <Typography sx={{ fontWeight: 700, fontSize: "0.8rem", color: themeNavy }}>
                                            {section.metrics.totalTrips.toLocaleString("en-IN")} trips |{" "}
                                            {formatNumber(section.metrics.totalTonnage)} kg
                                        </Typography>
                                    </Box>

                                    <Collapse in={section.expanded} unmountOnExit>
                                        <Table size="small">
                                            <TableBody>
                                                <TableRow>
                                                    <TableCell sx={{ pl: 4, fontSize: "0.82rem" }}>Total Trips</TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                                                        {section.metrics.totalTrips.toLocaleString("en-IN")}
                                                    </TableCell>
                                                </TableRow>
                                                <TableRow>
                                                    <TableCell sx={{ pl: 4, fontSize: "0.82rem" }}>Total Trip Tonnage</TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                                                        {formatNumber(section.metrics.totalTonnage)} kg
                                                    </TableCell>
                                                </TableRow>
                                                <TableRow>
                                                    <TableCell sx={{ pl: 4, fontSize: "0.82rem" }}>Total Distance</TableCell>
                                                    <TableCell align="right">
                                                        {section.metrics.totalDistanceKm > 0
                                                            ? `${formatNumber(section.metrics.totalDistanceKm)} km`
                                                            : "0 km"}
                                                    </TableCell>
                                                </TableRow>
                                                <TableRow>
                                                    <TableCell sx={{ pl: 4, fontSize: "0.82rem" }}>Total Staff Involved</TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                                                        {section.metrics.totalStaffInvolved.toLocaleString("en-IN")}
                                                        {section.metrics.totalStaffAssignments > 0
                                                            ? ` (${section.metrics.totalStaffAssignments.toLocaleString("en-IN")} entries)`
                                                            : ""}
                                                    </TableCell>
                                                </TableRow>
                                                <TableRow>
                                                    <TableCell sx={{ pl: 4, fontSize: "0.82rem" }}>Total Durations (Sum)</TableCell>
                                                    <TableCell align="right">{section.metrics.totalDuration}</TableCell>
                                                </TableRow>
                                                <TableRow>
                                                    <TableCell sx={{ pl: 4, fontSize: "0.82rem" }}>Total Trip Cost</TableCell>
                                                    <TableCell align="right">{section.metrics.totalTripCost}</TableCell>
                                                </TableRow>
                                                <TableRow>
                                                    <TableCell sx={{ pl: 4, fontSize: "0.82rem" }}>Average Cost per Tonnage</TableCell>
                                                    <TableCell align="right">{section.metrics.averageCostPerTonnage}</TableCell>
                                                </TableRow>
                                            </TableBody>
                                        </Table>
                                    </Collapse>
                                </Box>
                            ))}
                        </Paper>
                    </Box>
                ) : (
                    /* ================= 2. EXPANDED VIEW (Trip Sheets Grid) ================= */
                    <Box
                        sx={{
                            flex: 1,
                            minHeight: 0,
                            display: "flex",
                            flexDirection: "column",
                            width: "100%",
                        }}
                    >
                        <TableContainer
                            component={Paper}
                            sx={{
                                flex: 1,
                                minHeight: 0,
                                border: borderStyle,
                                borderRadius: 1.5,
                                overflowY: "auto",
                                overflowX: useFixedTableLayout ? "hidden" : "auto",
                                width: "100%",
                            }}
                        >
                            <Table
                                size="small"
                                stickyHeader
                                sx={{
                                    width: useFixedTableLayout ? "100%" : "max-content",
                                    minWidth: "100%",
                                    tableLayout: useFixedTableLayout ? "fixed" : "auto",
                                    "& th, & td": {
                                        px: useFixedTableLayout ? 0.5 : 1.2,
                                        boxSizing: "border-box",
                                        wordBreak: useFixedTableLayout ? "break-word" : "normal",
                                    },
                                    "& th": {
                                        whiteSpace: useFixedTableLayout ? "normal" : "nowrap",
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
                                                py: 0.75,
                                                fontSize: "0.85rem",
                                            }}
                                        >
                                            Trip Sheets ({filteredExpandedRows.length} Trips)
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        {enabledExpandedColumns.map((col) => {
                                            const headerSizingSx = useFixedTableLayout
                                                ? { width: col.width }
                                                : { minWidth: col.minWidth, whiteSpace: "nowrap" as const };
                                            if (col.key === "sno") {
                                                return (
                                                    <TableCell
                                                        key={col.key}
                                                        align={col.align}
                                                        sx={{
                                                            bgcolor: themeNavy,
                                                            color: "#fff",
                                                            fontWeight: 700,
                                                            fontSize: "0.7rem",
                                                            py: 0.7,
                                                            ...headerSizingSx,
                                                        }}
                                                    >
                                                        {col.label}
                                                    </TableCell>
                                                );
                                            }
                                            return (
                                                <TableCell
                                                    key={col.key}
                                                    align={col.align}
                                                    onClick={(e) => {
                                                        if (col.numeric) {
                                                            openNumFilter(e, col.key);
                                                        } else {
                                                            handleOpenHeaderFilter(e, col.key, col.label);
                                                        }
                                                    }}
                                                    sx={{
                                                        bgcolor: themeNavy,
                                                        color: "#fff",
                                                        fontWeight: 700,
                                                        fontSize: "0.7rem",
                                                        cursor: "pointer",
                                                        userSelect: "none",
                                                        ...headerSizingSx,
                                                        "& > .MuiBox-root": {
                                                            justifyContent:
                                                                col.align === "center"
                                                                    ? "center"
                                                                    : col.align === "right"
                                                                        ? "flex-end"
                                                                        : "flex-start",
                                                        },
                                                    }}
                                                >
                                                    {col.numeric ? (
                                                        <SortableHeaderLabel
                                                            label={col.label}
                                                            columnKey={col.key}
                                                            sortConfig={numSortConfig}
                                                            onSort={handleNumSort}
                                                            isFiltered={Boolean(numRangeFilter?.[col.key])}
                                                            onOpenFilter={(e) => openNumFilter(e, col.key)}
                                                        />
                                                    ) : (
                                                        <Box
                                                            sx={{
                                                                display: "inline-flex",
                                                                alignItems: "center",
                                                                gap: 0.3,
                                                            }}
                                                        >
                                                            <span>{col.label}</span>
                                                            {(columnFilters[col.key] !== undefined ||
                                                                (col.key === "date" &&
                                                                    (fromDate !== today || toDate !== today))) && (
                                                                    <FilterListIcon sx={{ fontSize: 13, color: "#93c5fd" }} />
                                                                )}
                                                        </Box>
                                                    )}
                                                </TableCell>
                                            );
                                        })}
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {paginatedExpandedRows.length === 0 ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={enabledExpandedColumns.length}
                                                align="center"
                                                sx={{ py: 4, color: "#64748b", fontSize: "0.85rem" }}
                                            >
                                                No trip records found for the selected filters.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        paginatedExpandedRows.map((row, idx) => (
                                            <TableRow
                                                key={row.id}
                                                hover
                                                onClick={() => handleRowClick(row)}
                                                sx={{
                                                    cursor: "pointer",
                                                    bgcolor: idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                                                    "&:hover": { bgcolor: "#eff6ff" },
                                                }}
                                            >
                                                {enabledExpandedColumns.map((col) => {
                                                    switch (col.key) {
                                                        case "sno":
                                                            return (
                                                                <TableCell key={col.key} sx={{ fontSize: "0.74rem" }}>
                                                                    {(page - 1) * rowsPerPage + idx + 1}
                                                                </TableCell>
                                                            );
                                                        case "type":
                                                            return (
                                                                <TableCell key={col.key} sx={{ fontSize: "0.74rem" }}>
                                                                    <Chip
                                                                        size="small"
                                                                        label={row.type}
                                                                        sx={{
                                                                            height: 20,
                                                                            fontSize: "0.66rem",
                                                                            bgcolor: row.type === "Sales" ? "#dcfce7" : "#e0e7ff",
                                                                            color: row.type === "Sales" ? "#15803d" : "#3730a3",
                                                                            fontWeight: 700,
                                                                        }}
                                                                    />
                                                                </TableCell>
                                                            );
                                                        case "driverName":
                                                        case "tripNo":
                                                        case "vehicleNo":
                                                            return (
                                                                <TableCell
                                                                    key={col.key}
                                                                    align={col.align}
                                                                    sx={{ fontSize: "0.74rem", fontWeight: 600 }}
                                                                >
                                                                    {(row as any)[col.key]}
                                                                </TableCell>
                                                            );
                                                        case "totalKgs":
                                                            return (
                                                                <TableCell
                                                                    key={col.key}
                                                                    align="right"
                                                                    sx={{ fontSize: "0.75rem", fontWeight: 700, color: themeNavy }}
                                                                >
                                                                    {formatNumber(row.totalKgs)}
                                                                </TableCell>
                                                            );
                                                        case "totalAmount":
                                                            return (
                                                                <TableCell key={col.key} align="right" sx={{ fontSize: "0.74rem" }}>
                                                                    ₹{formatCurrency(row.totalAmount)}
                                                                </TableCell>
                                                            );
                                                        case "noOfStops":
                                                        case "staffInvolved":
                                                            return (
                                                                <TableCell key={col.key} align={col.align} sx={{ fontSize: "0.74rem" }}>
                                                                    {(row as any)[col.key]}
                                                                </TableCell>
                                                            );
                                                        default: {
                                                            const rawCellVal = (row as any)[col.key];
                                                            const displayCellVal =
                                                                rawCellVal === undefined ||
                                                                    rawCellVal === null ||
                                                                    String(rawCellVal).trim() === ""
                                                                    ? "-"
                                                                    : rawCellVal;
                                                            const isWrapCol =
                                                                col.key === "narration" ||
                                                                col.key === "Product_Name" ||
                                                                col.key === "Batch_No" ||
                                                                col.key === "HSN_Code";
                                                            return (
                                                                <TableCell
                                                                    key={col.key}
                                                                    align={col.align}
                                                                    sx={{
                                                                        fontSize: "0.72rem",
                                                                        minWidth: useFixedTableLayout ? undefined : col.minWidth,
                                                                        maxWidth:
                                                                            !useFixedTableLayout && isWrapCol ? 260 : undefined,
                                                                        whiteSpace: useFixedTableLayout
                                                                            ? undefined
                                                                            : isWrapCol
                                                                                ? "normal"
                                                                                : "nowrap",
                                                                    }}
                                                                >
                                                                    {displayCellVal}
                                                                </TableCell>
                                                            );
                                                        }
                                                    }
                                                })}
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>

                        {/* Header Filter Menu (Date & Text Columns) */}
                        <HeaderFilterMenu
                            anchorEl={headerFilterAnchor}
                            open={Boolean(headerFilterAnchor)}
                            onClose={() => setHeaderFilterAnchor(null)}
                            columnKey={activeHeaderKey}
                            columnLabel={activeHeaderLabel}
                            options={headerFilterOptions}
                            selectedValues={
                                activeHeaderKey ? columnFilters[activeHeaderKey] : undefined
                            }
                            onFilterChange={(newSelected) => {
                                if (!activeHeaderKey) return;
                                setColumnFilters((prev) => {
                                    const copy = { ...prev };
                                    if (newSelected === undefined) {
                                        delete copy[activeHeaderKey];
                                    } else {
                                        copy[activeHeaderKey] = newSelected;
                                    }
                                    return copy;
                                });
                            }}
                            isDateColumn={activeHeaderKey === "date"}
                            dateFrom={headerDateFrom}
                            dateTo={headerDateTo}
                            onDateChange={({ from, to }) => {
                                setHeaderDateFrom(from);
                                setHeaderDateTo(to);
                            }}
                            onApplyDate={() => {
                                if (headerDateFrom) {
                                    setFromDate(headerDateFrom);
                                    setTempFromDate(headerDateFrom);
                                }
                                if (headerDateTo) {
                                    setToDate(headerDateTo);
                                    setTempToDate(headerDateTo);
                                }
                                setHeaderFilterAnchor(null);
                            }}
                        />

                        {/* Numerical Filter Menu (Staff Inv. & Total Kgs) */}
                        <NumericalFilterMenu
                            anchorEl={numFilterAnchor}
                            open={Boolean(numFilterAnchor)}
                            onClose={() => setNumFilterAnchor(null)}
                            activeHeader={numActiveHeader}
                            min={numActiveHeader ? getNumMinMax(numActiveHeader).min : 0}
                            max={numActiveHeader ? getNumMinMax(numActiveHeader).max : 100}
                            rangeFilter={numRangeFilter}
                            onRangeChange={(key, range) =>
                                setNumRangeFilter((prev) => ({ ...prev, [key]: range }))
                            }
                            onClear={clearNumRangeFilter}
                        />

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
                    </Box>
                )}
            </Box>

            {/* ================= 3. DRILL-DOWN MODAL POPUP (Delivery Challan & Staff Details) ================= */}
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
                        bgcolor: "#f8fafc",
                        py: 1.2,
                        borderBottom: borderStyle,
                    }}
                >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
                        <Typography sx={{ fontWeight: 800, color: themeNavy, fontSize: "1rem" }}>
                            Trip Details: {selectedTrip?.invNo} ({selectedTrip?.vehicleNo})
                        </Typography>
                        <ToggleButtonGroup
                            value={popupTab}
                            exclusive
                            size="small"
                            onChange={(_, val) => val && setPopupTab(val)}
                            sx={{ height: 28 }}
                        >
                            <ToggleButton
                                value="challan"
                                sx={{ textTransform: "none", fontSize: "0.75rem", px: 1.5, fontWeight: 700 }}
                            >
                                <ReceiptLongOutlinedIcon sx={{ fontSize: 16, mr: 0.5 }} />
                                Delivery Challan
                            </ToggleButton>
                            <ToggleButton
                                value="staff"
                                sx={{ textTransform: "none", fontSize: "0.75rem", px: 1.5, fontWeight: 700 }}
                            >
                                <BadgeOutlinedIcon sx={{ fontSize: 16, mr: 0.5 }} />
                                Staff & Assets Info
                            </ToggleButton>
                        </ToggleButtonGroup>
                    </Box>
                    <IconButton size="small" onClick={() => setDialogOpen(false)}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </DialogTitle>

                <DialogContent
                    sx={{
                        p: 2.5,
                        pt: "20px !important",
                        bgcolor: "#f1f5f9",
                        flex: 1,
                        minHeight: 0,
                        display: "flex",
                        flexDirection: "column",
                        overflow: "auto",
                    }}
                >
                    {popupTab === "challan" && challanData ? (
                        /* TAB 1: DELIVERY CHALLAN (Full popup scroll, Arrival Type vs Sales Trip Sheet) */
                        <Paper
                            sx={{
                                p: 2,
                                bgcolor: "#fff",
                                border: borderStyle,
                                borderRadius: 1.5,
                                display: "flex",
                                flexDirection: "column",
                            }}
                        >
                            {challanLoading && (
                                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1, flexShrink: 0 }}>
                                    <CircularProgress size={16} />
                                    <Typography sx={{ fontSize: "0.75rem", color: "#475569" }}>
                                        Loading delivery challan details...
                                    </Typography>
                                </Box>
                            )}

                            {/* Top Metadata Table (with optional Sales Banner) */}
                            <Table
                                size="small"
                                sx={{
                                    mb: 1,
                                    flexShrink: 0,
                                    "& th, & td": { py: 0.45, px: 1, fontSize: "0.73rem", border: "1px solid #e2e8f0" },
                                }}
                            >
                                <TableHead>
                                    {challanData.isSales && (
                                        <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                            <TableCell colSpan={8} align="center" sx={{ fontWeight: 700 }}>
                                                Reason for Transfer - {challanData.reasonForTransfer}
                                            </TableCell>
                                        </TableRow>
                                    )}
                                    <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                        <TableCell sx={{ fontWeight: 600 }}>Vehicle No</TableCell>
                                        <TableCell sx={{ fontWeight: 700 }}>{challanData.vehicleNo}</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>
                                            {challanData.isSales ? "Delivery Person" : "Driver Name"}
                                        </TableCell>
                                        <TableCell sx={{ fontWeight: 700 }}>{challanData.driverName}</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>Start Time</TableCell>
                                        <TableCell>{challanData.startTime}</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>Start KM</TableCell>
                                        <TableCell>{challanData.startKm}</TableCell>
                                    </TableRow>
                                    <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                        <TableCell sx={{ fontWeight: 600 }}>Trip No</TableCell>
                                        <TableCell sx={{ fontWeight: 700 }}>{challanData.tripNo}</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>LoadMan</TableCell>
                                        <TableCell>{challanData.loadMan}</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>End Time</TableCell>
                                        <TableCell>{challanData.endTime}</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>End KM</TableCell>
                                        <TableCell>{challanData.endKm}</TableCell>
                                    </TableRow>
                                </TableHead>
                            </Table>

                            {/* Table 1: Item-wise Details */}
                            <TableContainer
                                sx={{
                                    overflowX: "auto",
                                    border: "1px solid #e2e8f0",
                                    borderRadius: 0.5,
                                    mb: 1,
                                }}
                            >
                                <Table
                                    size="small"
                                    sx={{
                                        "& th": {
                                            bgcolor: "#f8fafc",
                                            fontWeight: 700,
                                            fontSize: "0.72rem",
                                            py: 0.5,
                                            px: 1,
                                            borderBottom: "1px solid #e2e8f0",
                                            borderRight: "1px solid #e2e8f0",
                                        },
                                        "& td": {
                                            fontSize: "0.72rem",
                                            py: 0.45,
                                            px: 1,
                                            borderBottom: "1px solid #e2e8f0",
                                            borderRight: "1px solid #e2e8f0",
                                        },
                                    }}
                                >
                                    {challanData.isSales ? (
                                        <>
                                            <TableHead>
                                                <TableRow>
                                                    <TableCell>#</TableCell>
                                                    <TableCell>Invoice_No</TableCell>
                                                    <TableCell>Do_Date</TableCell>
                                                    <TableCell>Party</TableCell>
                                                    <TableCell>Transporter</TableCell>
                                                    <TableCell>Item</TableCell>
                                                    <TableCell>HSN</TableCell>
                                                    <TableCell>From Godown</TableCell>
                                                    <TableCell>To Godown</TableCell>
                                                    <TableCell align="right">Act_Qty</TableCell>
                                                    <TableCell align="right">Bill_Qty</TableCell>
                                                    <TableCell align="right">Rate</TableCell>
                                                    <TableCell align="right">Amount</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {challanData.items.map((it, idx) => (
                                                    <TableRow key={idx}>
                                                        <TableCell>{it.sNo}</TableCell>
                                                        <TableCell>{it.invNo}</TableCell>
                                                        <TableCell>{it.date}</TableCell>
                                                        <TableCell>{it.party}</TableCell>
                                                        <TableCell>{it.transporter}</TableCell>
                                                        <TableCell sx={{ fontWeight: 600 }}>{it.item}</TableCell>
                                                        <TableCell>{it.hsn}</TableCell>
                                                        <TableCell>{it.fromGodown}</TableCell>
                                                        <TableCell>{it.transferTo}</TableCell>
                                                        <TableCell align="right">{formatNumber(it.actQty)}</TableCell>
                                                        <TableCell align="right">{formatNumber(it.billQty)}</TableCell>
                                                        <TableCell align="right">{formatNumber(it.rate)}</TableCell>
                                                        <TableCell align="right">{formatNumber(it.amount)}</TableCell>
                                                    </TableRow>
                                                ))}
                                                <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                                    <TableCell colSpan={9} align="right" sx={{ fontWeight: 700 }}>
                                                        Total
                                                    </TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                                                        {formatNumber(challanData.items.reduce((s, i) => s + i.actQty, 0))}
                                                    </TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                                                        {formatNumber(challanData.items.reduce((s, i) => s + i.billQty, 0))}
                                                    </TableCell>
                                                    <TableCell />
                                                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                                                        {formatNumber(challanData.taxableValue)}
                                                    </TableCell>
                                                </TableRow>
                                            </TableBody>
                                        </>
                                    ) : (
                                        <>
                                            <TableHead>
                                                <TableRow>
                                                    <TableCell>#</TableCell>
                                                    <TableCell>Reason</TableCell>
                                                    <TableCell>Party</TableCell>
                                                    <TableCell>Address</TableCell>
                                                    <TableCell>Item</TableCell>
                                                    <TableCell>HSN</TableCell>
                                                    <TableCell>From Godown</TableCell>
                                                    <TableCell>To Godown</TableCell>
                                                    <TableCell align="right">Qty</TableCell>
                                                    <TableCell align="right">KGS</TableCell>
                                                    <TableCell align="right">Rate</TableCell>
                                                    <TableCell align="right">Amount</TableCell>
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {challanData.items.map((it, idx) => (
                                                    <TableRow key={idx}>
                                                        <TableCell>{it.sNo}</TableCell>
                                                        <TableCell>{it.reason}</TableCell>
                                                        <TableCell>{it.party}</TableCell>
                                                        <TableCell>{it.address}</TableCell>
                                                        <TableCell sx={{ fontWeight: 600 }}>{it.item}</TableCell>
                                                        <TableCell>{it.hsn}</TableCell>
                                                        <TableCell>{it.fromGodown}</TableCell>
                                                        <TableCell>{it.transferTo}</TableCell>
                                                        <TableCell align="right">{formatNumber(it.qty)}</TableCell>
                                                        <TableCell align="right">{formatNumber(it.kgs)}</TableCell>
                                                        <TableCell align="right">{formatNumber(it.rate)}</TableCell>
                                                        <TableCell align="right">{formatNumber(it.amount)}</TableCell>
                                                    </TableRow>
                                                ))}
                                                <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                                    <TableCell colSpan={8} sx={{ fontWeight: 700 }}>
                                                        Total: {challanData.totalInWords}
                                                    </TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                                                        {formatNumber(challanData.items.reduce((s, i) => s + i.qty, 0))}
                                                    </TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                                                        {formatNumber(challanData.items.reduce((s, i) => s + i.kgs, 0))}
                                                    </TableCell>
                                                    <TableCell />
                                                    <TableCell align="right" sx={{ fontWeight: 700 }}>
                                                        {formatNumber(challanData.taxableValue)}
                                                    </TableCell>
                                                </TableRow>
                                            </TableBody>
                                        </>
                                    )}
                                </Table>
                            </TableContainer>

                            {/* Table 2: HSN / SAC Tax Summary */}
                            <Table
                                size="small"
                                sx={{
                                    mb: 1,
                                    flexShrink: 0,
                                    "& th, & td": { py: 0.45, px: 1, fontSize: "0.72rem", border: "1px solid #e2e8f0" },
                                }}
                            >
                                <TableHead>
                                    <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                        <TableCell align="center" sx={{ fontWeight: 600 }}>HSN / SAC</TableCell>
                                        <TableCell align="center" sx={{ fontWeight: 600 }}>Taxable Value</TableCell>
                                        <TableCell align="center" sx={{ fontWeight: 600 }}>IGST</TableCell>
                                        <TableCell align="center" sx={{ fontWeight: 600 }}>CGST</TableCell>
                                        <TableCell align="center" sx={{ fontWeight: 600 }}>SGST</TableCell>
                                        <TableCell align="center" sx={{ fontWeight: 600 }}>
                                            {challanData.isSales ? "Total Tax" : "Total"}
                                        </TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {challanData.hsnSummary.map((h, idx) => (
                                        <TableRow key={idx}>
                                            <TableCell align="right">{h.hsn}</TableCell>
                                            <TableCell align="right">{formatNumber(h.taxableValue)}</TableCell>
                                            <TableCell align="right">{formatNumber(h.igst)}</TableCell>
                                            <TableCell align="right">{formatNumber(h.cgst)}</TableCell>
                                            <TableCell align="right">{formatNumber(h.sgst)}</TableCell>
                                            <TableCell align="right">{formatNumber(h.totalTax)}</TableCell>
                                        </TableRow>
                                    ))}
                                    <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>Total</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                                            {formatNumber(challanData.taxableValue)}
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                                            {formatNumber(challanData.igst)}
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                                            {formatNumber(challanData.cgst)}
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                                            {formatNumber(challanData.sgst)}
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                                            {formatNumber(challanData.totalTax)}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell colSpan={6} sx={{ fontWeight: 700 }}>
                                            Tax Amount (in words) : INR {challanData.taxAmountInWords} only.
                                        </TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>

                            {/* Table 3: Sign-Off & Grand Total */}
                            <Table
                                size="small"
                                sx={{
                                    mb: 1,
                                    flexShrink: 0,
                                    "& td": { py: 0.45, px: 1, fontSize: "0.72rem", border: "1px solid #e2e8f0" },
                                }}
                            >
                                <TableBody>
                                    <TableRow>
                                        <TableCell sx={{ fontWeight: 600, width: "13%" }}>Prepared By</TableCell>
                                        <TableCell sx={{ width: "20%" }}>{challanData.preparedBy}</TableCell>
                                        <TableCell sx={{ fontWeight: 600, width: "13%" }}>Executed By</TableCell>
                                        <TableCell sx={{ width: "20%" }}>{challanData.executedBy}</TableCell>
                                        <TableCell sx={{ fontWeight: 600, width: "13%" }}>Verified By</TableCell>
                                        <TableCell sx={{ width: "21%" }}>{challanData.verifiedBy}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontWeight: 600 }}>Other Expenses</TableCell>
                                        <TableCell>{formatNumber(challanData.otherExpenses)}</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>Round Off</TableCell>
                                        <TableCell>{formatNumber(challanData.roundOff)}</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>Grand Total</TableCell>
                                        <TableCell sx={{ fontWeight: 700 }}>
                                            {formatNumber(challanData.grandTotal)}
                                        </TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>

                            {/* Table 4 (Pack Details & Grand Total in Words) */}
                            {(challanData.isSales || challanData.items.some((i) => i.pack > 0)) && (
                                <Box sx={{ flexShrink: 0, mb: 0.5 }}>
                                    <Table
                                        size="small"
                                        sx={{
                                            mb: 0.75,
                                            "& th, & td": { py: 0.4, px: 1, fontSize: "0.72rem", border: "1px solid #e2e8f0" },
                                        }}
                                    >
                                        <TableHead>
                                            <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                                <TableCell sx={{ fontWeight: 700, width: "55%" }}>Pack Details</TableCell>
                                                <TableCell sx={{ fontWeight: 700, width: "45%" }}>Count</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {challanData.packDetails.map((p, idx) => (
                                                <TableRow key={idx}>
                                                    <TableCell sx={{ fontWeight: 700 }}>{p.packLabel}</TableCell>
                                                    <TableCell>Bags : {formatNumber(p.bags)}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                    <Typography sx={{ fontWeight: 700, fontSize: "0.76rem", mb: 0.5 }}>
                                        {challanData.totalInWords}
                                    </Typography>
                                </Box>
                            )}

                        </Paper>
                    ) : staffData ? (
                        /* TAB 2: STAFF & ASSETS INFO */
                        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                            <Box sx={{ display: "flex", gap: 2, flexDirection: { xs: "column", md: "row" } }}>
                                {/* General Info Card */}
                                <Paper sx={{ flex: 1, p: 2, border: borderStyle, borderRadius: 1.5 }}>
                                    <Typography sx={{ fontWeight: 800, fontSize: "0.85rem", color: themeNavy, mb: 1 }}>
                                        General Info
                                    </Typography>
                                    <Table size="small" sx={{ "& td": { fontSize: "0.78rem", py: 0.6 } }}>
                                        <TableBody>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>Date</TableCell><TableCell>{staffData.generalInfo.date}</TableCell></TableRow>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>Godown Trf / Sales</TableCell><TableCell>{staffData.generalInfo.godownTrfOrSales}</TableCell></TableRow>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>No of Stops</TableCell><TableCell>{staffData.generalInfo.noOfStops}</TableCell></TableRow>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>Total Qty</TableCell><TableCell sx={{ fontWeight: 700 }}>{formatNumber(staffData.generalInfo.totalQty)} kg</TableCell></TableRow>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>Narration</TableCell><TableCell>{staffData.generalInfo.narration}</TableCell></TableRow>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>Staff Involved</TableCell><TableCell>{staffData.generalInfo.staffInvolved}</TableCell></TableRow>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>Created By</TableCell><TableCell>{staffData.generalInfo.createdBy}</TableCell></TableRow>
                                        </TableBody>
                                    </Table>
                                </Paper>

                                {/* Staff Info Card */}
                                <Paper sx={{ flex: 1.3, p: 2, border: borderStyle, borderRadius: 1.5 }}>
                                    <Typography sx={{ fontWeight: 800, fontSize: "0.85rem", color: themeNavy, mb: 1 }}>
                                        Staff Info
                                    </Typography>
                                    <Table size="small" sx={{ "& th, & td": { fontSize: "0.78rem", py: 0.6 } }}>
                                        <TableHead>
                                            <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                                <TableCell sx={{ fontWeight: 700 }}>#</TableCell>
                                                <TableCell sx={{ fontWeight: 700 }}>Staff Involved</TableCell>
                                                <TableCell sx={{ fontWeight: 700 }}>Category</TableCell>
                                                <TableCell sx={{ fontWeight: 700 }}>Alias</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {staffData.staffInfo.length === 0 ? (
                                                <TableRow>
                                                    <TableCell colSpan={4} align="center" sx={{ color: "#64748b", py: 2 }}>
                                                        No staff mapped for this trip.
                                                    </TableCell>
                                                </TableRow>
                                            ) : (
                                                staffData.staffInfo.map((s, idx) => (
                                                    <TableRow key={idx}>
                                                        <TableCell>{idx + 1}</TableCell>
                                                        <TableCell sx={{ fontWeight: 600 }}>{s.staffName}</TableCell>
                                                        <TableCell>{s.category}</TableCell>
                                                        <TableCell>{s.alias}</TableCell>
                                                    </TableRow>
                                                ))
                                            )}
                                        </TableBody>
                                    </Table>
                                </Paper>
                            </Box>

                            {/* Assets Info Card */}
                            <Paper sx={{ p: 2, border: borderStyle, borderRadius: 1.5 }}>
                                <Typography sx={{ fontWeight: 800, fontSize: "0.85rem", color: themeNavy, mb: 1 }}>
                                    Assets Info
                                </Typography>
                                <Table
                                    size="small"
                                    sx={{ "& th, & td": { fontSize: "0.78rem", py: 0.6, border: "1px solid #e2e8f0" } }}
                                >
                                    <TableHead>
                                        <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                            <TableCell sx={{ fontWeight: 700 }}>Vehicle No</TableCell>
                                            <TableCell>{staffData.assetsInfo.vehicleNo}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Start Time</TableCell>
                                            <TableCell>{staffData.assetsInfo.startTime}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>End Time</TableCell>
                                            <TableCell>{staffData.assetsInfo.endTime}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Duration</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>{staffData.assetsInfo.duration}</TableCell>
                                        </TableRow>
                                        <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                            <TableCell sx={{ fontWeight: 700 }}>Trip No</TableCell>
                                            <TableCell>{staffData.assetsInfo.tripNo}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Start Kms</TableCell>
                                            <TableCell>{staffData.assetsInfo.startKms}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>End Kms</TableCell>
                                            <TableCell>{staffData.assetsInfo.endKms}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Distance</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>
                                                {typeof staffData.assetsInfo.distance === "number"
                                                    ? `${staffData.assetsInfo.distance} KM`
                                                    : staffData.assetsInfo.distance}
                                            </TableCell>
                                        </TableRow>
                                    </TableHead>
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

            {/* Column Settings Menu for Expanded View */}
            <Menu
                anchorEl={settingsAnchor}
                open={Boolean(settingsAnchor)}
                onClose={() => setSettingsAnchor(null)}
                PaperProps={{ sx: { width: 280, maxHeight: 420 } }}
            >
                <Box px={2} py={1}>
                    <Typography fontWeight={600} fontSize={13}>
                        Enabled Columns
                    </Typography>
                </Box>

                <DndContext
                    collisionDetection={closestCenter}
                    onDragEnd={({ active, over }) => {
                        if (!over || active.id === over.id) return;
                        setExpandedColumns((prev) => {
                            const enabledCols = prev
                                .filter((c) => c.enabled)
                                .sort((a, b) => a.order - b.order);
                            const oldIndex = enabledCols.findIndex((c) => c.key === active.id);
                            const newIndex = enabledCols.findIndex((c) => c.key === over.id);
                            if (oldIndex === -1 || newIndex === -1) return prev;
                            const reordered = arrayMove(enabledCols, oldIndex, newIndex);
                            return prev.map((col) => {
                                const idx = reordered.findIndex((r) => r.key === col.key);
                                return idx !== -1 ? { ...col, order: idx } : col;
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
                                column={col}
                                showFilter={
                                    col.key === "date"
                                        ? fromDate !== today || toDate !== today
                                        : col.numeric
                                            ? numRangeFilter[col.key] !== undefined
                                            : columnFilters[col.key] !== undefined
                                }
                                onToggle={() =>
                                    setExpandedColumns((prev) =>
                                        prev.map((c) =>
                                            c.key === col.key && c.key !== "sno"
                                                ? { ...c, enabled: false }
                                                : c
                                        )
                                    )
                                }
                            />
                        ))}
                    </SortableContext>
                </DndContext>

                <Box px={2} py={1} mt={1}>
                    <Typography fontWeight={600} fontSize={13}>
                        Disabled Columns
                    </Typography>
                </Box>

                {expandedColumns
                    .filter((c) => !c.enabled)
                    .sort((a, b) => a.order - b.order)
                    .map((col) => (
                        <Box
                            key={col.key}
                            display="flex"
                            alignItems="center"
                            gap={1}
                            px={2}
                            py={0.5}
                            mb={0.5}
                        >
                            <Box sx={{ flex: 1 }}>
                                <Typography fontSize="0.75rem">{col.label}</Typography>
                            </Box>
                            <Switch
                                size="medium"
                                checked={false}
                                onChange={() =>
                                    setExpandedColumns((prev) => {
                                        const maxEnabledOrder = prev.reduce(
                                            (max, item) =>
                                                item.enabled && item.order > max ? item.order : max,
                                            -1
                                        );
                                        return prev.map((c) =>
                                            c.key === col.key
                                                ? { ...c, enabled: true, order: maxEnabledOrder + 1 }
                                                : c
                                        );
                                    })
                                }
                            />
                        </Box>
                    ))}
            </Menu>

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
                        sx={{ bgcolor: "#1E3A8A", "&:hover": { bgcolor: "#172554" } }}
                    >
                        Save
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default TripwiseReport;
