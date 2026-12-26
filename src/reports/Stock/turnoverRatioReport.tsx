import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    Box,
    Button,
    Checkbox,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    FormControlLabel,
    FormLabel,
    IconButton,
    Menu,
    MenuItem,
    Paper,
    Radio,
    RadioGroup,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Tooltip,
    Typography,
} from "@mui/material";
import SettingsIcon from "@mui/icons-material/Settings";
import GroupWorkIcon from "@mui/icons-material/GroupWork";
import FunctionsIcon from "@mui/icons-material/Functions";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import {
    DndContext,
    PointerSensor,
    closestCenter,
    useSensor,
    useSensors,
} from "@dnd-kit/core";
import {
    SortableContext,
    arrayMove,
    useSortable,
    verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import dayjs from "dayjs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx-js-style";
import { toast } from "react-toastify";

import PageHeader from "../../Layout/PageHeader";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import CommonPagination from "../../Components/CommonPagination";
import HeaderFilterMenu from "../../Components/HeaderFilterMenu";
import { SortableHeaderLabel } from "../../Components/SortableHeaderLabel";
import { NumericalFilterMenu } from "../../Components/NumericalFilterMenu";
import { useNumericalFilter } from "../../hooks/useNumericalFilter";
import { SettingsService } from "../../services/reportSettings.services";
import DerivedColumnBuilder, {
    DerivedColumnDefinition,
    evaluateDerivedFormula,
} from "../../Components/DerivedColumnBuilder";
import {
    TURNOVER_SALES_KEYS,
    TurnoverInventoryItem,
    TurnoverRatioReportService,
    TurnoverRatioRow,
    TurnoverSalesKey,
    buildTurnoverRatioRows,
    calculateStockAvailableDays,
    getStockStatusInfo,
    mergeSalesAndStockProducts,
} from "../../services/turnoverratioreport.service";

interface ColumnConfig {
    key: string;
    label: string;
    enabled: boolean;
    isNumeric?: boolean;
    order: number;
    groupBy?: number;
}

const DEFAULT_ENABLED_COLUMNS: ColumnConfig[] = [
    { key: "Item_Name", label: "Item Name", enabled: true, isNumeric: false, order: 0 },
    { key: "LM", label: "LM", enabled: true, isNumeric: true, order: 1 },
    { key: "Bal_Qty", label: "Current Stock", enabled: true, isNumeric: true, order: 2 },
    { key: "Stock_Available_Days", label: "Stock Available Days", enabled: true, isNumeric: true, order: 3 },
    { key: "Status", label: "Status", enabled: true, isNumeric: false, order: 4 },
    { key: "Purchase_Expected", label: "Purchase Expected", enabled: true, isNumeric: false, order: 5 },
];

const KNOWN_DISABLED_LABELS: Record<string, { label: string; isNumeric?: boolean }> = {
    Y1: { label: "Y1", isNumeric: true },
    M6: { label: "M6", isNumeric: true },
    M2: { label: "M2", isNumeric: true },
    M3: { label: "M3", isNumeric: true },
    M9: { label: "M9", isNumeric: true },
    Total_Qty: { label: "Total Qty", isNumeric: true },
    Stock_Group: { label: "Stock Group" },
    Group_ST: { label: "Group ST" },
    Brand: { label: "Brand" },
    Bag: { label: "Bag" },
    S_Sub_Group_1: { label: "S Sub Group 1" },
    Grade_Item_Group: { label: "Grade Item Group" },
    Item_Name_Modified: { label: "Item Name Modified" },
    POS_Group: { label: "POS Group" },
    POS_Item_Name: { label: "POS Item Name" },
    Product_Id: { label: "Product Id" },
    Active: { label: "Active" },
};

const NUMERIC_KEYS = [
    "Y1",
    "M6",
    "M2",
    "LM",
    "M3",
    "M9",
    "Bal_Qty",
    "Total_Qty",
    "Stock_Available_Days",
];

const formatNumber = (val: number, decimals = 2): string => {
    const num = Number(val ?? 0);
    if (!Number.isFinite(num)) return "0";
    return num.toLocaleString("en-IN", {
        minimumFractionDigits: num % 1 !== 0 ? decimals : 0,
        maximumFractionDigits: decimals,
    });
};

const buildColumnsFromProducts = (
    rawList: TurnoverInventoryItem[],
    templateCols?: any[] | null,
    derivedDefs: DerivedColumnDefinition[] = []
): ColumnConfig[] => {
    const knownKeys = new Set(DEFAULT_ENABLED_COLUMNS.map((c) => c.key));
    const extraCols: ColumnConfig[] = [];
    let nextOrder = DEFAULT_ENABLED_COLUMNS.length;

    const addExtra = (key: string) => {
        if (knownKeys.has(key) || key === "Stock_Status" || key === "Management_Action") return;
        knownKeys.add(key);
        const meta = KNOWN_DISABLED_LABELS[key];
        extraCols.push({
            key,
            label: meta?.label || key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
            enabled: false,
            isNumeric: meta?.isNumeric ?? NUMERIC_KEYS.includes(key),
            order: nextOrder++,
        });
    };

    Object.keys(KNOWN_DISABLED_LABELS).forEach(addExtra);
    if (rawList.length > 0) {
        Object.keys(rawList[0]).forEach(addExtra);
    }

    const baseCols: ColumnConfig[] = [...DEFAULT_ENABLED_COLUMNS, ...extraCols];

    if (templateCols && templateCols.length > 0) {
        const templateBased = templateCols.map((t, idx) => {
            const derivedMatch = derivedDefs.find((d) => d.id === t.key);
            return {
                key: t.key,
                label: derivedMatch?.name || t.label || t.key,
                enabled: Boolean(t.enabled),
                order: t.order ?? idx,
                groupBy: t.groupBy ?? 0,
                isNumeric:
                    Boolean(derivedMatch) ||
                    String(t.key).startsWith("derived__") ||
                    NUMERIC_KEYS.includes(t.key),
            };
        });
        const missing = baseCols
            .filter((b) => !templateBased.some((t) => t.key === b.key))
            .map((b, idx) => ({
                ...b,
                enabled: false,
                order: templateBased.length + idx,
            }));
        const missingDerived = derivedDefs
            .filter((d) => !templateBased.some((t) => t.key === d.id))
            .map((d, idx) => ({
                key: d.id,
                label: d.name,
                enabled: true,
                isNumeric: true,
                order: templateBased.length + missing.length + idx,
            }));
        return [...templateBased, ...missing, ...missingDerived];
    }

    return baseCols;
};

const SortableColumnRow: React.FC<{
    column: ColumnConfig;
    onToggle: (key: string, enabled: boolean) => void;
}> = ({ column, onToggle }) => {
    const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
        id: column.key,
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
                py: 0.4,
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
                    {column.label}
                </Typography>
            </Box>
            <Switch
                size="small"
                checked={column.enabled}
                onChange={(_, checked) => onToggle(column.key, checked)}
            />
        </Box>
    );
};

