import React, { useEffect, useMemo, useState } from "react";
import { useNumericalFilter } from "../../hooks/useNumericalFilter";
import { NumericalFilterMenu } from "../../Components/NumericalFilterMenu";
import { SortableHeaderLabel } from "../../Components/SortableHeaderLabel";
import {
    Box,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
    Button,
    IconButton,
    Menu,
    Switch,
    Checkbox,
    Typography,
    TextField,
    MenuItem,
    Tooltip,
    Dialog,
    DialogActions,
    DialogTitle,
    DialogContent,
    CircularProgress,
    RadioGroup,
    FormControlLabel,
    Radio,
} from "@mui/material";
import HeaderFilterMenu from "../../Components/HeaderFilterMenu";
import dayjs from "dayjs";
import SettingsIcon from "@mui/icons-material/Settings";
import GroupWorkIcon from "@mui/icons-material/GroupWork";
import FunctionsIcon from "@mui/icons-material/Functions";
import {
    DndContext,
    closestCenter,
    PointerSensor,
    useSensor,
    useSensors,
} from "@dnd-kit/core";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import {
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
    arrayMove,
} from "@dnd-kit/sortable";
import ArrowDropUpIcon from "@mui/icons-material/ArrowDropUp";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { CSS } from "@dnd-kit/utilities";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import AppLayout from "../../Layout/appLayout";
import PageHeader from "../../Layout/PageHeader";
import { SettingsService } from "../../services/reportSettings.services";
import { resolveCanonicalParentName } from "../../utils/reportParentRegistry";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import DerivedColumnBuilder, {
    DerivedColumnDefinition,
    evaluateDerivedFormula,
} from "../../Components/DerivedColumnBuilder";
import CommonPagination from "../../Components/CommonPagination";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx-js-style";
import { toast } from "react-toastify";
import { RateMasterAdminService } from "../../services/rateMasterAdmin.service";

/* ================= TYPES ================= */

type ColumnConfig = {
    key: string;
    label: string;
    enabled: boolean;
    isNumeric?: boolean;
    order: number;
    groupBy?: number;
};

type SortableColumnRowProps = {
    column: ColumnConfig;
    onToggle: (key: string) => void;
    hasActiveFilter?: boolean;
};

/* ================= SORTABLE ROW ================= */

const SortableColumnRow = ({ column, onToggle, hasActiveFilter }: SortableColumnRowProps) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
    } = useSortable({ id: column.key });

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
            mb={1}
        >
            <Box
                {...listeners}
                {...attributes}
                sx={{
                    display: "flex",
                    alignItems: "center",
                    cursor: "grab",
                    color: "text.secondary",
                    p: 0.5
                }}
            >
                <DragIndicatorIcon fontSize="small" />
            </Box>

            <Box display="flex" alignItems="center" gap={1} sx={{ flex: 1 }}>
                <Typography fontSize="0.75rem">
                    {column.label}
                </Typography>
                {hasActiveFilter && (
                    <Tooltip title="Header filter enabled">
                        <FilterAltIcon fontSize="small" color="action" />
                    </Tooltip>
                )}
            </Box>

            <Switch
                size="medium"
                checked={column.enabled}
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

/* ================= CONSTANTS ================= */

const NUMERIC_KEYS = [
    "Rate",
    "Min_Rate",
    "Max_Rate",
    "COGS",
    "GP_Percentage_COGS",
    "Margin",
    "Margin_Percentage"
];

const DEFAULT_KEYS = [
    "Product_Name",
    "Rate",
    "Min_Rate",
    "Max_Rate",
    "COGS",
    "GP_Percentage_COGS"
];

const ALL_COLUMNS_METADATA: Omit<ColumnConfig, "order" | "enabled">[] = [
    { key: "Product_Name", label: "Product Name", isNumeric: false },
    { key: "Rate", label: "List Rate", isNumeric: true },
    { key: "Min_Rate", label: "Min Rate", isNumeric: true },
    { key: "Max_Rate", label: "Max Rate", isNumeric: true },
    { key: "COGS", label: "COGS", isNumeric: true },
    { key: "GP_Percentage_COGS", label: "COGS %", isNumeric: true },
    { key: "Margin", label: "Margin", isNumeric: true },
    { key: "Margin_Percentage", label: "%", isNumeric: true },
    { key: "Product_Id", label: "Product Id", isNumeric: false },
    { key: "Brand", label: "Brand", isNumeric: false },
    { key: "Group_ST", label: "Group ST", isNumeric: false },
    { key: "Grade_Item_Group", label: "Grade Item Group", isNumeric: false },
    { key: "POS_Group", label: "POS Group", isNumeric: false },
    { key: "Item_Name_Modified", label: "Item Name Modified", isNumeric: false },
    { key: "POS_Item_Name", label: "POS Item Name", isNumeric: false }
];

const CURRENCY_KEYS = ["Rate", "Min_Rate", "Max_Rate", "COGS", "Margin"];

const formatINR = (value: number) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
    }).format(value);

/* ================= COMPONENT ================= */

const buildDynamicColumnsFromData = (
    rows: any[],
    baseCols: ColumnConfig[]
): ColumnConfig[] => {
    if (!rows || rows.length === 0) return baseCols;

    const existingKeys = new Set(baseCols.map((c) => c.key.toLowerCase()));
    const next = [...baseCols];
    let orderIdx = next.length;

    const discoveredKeys = new Set<string>();
    rows.slice(0, 50).forEach((r) => {
        if (r && typeof r === "object") {
            Object.keys(r).forEach((k) => discoveredKeys.add(k));
        }
    });

    discoveredKeys.forEach((key) => {
        if (existingKeys.has(key.toLowerCase())) return;
        const nonNull = rows
            .slice(0, 50)
            .map((r) => r?.[key])
            .filter((v) => v !== null && v !== undefined && String(v).trim() !== "");
        const isNum =
            NUMERIC_KEYS.includes(key) ||
            (nonNull.length > 0 &&
                nonNull.every((v) => {
                    if (typeof v === "number") return !isNaN(v);
                    const s = String(v).trim();
                    return !isNaN(Number(s)) && !isNaN(parseFloat(s));
                }));

        next.push({
            key,
            label: key.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase()),
            enabled: false,
            isNumeric: isNum,
            order: orderIdx++,
        });
        existingKeys.add(key.toLowerCase());
    });

    return next;
};

