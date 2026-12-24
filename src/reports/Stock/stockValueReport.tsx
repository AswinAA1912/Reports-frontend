import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    Box,
    Button,
    Checkbox,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    IconButton,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import UnfoldMoreIcon from "@mui/icons-material/UnfoldMore";
import FunctionsIcon from "@mui/icons-material/Functions";
import dayjs from "dayjs";
import { toast } from "react-toastify";
import AppLayout, { useToggleMode } from "../../Layout/appLayout";
import PageHeader from "../../Layout/PageHeader";
import CommonPagination from "../../Components/CommonPagination";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import DerivedColumnBuilder, {
    DerivedColumnDefinition,
    evaluateDerivedFormula,
} from "../../Components/DerivedColumnBuilder";
import HeaderFilterMenu from "../../Components/HeaderFilterMenu";
import { NumericalFilterMenu } from "../../Components/NumericalFilterMenu";
import { SortableHeaderLabel } from "../../Components/SortableHeaderLabel";
import { useNumericalFilter } from "../../hooks/useNumericalFilter";
import { SettingsService } from "../../services/reportSettings.services";
import { resolveCanonicalParentName } from "../../utils/reportParentRegistry";
import { exportToPDF } from "../../utils/exportToPDF";
import { exportToExcel } from "../../utils/exportToExcel";
import { mapForExport } from "../../utils/exportMapper";
import {
    itemwisestockvaluereportservice,
    godownwisestockvaluereportservice,
    stockGroupingService,
    StockGroupConfig,
    stockWiseReport,
} from "../../services/stockValueReport.service";

/* ================= TYPES ================= */

export interface StockValuePresetConfig {
    toggleMode: "Abstract" | "Expanded";
    expanded?: Record<string, boolean>;
    expandedGroupPaths: string[];
    expandedLevels?: number[];
    selectedFilters: Record<string, any>;
    selectedLevel2ByType: Record<number, string>;
    stockFilter: "hasValues" | "zero" | "all";
    derivedColumns?: DerivedColumnDefinition[];
    nameFilter?: string[];
    rangeFilter?: Record<string, [number, number]>;
    sortConfig?: { key: string; direction: "asc" | "desc" } | null;
}

export interface StockValueGroupNode {
    id: string;
    key: string;
    level: number;
    rows: stockWiseReport[];
    children: StockValueGroupNode[];
}

export type FlattenedStockValueRow =
    | {
          kind: "group";
          node: StockValueGroupNode;
          depth: number;
          isExpanded: boolean;
          rateAvg: number;
          balance: number;
          closingValue: number;
      }
    | {
          kind: "item";
          item: stockWiseReport;
          depth: number;
          serial: number;
          rate: number;
          balance: number;
          closingValue: number;
      };

type Level2Meta = {
    columnName: string;
    type: number;
};

/* ================= SHARED HELPERS (ALSO USED BY BATCH EXPORT) ================= */

export const sum = (rows: stockWiseReport[], key: keyof stockWiseReport) =>
    rows.reduce((s, r) => s + Number(r[key] || 0), 0);

export const getClosingValue = (row: stockWiseReport) =>
    Number(row.Bal_Qty || 0) * Number((row as any).CL_Rate || 0);

export const sumClosingValue = (rows: stockWiseReport[]) =>
    rows.reduce((s, r) => s + getClosingValue(r), 0);

export const avgRate = (rows: stockWiseReport[]) => {
    if (!rows.length) return 0;
    const total = rows.reduce((s, r) => s + Number((r as any).CL_Rate || 0), 0);
    return total / rows.length;
};