const TurnoverRatioReport: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");

    const [rawItems, setRawItems] = useState<TurnoverInventoryItem[]>([]);
    const [loading, setLoading] = useState(false);

    const [columns, setColumns] = useState<ColumnConfig[]>(() =>
        buildColumnsFromProducts([])
    );
    const [settingsAnchor, setSettingsAnchor] = useState<null | HTMLElement>(null);

    const [page, setPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(100);
    const [drawerOpen, setDrawerOpen] = useState(false);

    // Date & Divisor filters in ReportFilterDrawer
    const [fromDate, setFromDate] = useState(today);
    const [toDate, setToDate] = useState(today);
    const [tempFromDate, setTempFromDate] = useState(today);
    const [tempToDate, setTempToDate] = useState(today);
    const [salesDivisor, setSalesDivisor] = useState<number | null>(null);
    const [tempSalesDivisor, setTempSalesDivisor] = useState<string>("");
    const [godowns, setGodowns] = useState<{ Godown_Id: string | number; Godown_Name: string }[]>([]);
    const [selectedGodownId, setSelectedGodownId] = useState<string>("");
    const [tempSelectedGodownId, setTempSelectedGodownId] = useState<string>("");
    const [zeroFilter, setZeroFilter] = useState<"withoutZero" | "withZero" | "all">("withoutZero");
    const [tempZeroFilter, setTempZeroFilter] = useState<"withoutZero" | "withZero" | "all">("withoutZero");
    const [derivedColumns, setDerivedColumns] = useState<DerivedColumnDefinition[]>([]);
    const [tempDerivedColumns, setTempDerivedColumns] = useState<DerivedColumnDefinition[]>([]);
    const [formulaDialogOpen, setFormulaDialogOpen] = useState(false);

    // PageHeader Group By state
    const [groupDialogOpen, setGroupDialogOpen] = useState(false);
    const [groupBy, setGroupBy] = useState<string[]>([]);
    const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

    // Template states
    const [templateConfig, setTemplateConfig] = useState<any[] | null>(null);
    const [saveDialogOpen, setSaveDialogOpen] = useState(false);
    const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
    const [isEditTemplate, setIsEditTemplate] = useState(false);
    const [reportName, setReportName] = useState("");
    const [isMobileTemplate, setIsMobileTemplate] = useState(false);
    const [parentReportName, setParentReportName] = useState("Turnover Ratio Report");

    // Text column header filter
    const [columnFilters, setColumnFilters] = useState<Record<string, string[] | undefined>>({});
    const [headerAnchor, setHeaderAnchor] = useState<null | HTMLElement>(null);
    const [activeHeader, setActiveHeader] = useState<string | null>(null);

    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

    useEffect(() => {
        let active = true;
        TurnoverRatioReportService.getGodownMaster()
            .then((res) => {
                if (!active) return;
                const list = Array.isArray(res.data?.data)
                    ? res.data.data
                    : Array.isArray(res.data)
                        ? (res.data as any)
                        : [];
                const cleaned = list.filter(
                    (g: any) =>
                        g &&
                        String(g.Godown_Id ?? "").trim() !== "" &&
                        String(g.Godown_Id).trim() !== "0" &&
                        String(g.Godown_Name ?? "").trim() !== ""
                );
                setGodowns(cleaned);
            })
            .catch((err) => {
                console.error("Failed to load godown master:", err);
            });
        return () => {
            active = false;
        };
    }, []);

    const godownDropdownOptions = useMemo(
        () => [
            { label: "All", value: "" },
            ...godowns.map((g) => ({
                label: g.Godown_Name,
                value: String(g.Godown_Id),
            })),
        ],
        [godowns]
    );

    const selectedGodownName = useMemo(() => {
        if (!selectedGodownId) return "";
        return (
            godowns.find((g) => String(g.Godown_Id) === String(selectedGodownId))?.Godown_Name || ""
        );
    }, [godowns, selectedGodownId]);

    const loadData = useCallback(async (fromStr: string, toStr: string, godownId: string) => {
        try {
            setLoading(true);
            const hasGodown = Boolean(godownId && String(godownId).trim() !== "");
            const [salesRes, stockRes] = await Promise.all([
                TurnoverRatioReportService.getSalesProducts({
                    Fromdate: fromStr,
                    Todate: toStr,
                }),
                hasGodown
                    ? TurnoverRatioReportService.getStorageGodownwiseStock({
                        Fromdate: fromStr,
                        Todate: toStr,
                        Godown_Id: godownId,
                    })
                    : TurnoverRatioReportService.getStorageStock({
                        Fromdate: fromStr,
                        Todate: toStr,
                    }),
            ]);
            const salesList: TurnoverInventoryItem[] = Array.isArray(salesRes.data?.data)
                ? salesRes.data.data
                : Array.isArray(salesRes.data)
                    ? (salesRes.data as any)
                    : [];
            const stockList: TurnoverInventoryItem[] = Array.isArray(stockRes.data?.data)
                ? stockRes.data.data
                : Array.isArray(stockRes.data)
                    ? (stockRes.data as any)
                    : [];
            setRawItems(mergeSalesAndStockProducts(salesList, stockList, hasGodown));
            setPage(1);
            setExpandedGroups({});
        } catch (err: any) {
            console.error("Failed to fetch salesReport/products data:", err);
            toast.error(err?.response?.data?.message || "Failed to load Turnover Ratio data");
            setRawItems([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData(fromDate, toDate, selectedGodownId);
    }, [fromDate, toDate, selectedGodownId, loadData]);

    useEffect(() => {
        setColumns((prev) => {
            if (templateConfig) {
                return buildColumnsFromProducts(rawItems, templateConfig, derivedColumns);
            }
            if (rawItems.length === 0) return prev;
            const prevKeys = new Set(prev.map((c) => c.key));
            const next = [...prev];
            let nextOrder = prev.length;
            Object.keys(rawItems[0]).forEach((key) => {
                if (prevKeys.has(key) || key === "Stock_Status" || key === "Management_Action") return;
                prevKeys.add(key);
                const meta = KNOWN_DISABLED_LABELS[key];
                next.push({
                    key,
                    label: meta?.label || key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
                    enabled: false,
                    isNumeric: meta?.isNumeric ?? NUMERIC_KEYS.includes(key),
                    order: nextOrder++,
                });
            });
            return next;
        });
    }, [rawItems, templateConfig, derivedColumns]);

    const enabledColumns = useMemo(
        () => [...columns].filter((c) => c.enabled).sort((a, b) => a.order - b.order),
        [columns]
    );

    const enabledSalesKeys = useMemo<TurnoverSalesKey[]>(() => {
        const enabledSet = new Set(enabledColumns.map((c) => c.key));
        return TURNOVER_SALES_KEYS.filter((k) => enabledSet.has(k));
    }, [enabledColumns]);

    // Keep derived column configs synced inside columns list
    const syncDerivedColumnsIntoTable = useCallback((nextDerived: DerivedColumnDefinition[]) => {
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

    // Compute Stock_Available_Days, Status & Derived Columns dynamically
    const computedRows: TurnoverRatioRow[] = useMemo(() => {
        const baseRows = buildTurnoverRatioRows(rawItems, enabledSalesKeys, salesDivisor ?? 30);
        if (derivedColumns.length === 0) return baseRows;
        return baseRows.map((row) => {
            const nextRow: any = { ...row };
            const cache: Record<string, number> = {};
            derivedColumns.forEach((def) => {
                nextRow[def.id] = evaluateDerivedFormula(nextRow, def, derivedColumns, cache);
            });
            return nextRow as TurnoverRatioRow;
        });
    }, [rawItems, enabledSalesKeys, salesDivisor, derivedColumns]);

    const allNumericKeys = useMemo(
        () => [...NUMERIC_KEYS, ...derivedColumns.map((d) => d.id)],
        [derivedColumns]
    );

    const enabledNumericKeys = useMemo(() => {
        const keys = columns.filter((c) => c.enabled && c.isNumeric).map((c) => c.key);
        return keys.length > 0 ? keys : allNumericKeys;
    }, [columns, allNumericKeys]);

    const filteredByHeaders = useMemo(() => {
        return computedRows.filter((row) => {
            if (zeroFilter !== "all") {
                const hasData = enabledNumericKeys.some((k) => Number((row as any)[k] ?? 0) !== 0);
                if (zeroFilter === "withoutZero" && !hasData) return false;
                if (zeroFilter === "withZero" && hasData) return false;
            }
            for (const [key, vals] of Object.entries(columnFilters)) {
                if (!vals || vals.length === 0) continue;
                const cellVal = String((row as any)[key] ?? "");
                if (!vals.includes(cellVal)) return false;
            }
            return true;
        });
    }, [computedRows, columnFilters, zeroFilter, enabledNumericKeys]);

    const {
        sortConfig,
        rangeFilter,
        setRangeFilter,
        filterAnchor,
        setFilterAnchor,
        activeHeader: numActiveHeader,
        clearRangeFilter,
        getMinMax,
        handleSort,
        openFilter,
        filteredAndSortedData,
    } = useNumericalFilter(filteredByHeaders, allNumericKeys);

    const primaryGroupKey = groupBy[0] || "";

    const groupedRows = useMemo(() => {
        if (groupBy.length === 0) return [];

        const buildNodes = (
            sourceItems: TurnoverRatioRow[],
            levelIndex: number,
            parentKey: string
        ): any[] => {
            const key = groupBy[levelIndex];
            if (!key) return [];

            const map = new Map<string, TurnoverRatioRow[]>();
            sourceItems.forEach((item) => {
                const rawVal = (item as any)[key];
                const groupVal =
                    rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== ""
                        ? String(rawVal).trim()
                        : "Ungrouped";
                if (!map.has(groupVal)) map.set(groupVal, []);
                map.get(groupVal)!.push(item);
            });

            return Array.from(map.entries())
                .map(([groupValue, items]) => {
                    const y1 = items.reduce((s, r) => s + r.Y1, 0);
                    const m6 = items.reduce((s, r) => s + r.M6, 0);
                    const m2 = items.reduce((s, r) => s + r.M2, 0);
                    const lm = items.reduce((s, r) => s + r.LM, 0);
                    const m3 = items.reduce((s, r) => s + r.M3, 0);
                    const m9 = items.reduce((s, r) => s + r.M9, 0);
                    const totalCurrentStock = items.reduce(
                        (s, r) => s + (r.Bal_Qty > 0 ? r.Bal_Qty : 0),
                        0
                    );
                    const totalAvailableDays = items.reduce(
                        (s, r) => s + (Number(r.Stock_Available_Days) || 0),
                        0
                    );
                    const availableDays =
                        items.length > 0
                            ? Number((totalAvailableDays / items.length).toFixed(2))
                            : 0;
                    const statusInfo = getStockStatusInfo(availableDays);
                    const nodeKey = parentKey ? `${parentKey}__${key}:${groupValue}` : `${key}:${groupValue}`;
                    const children =
                        levelIndex + 1 < groupBy.length
                            ? buildNodes(items, levelIndex + 1, nodeKey)
                            : [];

                    const groupObj: Record<string, any> = {
                        nodeKey,
                        groupKey: key,
                        groupValue,
                        itemCount: items.length,
                        items,
                        children,
                        Y1: y1,
                        M6: m6,
                        M2: m2,
                        LM: lm,
                        M3: m3,
                        M9: m9,
                        Total_Qty: items.reduce((s, r) => s + r.Total_Qty, 0),
                        Bal_Qty: totalCurrentStock,
                        Stock_Available_Days: availableDays,
                        Stock_Status: statusInfo.stockStatus,
                        Management_Action: statusInfo.managementAction,
                        Status: `${statusInfo.stockStatus} - ${statusInfo.managementAction}`,
                    };
                    derivedColumns.forEach((def) => {
                        groupObj[def.id] = items.reduce(
                            (s, r) => s + (Number((r as any)[def.id]) || 0),
                            0
                        );
                    });
                    return groupObj;
                })
                .sort((a, b) => a.groupValue.localeCompare(b.groupValue, undefined, { numeric: true, sensitivity: "base" }));
        };

        return buildNodes(filteredAndSortedData, 0, "");
    }, [filteredAndSortedData, groupBy, enabledSalesKeys, salesDivisor, derivedColumns]);

    const grandTotals = useMemo(() => {
        const y1 = filteredAndSortedData.reduce((s, r) => s + r.Y1, 0);
        const m6 = filteredAndSortedData.reduce((s, r) => s + r.M6, 0);
        const m2 = filteredAndSortedData.reduce((s, r) => s + r.M2, 0);
        const lm = filteredAndSortedData.reduce((s, r) => s + r.LM, 0);
        const m3 = filteredAndSortedData.reduce((s, r) => s + r.M3, 0);
        const m9 = filteredAndSortedData.reduce((s, r) => s + r.M9, 0);
        const totalStock = filteredAndSortedData.reduce(
            (s, r) => s + (r.Bal_Qty > 0 ? r.Bal_Qty : 0),
            0
        );
        const availableDays = calculateStockAvailableDays(
            { Y1: y1, M6: m6, M2: m2, LM: lm, M3: m3, M9: m9, Bal_Qty: totalStock },
            enabledSalesKeys,
            salesDivisor ?? 30
        );
        const totalsObj: Record<string, any> = {
            Y1: y1,
            M6: m6,
            M2: m2,
            LM: lm,
            M3: m3,
            M9: m9,
            Total_Qty: filteredAndSortedData.reduce((s, r) => s + r.Total_Qty, 0),
            Bal_Qty: totalStock,
            Stock_Available_Days: availableDays,
        };
        derivedColumns.forEach((def) => {
            totalsObj[def.id] = filteredAndSortedData.reduce(
                (s, r) => s + (Number((r as any)[def.id]) || 0),
                0
            );
        });
        return totalsObj;
    }, [filteredAndSortedData, enabledSalesKeys]);

    const paginatedFlatRows = useMemo(() => {
        const start = (page - 1) * rowsPerPage;
        return filteredAndSortedData.slice(start, start + rowsPerPage);
    }, [filteredAndSortedData, page, rowsPerPage]);

    const paginatedGroupedRows = useMemo(() => {
        const start = (page - 1) * rowsPerPage;
        return groupedRows.slice(start, start + rowsPerPage);
    }, [groupedRows, page, rowsPerPage]);

    const activeHeaderOptions = useMemo(() => {
        if (!activeHeader) return [];
        const set = new Set<string>();
        computedRows.forEach((r) => set.add(String((r as any)[activeHeader] ?? "")));
        return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
    }, [computedRows, activeHeader]);

    /* ================= TEMPLATE HANDLERS ================= */

    const DIVISOR_META_KEY = "__SALES_DIVISOR__";

    const loadTemplate = async (reportId: number) => {
        try {
            setSelectedTemplateId(reportId);
            const res = await SettingsService.getReportEditData({
                reportId,
                typeId: 1,
            });
            const rawTemplateCols = res.data.data.columns || [];
            const divisorMeta = rawTemplateCols.find((x: any) => x.key === DIVISOR_META_KEY);
            const templateCols = rawTemplateCols.filter((x: any) => x.key !== DIVISOR_META_KEY);

            setTemplateConfig(templateCols);
            const grouped = templateCols
                .filter((x: any) => x.groupBy > 0)
                .sort((a: any, b: any) => a.groupBy - b.groupBy)
                .map((x: any) => x.key);
            setGroupBy(grouped);

            if (res.data.data.reportInfo?.Report_Name) {
                setReportName(res.data.data.reportInfo.Report_Name);
            }
            const reportInfo = res.data?.data?.reportInfo;
            if (reportInfo) {
                setIsMobileTemplate(
                    reportInfo.Mobile === 1 ||
                    reportInfo.Mobile === true ||
                    reportInfo.mobile === 1 ||
                    reportInfo.mobile === true
                );
            }
            if (res.data.data.reportInfo?.Parent_Report) {
                setParentReportName(res.data.data.reportInfo.Parent_Report);
            }

            const rawPreset =
                res.data.data.reportInfo?.Preset_Config ??
                res.data.data.reportInfo?.presetConfig ??
                res.data.data?.presetConfig;
            let parsedPreset: any = null;
            if (rawPreset) {
                try {
                    parsedPreset =
                        typeof rawPreset === "string" ? JSON.parse(rawPreset) : rawPreset;
                } catch {
                    parsedPreset = null;
                }
            }

            const restoredDivisor = Number(
                parsedPreset?.salesDivisor ?? divisorMeta?.label
            );
            if (Number.isFinite(restoredDivisor) && restoredDivisor > 0) {
                setSalesDivisor(restoredDivisor);
                setTempSalesDivisor(String(restoredDivisor));
            } else {
                setSalesDivisor(null);
                setTempSalesDivisor("");
            }

            if (Array.isArray(parsedPreset?.derivedColumns)) {
                setDerivedColumns(parsedPreset.derivedColumns);
                setTempDerivedColumns(parsedPreset.derivedColumns);
            } else {
                setDerivedColumns([]);
                setTempDerivedColumns([]);
            }
        } catch (err) {
            console.error(err);
            toast.error("Failed to load template");
        }
    };

    const handleQuickSave = async () => {
        try {
            if (!reportName.trim()) {
                toast.error("Enter Report Name");
                return;
            }
            const userData = JSON.parse(localStorage.getItem("user") || "{}");
            const createdBy = userData?.id || 0;

            const payloadColumns = columns
                .filter((c) => c.key !== DIVISOR_META_KEY)
                .map((c) => ({
                    key: c.key,
                    label: c.label,
                    enabled: c.enabled,
                    order: c.order,
                    groupBy: groupBy.includes(c.key) ? groupBy.indexOf(c.key) + 1 : 0,
                    dataType: c.isNumeric ? "number" : "nvarchar",
                }));

            const parsedTempDiv = Number(tempSalesDivisor);
            const divisorToSave =
                salesDivisor !== null && salesDivisor > 0
                    ? salesDivisor
                    : Number.isFinite(parsedTempDiv) && parsedTempDiv > 0
                        ? parsedTempDiv
                        : null;

            if (divisorToSave !== null) {
                payloadColumns.push({
                    key: DIVISOR_META_KEY,
                    label: String(divisorToSave),
                    enabled: false,
                    order: 9999,
                    groupBy: 0,
                    dataType: "meta",
                });
            }

            const presetConfigPayload =
                divisorToSave !== null || derivedColumns.length > 0
                    ? {
                        ...(divisorToSave !== null ? { salesDivisor: divisorToSave } : {}),
                        ...(derivedColumns.length > 0 ? { derivedColumns } : {}),
                    }
                    : null;

            if (selectedTemplateId) {
                await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 1,
                    reportName: reportName.trim(),
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: payloadColumns,
                    presetConfig: presetConfigPayload,
                });
                toast.success("Template Updated Successfully");
            } else {
                await SettingsService.saveReportSettings({
                    reportName: reportName.trim(),
                    parentReport: parentReportName || "Turnover Ratio Report",
                    abstractSP: "Turnover_Ratio_Report",
                    expandedSP: "Turnover_Ratio_Report",
                    abstractColumns: payloadColumns,
                    expandedColumns: payloadColumns,
                    createdBy,
                    mobile: isMobileTemplate ? 1 : 0,
                    presetConfig: presetConfigPayload,
                });
                toast.success("Template Saved Successfully");
            }
            setSaveDialogOpen(false);
            setTimeout(() => {
                window.location.reload();
            }, 400);
        } catch (err) {
            console.error(err);
            toast.error("Failed to save template");
        }
    };

    /* ================= EXPORT ================= */

    const handleExportExcel = () => {
        if (!filteredAndSortedData.length) {
            toast.warning("No data to export");
            return;
        }
        const data = filteredAndSortedData.map((row, idx) => {
            const obj: Record<string, any> = { "S.No": idx + 1 };
            enabledColumns.forEach((col) => {
                obj[col.label] = (row as any)[col.key] ?? "";
            });
            return obj;
        });

        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Turnover Ratio");
        XLSX.writeFile(wb, `Turnover_Ratio_Report_${fromDate}_to_${toDate}.xlsx`);
        toast.success("Excel exported successfully");
    };

    const handleExportPDF = () => {
        if (!filteredAndSortedData.length) {
            toast.warning("No data to export");
            return;
        }
        const doc = new jsPDF("l", "mm", "a4");
        doc.setFontSize(13);
        doc.text(
            `Stock Turnover Report (${dayjs(fromDate).format("DD/MM/YYYY")} - ${dayjs(toDate).format("DD/MM/YYYY")})`,
            14,
            12
        );

        const head = [["S.No", ...enabledColumns.map((c) => c.label)]];
        const body = filteredAndSortedData.map((row, idx) => [
            idx + 1,
            ...enabledColumns.map((col) =>
                col.isNumeric
                    ? formatNumber((row as any)[col.key], col.key === "Stock_Available_Days" ? 0 : 2)
                    : (row as any)[col.key] || "-"
            ),
        ]);

        autoTable(doc, {
            startY: 18,
            head,
            body,
            styles: { fontSize: 8 },
            headStyles: { fillColor: [30, 58, 138] },
        });

        doc.save(`Turnover_Ratio_Report_${fromDate}_to_${toDate}.pdf`);
        toast.success("PDF exported successfully");
    };

    const renderStatusCell = (availableDays: number) => {
        const info = getStockStatusInfo(availableDays);
        return (
            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 0.4 }}>
                <Typography sx={{ fontSize: "0.73rem", fontWeight: 600, color: "#0f172a" }}>
                    {info.stockStatus}
                </Typography>
                <Chip
                    size="small"
                    label={info.managementAction}
                    sx={{
                        height: 20,
                        fontSize: "0.66rem",
                        fontWeight: 700,
                        bgcolor: info.badgeBg,
                        color: info.badgeColor,
                        "& .MuiChip-label": { px: 0.9 },
                    }}
                />
            </Box>
        );
    };

    const headerStyle = {
        color: "#fff",
        fontWeight: 600,
        backgroundColor: "#1E3A8A",
        whiteSpace: "normal" as const,
        wordBreak: "break-word" as const,
    };

    return (
        <Box
            sx={{
                width: "100%",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                overflowX: "hidden",
            }}
        >
            <PageHeader
                parentReportName="TURNOVER RATIO REPORT"
                showTemplates={true}
                onExportExcel={handleExportExcel}
                onExportPDF={handleExportPDF}
                onReportChange={(template) => {
                    if (!template) {
                        setIsEditTemplate(false);
                        setSelectedTemplateId(null);
                        setReportName("");
                        setIsMobileTemplate(false);
                        setTemplateConfig(null);
                        setGroupBy([]);
                        setSalesDivisor(null);
                        setTempSalesDivisor("");
                        setDerivedColumns([]);
                        setTempDerivedColumns([]);
                        setColumns(buildColumnsFromProducts(rawItems));
                        return;
                    }
                    setIsEditTemplate(true);
                    setIsMobileTemplate(
                        template.Mobile === 1 ||
                        template.Mobile === true ||
                        template.mobile === 1 ||
                        template.mobile === true
                    );
                    loadTemplate(template.Report_Id);
                }}
                onQuickSave={(parentName) => {
                    setParentReportName(parentName || "Turnover Ratio Report");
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
                                onClick={() => setGroupDialogOpen(true)}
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
                    </Box>
                }
            />

            {/* ReportFilterDrawer: From Date, To Date, Sales Divisor & Custom Formula Column Builder */}
            <ReportFilterDrawer
                open={drawerOpen}
                onToggle={() =>
                    setDrawerOpen((prev) => {
                        if (!prev) {
                            setTempFromDate(fromDate);
                            setTempToDate(toDate);
                            setTempSalesDivisor(salesDivisor ? String(salesDivisor) : "");
                            setTempSelectedGodownId(selectedGodownId);
                            setTempZeroFilter(zeroFilter);
                            setTempDerivedColumns(derivedColumns);
                        }
                        return !prev;
                    })
                }
                onClose={() => setDrawerOpen(false)}
                fromDate={tempFromDate}
                toDate={tempToDate}
                onFromDateChange={setTempFromDate}
                onToDateChange={setTempToDate}
                dropdownLabel="Godown"
                dropdownValue={tempSelectedGodownId}
                dropdownOptions={godownDropdownOptions}
                dropdownSearchable={true}
                onDropdownChange={(val) => setTempSelectedGodownId(String(val ?? ""))}
                onApply={() => {
                    const parsedDivisor = Number(tempSalesDivisor);
                    setSalesDivisor(
                        Number.isFinite(parsedDivisor) && parsedDivisor > 0 ? parsedDivisor : null
                    );
                    setDerivedColumns(tempDerivedColumns);
                    syncDerivedColumnsIntoTable(tempDerivedColumns);
                    setSelectedGodownId(tempSelectedGodownId);
                    setZeroFilter(tempZeroFilter);
                    setFromDate(tempFromDate);
                    setToDate(tempToDate);
                    setPage(1);
                    setDrawerOpen(false);
                }}
            >
                <FormControl sx={{ mt: 1, mb: 1.5, width: "100%" }}>
                    <FormLabel sx={{ fontWeight: 600, fontSize: "0.82rem", color: "#1E3A8A" }}>
                        Data Filter
                    </FormLabel>
                    <RadioGroup
                        value={tempZeroFilter}
                        onChange={(e) =>
                            setTempZeroFilter(e.target.value as "withoutZero" | "withZero" | "all")
                        }
                    >
                        <FormControlLabel
                            value="withoutZero"
                            control={<Radio size="small" />}
                            label="Data without 0"
                        />
                        <FormControlLabel
                            value="withZero"
                            control={<Radio size="small" />}
                            label="Data with 0"
                        />
                        <FormControlLabel
                            value="all"
                            control={<Radio size="small" />}
                            label="All"
                        />
                    </RadioGroup>
                </FormControl>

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
                        mt: 1,
                        mb: 2,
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
                sampleRow={computedRows[0] || null}
            />

            <Box sx={{ mt: 1, flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
                {loading ? (
                    <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
                        <CircularProgress size={36} />
                    </Box>
                ) : (
                    <>
                        {selectedGodownName && (
                            <Box
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    px: 1.5,
                                    py: 0.75,
                                    bgcolor: "#eff6ff",
                                    border: "1px solid #cbd5e1",
                                    borderBottom: "none",
                                }}
                            >
                                <Typography
                                    sx={{
                                        fontSize: "0.84rem",
                                        fontWeight: 700,
                                        color: "#1E3A8A",
                                    }}
                                >
                                    Godown: {selectedGodownName}
                                </Typography>
                            </Box>
                        )}
                        <TableContainer
                            component={Paper}
                            sx={{
                                maxHeight: "calc(100vh - 115px)",
                                borderRadius: 0,
                                border: "1px solid #cbd5e1",
                                overflowY: "auto",
                                overflowX: "hidden",
                                "& th, & td": {
                                    fontSize: "0.74rem",
                                    py: 0.85,
                                    px: 1,
                                    whiteSpace: "normal",
                                    wordBreak: "break-word",
                                },
                            }}
                        >
                            <Table size="small" stickyHeader sx={{ tableLayout: "fixed", width: "100%" }}>
                                <TableHead>
                                    <TableRow>
                                        <TableCell sx={{ ...headerStyle, width: "6%" }}>S.No</TableCell>
                                        {enabledColumns.map((col) => (
                                            <TableCell
                                                key={col.key}
                                                align={col.key === "Status" ? "center" : col.isNumeric ? "right" : "left"}
                                                sx={{
                                                    ...headerStyle,
                                                    cursor: col.isNumeric ? "default" : "pointer",
                                                }}
                                                onClick={
                                                    col.isNumeric
                                                        ? undefined
                                                        : (e) => {
                                                            setActiveHeader(col.key);
                                                            setHeaderAnchor(e.currentTarget);
                                                        }
                                                }
                                            >
                                                {col.isNumeric ? (
                                                    <SortableHeaderLabel
                                                        label={col.label}
                                                        columnKey={col.key}
                                                        sortConfig={sortConfig}
                                                        onSort={handleSort}
                                                        isFiltered={Boolean(columnFilters[col.key] || rangeFilter?.[col.key])}
                                                        onOpenFilter={(e) => openFilter(e, col.key)}
                                                    />
                                                ) : (
                                                    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.4 }}>
                                                        <span>{col.label}</span>
                                                        {columnFilters[col.key] !== undefined && (
                                                            <FilterAltIcon sx={{ fontSize: "0.9rem", color: "#fff" }} />
                                                        )}
                                                    </Box>
                                                )}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                </TableHead>

                                <TableBody>
                                    {filteredAndSortedData.length > 0 && (
                                        <TableRow
                                            sx={{
                                                backgroundColor: "#F8FAFC",
                                                borderBottom: "2px solid #cbd5e1",
                                            }}
                                        >
                                            <TableCell sx={{ fontWeight: 700, color: "#1E3A8A" }}>
                                                Total
                                            </TableCell>
                                            {enabledColumns.map((col) => (
                                                <TableCell
                                                    key={col.key}
                                                    align={col.key === "Status" ? "center" : col.isNumeric ? "right" : "left"}
                                                    sx={{ fontWeight: 700, color: "#1E3A8A" }}
                                                >
                                                    {col.isNumeric && col.key !== "Stock_Available_Days"
                                                        ? formatNumber(
                                                            (grandTotals as any)[col.key] ?? 0,
                                                            2
                                                        )
                                                        : ""}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    )}

                                    {primaryGroupKey ? (
                                        paginatedGroupedRows.length > 0 ? (
                                            (() => {
                                                const renderGroupNodes = (
                                                    nodes: any[],
                                                    levelIndex: number,
                                                    snoPrefix: string
                                                ): React.ReactNode =>
                                                    nodes.map((grp, gIdx) => {
                                                        const isExpanded = Boolean(expandedGroups[grp.nodeKey]);
                                                        const displaySno =
                                                            levelIndex === 0
                                                                ? String((page - 1) * rowsPerPage + gIdx + 1)
                                                                : `${snoPrefix}.${gIdx + 1}`;
                                                        const bgColors = ["#E2E8F0", "#EDF2F7", "#F1F5F9"];

                                                        return (
                                                            <React.Fragment key={grp.nodeKey}>
                                                                <TableRow
                                                                    onClick={() =>
                                                                        setExpandedGroups((prev) => ({
                                                                            ...prev,
                                                                            [grp.nodeKey]: !prev[grp.nodeKey],
                                                                        }))
                                                                    }
                                                                    sx={{
                                                                        backgroundColor: bgColors[levelIndex] || "#F1F5F9",
                                                                        cursor: "pointer",
                                                                        "&:hover": { backgroundColor: "#CBD5E1" },
                                                                    }}
                                                                >
                                                                    <TableCell
                                                                        sx={{
                                                                            fontWeight: 700,
                                                                            color: "#1E3A8A",
                                                                            pl: 1 + levelIndex * 2,
                                                                        }}
                                                                    >
                                                                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                                                                            {isExpanded ? (
                                                                                <ExpandMoreIcon sx={{ fontSize: 16 }} />
                                                                            ) : (
                                                                                <ChevronRightIcon sx={{ fontSize: 16 }} />
                                                                            )}
                                                                            {displaySno}
                                                                        </Box>
                                                                    </TableCell>
                                                                    {enabledColumns.map((col) => (
                                                                        <TableCell
                                                                            key={col.key}
                                                                            align={col.key === "Status" ? "center" : col.isNumeric ? "right" : "left"}
                                                                            sx={{ fontWeight: 700, color: "#1E3A8A" }}
                                                                        >
                                                                            {col.key === grp.groupKey
                                                                                ? `${grp.groupValue} (${grp.itemCount})`
                                                                                : col.key === "Status"
                                                                                    ? renderStatusCell(grp.Stock_Available_Days)
                                                                                    : col.isNumeric
                                                                                        ? formatNumber(
                                                                                            (grp as any)[col.key] ?? 0,
                                                                                            col.key === "Stock_Available_Days" ? 0 : 2
                                                                                        )
                                                                                        : ""}
                                                                        </TableCell>
                                                                    ))}
                                                                </TableRow>

                                                                {isExpanded &&
                                                                    (grp.children && grp.children.length > 0
                                                                        ? renderGroupNodes(grp.children, levelIndex + 1, displaySno)
                                                                        : grp.items.map((item: TurnoverRatioRow, idx: number) => (
                                                                            <TableRow key={`${grp.nodeKey}-${item.Product_Id}-${idx}`} hover>
                                                                                <TableCell sx={{ pl: 2 + (levelIndex + 1) * 2, color: "#64748b" }}>
                                                                                    {idx + 1}
                                                                                </TableCell>
                                                                                {enabledColumns.map((col) => (
                                                                                    <TableCell
                                                                                        key={col.key}
                                                                                        align={col.key === "Status" ? "center" : col.isNumeric ? "right" : "left"}
                                                                                    >
                                                                                        {col.key === "Status"
                                                                                            ? renderStatusCell(item.Stock_Available_Days)
                                                                                            : col.isNumeric
                                                                                                ? formatNumber(
                                                                                                    (item as any)[col.key] ?? 0,
                                                                                                    col.key === "Stock_Available_Days" ? 0 : 2
                                                                                                )
                                                                                                : (item as any)[col.key] || "-"}
                                                                                    </TableCell>
                                                                                ))}
                                                                            </TableRow>
                                                                        )))}
                                                            </React.Fragment>
                                                        );
                                                    });

                                                return renderGroupNodes(paginatedGroupedRows, 0, "");
                                            })()
                                        ) : (
                                            <TableRow>
                                                <TableCell
                                                    colSpan={enabledColumns.length + 1}
                                                    align="center"
                                                    sx={{ py: 6, color: "text.secondary" }}
                                                >
                                                    No records found.
                                                </TableCell>
                                            </TableRow>
                                        )
                                    ) : paginatedFlatRows.length > 0 ? (
                                        paginatedFlatRows.map((item, idx) => (
                                            <TableRow key={String(item.Product_Id) + idx} hover>
                                                <TableCell>{(page - 1) * rowsPerPage + idx + 1}</TableCell>
                                                {enabledColumns.map((col) => (
                                                    <TableCell
                                                        key={col.key}
                                                        align={col.key === "Status" ? "center" : col.isNumeric ? "right" : "left"}
                                                    >
                                                        {col.key === "Status"
                                                            ? renderStatusCell(item.Stock_Available_Days)
                                                            : col.isNumeric
                                                                ? formatNumber(
                                                                    (item as any)[col.key] ?? 0,
                                                                    col.key === "Stock_Available_Days" ? 0 : 2
                                                                )
                                                                : (item as any)[col.key] || "-"}
                                                    </TableCell>
                                                ))}
                                            </TableRow>
                                        ))
                                    ) : (
                                        <TableRow>
                                            <TableCell
                                                colSpan={enabledColumns.length + 1}
                                                align="center"
                                                sx={{ py: 6, color: "text.secondary" }}
                                            >
                                                No records found.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>

                        {filteredAndSortedData.length > 0 && (
                            <CommonPagination
                                totalRows={
                                    primaryGroupKey ? groupedRows.length : filteredAndSortedData.length
                                }
                                page={page}
                                rowsPerPage={rowsPerPage}
                                onPageChange={setPage}
                                onRowsPerPageChange={(val) => {
                                    setRowsPerPage(val);
                                    setPage(1);
                                }}
                            />
                        )}
                    </>
                )}
            </Box>

            {/* Column Settings Menu (Enabled & Disabled Columns) */}
            <Menu
                anchorEl={settingsAnchor}
                open={Boolean(settingsAnchor)}
                onClose={() => setSettingsAnchor(null)}
                PaperProps={{ sx: { width: 300, maxHeight: 480, p: 1.5 } }}
            >
                <Typography fontSize="0.78rem" fontWeight={700} color="#1E3A8A" mb={0.75}>
                    Enabled Columns ({columns.filter((c) => c.enabled).length})
                </Typography>

                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={({ active, over }) => {
                        if (!over || active.id === over.id) return;
                        setColumns((prev) => {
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
                        items={enabledColumns.map((c) => c.key)}
                        strategy={verticalListSortingStrategy}
                    >
                        {enabledColumns.map((col) => (
                            <SortableColumnRow
                                key={col.key}
                                column={col}
                                onToggle={(key, checked) =>
                                    setColumns((prev) =>
                                        prev.map((c) =>
                                            c.key === key ? { ...c, enabled: checked } : c
                                        )
                                    )
                                }
                            />
                        ))}
                    </SortableContext>
                </DndContext>

                <Typography fontSize="0.78rem" fontWeight={700} color="#64748b" mt={1.5} mb={0.5}>
                    Disabled Columns ({columns.filter((c) => !c.enabled).length})
                </Typography>

                <Box sx={{ maxHeight: 210, overflowY: "auto" }}>
                    {columns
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
                                        setColumns((prev) =>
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

            {/* Group By Dialog (Enabled Columns Only) */}
            <Dialog open={groupDialogOpen} onClose={() => setGroupDialogOpen(false)}>
                <DialogTitle>Group By</DialogTitle>
                <DialogContent sx={{ width: 320 }}>
                    {[0, 1, 2].map((level) => (
                        <TextField
                            key={level}
                            select
                            label={`Level ${level + 1}`}
                            fullWidth
                            margin="dense"
                            size="small"
                            value={groupBy[level] || ""}
                            onChange={(e) => {
                                const next = [...groupBy];
                                next[level] = e.target.value;
                                setGroupBy(next.filter(Boolean));
                            }}
                        >
                            <MenuItem value="">None</MenuItem>
                            {enabledColumns.map((c) => (
                                <MenuItem
                                    key={c.key}
                                    value={c.key}
                                    disabled={groupBy.includes(c.key) && groupBy[level] !== c.key}
                                >
                                    {c.label}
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
                        color="info"
                        onClick={() => {
                            setPage(1);
                            setGroupDialogOpen(false);
                        }}
                    >
                        Apply
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Create / Edit Template Dialog */}
            <Dialog open={saveDialogOpen} onClose={() => setSaveDialogOpen(false)}>
                <DialogTitle>{isEditTemplate ? "Edit Template" : "Create Template"}</DialogTitle>
                <DialogContent sx={{ pt: "12px !important", minWidth: 320 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <TextField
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
                <DialogActions>
                    <Button onClick={() => setSaveDialogOpen(false)}>Cancel</Button>
                    <Button variant="contained" onClick={handleQuickSave}>
                        Save
                    </Button>
                </DialogActions>
            </Dialog>

            {/* String Column Header Filter Menu */}
            <HeaderFilterMenu
                anchorEl={headerAnchor}
                open={Boolean(headerAnchor)}
                onClose={() => {
                    setHeaderAnchor(null);
                    setActiveHeader(null);
                }}
                columnKey={activeHeader}
                columnLabel={columns.find((c) => c.key === activeHeader)?.label || ""}
                options={activeHeaderOptions}
                rows={computedRows}
                columnFilters={columnFilters}
                selectedValues={activeHeader ? columnFilters[activeHeader] : undefined}
                onFilterChange={(vals) => {
                    if (!activeHeader) return;
                    setColumnFilters((prev) => ({
                        ...prev,
                        [activeHeader]: vals,
                    }));
                    setPage(1);
                }}
            />

            {/* Numerical Range Filter Menu */}
            {numActiveHeader && (
                <NumericalFilterMenu
                    anchorEl={filterAnchor}
                    open={Boolean(filterAnchor)}
                    onClose={() => setFilterAnchor(null)}
                    activeHeader={numActiveHeader}
                    min={getMinMax(numActiveHeader).min}
                    max={getMinMax(numActiveHeader).max}
                    rangeFilter={rangeFilter}
                    onRangeChange={(key, range) =>
                        setRangeFilter((prev) => ({ ...prev, [key]: range }))
                    }
                    onClear={clearRangeFilter}
                />
            )}
        </Box>
    );
};

export default TurnoverRatioReport;