const RateMasterAdminReport: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");
    const parentReportName = "RATE MASTER ADMIN";

    const [rawData1, setRawData1] = useState<any[]>([]);
    const [rawData2, setRawData2] = useState<any[]>([]);
    const [columns, setColumns] = useState<ColumnConfig[]>(() => {
        return ALL_COLUMNS_METADATA.map((c, index) => ({
            ...c,
            enabled: DEFAULT_KEYS.includes(c.key),
            order: index
        }));
    });

    const [page, setPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(100);

    const [drawerOpen, setDrawerOpen] = useState(false);
    const [toDate, setToDate] = useState(today);
    const [tempToDate, setTempToDate] = useState(today);

    const [zeroFilter, setZeroFilter] = useState<"updated" | "all" | "all_zero" | "any_zero" | "all_zero_data1" | "any_zero_data1">("updated");
    const [tempZeroFilter, setTempZeroFilter] = useState<"updated" | "all" | "all_zero" | "any_zero" | "all_zero_data1" | "any_zero_data1">("updated");

    const [loading, setLoading] = useState(false);
    const [settingsAnchor, setSettingsAnchor] = useState<null | HTMLElement>(null);
    const [filterAnchor, setFilterAnchor] = useState<null | HTMLElement>(null);
    const [activeHeader, setActiveHeader] = useState<string | null>(null);

    const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
    const [, setIsEditTemplate] = useState(false);
    const [saveDialogOpen, setSaveDialogOpen] = useState(false);
    const [reportName, setReportName] = useState("");
    const [isMobileTemplate, setIsMobileTemplate] = useState(false);

    const [columnFilters, setColumnFilters] = useState<Record<string, string[] | undefined>>({});
    const [aggregationMode, setAggregationMode] = useState<Record<string, "sum" | "avg">>({});
    const [derivedColumns, setDerivedColumns] = useState<DerivedColumnDefinition[]>([]);
    const [tempDerivedColumns, setTempDerivedColumns] = useState<DerivedColumnDefinition[]>([]);
    const [formulaDialogOpen, setFormulaDialogOpen] = useState(false);

    const [grouping, setGrouping] = useState<string[]>([]);
    const [pendingGrouping, setPendingGrouping] = useState<string[]>([]);
    const [groupDialogOpen, setGroupDialogOpen] = useState(false);
    const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
    const [expandedLevels, setExpandedLevels] = useState<number[]>([]);

    const serialRef = React.useRef(0);

    /* ================= DND SENSORS ================= */
    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 5,
            },
        })
    );

    /* ================= LOAD DATA ================= */
    useEffect(() => {
        const loadData = async () => {
            try {
                setLoading(true);
                const res = await RateMasterAdminService.getReport({ Todate: toDate });

                if (res.data.success) {
                    const data1 = (res.data.data.Data1 || []).map((row: any) => {
                        const listRate = Number(row.Rate ?? 0);
                        const minRate = Number(row.Min_Rate ?? 0);
                        const margin = listRate - minRate;
                        const marginPercent = listRate !== 0 ? (margin / listRate) * 100 : 0;

                        return {
                            ...row,
                            Margin: margin,
                            Margin_Percentage: Number(marginPercent.toFixed(2)),
                        };
                    });
                    const data2 = res.data.data.Data2 || [];

                    setRawData1(data1);
                    setRawData2(data2);
                    setColumns((prev) => buildDynamicColumnsFromData(data1, prev));
                } else {
                    setRawData1([]);
                    setRawData2([]);
                }
            } catch (err) {
                console.error("Failed to load rate master report", err);
                toast.error("Failed to load Rate Master report");
                setRawData1([]);
                setRawData2([]);
            } finally {
                setLoading(false);
            }
        };

        loadData();
    }, [toDate]);

    /* ================= TEMPLATE LOGIC ================= */
    const handleLoadTemplate = async (templateId: number) => {
        try {
            setLoading(true);
            const res = await SettingsService.getReportEditData({
                reportId: templateId,
                typeId: 1
            });

            if (res.data.success && res.data.data) {
                const settings = res.data.data;
                const templateCols = settings.columns || [];

                // Load aggregationMode, columnFilters, rangeFilter from Database Preset_Config (or localStorage fallback)
                let dbConfig: any = null;
                const rawPreset = settings.reportInfo?.Preset_Config || settings.Preset_Config;
                if (rawPreset) {
                    try {
                        dbConfig = typeof rawPreset === "string" ? JSON.parse(rawPreset) : rawPreset;
                    } catch (e) {
                        console.warn("Failed to parse db Preset_Config in RateMasterAdmin", e);
                    }
                }

                if (dbConfig && typeof dbConfig === "object") {
                    setAggregationMode(
                        dbConfig.aggregationMode && typeof dbConfig.aggregationMode === "object"
                            ? dbConfig.aggregationMode
                            : {}
                    );

                    const cleanColFilters: Record<string, string[] | undefined> = {};
                    if (dbConfig.columnFilters && typeof dbConfig.columnFilters === "object") {
                        Object.entries(dbConfig.columnFilters).forEach(([k, v]) => {
                            if (Array.isArray(v) && v.length > 0) {
                                cleanColFilters[k] = v;
                            }
                        });
                    }
                    setColumnFilters(cleanColFilters);

                    const cleanRangeFilter: Record<string, [number, number]> = {};
                    if (dbConfig.rangeFilter && typeof dbConfig.rangeFilter === "object") {
                        Object.entries(dbConfig.rangeFilter).forEach(([k, v]) => {
                            if (Array.isArray(v) && v.length === 2 && !isNaN(Number(v[0])) && !isNaN(Number(v[1]))) {
                                cleanRangeFilter[k] = [Number(v[0]), Number(v[1])];
                            }
                        });
                    }
                    setNumRangeFilter(cleanRangeFilter);

                    if (dbConfig.zeroFilter) {
                        setZeroFilter(dbConfig.zeroFilter);
                        setTempZeroFilter(dbConfig.zeroFilter);
                    }
                    if (Array.isArray(dbConfig.derivedColumns)) {
                        setDerivedColumns(dbConfig.derivedColumns);
                        setTempDerivedColumns(dbConfig.derivedColumns);
                        syncDerivedColumnsIntoTable(dbConfig.derivedColumns);
                    } else {
                        setDerivedColumns([]);
                        setTempDerivedColumns([]);
                    }
                } else {
                    const localAgg = localStorage.getItem(`template_aggMode_${templateId}`);
                    if (localAgg) {
                        try { setAggregationMode(JSON.parse(localAgg)); } catch (e) { setAggregationMode({}); }
                    } else {
                        setAggregationMode({});
                    }
                    const localCol = localStorage.getItem(`template_colFilters_${templateId}`);
                    if (localCol) {
                        try {
                            const parsed = JSON.parse(localCol);
                            const cleanColFilters: Record<string, string[] | undefined> = {};
                            if (parsed && typeof parsed === "object") {
                                Object.entries(parsed).forEach(([k, v]) => {
                                    if (Array.isArray(v) && v.length > 0) {
                                        cleanColFilters[k] = v as string[];
                                    }
                                });
                            }
                            setColumnFilters(cleanColFilters);
                        } catch (e) { setColumnFilters({}); }
                    } else {
                        setColumnFilters({});
                    }
                    const localRange = localStorage.getItem(`template_rangeFilter_${templateId}`);
                    if (localRange) {
                        try { setNumRangeFilter(JSON.parse(localRange)); } catch (e) { setNumRangeFilter({}); }
                    } else {
                        setNumRangeFilter({});
                    }
                }

                if (templateCols.length > 0) {
                    const loadedCols = ALL_COLUMNS_METADATA.map((col, index) => {
                        const tc = templateCols.find(
                            (x: any) =>
                                String(x.key || x.Field_Name || "").toLowerCase() ===
                                col.key.toLowerCase()
                        );
                        return {
                            ...col,
                            enabled: tc ? (tc.enabled === true || Number(tc.enabled) === 1) : false,
                            order: tc?.order !== undefined ? Number(tc.order) : index,
                            groupBy: tc?.groupBy !== undefined ? Number(tc.groupBy) : 0,
                        };
                    });

                    loadedCols.sort((a, b) => a.order - b.order);
                    setColumns((prev) => {
                        const baseMerged = buildDynamicColumnsFromData(rawData1, loadedCols);
                        const prevExtra = prev.filter(
                            (p) => !baseMerged.some((b) => b.key.toLowerCase() === p.key.toLowerCase())
                        );
                        return [
                            ...baseMerged,
                            ...prevExtra.map((p, idx) => ({
                                ...p,
                                enabled: false,
                                order: baseMerged.length + idx,
                            })),
                        ];
                    });

                    const groupCols = loadedCols
                        .filter(c => c.groupBy && c.groupBy > 0)
                        .sort((a, b) => (a.groupBy || 0) - (b.groupBy || 0))
                        .map(c => c.key);

                    setGrouping(groupCols);
                    setPendingGrouping(groupCols);
                    setExpandedKeys([]);
                    setExpandedLevels([]);
                }

                setPage(1);

                setSelectedTemplateId(templateId);
                if (settings.Report_Name) {
                    setReportName(settings.Report_Name);
                } else if (settings.reportInfo?.Report_Name) {
                    setReportName(settings.reportInfo.Report_Name);
                }
                const info = settings.reportInfo || settings;
                if (info) {
                    setIsMobileTemplate(
                        info.Mobile === 1 ||
                        info.Mobile === true ||
                        info.mobile === 1 ||
                        info.mobile === true
                    );
                }
                setIsEditTemplate(true);
            }
        } catch (err) {
            console.error(err);
            toast.error("Failed to load template ❌");
        } finally {
            setLoading(false);
        }
    };

    const handleClearTemplate = () => {
        setSelectedTemplateId(null);
        setReportName("");
        setIsMobileTemplate(false);
        setIsEditTemplate(false);
        const defaultCols: ColumnConfig[] = ALL_COLUMNS_METADATA.map((c, index) => ({
            ...c,
            enabled: DEFAULT_KEYS.includes(c.key),
            order: index
        }));
        setColumns(buildDynamicColumnsFromData(rawData1, defaultCols));
        setGrouping([]);
        setAggregationMode({});
        setColumnFilters({});
        setNumRangeFilter({});
        setDerivedColumns([]);
        setTempDerivedColumns([]);
    };

    const handleQuickSave = async () => {
        try {
            const createdBy = Number(localStorage.getItem("userId") || 1);
            const abstractPayload = columns.map((col) => ({
                key: col.key,
                label: col.label,
                enabled: col.enabled ? 1 : 0,
                order: col.order,
                groupBy: grouping.includes(col.key) ? grouping.indexOf(col.key) + 1 : 0,
            }));

            const templateDbConfig = {
                aggregationMode,
                columnFilters,
                rangeFilter: numRangeFilter,
                zeroFilter,
                ...(derivedColumns.length > 0 ? { derivedColumns } : {}),
            };

            if (selectedTemplateId) {
                await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 1,
                    reportName: reportName.trim(),
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: abstractPayload,
                    presetConfig: templateDbConfig,
                });
                await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 2,
                    reportName: reportName.trim(),
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: abstractPayload,
                    presetConfig: templateDbConfig,
                });

                localStorage.setItem(`template_aggMode_${selectedTemplateId}`, JSON.stringify(aggregationMode));
                localStorage.setItem(`template_colFilters_${selectedTemplateId}`, JSON.stringify(columnFilters));
                localStorage.setItem(`template_rangeFilter_${selectedTemplateId}`, JSON.stringify(numRangeFilter));

                toast.success("Template Updated Successfully ✅");
            } else {
                const saveRes: any = await SettingsService.saveReportSettings({
                    reportName: reportName.trim(),
                    parentReport: resolveCanonicalParentName(window.location.pathname, parentReportName),
                    abstractSP: "Reporting_Online_Rate_Master_List_Admin",
                    expandedSP: "Reporting_Online_Rate_Master_List_Admin",
                    abstractColumns: abstractPayload,
                    expandedColumns: abstractPayload,
                    createdBy,
                    mobile: isMobileTemplate ? 1 : 0,
                    presetConfig: templateDbConfig,
                });

                const newReportId = (saveRes as any)?.data?.reportId || (saveRes as any)?.data?.data?.Report_Id;
                if (newReportId) {
                    localStorage.setItem(`template_aggMode_${newReportId}`, JSON.stringify(aggregationMode));
                    localStorage.setItem(`template_colFilters_${newReportId}`, JSON.stringify(columnFilters));
                    localStorage.setItem(`template_rangeFilter_${newReportId}`, JSON.stringify(numRangeFilter));
                }

                toast.success("Template Saved Successfully ✅");
            }

            setSaveDialogOpen(false);
            setTimeout(() => {
                window.location.reload();
            }, 500);
        } catch (err) {
            console.error(err);
            toast.error("Save Failed ❌");
        }
    };

    /* ================= FILTERS & COLUMNS ================= */

    const enabledColumns = useMemo(() => {
        return columns.filter(c => c.enabled).sort((a, b) => a.order - b.order);
    }, [columns]);

    const mappedProductIds = useMemo(() => {
        return new Set(rawData2.map(d2 => String(d2.Product_Id)));
    }, [rawData2]);

    const matchesZeroFilter = (row: any, type: typeof zeroFilter, mappedIds: Set<string>) => {
        if (type === "all") return true;

        const isMapped = mappedIds.has(String(row.Product_Id));

        if (type === "updated") {
            return isMapped;
        }

        const rate = Number(row.Rate || 0);
        const minRate = Number(row.Min_Rate || 0);
        const maxRate = Number(row.Max_Rate || 0);
        const cogs = Number(row.COGS || 0);

        if (type === "all_zero") {
            return isMapped && rate === 0 && minRate === 0 && maxRate === 0 && cogs === 0;
        }
        if (type === "any_zero") {
            return isMapped && (rate === 0 || minRate === 0 || maxRate === 0 || cogs === 0);
        }
        if (type === "all_zero_data1") {
            return rate === 0 && minRate === 0 && maxRate === 0 && cogs === 0;
        }
        if (type === "any_zero_data1") {
            return rate === 0 || minRate === 0 || maxRate === 0 || cogs === 0;
        }
        return true;
    };

    const radioFilteredRows = useMemo(() => {
        return rawData1.filter(row => matchesZeroFilter(row, zeroFilter, mappedProductIds));
    }, [rawData1, zeroFilter, mappedProductIds]);

    const syncDerivedColumnsIntoTable = React.useCallback((nextDerived: DerivedColumnDefinition[]) => {
        setColumns((prev) => {
            const derivedIds = new Set(nextDerived.map((d) => d.id));
            const baseOnly = prev.filter(
                (c) => !c.key.startsWith("derived__") || derivedIds.has(c.key)
            );
            const existingKeys = new Set(baseOnly.map((c) => c.key));
            let nextOrder = baseOnly.length;
            const added = nextDerived
                .filter((d) => !existingKeys.has(d.id))
                .map((d) => ({
                    key: d.id,
                    label: d.name,
                    enabled: true,
                    isNumeric: true,
                    order: nextOrder++,
                }));
            return [
                ...baseOnly.map((c) => {
                    const matched = nextDerived.find((d) => d.id === c.key);
                    return matched ? { ...c, label: matched.name, isNumeric: true } : c;
                }),
                ...added,
            ];
        });
    }, []);

    const processedRows = useMemo(() => {
        const filtered = radioFilteredRows.filter(row => {
            // Text Header filters
            for (const [key, filterVals] of Object.entries(columnFilters)) {
                if (Array.isArray(filterVals) && filterVals.length > 0) {
                    const val = String(row[key] ?? "");
                    if (!filterVals.includes(val)) {
                        return false;
                    }
                }
            }
            return true;
        });
        if (derivedColumns.length === 0) return filtered;
        return filtered.map((row) => {
            const nextRow: any = { ...row };
            const cache: Record<string, number> = {};
            derivedColumns.forEach((def) => {
                nextRow[def.id] = evaluateDerivedFormula(nextRow, def, derivedColumns, cache);
            });
            return nextRow;
        });
    }, [radioFilteredRows, columnFilters, derivedColumns]);

    const allNumericKeys = useMemo(
        () =>
            Array.from(
                new Set([
                    ...NUMERIC_KEYS,
                    ...columns.filter((c) => c.isNumeric).map((c) => c.key),
                    ...derivedColumns.map((d) => d.id),
                ])
            ),
        [columns, derivedColumns]
    );

    /* ================= NUMERICAL FILTER HOOK ================= */
    const {
        sortConfig: numSortConfig,
        rangeFilter: numRangeFilter,
        setRangeFilter: setNumRangeFilter,
        filterAnchor: numFilterAnchor,
        setFilterAnchor: setNumFilterAnchor,
        activeHeader: numActiveHeader,
        handleSort: handleNumSort,
        openFilter: openNumFilter,
        filteredAndSortedData: numFilteredAndSortedRows,
        getMinMax,
        clearRangeFilter,
    } = useNumericalFilter(processedRows, allNumericKeys);

    const [sortConfig, setSortConfig] = useState<{
        key: string | null;
        direction: "asc" | "desc";
    }>({
        key: null,
        direction: "asc",
    });

    const sortedRows = useMemo(() => {
        // If sorting numeric column, use the numerical filter hook result
        if (numSortConfig) {
            return numFilteredAndSortedRows;
        }

        // Otherwise handle string sort
        if (!sortConfig.key) return numFilteredAndSortedRows;

        const { key, direction } = sortConfig;

        return [...numFilteredAndSortedRows].sort((a, b) => {
            const valA = String(a[key] ?? "");
            const valB = String(b[key] ?? "");

            return direction === "asc"
                ? valA.localeCompare(valB, undefined, { numeric: true, sensitivity: "base" })
                : valB.localeCompare(valA, undefined, { numeric: true, sensitivity: "base" });
        });
    }, [numFilteredAndSortedRows, sortConfig, numSortConfig]);

    /* ================= GROUPING ================= */

    const buildGroupedData = React.useCallback(
        (data: any[], level: number, parentKey = ""): any[] => {
            const groupKey = grouping[level];
            if (!groupKey) return data;

            const map = new Map<string, any[]>();

            for (const row of data) {
                const val = String(row[groupKey] ?? "Others");
                if (!map.has(val)) {
                    map.set(val, []);
                }
                map.get(val)!.push(row);
            }

            let groups = Array.from(map.entries()).map(([value, rows]) => ({
                __group: true,
                __key: `${parentKey}${groupKey}:${value}`,
                __value: value,
                __level: level,
                __rows: rows,
            }));

            // Sort groups when sort column is selected
            const sortKey = sortConfig.key || numSortConfig?.key;
            const sortOrder = sortConfig.key ? sortConfig.direction : numSortConfig?.direction;

            if (sortKey) {
                groups.sort((a, b) => {
                    const getValue = (group: any) => {
                        const col = columns.find(c => c.key === sortKey);
                        if (col?.isNumeric) {
                            return group.__rows.reduce(
                                (sum: number, r: any) => sum + Number(r[sortKey] || 0),
                                0
                            );
                        }
                        return String(group.__rows[0]?.[sortKey] ?? "");
                    };

                    const aVal = getValue(a);
                    const bVal = getValue(b);

                    if (typeof aVal === "number" && typeof bVal === "number") {
                        return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
                    }

                    return sortOrder === "asc"
                        ? String(aVal).localeCompare(String(bVal), undefined, { numeric: true, sensitivity: "base" })
                        : String(bVal).localeCompare(String(aVal), undefined, { numeric: true, sensitivity: "base" });
                });
            }

            return groups;
        },
        [grouping, sortConfig, numSortConfig, columns]
    );

    const groupedRows = useMemo(() => {
        if (!grouping.length) return sortedRows;
        return buildGroupedData(sortedRows, 0);
    }, [sortedRows, grouping, buildGroupedData]);

    const collectGroupKeysAtLevel = (
        list: any[],
        targetLevel: number,
        out: string[] = []
    ): string[] => {
        for (const r of list) {
            if (!r.__group) continue;
            if (r.__level === targetLevel) {
                out.push(r.__key);
            } else if (r.__level < targetLevel) {
                const children = buildGroupedData(
                    r.__rows,
                    r.__level + 1,
                    `${r.__key} > `
                );
                collectGroupKeysAtLevel(children, targetLevel, out);
            }
        }
        return out;
    };

    const handleToggleGroupLevel = (level: number, currentlyExpanded: boolean) => {
        const levelKeys = collectGroupKeysAtLevel(groupedRows, level);
        const nextExpanded = !currentlyExpanded;
        setExpandedLevels((prev) =>
            nextExpanded
                ? (prev.includes(level) ? prev : [...prev, level])
                : prev.filter((l) => l !== level)
        );
        setExpandedKeys((prev) => {
            if (nextExpanded) {
                const set = new Set(prev);
                levelKeys.forEach((k) => set.add(k));
                return Array.from(set);
            }
            const removeSet = new Set(levelKeys);
            return prev.filter((k) => !removeSet.has(k));
        });
    };

    const flattenRows = (list: any[]): any[] => {
        const result: any[] = [];
        const walk = (items: any[]) => {
            for (const r of items) {
                result.push(r);
                if (r.__group && (expandedLevels.includes(r.__level) || expandedKeys.includes(r.__key))) {
                    const children = buildGroupedData(
                        r.__rows,
                        r.__level + 1,
                        `${r.__key} > `
                    );
                    walk(children);
                }
            }
        };
        walk(list);
        return result;
    };

    const paginatedSourceRows = useMemo(() => {
        return grouping.length ? flattenRows(groupedRows) : sortedRows;
    }, [groupedRows, sortedRows, grouping, expandedKeys, expandedLevels]);

    const finalRows = useMemo(() => {
        const start = (page - 1) * rowsPerPage;
        const end = start + rowsPerPage;
        return paginatedSourceRows.slice(start, end);
    }, [paginatedSourceRows, page, rowsPerPage]);

    const getTotal = (columnKey: string) => {
        if (sortedRows.length === 0) return 0;
        const sum = sortedRows.reduce(
            (s: number, r: any) => s + Number(r[columnKey] || 0),
            0
        );
        if (columnKey === "GP_Percentage_COGS" || columnKey === "Margin_Percentage") {
            return Number((sum / sortedRows.length).toFixed(2));
        }
        const mode = aggregationMode[columnKey] || "sum";
        if (mode === "avg") {
            return Number((sum / sortedRows.length).toFixed(2));
        }
        return Number(sum.toFixed(2));
    };

    const getGroupTotal = (columnKey: string, groupRows: any[]) => {
        if (!groupRows || groupRows.length === 0) return 0;
        const sum = groupRows.reduce(
            (s: number, r: any) => s + Number(r[columnKey] || 0),
            0
        );
        if (columnKey === "GP_Percentage_COGS" || columnKey === "Margin_Percentage") {
            return Number((sum / groupRows.length).toFixed(2));
        }
        const mode = aggregationMode[columnKey] || "sum";
        if (mode === "avg") {
            return Number((sum / groupRows.length).toFixed(2));
        }
        return Number(sum.toFixed(2));
    };

    /* ================= HANDLERS ================= */

    const handleAggregationModeChange = (key: string, mode: "sum" | "avg") => {
        setAggregationMode((prev) => {
            const next = { ...prev };
            if (mode === "avg") {
                // If user selects Avg on any column, set all enabled numerical columns to Avg by default
                enabledColumns.forEach((c) => {
                    if (c.isNumeric) {
                        next[c.key] = "avg";
                    }
                });
            } else {
                // If user changes a specific column back to Sum manually, only change that column
                next[key] = "sum";
            }
            return next;
        });
    };

    const handleHeaderClick = (e: React.MouseEvent<HTMLElement>, key: string) => {
        const col = columns.find(x => x.key === key);
        if (col?.isNumeric) return; // Handled by Numerical Filter Hook

        setActiveHeader(key);
        setFilterAnchor(e.currentTarget);
    };

    const handleSortClick = (e: React.MouseEvent, key: string) => {
        e.stopPropagation();
        setSortConfig(prev => {
            if (prev.key === key) {
                return { key, direction: prev.direction === "asc" ? "desc" : "asc" };
            }
            return { key, direction: "asc" };
        });
    };

    const handleDragEnd = (event: any) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const enabledCols = columns
            .filter(c => c.enabled)
            .sort((a, b) => a.order - b.order);
        const oldIndex = enabledCols.findIndex(c => c.key === active.id);
        const newIndex = enabledCols.findIndex(c => c.key === over.id);
        const reordered = arrayMove(enabledCols, oldIndex, newIndex);
        const newColumns = columns.map(col => {
            const found = reordered.findIndex(r => r.key === col.key);
            if (found !== -1) {
                return { ...col, order: found };
            }
            return col;
        });
        setColumns(newColumns);
    };

    const handleToggleColumn = (key: string) => {
        setColumns(prev => {
            const target = prev.find(c => c.key === key);
            if (!target) return prev;

            const isEnabling = !target.enabled;
            let updated = prev.map(c => (c.key === key ? { ...c, enabled: !c.enabled } : c));

            if (isEnabling) {
                const enabledCols = updated.filter(c => c.enabled && c.key !== key);
                const maxOrder = enabledCols.reduce((max, c) => Math.max(max, c.order), -1);
                updated = updated.map(c => (c.key === key ? { ...c, order: maxOrder + 1 } : c));
            }

            const enabledSorted = updated.filter(c => c.enabled).sort((a, b) => a.order - b.order);
            return updated.map(c => {
                if (c.enabled) {
                    return { ...c, order: enabledSorted.indexOf(c) };
                }
                return c;
            });
        });
    };

    const filterOptions = useMemo(() => {
        if (!activeHeader) return [];
        const vals = [...new Set(radioFilteredRows.map(x => String(x[activeHeader] ?? "")))].filter(Boolean);
        return vals.sort();
    }, [activeHeader, radioFilteredRows]);

    /* ================= DRAWER SUBMIT/RESET ================= */

    const handleApplyFilters = () => {
        setToDate(tempToDate);
        setZeroFilter(tempZeroFilter);
        setDrawerOpen(false);
    };



    /* ================= EXPORT LOGIC ================= */

    const handleExportExcel = () => {
        const headers = ["S.No", ...enabledColumns.map((c) => c.label)];
        const totalRow = [
            "Total",
            ...enabledColumns.map((c) => {
                if (!c.isNumeric) return "";
                const val = getTotal(c.key);
                return c.key === "GP_Percentage_COGS" || c.key === "Margin_Percentage"
                    ? `${val}%`
                    : val;
            }),
        ];

        const aoa: any[][] = [headers, totalRow];
        const rowMeta: Array<{ kind: "header" | "total" | "group0" | "group1" | "data"; index: number }> = [
            { kind: "header", index: 0 },
            { kind: "total", index: 1 },
        ];

        let serial = 1;
        let dataRowCount = 0;

        paginatedSourceRows.forEach((row) => {
            if (row.__group) {
                const groupColKey = grouping[row.__level];
                const rowArr = [
                    "",
                    ...enabledColumns.map((c) => {
                        if (c.key === groupColKey) {
                            return row.__value ?? "";
                        }
                        if (c.isNumeric) {
                            const val = getGroupTotal(c.key, row.__rows);
                            return c.key === "GP_Percentage_COGS" || c.key === "Margin_Percentage"
                                ? `${val}%`
                                : val;
                        }
                        return "";
                    }),
                ];
                rowMeta.push({ kind: row.__level === 0 ? "group0" : "group1", index: aoa.length });
                aoa.push(rowArr);
            } else {
                const rowArr = [
                    serial++,
                    ...enabledColumns.map((c) => {
                        const rawVal = row[c.key];
                        if (c.isNumeric) {
                            const num = Number(rawVal ?? 0);
                            return c.key === "GP_Percentage_COGS" || c.key === "Margin_Percentage"
                                ? `${num}%`
                                : num;
                        }
                        return rawVal ?? "";
                    }),
                ];
                rowMeta.push({ kind: "data", index: dataRowCount++ });
                aoa.push(rowArr);
            }
        });

        const worksheet = XLSX.utils.aoa_to_sheet(aoa);

        const thinBorder = (rgb: string) => ({
            top: { style: "thin", color: { rgb } },
            bottom: { style: "thin", color: { rgb } },
            left: { style: "thin", color: { rgb } },
            right: { style: "thin", color: { rgb } },
        });

        aoa.forEach((rowVals, rIdx) => {
            const meta = rowMeta[rIdx];
            rowVals.forEach((_, cIdx) => {
                const cellRef = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
                const cell = worksheet[cellRef];
                if (!cell) return;

                const isNumericCol = cIdx > 0 && Boolean(enabledColumns[cIdx - 1]?.isNumeric);
                const hAlign = cIdx === 0 ? "center" : isNumericCol ? "right" : "left";

                if (meta.kind === "header") {
                    cell.s = {
                        fill: { fgColor: { rgb: "1E3A8A" } },
                        font: { bold: true, color: { rgb: "FFFFFF" }, sz: 10 },
                        alignment: { horizontal: hAlign, vertical: "center" },
                        border: thinBorder("3B82F6"),
                    };
                } else if (meta.kind === "total") {
                    cell.s = {
                        fill: { fgColor: { rgb: "DBEAFE" } },
                        font: { bold: true, color: { rgb: "0F172A" }, sz: 10 },
                        alignment: { horizontal: hAlign, vertical: "center" },
                        border: thinBorder("93C5FD"),
                    };
                } else if (meta.kind === "group0") {
                    cell.s = {
                        fill: { fgColor: { rgb: "E0F2FE" } },
                        font: { bold: true, color: { rgb: "0369A1" }, sz: 10 },
                        alignment: { horizontal: hAlign, vertical: "center" },
                        border: thinBorder("BAE6FD"),
                    };
                } else if (meta.kind === "group1") {
                    cell.s = {
                        fill: { fgColor: { rgb: "F1F5F9" } },
                        font: { bold: true, color: { rgb: "1E293B" }, sz: 10 },
                        alignment: { horizontal: hAlign, vertical: "center" },
                        border: thinBorder("CBD5E1"),
                    };
                } else {
                    cell.s = {
                        fill: { fgColor: { rgb: meta.index % 2 === 0 ? "FFFFFF" : "F8FAFC" } },
                        font: { color: { rgb: "334155" }, sz: 9.5 },
                        alignment: { horizontal: hAlign, vertical: "center" },
                        border: thinBorder("E2E8F0"),
                    };
                }
            });
        });

        worksheet["!cols"] = headers.map((h, cIdx) => {
            const maxLen = Math.max(
                String(h).length,
                ...aoa.slice(1).map((r) => String(r[cIdx] ?? "").length)
            );
            return { wch: Math.min(Math.max(maxLen + 3, 10), 42) };
        });

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Rate Master Admin");
        XLSX.writeFile(workbook, `Rate_Master_Admin_${toDate}.xlsx`);
        toast.success("Excel Exported ✅");
    };

    const handleExportPDF = () => {
        const doc = new jsPDF("l", "pt", "a4");

        const headers = ["S.No", ...enabledColumns.map(c => c.label)];
        let serial = 1;

        const body = [
            [
                "Total",
                ...enabledColumns.map((c) => {
                    if (!c.isNumeric) return "";
                    const val = getTotal(c.key);
                    return c.key === "GP_Percentage_COGS" || c.key === "Margin_Percentage"
                        ? `${val}%`
                        : String(val);
                }),
            ],
            ...paginatedSourceRows.map((row) => {
                if (row.__group) {
                    const groupCol = grouping[row.__level];
                    return [
                        "",
                        ...enabledColumns.map(c => {
                            if (c.key === groupCol) {
                                return String(row.__value ?? "");
                            }
                            if (c.isNumeric) {
                                const val = getGroupTotal(c.key, row.__rows);
                                return (c.key === "GP_Percentage_COGS" || c.key === "Margin_Percentage")
                                    ? `${val}%`
                                    : String(val);
                            }
                            return "";
                        })
                    ];
                } else {
                    return [
                        String(serial++),
                        ...enabledColumns.map(c => String(row[c.key] ?? ""))
                    ];
                }
            }),
        ];

        autoTable(doc, {
            head: [headers],
            body: body,
            theme: "striped",
            styles: { fontSize: 8 },
            headStyles: { fillColor: [30, 58, 138] }
        });

        doc.save(`Rate_Master_Admin_${toDate}.pdf`);
        toast.success("PDF Exported ✅");
    };

    /* ================= RENDER ================= */

    return (
        <>
            <PageHeader
                parentReportName={parentReportName}
                onExportExcel={handleExportExcel}
                onExportPDF={handleExportPDF}
                onReportChange={(template) => {
                    if (!template || !template.Report_Id) {
                        handleClearTemplate();
                    } else {
                        setSelectedTemplateId(template.Report_Id);
                        setReportName(template.Report_Name || "");
                        setIsMobileTemplate(
                            template.Mobile === 1 ||
                            template.Mobile === true ||
                            template.mobile === 1 ||
                            template.mobile === true
                        );
                        handleLoadTemplate(template.Report_Id);
                    }
                }}
                onQuickSave={() => {
                    if (!selectedTemplateId) {
                        setReportName("");
                        setIsMobileTemplate(false);
                    }
                    setSaveDialogOpen(true);
                }}
                settingsSlot={
                    <Box display="flex" gap={1}>
                        <Tooltip title="Group By">
                            <IconButton
                                size="small"
                                onClick={() => {
                                    setPendingGrouping(grouping);
                                    setGroupDialogOpen(true);
                                }}
                                sx={{
                                    height: 24,
                                    width: 24,
                                    backgroundColor: "#fff",
                                    borderRadius: 0.5,
                                }}
                            >
                                <GroupWorkIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>

                        <Tooltip title="Table Settings">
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
                    </Box>
                }
            />

            <AppLayout fullWidth>
                <Box px={2} pb={1} pt={1}>
                    {loading && (
                        <Box display="flex" justifyContent="flex-end" mb={1}>
                            <CircularProgress size={20} color="primary" />
                        </Box>
                    )}

                    <TableContainer component={Paper} elevation={1} sx={{ borderRadius: 2, border: "1px solid #cbd5e1", overflow: "auto", maxHeight: "calc(100vh - 110px)" }}>
                        <Table size="small" stickyHeader>
                            <TableHead
                                sx={{
                                    background: "#1E3A8A",
                                    position: "sticky",
                                    top: 0,
                                    zIndex: 3
                                }}
                            >
                                <TableRow>
                                    <TableCell sx={{ color: "#fff", fontSize: "0.75rem", fontWeight: 700, bgcolor: "#1E3A8A", borderRight: "1px solid #2448b2" }}>
                                        S.No
                                    </TableCell>
                                    {enabledColumns.map((c) => (
                                        <TableCell
                                            key={c.key}
                                            align={c.isNumeric ? "right" : "left"}
                                            sx={{
                                                color: "#fff",
                                                cursor: "pointer",
                                                fontWeight: 700,
                                                fontSize: "0.75rem",
                                                bgcolor: "#1E3A8A",
                                                borderRight: "1px solid #2448b2",
                                                whiteSpace: "nowrap"
                                            }}
                                            onClick={(e) => {
                                                if (c.isNumeric) {
                                                    openNumFilter(e, c.key);
                                                } else {
                                                    handleHeaderClick(e, c.key);
                                                }
                                            }}
                                        >
                                            {c.isNumeric ? (
                                                <SortableHeaderLabel
                                                    label={c.label}
                                                    columnKey={c.key}
                                                    sortConfig={numSortConfig}
                                                    onSort={handleNumSort}
                                                    isFiltered={Boolean(columnFilters[c.key] !== undefined || numRangeFilter?.[c.key])}
                                                    onOpenFilter={(e) => openNumFilter(e, c.key)}
                                                    aggregationMode={aggregationMode[c.key]}
                                                />
                                            ) : (
                                                <Box display="flex" alignItems="center" justifyContent="space-between">
                                                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.4 }}>
                                                        <span>{c.label}</span>
                                                        {columnFilters[c.key] !== undefined && (
                                                            <FilterAltIcon sx={{ fontSize: "0.9rem", color: "#fff" }} />
                                                        )}
                                                    </Box>
                                                    <IconButton
                                                        size="small"
                                                        sx={{ color: "#fff", p: 0 }}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleSortClick(e, c.key);
                                                        }}
                                                    >
                                                        {sortConfig.key === c.key ? (
                                                            sortConfig.direction === "asc" ? (
                                                                <ArrowDropDownIcon fontSize="small" />
                                                            ) : (
                                                                <ArrowDropUpIcon fontSize="small" />
                                                            )
                                                        ) : (
                                                            <ArrowDropDownIcon
                                                                fontSize="small"
                                                                sx={{ opacity: 0.3 }}
                                                            />
                                                        )}
                                                    </IconButton>
                                                </Box>
                                            )}
                                        </TableCell>
                                    ))}
                                </TableRow>
                                <TableRow
                                    sx={{
                                        background: "#f3f4f6",
                                        position: "sticky",
                                        top: 36,
                                        zIndex: 2,
                                    }}
                                >
                                    <TableCell sx={{ fontWeight: 700, bgcolor: "#f3f4f6" }}>Total</TableCell>
                                    {enabledColumns.map((c) => (
                                        <TableCell key={c.key} align={c.isNumeric ? "right" : "left"} sx={{ fontWeight: 700, bgcolor: "#f3f4f6" }}>
                                            {c.isNumeric
                                                ? c.key === "GP_Percentage_COGS" || c.key === "Margin_Percentage"
                                                    ? `${getTotal(c.key)}%`
                                                    : CURRENCY_KEYS.includes(c.key)
                                                        ? formatINR(getTotal(c.key))
                                                        : getTotal(c.key)
                                                : ""}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>

                            <TableBody>
                                {(() => {
                                    serialRef.current = (page - 1) * rowsPerPage;

                                    return finalRows.map((row: any, i) => {
                                        if (row.__group) {
                                            const expanded = expandedLevels.includes(row.__level) || expandedKeys.includes(row.__key);

                                            return (
                                                <TableRow key={row.__key} sx={{ background: "#F1F5F9" }}>
                                                    <TableCell sx={{ borderRight: "1px solid #cbd5e1" }}>
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => handleToggleGroupLevel(row.__level, expanded)}
                                                        >
                                                            {expanded ? (
                                                                <ExpandMoreIcon fontSize="small" />
                                                            ) : (
                                                                <ChevronRightIcon fontSize="small" />
                                                            )}
                                                        </IconButton>
                                                    </TableCell>

                                                    {enabledColumns.map(c => {
                                                        const currentGroupKey = grouping[row.__level];

                                                        if (c.key === currentGroupKey) {
                                                            return (
                                                                <TableCell key={c.key} sx={{ fontWeight: 700, borderRight: "1px solid #cbd5e1" }}>
                                                                    {row.__value}
                                                                </TableCell>
                                                            );
                                                        }

                                                        if (c.isNumeric) {
                                                            const val = getGroupTotal(c.key, row.__rows);

                                                            return (
                                                                <TableCell key={c.key} align="right" sx={{ borderRight: "1px solid #cbd5e1" }}>
                                                                    {c.key === "GP_Percentage_COGS" || c.key === "Margin_Percentage"
                                                                        ? `${val}%`
                                                                        : CURRENCY_KEYS.includes(c.key)
                                                                            ? formatINR(val)
                                                                            : val}
                                                                </TableCell>
                                                            );
                                                        }

                                                        return <TableCell key={c.key} sx={{ borderRight: "1px solid #cbd5e1" }} />;
                                                    })}
                                                </TableRow>
                                            );
                                        }

                                        return (
                                            <TableRow key={i} sx={{ "&:hover": { bgcolor: "#f8fafc" } }}>
                                                <TableCell sx={{ borderRight: "1px solid #cbd5e1", fontSize: "0.7rem", py: 0.8 }}>
                                                    {++serialRef.current}
                                                </TableCell>

                                                {enabledColumns.map(c => {
                                                    const align = c.isNumeric ? "right" : "left";
                                                    return (
                                                        <TableCell key={c.key} align={align} sx={{ borderRight: "1px solid #cbd5e1", fontSize: "0.7rem", py: 0.8 }}>
                                                            {c.key === "GP_Percentage_COGS" || c.key === "Margin_Percentage"
                                                                ? (Number(row[c.key]) || 0).toFixed(2) + "%"
                                                                : CURRENCY_KEYS.includes(c.key)
                                                                    ? formatINR(Number(row[c.key]) || 0)
                                                                    : row[c.key] ?? "-"}
                                                        </TableCell>
                                                    );
                                                })}
                                            </TableRow>
                                        );
                                    });
                                })()}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    <CommonPagination
                        totalRows={paginatedSourceRows.length}
                        page={page}
                        rowsPerPage={rowsPerPage}
                        onPageChange={setPage}
                        onRowsPerPageChange={setRowsPerPage}
                    />
                </Box>
            </AppLayout>

            {/* ******* COLUMN SETTINGS MENU ******* */}
            <Menu
                anchorEl={settingsAnchor}
                open={Boolean(settingsAnchor)}
                onClose={() => setSettingsAnchor(null)}
                PaperProps={{
                    sx: {
                        width: 320,
                        maxHeight: 480,
                        px: 2,
                        py: 1.5,
                        boxShadow: "0px 4px 20px rgba(0, 0, 0, 0.1)",
                        borderRadius: 2
                    }
                }}
            >

                <Box sx={{ maxHeight: 400, overflowY: "auto" }}>
                    <Typography variant="caption" fontWeight="bold" color="textSecondary" display="block" mb={1}>
                        Enabled Columns
                    </Typography>

                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                        <SortableContext items={columns.filter(c => c.enabled).sort((a, b) => a.order - b.order).map(c => c.key)} strategy={verticalListSortingStrategy}>
                            {columns
                                .filter(c => c.enabled)
                                .sort((a, b) => a.order - b.order)
                                .map(col => (
                                    <SortableColumnRow
                                        key={col.key}
                                        column={col}
                                        onToggle={handleToggleColumn}
                                        hasActiveFilter={columnFilters[col.key] !== undefined}
                                    />
                                ))}
                        </SortableContext>
                    </DndContext>

                    <Box mt={2}>
                        <Typography variant="caption" fontWeight="bold" color="textSecondary" display="block" mb={1}>
                            Disabled Columns
                        </Typography>

                        {columns
                            .filter(c => !c.enabled)
                            .map(col => (
                                <Box
                                    key={col.key}
                                    display="flex"
                                    justifyContent="space-between"
                                    alignItems="center"
                                    py={0.5}
                                    pl={1}
                                >
                                    <Typography fontSize="0.75rem">{col.label}</Typography>

                                    <Switch
                                        size="medium"
                                        checked={col.enabled}
                                        onChange={() => handleToggleColumn(col.key)}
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
                            ))}
                    </Box>
                </Box>
            </Menu>

            {/* ******* STRING COLUMN HEADER FILTER MENU ******* */}
            <HeaderFilterMenu
                anchorEl={filterAnchor}
                open={Boolean(filterAnchor)}
                onClose={() => {
                    setFilterAnchor(null);
                    setActiveHeader(null);
                }}
                columnKey={activeHeader}
                columnLabel={columns.find((c) => c.key === activeHeader)?.label || activeHeader || undefined}
                options={filterOptions}
                rows={radioFilteredRows}
                columnFilters={columnFilters}
                selectedValues={activeHeader ? columnFilters[activeHeader] : undefined}
                onFilterChange={(selected: string[] | undefined) => {
                    if (activeHeader) {
                        setColumnFilters((prev) => {
                            const copy = { ...prev };
                            if (selected === undefined) {
                                delete copy[activeHeader];
                            } else {
                                copy[activeHeader] = selected;
                            }
                            return copy;
                        });
                    }
                }}
            />

            {/* ******* NUMERICAL RANGE FILTER MENU ******* */}
            <NumericalFilterMenu
                anchorEl={numFilterAnchor}
                open={Boolean(numFilterAnchor)}
                onClose={() => setNumFilterAnchor(null)}
                activeHeader={numActiveHeader}
                min={numActiveHeader ? getMinMax(numActiveHeader).min : 0}
                max={numActiveHeader ? getMinMax(numActiveHeader).max : 100}
                rangeFilter={numRangeFilter}
                onRangeChange={(key, range) => setNumRangeFilter(p => ({ ...p, [key]: range }))}
                onClear={clearRangeFilter}
                aggregationMode={aggregationMode}
                onAggregationModeChange={handleAggregationModeChange}
            />

            {/* ******* GROUPING DIALOG ******* */}
            <Dialog
                open={groupDialogOpen}
                onClose={() => setGroupDialogOpen(false)}
                fullWidth
                maxWidth="sm"
            >
                <DialogTitle sx={{ color: "#1E3A8A", fontWeight: "bold" }}>Group By Columns</DialogTitle>
                <DialogContent>
                    {[0, 1, 2].map(level => (
                        <TextField
                            key={level}
                            select
                            fullWidth
                            margin="dense"
                            label={`Level ${level + 1}`}
                            value={pendingGrouping[level] || ""}
                            onChange={e => {
                                const copy = [...pendingGrouping];
                                copy[level] = e.target.value;
                                setPendingGrouping(copy);
                            }}
                        >
                            <MenuItem value="">
                                No Grouping (Level {level + 1})
                            </MenuItem>
                            {enabledColumns.map(col => (
                                <MenuItem
                                    key={col.key}
                                    value={col.key}
                                    disabled={pendingGrouping.includes(col.key)}
                                >
                                    {col.label}
                                </MenuItem>
                            ))}
                        </TextField>
                    ))}
                </DialogContent>
                <DialogActions>
                    <Button color="warning" onClick={() => setGroupDialogOpen(false)}>
                        Close
                    </Button>
                    <Button
                        variant="contained"
                        sx={{ bgcolor: "#1E3A8A", "&:hover": { bgcolor: "#152a66" } }}
                        onClick={() => {
                            setGrouping(pendingGrouping.filter(Boolean));
                            setExpandedKeys([]);
                    setExpandedLevels([]);
                            setGroupDialogOpen(false);
                        }}
                    >
                        Apply Grouping
                    </Button>
                </DialogActions>
            </Dialog>

            {/* ******* TEMPLATE SAVE DIALOG ******* */}
            <Dialog open={saveDialogOpen} onClose={() => setSaveDialogOpen(false)}>
                <DialogTitle sx={{ color: "#1E3A8A", fontWeight: "bold" }}>
                    {selectedTemplateId ? "Update Template" : "Save as Template"}
                </DialogTitle>
                <DialogContent>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1 }}>
                        <TextField
                            autoFocus
                            margin="dense"
                            label="Template Name"
                            fullWidth
                            size="small"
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
                <DialogActions>
                    <Button onClick={() => setSaveDialogOpen(false)} color="warning">
                        Cancel
                    </Button>
                    <Button onClick={handleQuickSave} variant="contained" sx={{ bgcolor: "#1E3A8A" }}>
                        Save
                    </Button>
                </DialogActions>
            </Dialog>

            {/* ******* FILTER DRAWER ******* */}
            <ReportFilterDrawer
                open={drawerOpen}
                onToggle={() =>
                    setDrawerOpen((p) => {
                        if (!p) setTempDerivedColumns(derivedColumns);
                        return !p;
                    })
                }
                onClose={() => setDrawerOpen(false)}
                onApply={() => {
                    setDerivedColumns(tempDerivedColumns);
                    syncDerivedColumnsIntoTable(tempDerivedColumns);
                    handleApplyFilters();
                }}
            >
                <Box display="flex" flexDirection="column" gap={3} p={1}>
                    <Box>
                        <Typography variant="subtitle2" gutterBottom fontWeight="bold" color="#1E3A8A">
                            Date
                        </Typography>
                        <TextField
                            type="date"
                            fullWidth
                            size="small"
                            value={tempToDate}
                            onChange={(e) => setTempToDate(e.target.value)}
                        />
                    </Box>

                    <Box>
                        <Typography variant="subtitle2" gutterBottom fontWeight="bold" color="#1E3A8A">
                            Zero Value Filter
                        </Typography>
                        <RadioGroup
                            value={zeroFilter}
                            onChange={(e) => {
                                const val = e.target.value as any;
                                setZeroFilter(val);
                                setTempZeroFilter(val);
                            }}
                        >
                            <FormControlLabel value="updated" control={<Radio size="small" />} label="Today's Movement List" />
                            <FormControlLabel value="all_zero" control={<Radio size="small" />} label="All Movement List Columns are 0 " />
                            <FormControlLabel value="any_zero" control={<Radio size="small" />} label="Any Movement List Column is 0 " />
                            <FormControlLabel value="all_zero_data1" control={<Radio size="small" />} label="All Columns are 0 " />
                            <FormControlLabel value="any_zero_data1" control={<Radio size="small" />} label="Any of the Column is 0 " />
                            <FormControlLabel value="all" control={<Radio size="small" />} label="All" />
                        </RadioGroup>
                    </Box>

                    <Button
                        fullWidth
                        size="small"
                        variant="outlined"
                        startIcon={<FunctionsIcon />}
                        onClick={() => {
                            setTempDerivedColumns(derivedColumns);
                            setDrawerOpen(false);
                            setFormulaDialogOpen(true);
                        }}
                        sx={{
                            textTransform: "none",
                            fontWeight: 700,
                            fontSize: "0.78rem",
                            color: "#1E3A8A",
                            borderColor: "#1E3A8A",
                            bgcolor: "#f8fafc",
                            py: 0.9,
                            "&:hover": { bgcolor: "#eff6ff", borderColor: "#1E3A8A" },
                        }}
                    >
                        Custom Formula Column
                        {derivedColumns.length > 0 ? ` (${derivedColumns.length})` : ""}
                    </Button>
                </Box>
            </ReportFilterDrawer>

            <DerivedColumnBuilder
                hideTrigger
                open={formulaDialogOpen}
                onClose={() => {
                    setDerivedColumns(tempDerivedColumns);
                    syncDerivedColumnsIntoTable(tempDerivedColumns);
                    setFormulaDialogOpen(false);
                }}
                availableColumns={enabledColumns.filter(
                    (c) => c.isNumeric && !c.key.startsWith("derived__")
                )}
                derivedColumns={tempDerivedColumns}
                onChangeDerivedColumns={setTempDerivedColumns}
                sampleRow={processedRows[0] || null}
            />


        </>
    );
};

export default RateMasterAdminReport;