export const formatStockValueINR = (value: number) =>
    Number(value || 0).toLocaleString("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

export const extractBagKg = (row: any): number | null => {
    if (!row?.Bag) return null;
    const kg = parseFloat(String(row.Bag).toLowerCase().replace("kg", "").trim());
    return isNaN(kg) || kg <= 0 ? null : kg;
};

export const formatBagCount = (value: number, decimals = 2) =>
    Number(value).toFixed(decimals);

export const formatQtyWithBag = (qty: string | number, row: any) => {
    const q = Number(qty || 0);
    const bagKg = extractBagKg(row);
    if (!bagKg) return q.toFixed(2);
    const bags = q / bagKg;
    return `${q.toFixed(2)} (${formatBagCount(bags)})`;
};

export const getTotalBagCount = (rows: any[], qtyKey: keyof stockWiseReport) => {
    let totalBags = 0;
    let hasBag = false;

    rows.forEach((r) => {
        const qty = Number(r[qtyKey] || 0);
        const bagKg = extractBagKg(r);
        if (bagKg && bagKg > 0) {
            totalBags += qty / bagKg;
            hasBag = true;
        }
    });

    if (!hasBag) return null;
    return Number(totalBags.toFixed(2));
};

export const formatTotalQtyWithBag = (
    qty: number,
    rows: stockWiseReport[],
    qtyKey: keyof stockWiseReport
) => {
    const q = Number(qty || 0);
    const bags = getTotalBagCount(rows, qtyKey);
    if (!bags) return q.toFixed(2);
    return `${q.toFixed(2)} (${bags})`;
};

export const filterStockValueRows = (
    rawData: stockWiseReport[],
    opts: {
        selectedFilters?: Record<string, any>;
        filterLevels?: Record<number, any[]>;
        selectedLevel2ByType?: Record<number, string>;
        level2Meta?: Level2Meta[];
        level2TypeOrder?: number[];
        stockFilter?: "hasValues" | "zero" | "all";
        nameFilter?: string[];
        rangeFilter?: Record<string, [number, number]>;
    }
): stockWiseReport[] => {
    const {
        selectedFilters = {},
        filterLevels = {},
        selectedLevel2ByType = {},
        level2Meta = [],
        level2TypeOrder = [],
        stockFilter = "hasValues",
        nameFilter,
        rangeFilter,
    } = opts;

    let filtered = rawData;

    // LEVEL 1 FILTER
    Object.keys(selectedFilters).forEach((col) => {
        const value = selectedFilters[col];
        const filter = Object.values(filterLevels)
            .flat()
            .find((f: any) => f.columnName === col);

        const valuesArr = Array.isArray(value)
            ? value
            : value !== undefined && value !== null && value !== ""
            ? [value]
            : [];

        const labels = valuesArr
            .map((v: any) => {
                const opt = filter?.options?.find(
                    (o: any) => String(o.value) === String(v)
                );
                return opt ? opt.label : v;
            })
            .filter(Boolean);

        if (labels.length > 0) {
            filtered = filtered.filter((r) =>
                labels.some((lbl: any) => String(r[col]) === String(lbl))
            );
        }
    });

    // LEVEL 2 FILTER
    level2TypeOrder.forEach((type) => {
        const selected = selectedLevel2ByType[type];
        if (!selected) return;
        const meta = level2Meta.find((m) => m.type === type);
        if (!meta) return;
        filtered = filtered.filter(
            (r) => String(r[meta.columnName]) === String(selected)
        );
    });

    // STOCK FILTER
    filtered = filtered.filter((r) => {
        const ob = Number(r.OB_Bal_Qty) || 0;
        const input = Number(r.Pur_Qty) || 0;
        const out = Number(r.Sal_Qty) || 0;
        const cls = Number(r.Bal_Qty) || 0;

        const hasValue = ob !== 0 || input !== 0 || out !== 0 || cls !== 0;
        const isZero = ob === 0 && input === 0 && out === 0 && cls === 0;

        if (stockFilter === "hasValues") return hasValue;
        if (stockFilter === "zero") return isZero;
        return true;
    });

    // HEADER NAME FILTER
    if (nameFilter && nameFilter.length > 0) {
        filtered = filtered.filter((r) =>
            nameFilter.includes(String(r.stock_item_name ?? ""))
        );
    }

    // NUMERICAL RANGE FILTER
    if (rangeFilter) {
        for (const [key, range] of Object.entries(rangeFilter)) {
            if (!range || !Array.isArray(range)) continue;
            filtered = filtered.filter((r) => {
                const val =
                    key === "Rate_Avg"
                        ? Number((r as any).CL_Rate || 0)
                        : key === "Closing_Value"
                        ? getClosingValue(r)
                        : Number((r as any)[key]);
                return isNaN(val) || (val >= range[0] && val <= range[1]);
            });
        }
    }

    return filtered;
};

const naturalCompare = (a: string, b: string) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

const buildGroupLevels = (
    rows: stockWiseReport[],
    groupConfig: StockGroupConfig[],
    level: number,
    parentPath: string
): StockValueGroupNode[] => {
    const cfg = groupConfig[level];
    if (!cfg) return [];

    const map: Record<string, stockWiseReport[]> = {};
    rows.forEach((r: any) => {
        const key = String(r[cfg.columnName] || "Others");
        map[key] ||= [];
        map[key].push(r);
    });

    return Object.entries(map)
        .sort(([keyA], [keyB]) => naturalCompare(keyA, keyB))
        .map(([key, childrenRows]) => {
            const id = parentPath ? `${parentPath} > ${level}:${key}` : `${level}:${key}`;
            return {
                id,
                key,
                level,
                rows: childrenRows,
                children:
                    level + 1 < groupConfig.length
                        ? buildGroupLevels(childrenRows, groupConfig, level + 1, id)
                        : [],
            };
        });
};

export const buildStockValueGroups = (
    rows: stockWiseReport[],
    groupConfig: StockGroupConfig[],
    isExpandedMode: boolean
): StockValueGroupNode[] => {
    if (!isExpandedMode) {
        return buildGroupLevels(rows, groupConfig, 0, "");
    }

    const map: Record<string, stockWiseReport[]> = {};
    rows.forEach((r: any) => {
        const g = String(r.Godown_Name || "Unknown");
        map[g] ||= [];
        map[g].push(r);
    });

    return Object.entries(map)
        .sort(([keyA], [keyB]) => naturalCompare(keyA, keyB))
        .map(([key, godownRows]) => {
            const id = `godown:${key}`;
            return {
                id,
                key,
                level: -1,
                rows: godownRows,
                children: buildGroupLevels(godownRows, groupConfig, 0, id),
            };
        });
};

export const sortStockValueItems = (
    rows: stockWiseReport[],
    sortConfig: { key: string; direction: "asc" | "desc" } | null
): stockWiseReport[] => {
    if (!sortConfig) return rows;
    const { key, direction } = sortConfig;
    const factor = direction === "asc" ? 1 : -1;

    return [...rows].sort((a, b) => {
        if (key === "Name" || key === "stock_item_name") {
            return (
                naturalCompare(
                    String(a.stock_item_name ?? ""),
                    String(b.stock_item_name ?? "")
                ) * factor
            );
        }

        const getNum = (r: stockWiseReport) => {
            if (key === "Rate_Avg" || key === "CL_Rate") {
                return Number((r as any).CL_Rate || 0);
            }
            if (key === "Closing_Value") {
                return getClosingValue(r);
            }
            return Number((r as any)[key] || 0);
        };

        return (getNum(a) - getNum(b)) * factor;
    });
};

export const sortStockValueGroups = (
    groups: StockValueGroupNode[],
    sortConfig: { key: string; direction: "asc" | "desc" } | null
): StockValueGroupNode[] => {
    if (!sortConfig) return groups;
    const { key, direction } = sortConfig;
    const factor = direction === "asc" ? 1 : -1;

    const getGroupSortValue = (g: StockValueGroupNode): number => {
        if (key === "Rate_Avg") return avgRate(g.rows);
        if (key === "Bal_Qty") return sum(g.rows, "Bal_Qty");
        if (key === "Closing_Value") return sumClosingValue(g.rows);
        return 0;
    };

    return [...groups]
        .sort((a, b) => {
            if (key === "Name" || key === "stock_item_name") {
                return naturalCompare(a.key, b.key) * factor;
            }
            return (getGroupSortValue(a) - getGroupSortValue(b)) * factor;
        })
        .map((g) => ({
            ...g,
            rows: sortStockValueItems(g.rows, sortConfig),
            children: g.children.length
                ? sortStockValueGroups(g.children, sortConfig)
                : [],
        }));
};

export const flattenStockValueTree = (
    groups: StockValueGroupNode[],
    expanded: Record<string, boolean>,
    expandedLevels?: number[]
): FlattenedStockValueRow[] => {
    const result: FlattenedStockValueRow[] = [];
    let serial = 0;

    const walk = (nodes: StockValueGroupNode[], depth: number) => {
        nodes.forEach((g) => {
            const isOpen =
                expanded[g.id] !== undefined
                    ? Boolean(expanded[g.id])
                    : Boolean(expandedLevels?.includes(depth));
            result.push({
                kind: "group",
                node: g,
                depth,
                isExpanded: isOpen,
                rateAvg: avgRate(g.rows),
                balance: sum(g.rows, "Bal_Qty"),
                closingValue: sumClosingValue(g.rows),
            });

            if (isOpen) {
                if (g.children.length > 0) {
                    walk(g.children, depth + 1);
                } else {
                    g.rows.forEach((item) => {
                        const rate = Number((item as any).CL_Rate || 0);
                        const balance = Number(item.Bal_Qty || 0);
                        result.push({
                            kind: "item",
                            item,
                            depth: depth + 1,
                            serial: ++serial,
                            rate,
                            balance,
                            closingValue: balance * rate,
                        });
                    });
                }
            }
        });
    };

    walk(groups, 0);
    return result;
};

const STOCK_VALUE_TEMPLATE_COLUMNS = [
    { key: "Name", label: "Name", enabled: 1, order: 0, groupBy: 0 },
    { key: "Rate_Avg", label: "Rate Avg", enabled: 1, order: 1, groupBy: 0 },
    { key: "Bal_Qty", label: "Balance", enabled: 1, order: 2, groupBy: 0 },
    { key: "Closing_Value", label: "Closing Value", enabled: 1, order: 3, groupBy: 0 },
];

const NUMERIC_FILTER_KEYS = [
    "Rate_Avg",
    "Bal_Qty",
    "Closing_Value",
    "OB_Bal_Qty",
    "Pur_Qty",
    "Sal_Qty",
];

/* ================= COMPONENT ================= */

const StockValueReport: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");
    const { toggleMode, setToggleMode } = useToggleMode();
    const isExpanded = toggleMode === "Expanded";

    const [rawData, setRawData] = useState<stockWiseReport[]>([]);
    const [groupConfig, setGroupConfig] = useState<StockGroupConfig[]>([]);
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const [expandedLevels, setExpandedLevels] = useState<number[]>([]);
    const [page, setPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(100);

    /* ===== FILTER STATES ===== */
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [fromDate, setFromDate] = useState(today);
    const [toDate, setToDate] = useState(today);
    const [filterLevels, setFilterLevels] = useState<Record<number, any[]>>({});
    const [selectedFilters, setSelectedFilters] = useState<Record<string, any>>({});
    const [derivedColumns, setDerivedColumns] = useState<DerivedColumnDefinition[]>([]);
    const [tempDerivedColumns, setTempDerivedColumns] = useState<DerivedColumnDefinition[]>([]);
    const [formulaDialogOpen, setFormulaDialogOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [configLoaded, setConfigLoaded] = useState(false);
    const [selectedLevel2, setSelectedLevel2] = useState<string[]>([]);

    /* ===== LEVEL 2 META (FROM CONFIG) ===== */
    const [level2Meta, setLevel2Meta] = useState<Level2Meta[]>([]);
    const [level2TypeOrder, setLevel2TypeOrder] = useState<number[]>([]);
    const [selectedLevel2ByType, setSelectedLevel2ByType] = useState<Record<number, string>>({});
    const [stockFilter, setStockFilter] = useState<"hasValues" | "zero" | "all">("hasValues");

    /* ===== HEADER FILTER & SORT STATES ===== */
    const [nameFilter, setNameFilter] = useState<string[] | undefined>(undefined);
    const [nameFilterAnchor, setNameFilterAnchor] = useState<HTMLElement | null>(null);

    /* ===== TEMPLATE STATES ===== */
    const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
    const [reportName, setReportName] = useState("");
    const [isMobileTemplate, setIsMobileTemplate] = useState(false);
    const [parentReportName, setParentReportName] = useState("STOCK VALUE REPORT");
    const [saveDialogOpen, setSaveDialogOpen] = useState(false);
    const [savingTemplate, setSavingTemplate] = useState(false);

    const pendingTemplateRef = useRef<StockValuePresetConfig | null>(null);
    const preserveExpandedOnceRef = useRef(false);
    const [templateLoadTick, setTemplateLoadTick] = useState(0);

    const [modeState, setModeState] = useState<{
        Abstract: any;
        Expanded: any;
    }>({
        Abstract: {},
        Expanded: {},
    });

    useEffect(() => {
        const originalOverflow = document.body.style.overflow;
        const originalHeight = document.body.style.height;

        document.body.style.overflow = "auto";
        document.body.style.height = "auto";

        return () => {
            document.body.style.overflow = originalOverflow;
            document.body.style.height = originalHeight;
        };
    }, []);

    /* ================= GROUP CONFIG ================= */

    useEffect(() => {
        const reportNameParam = isExpanded ? "StockValue-Godown" : "StockValue";
        setConfigLoaded(false);

        stockGroupingService.getGroupingConfig(reportNameParam).then((res) => {
            const cfg = res.data.data || [];

            setGroupConfig(
                cfg
                    .filter((g) => g.isGroupFilter)
                    .sort((a, b) => (a.Level_Id ?? 0) - (b.Level_Id ?? 0))
            );

            const filtersOnly = cfg.filter((g) => g.isGroupFilter === false);
            const grouped: Record<number, any[]> = {};

            filtersOnly.forEach((f) => {
                const lvl = f.FilterLevel || 1;
                if (!grouped[lvl]) grouped[lvl] = [];
                grouped[lvl].push(f);
            });

            setFilterLevels(grouped);

            const lvl2 = cfg.filter(
                (g) => g.FilterLevel === 2 && g.isGroupFilter === false
            );

            const meta: Level2Meta[] = lvl2
                .filter((l) => l.filterType)
                .map((l) => ({
                    columnName: l.columnName,
                    type: Number(l.filterType),
                }));

            setLevel2Meta(meta);

            const orderedTypes = Array.from(new Set(meta.map((m) => m.type))).sort(
                (a, b) => a - b
            );
            setLevel2TypeOrder(orderedTypes);

            // If a template switch requested this toggleMode, restore template config instead of resetting
            if (
                pendingTemplateRef.current &&
                pendingTemplateRef.current.toggleMode === toggleMode
            ) {
                const tpl = pendingTemplateRef.current;
                pendingTemplateRef.current = null;
                preserveExpandedOnceRef.current = true;

                setSelectedFilters(tpl.selectedFilters || {});
                setSelectedLevel2ByType(tpl.selectedLevel2ByType || {});
                setStockFilter(tpl.stockFilter || "hasValues");
                setNameFilter(tpl.nameFilter);
                setNumRangeFilter(tpl.rangeFilter || {});
                setNumSortConfig(tpl.sortConfig || null);
                setExpanded(tpl.expanded || {});
                setPage(1);
            } else {
                setSelectedFilters({});
                setSelectedLevel2ByType({});
            }
            setConfigLoaded(true);
        });
    }, [toggleMode, isExpanded]);

    useEffect(() => {
        setModeState((prev) => ({
            ...prev,
            [toggleMode]: {
                rawData,
                expanded,
                page,
                selectedFilters,
                selectedLevel2ByType,
            },
        }));
    }, [rawData, expanded, page, selectedFilters, selectedLevel2ByType, toggleMode]);

    useEffect(() => {
        if (pendingTemplateRef.current) return;

        const state = modeState[toggleMode];
        if (state && !preserveExpandedOnceRef.current) {
            setExpanded(state.expanded || {});
            setPage(state.page || 1);
            setSelectedFilters(state.selectedFilters || {});
            setSelectedLevel2ByType(state.selectedLevel2ByType || {});
        }
    }, [toggleMode]);

    /* ================= LOAD DATA ================= */

    const loadData = React.useCallback(async () => {
        try {
            setLoading(true);

            const payload: any = {
                Fromdate: fromDate,
                Todate: toDate,
            };

            if (!isExpanded) {
                Object.keys(selectedFilters).forEach((col) => {
                    const value = selectedFilters[col];
                    const filter = Object.values(filterLevels)
                        .flat()
                        .find((f: any) => f.columnName === col);

                    const label = filter?.options?.find(
                        (o: any) => String(o.value) === String(value)
                    )?.label;

                    payload[col] = label || value;
                });

                const res = await itemwisestockvaluereportservice.getItemwiseReports(payload);
                setRawData(res.data?.data || []);
            } else {
                const godownFilter = (filterLevels[1] || []).find(
                    (f: any) =>
                        f.columnName === "Godown_Id" || f.columnName === "Godown_Name"
                );

                const godownId =
                    selectedFilters["Godown_Id"] ||
                    selectedFilters["Godown_Name"] ||
                    selectedFilters[godownFilter?.columnName];

                if (!godownId || (Array.isArray(godownId) && godownId.length === 0)) {
                    setRawData([]);
                    if (!preserveExpandedOnceRef.current) {
                        setExpanded({});
        setExpandedLevels([]);
                    }
                    preserveExpandedOnceRef.current = false;
                    setPage(1);
                    return;
                }

                const resolvedGodownId = Array.isArray(godownId)
                    ? godownId[0]
                    : godownId;

                payload.Godown_Id = resolvedGodownId;
                payload.godown_Id = resolvedGodownId;

                const res =
                    await godownwisestockvaluereportservice.getGodownwiseReports(
                        payload
                    );

                setRawData(res.data?.data || []);
            }

            if (preserveExpandedOnceRef.current) {
                preserveExpandedOnceRef.current = false;
            } else {
                setExpanded({});
        setExpandedLevels([]);
            }
            setPage(1);
        } catch (err) {
            console.error("Stock Value report load error:", err);
            setRawData([]);
        } finally {
            setLoading(false);
        }
    }, [isExpanded, selectedFilters, fromDate, toDate, filterLevels]);

    useEffect(() => {
        if (!configLoaded) return;
        if (!pendingTemplateRef.current) {
            loadData();
        }
        // Only auto-load when grouping config finishes loading or a template is applied;
        // drawer edits wait for the Apply button.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [configLoaded, templateLoadTick]);

    useEffect(() => {
        setSelectedLevel2([]);
        if (!preserveExpandedOnceRef.current && !pendingTemplateRef.current) {
            setExpanded({});
        setExpandedLevels([]);
        }
        setPage(1);
    }, [selectedFilters, toggleMode]);

    useEffect(() => {
        const saved = sessionStorage.getItem("stockInHandState");
        if (!saved) return;

        const state = JSON.parse(saved);
        setRawData(state.rawData || []);
        setExpanded(state.expanded || {});
        setPage(state.page || 1);
        setSelectedFilters(state.selectedFilters || {});
        setSelectedLevel2ByType(state.selectedLevel2ByType || {});
        setToggleMode(state.toggleMode || "Abstract");
        setFromDate(state.fromDate || today);
        setToDate(state.toDate || today);

        sessionStorage.removeItem("stockInHandState");
    }, []);

    /* ================= ENRICHED & FILTERED DATA ================= */

    const enrichedRawData = useMemo(() => {
        return rawData.map((r) => {
            const base: Record<string, any> = {
                ...r,
                Rate_Avg: Number((r as any).CL_Rate || 0),
                Closing_Value: getClosingValue(r),
            };
            if (derivedColumns.length > 0) {
                const cache: Record<string, number> = {};
                derivedColumns.forEach((def) => {
                    base[def.id] = evaluateDerivedFormula(base, def, derivedColumns, cache);
                });
            }
            return base as stockWiseReport;
        });
    }, [rawData, derivedColumns]);

    // Data before header name/range filters (used to populate filter option lists & min/max)
    const baseFilteredData = useMemo(() => {
        return filterStockValueRows(enrichedRawData, {
            selectedFilters,
            filterLevels,
            selectedLevel2ByType,
            level2Meta,
            level2TypeOrder,
            stockFilter,
        });
    }, [
        enrichedRawData,
        selectedFilters,
        filterLevels,
        selectedLevel2ByType,
        level2Meta,
        level2TypeOrder,
        stockFilter,
    ]);

    const nameFilteredData = useMemo(() => {
        if (!nameFilter || nameFilter.length === 0) return baseFilteredData;
        return baseFilteredData.filter((r) =>
            nameFilter.includes(String(r.stock_item_name ?? ""))
        );
    }, [baseFilteredData, nameFilter]);

    const allNumericFilterKeys = useMemo(
        () => [...NUMERIC_FILTER_KEYS, ...derivedColumns.map((d) => d.id)],
        [derivedColumns]
    );

    const {
        sortConfig: numSortConfig,
        setSortConfig: setNumSortConfig,
        rangeFilter: numRangeFilter,
        setRangeFilter: setNumRangeFilter,
        filterAnchor: numFilterAnchor,
        setFilterAnchor: setNumFilterAnchor,
        activeHeader: numActiveHeader,
        handleSort: handleNumSort,
        openFilter: openNumFilter,
        getMinMax,
        clearRangeFilter,
    } = useNumericalFilter(nameFilteredData, allNumericFilterKeys);

    const data = useMemo(() => {
        return filterStockValueRows(enrichedRawData, {
            selectedFilters,
            filterLevels,
            selectedLevel2ByType,
            level2Meta,
            level2TypeOrder,
            stockFilter,
            nameFilter,
            rangeFilter: numRangeFilter,
        });
    }, [
        enrichedRawData,
        selectedFilters,
        filterLevels,
        selectedLevel2ByType,
        level2Meta,
        level2TypeOrder,
        stockFilter,
        nameFilter,
        numRangeFilter,
    ]);

    const nameFilterOptions = useMemo(() => {
        const unique = new Set<string>();
        baseFilteredData.forEach((r) => {
            const name = String(r.stock_item_name ?? "").trim();
            if (name) unique.add(name);
        });
        return Array.from(unique).sort((a, b) => naturalCompare(a, b));
    }, [baseFilteredData]);

    useEffect(() => {
        if (!preserveExpandedOnceRef.current && !pendingTemplateRef.current) {
            setExpanded({});
        setExpandedLevels([]);
        }
        setPage(1);
    }, [selectedLevel2]);

    /* ================= LEVEL 2 CHIPS DATA ================= */

    const level1FilteredData = useMemo(() => {
        return filterStockValueRows(rawData, {
            selectedFilters,
            filterLevels,
            stockFilter: "all",
        });
    }, [rawData, selectedFilters, filterLevels]);

    const computeLevel2Values = (
        columnName: string,
        parent?: { column: string; value: string }
    ) => {
        const map = new Map<string, number>();

        level1FilteredData.forEach((r: any) => {
            if (parent && String(r[parent.column]) !== parent.value) return;
            const v = r[columnName];
            if (!v) return;
            const qty = Number(r.Bal_Qty || 0);
            map.set(String(v), (map.get(String(v)) || 0) + qty);
        });

        return Array.from(map.entries())
            .map(([value, total]) => ({ value, total }))
            .sort((a, b) => b.total - a.total);
    };

    /* ================= GROUPING, SORTING & FLATTENING ================= */

    const finalGroups = useMemo(() => {
        const built = buildStockValueGroups(data, groupConfig, isExpanded);
        return sortStockValueGroups(built, numSortConfig);
    }, [data, groupConfig, isExpanded, numSortConfig]);

    const sortedFlatItems = useMemo(
        () => sortStockValueItems(data, numSortConfig),
        [data, numSortConfig]
    );

    const hasGrouping = groupConfig.length > 0;

    const flattenedRows = useMemo(() => {
        if (!hasGrouping) return [];
        return flattenStockValueTree(finalGroups, expanded, expandedLevels);
    }, [hasGrouping, finalGroups, expanded, expandedLevels]);

    useEffect(() => {
        const total = hasGrouping ? flattenedRows.length : sortedFlatItems.length;
        const maxPage = Math.max(1, Math.ceil(total / rowsPerPage));
        if (page > maxPage) {
            setPage(1);
        }
    }, [hasGrouping, flattenedRows.length, sortedFlatItems.length, rowsPerPage, page]);

    const paginatedGroupedRows = useMemo(
        () => flattenedRows.slice((page - 1) * rowsPerPage, page * rowsPerPage),
        [flattenedRows, page, rowsPerPage]
    );

    const paginatedFlatItems = useMemo(
        () => sortedFlatItems.slice((page - 1) * rowsPerPage, page * rowsPerPage),
        [sortedFlatItems, page, rowsPerPage]
    );

    /* ================= TEMPLATE SAVE / LOAD ================= */

    const applyParsedTemplateConfig = (
        tplId: number,
        tplName: string,
        config: Partial<StockValuePresetConfig>
    ) => {
        setSelectedTemplateId(tplId);
        setReportName(tplName);

        const targetMode: "Abstract" | "Expanded" =
            config.toggleMode === "Expanded" ? "Expanded" : "Abstract";

        const restoredExpanded: Record<string, boolean> =
            config.expanded && typeof config.expanded === "object"
                ? { ...config.expanded }
                : {};
        if (Array.isArray(config.expandedGroupPaths)) {
            config.expandedGroupPaths.forEach((p) => {
                if (p) restoredExpanded[p] = true;
            });
        }

        const normalizedConfig: StockValuePresetConfig = {
            toggleMode: targetMode,
            expanded: restoredExpanded,
            expandedGroupPaths: Object.keys(restoredExpanded).filter(
                (k) => restoredExpanded[k]
            ),
            expandedLevels: Array.isArray(config.expandedLevels) ? config.expandedLevels : [],
            selectedFilters: config.selectedFilters || {},
            selectedLevel2ByType: config.selectedLevel2ByType || {},
            stockFilter: config.stockFilter || "hasValues",
            nameFilter: config.nameFilter,
            rangeFilter: config.rangeFilter || {},
            sortConfig: config.sortConfig || null,
        };

        const restoredDerived = Array.isArray(config.derivedColumns) ? config.derivedColumns : [];
        setDerivedColumns(restoredDerived);
        setTempDerivedColumns(restoredDerived);

        if (targetMode !== toggleMode) {
            pendingTemplateRef.current = normalizedConfig;
            setToggleMode(targetMode);
        } else {
            preserveExpandedOnceRef.current = true;
            setSelectedFilters(normalizedConfig.selectedFilters);
            setSelectedLevel2ByType(normalizedConfig.selectedLevel2ByType);
            setStockFilter(normalizedConfig.stockFilter);
            setNameFilter(normalizedConfig.nameFilter);
            setNumRangeFilter(normalizedConfig.rangeFilter || {});
            setNumSortConfig(normalizedConfig.sortConfig || null);
            setExpanded(restoredExpanded);
            setExpandedLevels(normalizedConfig.expandedLevels || []);
            setPage(1);
            setTemplateLoadTick((t) => t + 1);
        }
    };

    const loadTemplate = async (reportId: number, fallbackName = "") => {
        try {
            setLoading(true);
            const res = await SettingsService.getReportEditData({
                reportId,
                typeId: 1,
            });

            const dataObj = res.data?.data || {};
            const info = dataObj.reportInfo || dataObj;
            const resolvedName = info?.Report_Name || fallbackName || "";
            if (info) {
                setIsMobileTemplate(
                    info.Mobile === 1 ||
                    info.Mobile === true ||
                    info.mobile === 1 ||
                    info.mobile === true
                );
            }

            let rawPreset =
                dataObj.reportInfo?.Preset_Config ??
                dataObj.Preset_Config ??
                dataObj.reportInfo?.presetConfig ??
                dataObj.presetConfig;

            if (!rawPreset) {
                const expRes = await SettingsService.getReportEditData({
                    reportId,
                    typeId: 2,
                });
                const expData = expRes.data?.data || {};
                rawPreset =
                    expData.reportInfo?.Preset_Config ??
                    expData.Preset_Config ??
                    expData.reportInfo?.presetConfig ??
                    expData.presetConfig;
            }

            let parsedConfig: Partial<StockValuePresetConfig> | null = null;
            if (rawPreset) {
                try {
                    parsedConfig =
                        typeof rawPreset === "string"
                            ? JSON.parse(rawPreset)
                            : rawPreset;
                } catch (e) {
                    console.warn("Failed to parse StockValue Preset_Config:", e);
                }
            }

            applyParsedTemplateConfig(reportId, resolvedName, parsedConfig || {});
            toast.success("Template Loaded");
        } catch (err) {
            console.error("Failed to load Stock Value template:", err);
            toast.error("Failed to load template");
        } finally {
            setLoading(false);
        }
    };

    const handleClearTemplate = () => {
        pendingTemplateRef.current = null;
        preserveExpandedOnceRef.current = false;
        setSelectedTemplateId(null);
        setReportName("");
        setExpanded({});
        setExpandedLevels([]);
        setSelectedFilters({});
        setSelectedLevel2ByType({});
        setStockFilter("hasValues");
        setNameFilter(undefined);
        setNumRangeFilter({});
        setNumSortConfig(null);
        setDerivedColumns([]);
        setTempDerivedColumns([]);
        setPage(1);
    };

    const handleSaveTemplate = async (saveAsNew = false) => {
        if (!reportName.trim()) {
            toast.warning("Please enter a Template Name");
            return;
        }

        try {
            setSavingTemplate(true);
            const userData = JSON.parse(localStorage.getItem("user") || "{}");
            const createdBy = userData?.id || 1;

            const expandedGroupPaths = Object.keys(expanded).filter(
                (k) => expanded[k]
            );

            const presetConfig: StockValuePresetConfig = {
                toggleMode,
                expandedGroupPaths,
                ...(expandedLevels.length > 0 ? { expandedLevels } : {}),
                selectedFilters,
                selectedLevel2ByType,
                stockFilter,
                ...(nameFilter && nameFilter.length > 0 ? { nameFilter } : {}),
                ...(Object.keys(numRangeFilter).length > 0
                    ? { rangeFilter: numRangeFilter }
                    : {}),
                ...(numSortConfig ? { sortConfig: numSortConfig } : {}),
                ...(derivedColumns.length > 0 ? { derivedColumns } : {}),
            };

            if (selectedTemplateId && !saveAsNew) {
                await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 1,
                    reportName: reportName.trim(),
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: STOCK_VALUE_TEMPLATE_COLUMNS,
                    presetConfig,
                });
                await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 2,
                    reportName: reportName.trim(),
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: STOCK_VALUE_TEMPLATE_COLUMNS,
                    presetConfig,
                });
                toast.success("Template Updated Successfully");
            } else {
                await SettingsService.saveReportSettings({
                    reportName: reportName.trim(),
                    parentReport: resolveCanonicalParentName(
                        window.location.pathname,
                        parentReportName
                    ),
                    abstractSP: "StockValue",
                    expandedSP: "StockValue-Godown",
                    abstractColumns: STOCK_VALUE_TEMPLATE_COLUMNS,
                    expandedColumns: STOCK_VALUE_TEMPLATE_COLUMNS,
                    createdBy,
                    mobile: isMobileTemplate ? 1 : 0,
                    presetConfig,
                });
                toast.success("Template Saved Successfully");
            }

            setSaveDialogOpen(false);
            setTimeout(() => {
                window.location.reload();
            }, 500);
        } catch (err) {
            console.error("Save Stock Value template failed:", err);
            toast.error("Save Template Failed");
        } finally {
            setSavingTemplate(false);
        }
    };

    /* ================= EXPORT ================= */

    const buildScreenExportData = () => {
        if (hasGrouping) {
            const columns = [
                { header: "S.No", key: "SNo" },
                { header: "Name", key: "Name" },
                { header: "Rate Avg", key: "RateAvg" },
                { header: "Balance", key: "Balance" },
                { header: "Closing Value", key: "ClosingValue" },
                ...derivedColumns.map((d) => ({ header: d.name, key: d.id })),
            ];

            const totalObj: Record<string, any> = {
                SNo: "",
                Name: "TOTAL",
                RateAvg: avgRate(data).toFixed(2),
                Balance: formatTotalQtyWithBag(sum(data, "Bal_Qty"), data, "Bal_Qty"),
                ClosingValue: sumClosingValue(data).toFixed(2),
            };
            derivedColumns.forEach((d) => {
                totalObj[d.id] = sum(data, d.id as any).toFixed(2);
            });
            const rows: any[] = [totalObj];

            flattenedRows.forEach((row) => {
                if (row.kind === "group") {
                    const gObj: Record<string, any> = {
                        SNo: "",
                        Name: `${"  ".repeat(row.depth)}${row.node.key}`,
                        RateAvg: row.rateAvg.toFixed(2),
                        Balance: formatTotalQtyWithBag(
                            row.balance,
                            row.node.rows,
                            "Bal_Qty"
                        ),
                        ClosingValue: row.closingValue.toFixed(2),
                    };
                    derivedColumns.forEach((d) => {
                        gObj[d.id] = sum(row.node.rows, d.id as any).toFixed(2);
                    });
                    rows.push(gObj);
                } else {
                    const iObj: Record<string, any> = {
                        SNo: row.serial,
                        Name: `${"  ".repeat(row.depth)}${row.item.stock_item_name || ""}`,
                        RateAvg: row.rate.toFixed(2),
                        Balance: formatQtyWithBag(row.balance, row.item),
                        ClosingValue: row.closingValue.toFixed(2),
                    };
                    derivedColumns.forEach((d) => {
                        const val = Number((row.item as any)[d.id]);
                        iObj[d.id] = !isNaN(val) ? val.toFixed(2) : "-";
                    });
                    rows.push(iObj);
                }
            });

            return mapForExport(columns, rows);
        }

        const columns = [
            { header: "S.No", key: "sno" },
            { header: "Item", key: "Item" },
            { header: "Opening", key: "Opening" },
            { header: "In", key: "In" },
            { header: "Out", key: "Out" },
            { header: "Rate Avg", key: "Rate" },
            { header: "Closing", key: "Closing" },
            { header: "Closing Value", key: "ClosingValue" },
            ...derivedColumns.map((d) => ({ header: d.name, key: d.id })),
        ];

        const rows = sortedFlatItems.map((r) => {
            const rate = Number((r as any).CL_Rate || 0);
            const closingQty = Number(r.Bal_Qty || 0);
            const rowObj: Record<string, any> = {
                Item: r.stock_item_name,
                Opening: Number(r.OB_Bal_Qty || 0).toFixed(2),
                In: Number(r.Pur_Qty || 0).toFixed(2),
                Out: Number(r.Sal_Qty || 0).toFixed(2),
                Rate: rate.toFixed(2),
                Closing: closingQty.toFixed(2),
                ClosingValue: (closingQty * rate).toFixed(2),
            };
            derivedColumns.forEach((d) => {
                const val = Number((r as any)[d.id]);
                rowObj[d.id] = !isNaN(val) ? val.toFixed(2) : "-";
            });
            return rowObj;
        });

        return mapForExport(columns, rows);
    };

    const handleExportPDF = () => {
        const { headers, data: exportRows } = buildScreenExportData();
        exportToPDF(`Stock Value (${toggleMode})`, headers, exportRows);
    };

    const handleExportExcel = () => {
        const { headers, data: exportRows } = buildScreenExportData();
        exportToExcel(`Stock Value (${toggleMode})`, headers, exportRows);
    };

    /* ================= HEADER HELPERS ================= */

    const collectGroupIdsAtDepth = (
        nodes: StockValueGroupNode[],
        targetDepth: number,
        curDepth = 0,
        out: string[] = []
    ): string[] => {
        nodes.forEach((n) => {
            if (curDepth === targetDepth) {
                out.push(n.id);
            } else if (n.children.length > 0) {
                collectGroupIdsAtDepth(n.children, targetDepth, curDepth + 1, out);
            }
        });
        return out;
    };

    const handleToggleGroupLevel = (targetDepth: number, currentlyExpanded: boolean) => {
        const ids = collectGroupIdsAtDepth(finalGroups, targetDepth);
        const nextVal = !currentlyExpanded;
        setExpanded((prev) => {
            const next = { ...prev };
            ids.forEach((id) => {
                next[id] = nextVal;
            });
            return next;
        });
        setExpandedLevels((prev) => {
            if (nextVal) {
                return prev.includes(targetDepth) ? prev : [...prev, targetDepth];
            }
            return prev.filter((d) => d !== targetDepth);
        });
    };

    const renderNameHeader = (label: string) => {
        const isActive = numSortConfig?.key === "Name";
        const direction = numSortConfig?.direction;

        return (
            <Box
                sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "flex-start",
                    width: "100%",
                    gap: 0.5,
                }}
            >
                <span
                    onClick={(e) => {
                        e.stopPropagation();
                        setNameFilterAnchor(e.currentTarget);
                    }}
                    style={{
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                    }}
                >
                    {label}
                    {nameFilter && nameFilter.length > 0 && (
                        <Box
                            component="span"
                            sx={{
                                width: 6,
                                height: 6,
                                borderRadius: "50%",
                                bgcolor: "#FACC15",
                                display: "inline-block",
                            }}
                        />
                    )}
                </span>
                <Box
                    component="span"
                    onClick={(e) => {
                        e.stopPropagation();
                        handleNumSort("Name");
                    }}
                    sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        cursor: "pointer",
                        opacity: isActive ? 1 : 0.7,
                        "&:hover": { opacity: 1 },
                    }}
                >
                    {isActive ? (
                        direction === "asc" ? (
                            <ArrowUpwardIcon sx={{ fontSize: "0.95rem" }} />
                        ) : (
                            <ArrowDownwardIcon sx={{ fontSize: "0.95rem" }} />
                        )
                    ) : (
                        <UnfoldMoreIcon sx={{ fontSize: "1rem" }} />
                    )}
                </Box>
            </Box>
        );
    };

    /* ================= UNGROUPED ITEM TABLE ================= */

    const renderItemTable = () => {
        const totalOpening = sum(data, "OB_Bal_Qty");
        const totalIn = sum(data, "Pur_Qty");
        const totalOut = sum(data, "Sal_Qty");
        const totalClosing = sum(data, "Bal_Qty");
        const totalRateAvg = avgRate(data);
        const totalClosingValue = sumClosingValue(data);

        return (
            <Table size="small" stickyHeader>
                <TableHead
                    sx={{
                        background: "#1E3A8A",
                        "& .MuiTableCell-root": {
                            bgcolor: "#1E3A8A",
                            color: "#fff",
                            fontWeight: 700,
                        },
                    }}
                >
                    <TableRow>
                        <TableCell sx={{ width: 60 }}>S.No</TableCell>
                        <TableCell>{renderNameHeader("Item")}</TableCell>
                        <TableCell align="right">
                            <SortableHeaderLabel
                                label="Opening"
                                columnKey="OB_Bal_Qty"
                                sortConfig={numSortConfig}
                                onSort={handleNumSort}
                                onOpenFilter={(e) => openNumFilter(e, "OB_Bal_Qty")}
                                alwaysShowArrow
                            />
                        </TableCell>
                        <TableCell align="right">
                            <SortableHeaderLabel
                                label="In"
                                columnKey="Pur_Qty"
                                sortConfig={numSortConfig}
                                onSort={handleNumSort}
                                onOpenFilter={(e) => openNumFilter(e, "Pur_Qty")}
                                alwaysShowArrow
                            />
                        </TableCell>
                        <TableCell align="right">
                            <SortableHeaderLabel
                                label="Out"
                                columnKey="Sal_Qty"
                                sortConfig={numSortConfig}
                                onSort={handleNumSort}
                                onOpenFilter={(e) => openNumFilter(e, "Sal_Qty")}
                                alwaysShowArrow
                            />
                        </TableCell>
                        <TableCell align="right">
                            <SortableHeaderLabel
                                label="Rate Avg"
                                columnKey="Rate_Avg"
                                sortConfig={numSortConfig}
                                onSort={handleNumSort}
                                onOpenFilter={(e) => openNumFilter(e, "Rate_Avg")}
                                alwaysShowArrow
                            />
                        </TableCell>
                        <TableCell align="right">
                            <SortableHeaderLabel
                                label="Closing"
                                columnKey="Bal_Qty"
                                sortConfig={numSortConfig}
                                onSort={handleNumSort}
                                onOpenFilter={(e) => openNumFilter(e, "Bal_Qty")}
                                alwaysShowArrow
                            />
                        </TableCell>
                        <TableCell align="right">
                            <SortableHeaderLabel
                                label="Closing Value"
                                columnKey="Closing_Value"
                                sortConfig={numSortConfig}
                                onSort={handleNumSort}
                                onOpenFilter={(e) => openNumFilter(e, "Closing_Value")}
                                alwaysShowArrow
                            />
                        </TableCell>
                        {derivedColumns.map((col) => (
                            <TableCell key={col.id} align="right">
                                <SortableHeaderLabel
                                    label={col.name}
                                    columnKey={col.id}
                                    sortConfig={numSortConfig}
                                    onSort={handleNumSort}
                                    onOpenFilter={(e) => openNumFilter(e, col.id)}
                                    alwaysShowArrow
                                />
                            </TableCell>
                        ))}
                    </TableRow>
                </TableHead>

                <TableBody>
                    <TableRow sx={{ background: "#F1F5F9", "& td": { fontWeight: 700 } }}>
                        <TableCell colSpan={2}>TOTAL</TableCell>
                        <TableCell align="right">
                            {formatTotalQtyWithBag(totalOpening, data, "OB_Bal_Qty")}
                        </TableCell>
                        <TableCell align="right">
                            {formatTotalQtyWithBag(totalIn, data, "Pur_Qty")}
                        </TableCell>
                        <TableCell align="right">
                            {formatTotalQtyWithBag(totalOut, data, "Sal_Qty")}
                        </TableCell>
                        <TableCell align="right">
                            {formatStockValueINR(totalRateAvg)}
                        </TableCell>
                        <TableCell align="right">
                            {formatTotalQtyWithBag(totalClosing, data, "Bal_Qty")}
                        </TableCell>
                        <TableCell align="right">
                            {formatStockValueINR(totalClosingValue)}
                        </TableCell>
                        {derivedColumns.map((col) => (
                            <TableCell key={col.id} align="right">
                                {sum(data, col.id as any).toFixed(2)}
                            </TableCell>
                        ))}
                    </TableRow>

                    {paginatedFlatItems.map((r, i) => {
                        const clRate = Number((r as any).CL_Rate || 0);
                        const closingValue = Number(r.Bal_Qty || 0) * clRate;

                        return (
                            <TableRow key={`${r.Product_Id || i}-${i}`} hover>
                                <TableCell>{(page - 1) * rowsPerPage + i + 1}</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>
                                    {r.stock_item_name}
                                </TableCell>
                                <TableCell align="right">
                                    {formatQtyWithBag(r.OB_Bal_Qty, r)}
                                </TableCell>
                                <TableCell align="right">
                                    {formatQtyWithBag(r.Pur_Qty, r)}
                                </TableCell>
                                <TableCell align="right">
                                    {formatQtyWithBag(r.Sal_Qty, r)}
                                </TableCell>
                                <TableCell align="right">
                                    {formatStockValueINR(clRate)}
                                </TableCell>
                                <TableCell align="right">
                                    {formatQtyWithBag(r.Bal_Qty, r)}
                                </TableCell>
                                <TableCell align="right">
                                    {formatStockValueINR(closingValue)}
                                </TableCell>
                                {derivedColumns.map((col) => {
                                    const val = Number((r as any)[col.id]);
                                    return (
                                        <TableCell key={col.id} align="right">
                                            {!isNaN(val) ? val.toFixed(2) : "-"}
                                        </TableCell>
                                    );
                                })}
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        );
    };

    /* ================= RENDER ================= */

    const formatQty = (value: any) => Number(value || 0).toFixed(2);
    const expandedCount = Object.values(expanded).filter(Boolean).length;
    const expandedPathsPreview = Object.keys(expanded).filter((k) => expanded[k]);

    return (
        <>
            <PageHeader
                toggleMode={toggleMode}
                onToggleChange={setToggleMode}
                onExportPDF={handleExportPDF}
                onExportExcel={handleExportExcel}
                parentReportName="STOCK VALUE REPORT"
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
                    loadTemplate(Number(template.Report_Id), template.Report_Name || "");
                }}
                onQuickSave={(parentName) => {
                    setParentReportName(parentName || "STOCK VALUE REPORT");
                    if (!selectedTemplateId) {
                        setReportName("");
                        setIsMobileTemplate(false);
                    }
                    setSaveDialogOpen(true);
                }}
            />

            <ReportFilterDrawer
                open={drawerOpen}
                onToggle={() => setDrawerOpen((prev) => !prev)}
                onClose={() => setDrawerOpen(false)}
                fromDate={fromDate}
                toDate={toDate}
                onFromDateChange={setFromDate}
                onToDateChange={setToDate}
                filterLevels={filterLevels}
                selectedFilters={selectedFilters}
                onFilterChange={(col, val) => {
                    setSelectedFilters((prev) => ({
                        ...prev,
                        [col]: val,
                    }));
                }}
                stockFilter={stockFilter}
                onStockFilterChange={setStockFilter}
                onApply={async () => {
                    await loadData();
                    setDrawerOpen(false);
                }}
            >
                <Box sx={{ mt: 2 }}>
                    <Button
                        variant="outlined"
                        size="small"
                        fullWidth
                        startIcon={<FunctionsIcon />}
                        onClick={() => {
                            setTempDerivedColumns(derivedColumns);
                            setDrawerOpen(false);
                            setFormulaDialogOpen(true);
                        }}
                        sx={{ textTransform: "none", fontWeight: 600 }}
                    >
                        Custom Formula Column
                    </Button>
                </Box>
            </ReportFilterDrawer>

            <DerivedColumnBuilder
                hideTrigger
                open={formulaDialogOpen}
                onClose={() => {
                    setDerivedColumns(tempDerivedColumns);
                    setFormulaDialogOpen(false);
                }}
                availableColumns={[
                    { key: "OB_Bal_Qty", label: "Opening" },
                    { key: "Pur_Qty", label: "In" },
                    { key: "Sal_Qty", label: "Out" },
                    { key: "Rate_Avg", label: "Rate Avg" },
                    { key: "Bal_Qty", label: "Balance" },
                    { key: "Closing_Value", label: "Closing Value" },
                ]}
                derivedColumns={tempDerivedColumns}
                onChangeDerivedColumns={setTempDerivedColumns}
                sampleRow={enrichedRawData[0]}
            />

            <AppLayout fullWidth>
                {/* LEVEL 2 CHIPS */}
                <Box
                    sx={{
                        maxHeight: 180,
                        overflowY: "auto",
                        px: 1,
                        py: 1,
                        borderBottom: "1px solid #E5E7EB",
                        background: "#F8FAFC",
                    }}
                >
                    {level2TypeOrder.map((type, idx) => {
                        const meta = level2Meta.find((m) => m.type === type);
                        if (!meta) return null;

                        let parent;
                        if (idx > 0) {
                            const parentType = level2TypeOrder[idx - 1];
                            const parentValue = selectedLevel2ByType[parentType];
                            if (!parentValue) return null;

                            const parentMeta = level2Meta.find((m) => m.type === parentType);
                            if (parentMeta) {
                                parent = {
                                    column: parentMeta.columnName,
                                    value: parentValue,
                                };
                            }
                        }

                        const values = computeLevel2Values(meta.columnName, parent);
                        if (!values.length) return null;

                        const selected = selectedLevel2ByType[type];

                        return (
                            <Box
                                key={type}
                                sx={{
                                    display: "flex",
                                    flexWrap: "wrap",
                                    gap: 1,
                                    mb: 1,
                                }}
                            >
                                <Box
                                    onClick={() => {
                                        setSelectedLevel2ByType((prev) => {
                                            const copy = { ...prev };
                                            delete copy[type];
                                            level2TypeOrder.forEach(
                                                (t) => t > type && delete copy[t]
                                            );
                                            return copy;
                                        });
                                    }}
                                    sx={{
                                        px: 1.5,
                                        py: 0.5,
                                        borderRadius: "12px",
                                        cursor: "pointer",
                                        fontSize: "0.75rem",
                                        fontWeight: 600,
                                        background: !selected ? "#1E3A8A" : "#E5E7EB",
                                        color: !selected ? "#fff" : "#111",
                                    }}
                                >
                                    ALL
                                </Box>

                                {values.map((v) => (
                                    <Box
                                        key={v.value}
                                        onClick={() => {
                                            setSelectedLevel2ByType((prev) => {
                                                const copy = { ...prev, [type]: v.value };
                                                level2TypeOrder.forEach(
                                                    (t) => t > type && delete copy[t]
                                                );
                                                return copy;
                                            });
                                        }}
                                        sx={{
                                            px: 1.5,
                                            py: 0.5,
                                            borderRadius: "16px",
                                            cursor: "pointer",
                                            fontSize: "0.75rem",
                                            fontWeight: 600,
                                            background:
                                                selected === v.value ? "#1E3A8A" : "#E5E7EB",
                                            color: selected === v.value ? "#fff" : "#111",
                                        }}
                                    >
                                        {v.value} ({formatQty(v.total)})
                                    </Box>
                                ))}
                            </Box>
                        );
                    })}
                </Box>

                <Paper
                    sx={{
                        mx: 1,
                        display: "flex",
                        flexDirection: "column",
                        maxHeight: "calc(100vh - 130px)",
                        overflow: "hidden",
                    }}
                >
                    <TableContainer
                        sx={{ maxHeight: "calc(100vh - 130px)", overflow: "auto" }}
                    >
                        {loading ? (
                            <Box
                                sx={{
                                    height: 300,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontWeight: 600,
                                    color: "#64748B",
                                }}
                            >
                                <CircularProgress />
                            </Box>
                        ) : hasGrouping ? (
                            <Table
                                size="small"
                                stickyHeader
                                sx={{
                                    tableLayout: derivedColumns.length > 0 ? "auto" : "fixed",
                                    width: "100%",
                                }}
                            >
                                <TableHead
                                    sx={{
                                        background: "#1E3A8A",
                                        position: "sticky",
                                        top: 0,
                                        zIndex: 3,
                                        "& .MuiTableCell-root": {
                                            bgcolor: "#1E3A8A",
                                            color: "#fff",
                                            fontWeight: 700,
                                            fontSize: "0.82rem",
                                            borderBottom: "1px solid #1E3A8A",
                                            whiteSpace: "nowrap",
                                        },
                                    }}
                                >
                                    <TableRow>
                                        <TableCell sx={{ width: 52, minWidth: 52, textAlign: "center" }} />
                                        <TableCell
                                            sx={{
                                                width: derivedColumns.length > 0 ? "34%" : "42%",
                                                minWidth: 220,
                                            }}
                                        >
                                            {renderNameHeader("Name")}
                                        </TableCell>
                                        <TableCell
                                            sx={{
                                                width: derivedColumns.length > 0 ? "15%" : "18%",
                                                minWidth: 110,
                                            }}
                                            align="right"
                                        >
                                            <SortableHeaderLabel
                                                label="Rate Avg"
                                                columnKey="Rate_Avg"
                                                sortConfig={numSortConfig}
                                                onSort={handleNumSort}
                                                onOpenFilter={(e) => openNumFilter(e, "Rate_Avg")}
                                                alwaysShowArrow
                                            />
                                        </TableCell>
                                        <TableCell
                                            sx={{
                                                width: derivedColumns.length > 0 ? "17%" : "20%",
                                                minWidth: 140,
                                            }}
                                            align="right"
                                        >
                                            <SortableHeaderLabel
                                                label="Balance"
                                                columnKey="Bal_Qty"
                                                sortConfig={numSortConfig}
                                                onSort={handleNumSort}
                                                onOpenFilter={(e) => openNumFilter(e, "Bal_Qty")}
                                                alwaysShowArrow
                                            />
                                        </TableCell>
                                        <TableCell
                                            sx={{
                                                width: derivedColumns.length > 0 ? "18%" : "20%",
                                                minWidth: 150,
                                            }}
                                            align="right"
                                        >
                                            <SortableHeaderLabel
                                                label="Closing Value"
                                                columnKey="Closing_Value"
                                                sortConfig={numSortConfig}
                                                onSort={handleNumSort}
                                                onOpenFilter={(e) =>
                                                    openNumFilter(e, "Closing_Value")
                                                }
                                                alwaysShowArrow
                                            />
                                        </TableCell>
                                        {derivedColumns.map((col) => (
                                            <TableCell
                                                key={col.id}
                                                align="right"
                                                sx={{
                                                    width: `${Math.max(10, Math.floor(16 / derivedColumns.length))}%`,
                                                    minWidth: 120,
                                                }}
                                            >
                                                <SortableHeaderLabel
                                                    label={col.name}
                                                    columnKey={col.id}
                                                    sortConfig={numSortConfig}
                                                    onSort={handleNumSort}
                                                    onOpenFilter={(e) => openNumFilter(e, col.id)}
                                                    alwaysShowArrow
                                                />
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                </TableHead>

                                <TableBody>
                                    {/* TOTAL ROW */}
                                    <TableRow
                                        sx={{
                                            background: "#F1F5F9",
                                            position: "sticky",
                                            top: 37,
                                            zIndex: 2,
                                            "& td": {
                                                bgcolor: "#F1F5F9",
                                                fontWeight: 700,
                                                color: "#0F172A",
                                                borderBottom: "2px solid #CBD5E1",
                                            },
                                        }}
                                    >
                                        <TableCell />
                                        <TableCell>TOTAL</TableCell>
                                        <TableCell align="right">
                                            {formatStockValueINR(avgRate(data))}
                                        </TableCell>
                                        <TableCell align="right">
                                            {formatTotalQtyWithBag(
                                                sum(data, "Bal_Qty"),
                                                data,
                                                "Bal_Qty"
                                            )}
                                        </TableCell>
                                        <TableCell align="right">
                                            {formatStockValueINR(sumClosingValue(data))}
                                        </TableCell>
                                        {derivedColumns.map((col) => (
                                            <TableCell key={col.id} align="right">
                                                {sum(data, col.id as any).toFixed(2)}
                                            </TableCell>
                                        ))}
                                    </TableRow>

                                    {paginatedGroupedRows.length === 0 ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={5 + derivedColumns.length}
                                                align="center"
                                                sx={{ py: 4, color: "#64748B" }}
                                            >
                                                No records found
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        paginatedGroupedRows.map((row, idx) => {
                                            if (row.kind === "group") {
                                                const rowBg =
                                                    row.depth === 0
                                                        ? "#F1F5F9"
                                                        : row.depth === 1
                                                        ? "#F8FAFC"
                                                        : "#FFFFFF";
                                                const groupPl =
                                                    row.depth === 0 ? 0 : row.depth * 2.5;

                                                return (
                                                    <TableRow
                                                        key={row.node.id}
                                                        onClick={() =>
                                                            handleToggleGroupLevel(
                                                                row.depth,
                                                                row.isExpanded
                                                            )
                                                        }
                                                        sx={{
                                                            background: rowBg,
                                                            cursor: "pointer",
                                                            "&:hover": { bgcolor: "#E2E8F0" },
                                                            borderBottom: "1px solid #E2E8F0",
                                                        }}
                                                    >
                                                        <TableCell
                                                            sx={{
                                                                width: 52,
                                                                py: 0.7,
                                                                textAlign: "center",
                                                            }}
                                                        >
                                                            {row.depth === 0 && (
                                                                <IconButton
                                                                    size="small"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleToggleGroupLevel(
                                                                            row.depth,
                                                                            row.isExpanded
                                                                        );
                                                                    }}
                                                                >
                                                                    {row.isExpanded ? (
                                                                        <ExpandMoreIcon fontSize="small" />
                                                                    ) : (
                                                                        <ChevronRightIcon fontSize="small" />
                                                                    )}
                                                                </IconButton>
                                                            )}
                                                        </TableCell>

                                                        <TableCell sx={{ py: 0.7 }}>
                                                            <Box
                                                                sx={{
                                                                    display: "flex",
                                                                    alignItems: "center",
                                                                    pl: groupPl,
                                                                    gap: 0.5,
                                                                    overflow: "hidden",
                                                                }}
                                                            >
                                                                {row.depth > 0 && (
                                                                    <IconButton
                                                                        size="small"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleToggleGroupLevel(
                                                                                row.depth,
                                                                                row.isExpanded
                                                                            );
                                                                        }}
                                                                        sx={{
                                                                            p: 0.25,
                                                                            color: row.isExpanded
                                                                                ? "#1E3A8A"
                                                                                : "#64748B",
                                                                        }}
                                                                    >
                                                                        {row.isExpanded ? (
                                                                            <ExpandMoreIcon
                                                                                sx={{ fontSize: 18 }}
                                                                            />
                                                                        ) : (
                                                                            <ChevronRightIcon
                                                                                sx={{ fontSize: 18 }}
                                                                            />
                                                                        )}
                                                                    </IconButton>
                                                                )}
                                                                <Typography
                                                                    component="span"
                                                                    noWrap
                                                                    title={row.node.key}
                                                                    sx={{
                                                                        fontSize: "0.84rem",
                                                                        fontWeight:
                                                                            row.depth === 0
                                                                                ? 700
                                                                                : 600,
                                                                        color:
                                                                            row.depth === 0
                                                                                ? "#0F172A"
                                                                                : "#1E293B",
                                                                    }}
                                                                >
                                                                    {row.node.key}
                                                                </Typography>
                                                            </Box>
                                                        </TableCell>

                                                        <TableCell
                                                            align="right"
                                                            sx={{
                                                                fontWeight: 600,
                                                                py: 0.7,
                                                                fontSize: "0.82rem",
                                                            }}
                                                        >
                                                            {formatStockValueINR(row.rateAvg)}
                                                        </TableCell>

                                                        <TableCell
                                                            align="right"
                                                            sx={{
                                                                fontWeight: 600,
                                                                py: 0.7,
                                                                fontSize: "0.82rem",
                                                            }}
                                                        >
                                                            {formatTotalQtyWithBag(
                                                                row.balance,
                                                                row.node.rows,
                                                                "Bal_Qty"
                                                            )}
                                                        </TableCell>

                                                        <TableCell
                                                            align="right"
                                                            sx={{
                                                                fontWeight: 600,
                                                                py: 0.7,
                                                                fontSize: "0.82rem",
                                                            }}
                                                        >
                                                            {formatStockValueINR(row.closingValue)}
                                                        </TableCell>
                                                        {derivedColumns.map((col) => (
                                                            <TableCell
                                                                key={col.id}
                                                                align="right"
                                                                sx={{
                                                                    fontWeight: 600,
                                                                    py: 0.7,
                                                                    fontSize: "0.82rem",
                                                                }}
                                                            >
                                                                {sum(row.node.rows, col.id as any).toFixed(2)}
                                                            </TableCell>
                                                        ))}
                                                    </TableRow>
                                                );
                                            }

                                            const itemPl = row.depth * 2.5 + 0.5;
                                            return (
                                                <TableRow
                                                    key={`item-${row.item.Product_Id || idx}-${row.serial}`}
                                                    hover
                                                    sx={{
                                                        background: "#FFFFFF",
                                                        "&:hover": { bgcolor: "#EFF6FF" },
                                                        borderBottom: "1px solid #F1F5F9",
                                                    }}
                                                >
                                                    <TableCell
                                                        sx={{
                                                            width: 52,
                                                            py: 0.6,
                                                            textAlign: "center",
                                                            color: "#94A3B8",
                                                            fontSize: "0.75rem",
                                                        }}
                                                    >
                                                        {row.serial}
                                                    </TableCell>

                                                    <TableCell sx={{ py: 0.6 }}>
                                                        <Box
                                                            sx={{
                                                                display: "flex",
                                                                alignItems: "center",
                                                                pl: itemPl,
                                                                overflow: "hidden",
                                                            }}
                                                        >
                                                            <Typography
                                                                component="span"
                                                                noWrap
                                                                title={row.item.stock_item_name}
                                                                sx={{
                                                                    fontSize: "0.81rem",
                                                                    fontWeight: 500,
                                                                    color: "#1E293B",
                                                                }}
                                                            >
                                                                {row.item.stock_item_name}
                                                            </Typography>
                                                        </Box>
                                                    </TableCell>

                                                    <TableCell
                                                        align="right"
                                                        sx={{ py: 0.6, fontSize: "0.81rem" }}
                                                    >
                                                        {formatStockValueINR(row.rate)}
                                                    </TableCell>

                                                    <TableCell
                                                        align="right"
                                                        sx={{ py: 0.6, fontSize: "0.81rem" }}
                                                    >
                                                        {formatQtyWithBag(row.balance, row.item)}
                                                    </TableCell>

                                                    <TableCell
                                                        align="right"
                                                        sx={{
                                                            py: 0.6,
                                                            fontSize: "0.81rem",
                                                            fontWeight: 600,
                                                        }}
                                                    >
                                                        {formatStockValueINR(row.closingValue)}
                                                    </TableCell>
                                                    {derivedColumns.map((col) => {
                                                        const val = Number((row.item as any)[col.id]);
                                                        return (
                                                            <TableCell
                                                                key={col.id}
                                                                align="right"
                                                                sx={{
                                                                    py: 0.6,
                                                                    fontSize: "0.81rem",
                                                                    fontWeight: 600,
                                                                }}
                                                            >
                                                                {!isNaN(val) ? val.toFixed(2) : "-"}
                                                            </TableCell>
                                                        );
                                                    })}
                                                </TableRow>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>
                        ) : (
                            renderItemTable()
                        )}
                    </TableContainer>
                </Paper>

                <CommonPagination
                    totalRows={
                        hasGrouping ? flattenedRows.length : sortedFlatItems.length
                    }
                    page={page}
                    rowsPerPage={rowsPerPage}
                    onPageChange={setPage}
                    onRowsPerPageChange={setRowsPerPage}
                />
            </AppLayout>

            {/* HEADER STRING FILTER MENU */}
            <HeaderFilterMenu
                anchorEl={nameFilterAnchor}
                open={Boolean(nameFilterAnchor)}
                onClose={() => setNameFilterAnchor(null)}
                columnLabel="Name"
                options={nameFilterOptions}
                selectedValues={nameFilter}
                onFilterChange={(newSelected) => {
                    setNameFilter(
                        newSelected && newSelected.length ? newSelected : undefined
                    );
                    setPage(1);
                }}
            />

            {/* NUMERICAL RANGE FILTER MENU */}
            <NumericalFilterMenu
                anchorEl={numFilterAnchor}
                open={Boolean(numFilterAnchor)}
                onClose={() => setNumFilterAnchor(null)}
                activeHeader={numActiveHeader}
                min={numActiveHeader ? getMinMax(numActiveHeader).min : 0}
                max={numActiveHeader ? getMinMax(numActiveHeader).max : 100}
                rangeFilter={numRangeFilter}
                onRangeChange={(key, range) =>
                    setNumRangeFilter((p) => ({ ...p, [key]: range }))
                }
                onClear={clearRangeFilter}
            />

            {/* SAVE TEMPLATE DIALOG */}
            <Dialog
                open={saveDialogOpen}
                onClose={() => setSaveDialogOpen(false)}
                maxWidth="xs"
                fullWidth
            >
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
                            placeholder="e.g. Stock Value Expanded Summary"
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
                    <Box
                        mt={1.5}
                        p={1.25}
                        bgcolor="#f8fafc"
                        borderRadius={1}
                        border="1px solid #e2e8f0"
                    >
                        <Typography
                            variant="caption"
                            color="textSecondary"
                            display="block"
                        >
                            Mode: <strong>{toggleMode}</strong> | Stock Filter:{" "}
                            <strong>{stockFilter}</strong>
                        </Typography>
                        <Typography
                            variant="caption"
                            color="textSecondary"
                            display="block"
                            mt={0.5}
                        >
                            Expanded Groups Saved for Batch Export:{" "}
                            <strong style={{ color: "#1E3A8A" }}>
                                {expandedCount} group(s)
                            </strong>
                        </Typography>
                        {expandedPathsPreview.length > 0 && (
                            <Typography
                                variant="caption"
                                color="textSecondary"
                                display="block"
                                mt={0.5}
                                sx={{
                                    maxHeight: 72,
                                    overflowY: "auto",
                                    fontSize: "0.7rem",
                                }}
                            >
                                {expandedPathsPreview
                                    .slice(0, 6)
                                    .map((p) =>
                                        p
                                            .split(" > ")
                                            .map((seg) => seg.replace(/^(godown|-?\d+):/, ""))
                                            .join(" > ")
                                    )
                                    .join(", ")}
                                {expandedPathsPreview.length > 6
                                    ? ` (+${expandedPathsPreview.length - 6} more)`
                                    : ""}
                            </Typography>
                        )}
                    </Box>
                </DialogContent>
                <DialogActions>
                    <Button
                        onClick={() => setSaveDialogOpen(false)}
                        color="inherit"
                        disabled={savingTemplate}
                    >
                        Cancel
                    </Button>
                    {selectedTemplateId && (
                        <Button
                            onClick={() => handleSaveTemplate(true)}
                            disabled={savingTemplate}
                            sx={{ color: "#1E3A8A", textTransform: "none" }}
                        >
                            Save as New
                        </Button>
                    )}
                    <Button
                        onClick={() => handleSaveTemplate(false)}
                        variant="contained"
                        disabled={savingTemplate}
                        sx={{
                            bgcolor: "#1E3A8A",
                            "&:hover": { bgcolor: "#152a66" },
                        }}
                    >
                        {selectedTemplateId ? "Update" : "Save"}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
};

export default StockValueReport;
