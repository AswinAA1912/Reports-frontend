import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    Box,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
    CircularProgress,
    FormControl,
    FormLabel,
    RadioGroup,
    FormControlLabel,
    Radio,
    Typography,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    IconButton,
    Chip,
    Tooltip,
    Popover,
    TextField,
    Button,
    Autocomplete,
    Menu,
    MenuItem,
    Switch,
    Checkbox,
} from "@mui/material";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import CloseIcon from "@mui/icons-material/Close";
import SettingsIcon from "@mui/icons-material/Settings";
import GroupWorkIcon from "@mui/icons-material/GroupWork";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import {
    DndContext,
    closestCenter,
    PointerSensor,
    useSensor,
    useSensors,
} from "@dnd-kit/core";
import {
    SortableContext,
    verticalListSortingStrategy,
    useSortable,
    arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "react-toastify";
import dayjs from "dayjs";
import AppLayout, { useToggleMode } from "../../Layout/appLayout";
import PageHeader from "../../Layout/PageHeader";
import CommonPagination from "../../Components/CommonPagination";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import HeaderFilterMenu from "../../Components/HeaderFilterMenu";
import { SettingsService } from "../../services/reportSettings.services";
import { resolveCanonicalParentName } from "../../utils/reportParentRegistry";
import { exportToPDF } from "../../utils/exportToPDF";
import { exportToExcel } from "../../utils/exportToExcel";
import {
    BatchStockReportService,
    BatchStockItem,
    GodownMasterItem,
} from "../../services/batchStockReport.service";
import {
    transactionBatchStockService,
    TransactionBatchStockItem,
} from "../../services/stockWiseReport.service";

const formatNumber = (val: number): string => {
    return Number(val || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 3,
    });
};

const parseNum = (val: any): number => {
    if (typeof val === "number") return isNaN(val) ? 0 : val;
    if (!val) return 0;
    const clean = String(val).replace(/,/g, "").trim();
    const parsed = parseFloat(clean);
    return isNaN(parsed) ? 0 : parsed;
};

const isValidBatch = (b: any): boolean => {
    if (b === null || b === undefined) return false;
    const s = String(b).trim();
    if (!s || s === "—" || s === "-" || s.toLowerCase() === "null") return false;
    return true;
};

type ColumnConfig = {
    key: string;
    label: string;
    enabled: boolean;
    isNumeric?: boolean;
    order: number;
    groupBy?: number;
};

const DEFAULT_BATCH_COLUMNS: ColumnConfig[] = [
    { key: "itemName", label: "Item Name", enabled: true, isNumeric: false, order: 0 },
    { key: "batch", label: "Batch", enabled: true, isNumeric: false, order: 1 },
    { key: "ob", label: "OB", enabled: true, isNumeric: true, order: 2 },
    { key: "inQty", label: "IN", enabled: true, isNumeric: true, order: 3 },
    { key: "outQty", label: "OUT", enabled: true, isNumeric: true, order: 4 },
    { key: "cls", label: "CLS", enabled: true, isNumeric: true, order: 5 },
];

const KNOWN_NUMERIC_KEYS = new Set([
    "ob",
    "inQty",
    "outQty",
    "cls",
    "OB_Act_Qty",
    "OB_Bal_Qty",
    "IN_Act_Qty",
    "IN_Qty",
    "OUT_Act_Qty",
    "OUT_Qty",
    "Act_Bal_Qty",
    "Bal_Qty",
]);

const HIDDEN_RAW_DUPLICATE_KEYS = new Set([
    "stock_item_name",
    "Batch_No",
    "id",
    "rawBatch",
    "rawItem",
]);

const SortableColumnRow: React.FC<{
    column: ColumnConfig;
    onToggle: (key: string) => void;
}> = ({ column, onToggle }) => {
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
            sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                px: 1.5,
                py: 0.6,
                borderBottom: "1px solid #f1f5f9",
                bgcolor: "#fff",
            }}
        >
            <Box display="flex" alignItems="center" gap={1}>
                <IconButton size="small" {...attributes} {...listeners} sx={{ cursor: "grab" }}>
                    <DragIndicatorIcon fontSize="small" sx={{ color: "#94a3b8" }} />
                </IconButton>
                <Typography fontSize={13}>{column.label}</Typography>
            </Box>
            <Switch
                size="small"
                checked={column.enabled}
                onChange={() => onToggle(column.key)}
            />
        </Box>
    );
};

const BatchwiseStockReport: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");
    const { toggleMode, setToggleMode } = useToggleMode();
    const isExpanded = toggleMode === "Expanded";

    // Data states
    const [rawRows, setRawRows] = useState<BatchStockItem[]>([]);
    const [loading, setLoading] = useState(false);

    // Godown master states (Expanded side)
    const [godowns, setGodowns] = useState<GodownMasterItem[]>([]);
    const [selectedGodownId, setSelectedGodownId] = useState<string>("");
    const [tempSelectedGodownId, setTempSelectedGodownId] = useState<string>("");

    // Filter drawer states
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [fromDate, setFromDate] = useState(today);
    const [toDate, setToDate] = useState(today);
    const [tempFromDate, setTempFromDate] = useState(today);
    const [tempToDate, setTempToDate] = useState(today);

    // Qty Mode Filter: "qty" (Qty) or "actQty" (Actual Qty)
    const [qtyMode, setQtyMode] = useState<"qty" | "actQty">("qty");
    const [tempQtyMode, setTempQtyMode] = useState<"qty" | "actQty">("qty");

    // Data Scope Filter: "batch" (Batch datas, default) or "all" (All datas)
    const [dataScope, setDataScope] = useState<"all" | "batch">("batch");
    const [tempDataScope, setTempDataScope] = useState<"all" | "batch">("batch");

    // Header Filter states
    const [filterAnchor, setFilterAnchor] = useState<null | HTMLElement>(null);
    const [activeFilterColumn, setActiveFilterColumn] = useState<string | null>(null);
    const [columnFilters, setColumnFilters] = useState<Record<string, string[] | undefined>>({});

    // Column Settings, GroupBy & Save Template states
    const [columns, setColumns] = useState<ColumnConfig[]>(DEFAULT_BATCH_COLUMNS);
    const [settingsAnchor, setSettingsAnchor] = useState<null | HTMLElement>(null);
    const [groupDialogOpen, setGroupDialogOpen] = useState(false);
    const [grouping, setGrouping] = useState<string[]>([]);
    const [pendingGrouping, setPendingGrouping] = useState<string[]>([]);
    const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
    const [expandedLevels, setExpandedLevels] = useState<number[]>([]);

    const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
    const [templateLoading, setTemplateLoading] = useState(false);
    const [saveDialogOpen, setSaveDialogOpen] = useState(false);
    const [reportName, setReportName] = useState("");
    const [isMobileTemplate, setIsMobileTemplate] = useState(false);
    const [parentReportName, setParentReportName] = useState("BATCHWISE STOCK REPORT");

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
    );

    // Pagination
    const [page, setPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(100);

    /* ===== BATCH TRANSACTION POPUP MODAL STATES ===== */
    const [batchModalOpen, setBatchModalOpen] = useState(false);
    const [selectedBatchItem] = useState<{
        productId: string | number;
        productName: string;
        batchNo: string;
        apiBatch: string;
        godownId?: string | number;
        godownName?: string;
        isGodownWise?: boolean;
    } | null>(null);
    const [batchTransactions, setBatchTransactions] = useState<TransactionBatchStockItem[]>([]);
    const [batchModalLoading, setBatchModalLoading] = useState(false);
    const [batchModalError, setBatchModalError] = useState<string | null>(null);

    /* ===== BATCH-SPECIFIC DATE FILTER STATES (Inside Pop-up) ===== */
    const [batchFromDate, setBatchFromDate] = useState<string>(today);
    const [batchToDate, setBatchToDate] = useState<string>(today);
    const [tempBatchFromDate, setTempBatchFromDate] = useState<string>(today);
    const [tempBatchToDate, setTempBatchToDate] = useState<string>(today);
    const [isBatchDateCustom, setIsBatchDateCustom] = useState<boolean>(false);
    const [batchDateAnchorEl, setBatchDateAnchorEl] = useState<HTMLElement | null>(null);

    /* ================= FETCH GODOWN MASTER ================= */
    useEffect(() => {
        const fetchGodowns = async () => {
            try {
                const res = await BatchStockReportService.getGodownMaster();
                const list = res.data?.data || (Array.isArray(res.data) ? res.data : []);
                const validList = Array.isArray(list)
                    ? list.filter((g) => g.Godown_Name && String(g.Godown_Name).trim() !== "" && String(g.Godown_Id) !== "0")
                    : [];
                setGodowns(validList);
            } catch (err) {
                console.error("Error fetching godown master:", err);
            }
        };
        fetchGodowns();
    }, []);

    /* ================= FETCH MAIN DATA ================= */
    const loadData = async (from: string, to: string, godownId: string, expanded: boolean) => {
        try {
            if (expanded && !godownId) {
                setRawRows([]);
                setLoading(false);
                return;
            }

            setLoading(true);
            let res;
            if (expanded) {
                res = await BatchStockReportService.getBatchStockReportGodown({
                    Fromdate: from,
                    Todate: to,
                    Godown_Id: godownId,
                });
            } else {
                res = await BatchStockReportService.getBatchStockReport({
                    Fromdate: from,
                    Todate: to,
                });
            }

            const data = res.data?.data || (Array.isArray(res.data) ? res.data : []);
            const rowsArr = Array.isArray(data) ? data : [];
            setRawRows(rowsArr);

            if (rowsArr.length > 0) {
                setColumns((prev) => {
                    const existingKeys = new Set(prev.map((c) => c.key));
                    const next = [...prev];
                    let orderIdx = next.length;

                    // Ensure godownName is available as a disabled column if not present
                    if (!existingKeys.has("godownName")) {
                        next.push({
                            key: "godownName",
                            label: "Godown Name",
                            enabled: false,
                            isNumeric: false,
                            order: orderIdx++,
                        });
                        existingKeys.add("godownName");
                    }

                    Object.keys(rowsArr[0]).forEach((k) => {
                        if (HIDDEN_RAW_DUPLICATE_KEYS.has(k) || existingKeys.has(k)) return;
                        const isNum =
                            KNOWN_NUMERIC_KEYS.has(k) ||
                            typeof rowsArr[0][k] === "number";
                        next.push({
                            key: k,
                            label: k.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase()),
                            enabled: false,
                            isNumeric: isNum,
                            order: orderIdx++,
                        });
                        existingKeys.add(k);
                    });
                    return next;
                });
            }

            setPage(1);
        } catch (err) {
            console.error("Error fetching batch stock report:", err);
            setRawRows([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData(fromDate, toDate, selectedGodownId, isExpanded);
    }, [fromDate, toDate, selectedGodownId, isExpanded]);

    /* ================= APPLY FILTER DRAWER ================= */
    const handleApplyFilters = () => {
        setFromDate(tempFromDate);
        setToDate(tempToDate);
        setQtyMode(tempQtyMode);
        setDataScope(tempDataScope);
        if (isExpanded) {
            setSelectedGodownId(tempSelectedGodownId);
        }
        setDrawerOpen(false);
        setPage(1);
    };

    /* ================= PROCESSED GRID ROWS ================= */
    const processedRows = useMemo(() => {
        const isAct = qtyMode === "actQty";

        const scopedRows = dataScope === "batch"
            ? rawRows.filter((item) => isValidBatch(item.Batch_No))
            : rawRows;

        return scopedRows.map((item, idx) => {
            const ob = isAct
                ? parseNum(item.OB_Act_Qty)
                : parseNum(item.OB_Bal_Qty);

            const inQty = isAct
                ? parseNum(item.IN_Act_Qty)
                : parseNum(item.IN_Qty);

            const outQty = isAct
                ? parseNum(item.OUT_Act_Qty)
                : parseNum(item.OUT_Qty);

            // Frontend formula for Closing: OB + IN - OUT
            const cls = ob + inQty - outQty;

            const batchLabel = isValidBatch(item.Batch_No)
                ? String(item.Batch_No).trim()
                : "—";

            return {
                ...item,
                id: `${item.Product_Id}-${item.Batch_No ?? "null"}-${idx}`,
                productId: item.Product_Id,
                rawBatch: item.Batch_No,
                godownId: item.Godown_Id,
                godownName: item.Godown_Name || "—",
                itemName: item.stock_item_name || "—",
                batch: batchLabel,
                ob,
                inQty,
                outQty,
                cls,
                rawItem: item,
            };
        });
    }, [rawRows, qtyMode, dataScope]);

    const enabledColumns = useMemo(
        () => [...columns].filter((c) => c.enabled).sort((a, b) => a.order - b.order),
        [columns]
    );

    /* ================= FILTERED ROWS (HEADER FILTERS) ================= */
    const filteredRows = useMemo(() => {
        const activeEntries = Object.entries(columnFilters).filter(
            ([, vals]) => Array.isArray(vals)
        );
        if (activeEntries.length === 0) return processedRows;

        return processedRows.filter((row: any) =>
            activeEntries.every(([key, vals]) => {
                const cellVal = String(row[key] ?? "").trim();
                return vals!.some(
                    (v) => String(v).trim().toLowerCase() === cellVal.toLowerCase()
                );
            })
        );
    }, [processedRows, columnFilters]);

    /* ================= GROUPING LOGIC ================= */
    const buildGroupedData = useCallback(
        (rowsList: any[], level: number, parentKey = ""): any[] => {
            const groupKey = grouping[level];
            if (!groupKey) return rowsList;

            const map = new Map<string, any[]>();
            for (const row of rowsList) {
                const rawVal = row[groupKey];
                const value =
                    rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== ""
                        ? String(rawVal).trim()
                        : "Others";
                if (!map.has(value)) map.set(value, []);
                map.get(value)!.push(row);
            }

            return Array.from(map.entries())
                .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
                .map(([value, gRows]) => ({
                    __group: true,
                    __key: `${parentKey}${groupKey}:${value}`,
                    __value: value,
                    __level: level,
                    __rows: gRows,
                }));
        },
        [grouping]
    );

    const groupedRows = useMemo(() => {
        if (!grouping.length) return filteredRows;
        return buildGroupedData(filteredRows, 0);
    }, [filteredRows, grouping, buildGroupedData]);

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
                const children = buildGroupedData(r.__rows, r.__level + 1, `${r.__key} > `);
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
                ? prev.includes(level) ? prev : [...prev, level]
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
                    const children = buildGroupedData(r.__rows, r.__level + 1, `${r.__key} > `);
                    walk(children);
                }
            }
        };
        walk(list);
        return result;
    };

    const paginatedSourceRows = useMemo(() => {
        return grouping.length ? flattenRows(groupedRows) : filteredRows;
    }, [groupedRows, filteredRows, grouping, expandedKeys, expandedLevels]);

    /* ================= TOTALS ================= */
    const getColumnTotal = useCallback(
        (key: string, rowsList: any[] = filteredRows): number => {
            return rowsList.reduce((sum, r) => sum + parseNum(r[key]), 0);
        },
        [filteredRows]
    );

    /* ================= PAGINATION ================= */
    const paginatedRows = useMemo(() => {
        const start = (page - 1) * rowsPerPage;
        return paginatedSourceRows.slice(start, start + rowsPerPage);
    }, [paginatedSourceRows, page, rowsPerPage]);

    /* ================= COLUMN SETTINGS & TEMPLATE HANDLERS ================= */
    const handleDragEnd = (event: any) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;
        setColumns((prev) => {
            const oldIndex = prev.findIndex((c) => c.key === active.id);
            const newIndex = prev.findIndex((c) => c.key === over.id);
            return arrayMove(prev, oldIndex, newIndex).map((c, idx) => ({ ...c, order: idx }));
        });
    };

    const handleToggleColumn = (key: string) => {
        setColumns((prev) =>
            prev.map((c) => (c.key === key ? { ...c, enabled: !c.enabled } : c))
        );
    };

    const applyTemplateToColumns = (baseCols: ColumnConfig[], templateCols: any[]): ColumnConfig[] => {
        const mapped = templateCols.map((t: any, idx: number) => ({
            key: t.key || t.Field_Name,
            label: t.label || t.key || t.Field_Name,
            enabled: t.enabled === true || Number(t.enabled) === 1,
            order: t.order ?? idx,
            groupBy: t.groupBy ?? 0,
            isNumeric: KNOWN_NUMERIC_KEYS.has(t.key || t.Field_Name) || Boolean(t.isNumeric),
        }));

        const mappedKeys = new Set(mapped.map((m) => m.key));
        const missing = baseCols
            .filter((b) => !mappedKeys.has(b.key))
            .map((b, i) => ({ ...b, enabled: false, order: mapped.length + i }));

        return [...mapped, ...missing];
    };

    const handleResetSettings = () => {
        setSelectedTemplateId(null);
        setReportName("");
        setIsMobileTemplate(false);
        setGrouping([]);
        setPendingGrouping([]);
        setExpandedKeys([]);
        setExpandedLevels([]);
        setColumnFilters({});
        setColumns((prev) => {
            const defaultKeys = new Set(DEFAULT_BATCH_COLUMNS.map((d) => d.key));
            return prev.map((c) => {
                const def = DEFAULT_BATCH_COLUMNS.find((d) => d.key === c.key);
                return {
                    ...c,
                    enabled: defaultKeys.has(c.key),
                    order: def ? def.order : c.order,
                    groupBy: 0,
                };
            });
        });
    };

    const loadTemplate = async (reportId: number) => {
        try {
            setTemplateLoading(true);
            setSelectedTemplateId(reportId);
            const res = await SettingsService.getReportEditData({
                reportId,
                typeId: 1,
            });
            const templateCols = res.data?.data?.columns || [];
            const reportInfo = res.data?.data?.reportInfo;

            setColumns((cols) => applyTemplateToColumns(cols, templateCols));
            const autoGroups = templateCols
                .filter((c: any) => Number(c.groupBy || 0) > 0 && (c.enabled === true || Number(c.enabled) === 1))
                .sort((a: any, b: any) => Number(a.groupBy) - Number(b.groupBy))
                .map((c: any) => c.key);

            setGrouping(autoGroups);
            setPendingGrouping(autoGroups);
            setExpandedKeys([]);
            setExpandedLevels([]);

            if (reportInfo?.Report_Name) setReportName(reportInfo.Report_Name);
            if (reportInfo) {
                setIsMobileTemplate(
                    reportInfo.Mobile === 1 ||
                    reportInfo.Mobile === true ||
                    reportInfo.mobile === 1 ||
                    reportInfo.mobile === true
                );
            }
        } catch (err) {
            console.error("Failed to load template:", err);
            toast.error("Failed to load template ❌");
        } finally {
            setTemplateLoading(false);
        }
    };

    const handleReportChange = (template: any) => {
        if (!template || !template.Report_Id) {
            handleResetSettings();
            return;
        }
        setIsMobileTemplate(
            template.Mobile === 1 ||
            template.Mobile === true ||
            template.mobile === 1 ||
            template.mobile === true
        );
        loadTemplate(Number(template.Report_Id));
    };

    const handleQuickSave = async () => {
        try {
            if (!reportName.trim()) {
                toast.error("Enter Report Name");
                return;
            }
            const userData = JSON.parse(localStorage.getItem("user") || "{}");
            const createdBy = userData.id || 1;
            const payload = columns.map((c) => ({
                key: c.key,
                label: c.label,
                order: c.order,
                groupBy: grouping.includes(c.key) ? grouping.indexOf(c.key) + 1 : 0,
                enabled: c.enabled,
                isNumeric: c.isNumeric,
            }));

            if (selectedTemplateId) {
                await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 1,
                    reportName: reportName.trim(),
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: payload,
                });
                toast.success("Template Updated Successfully ✅");
            } else {
                await SettingsService.saveReportSettings({
                    reportName: reportName.trim(),
                    parentReport: resolveCanonicalParentName(window.location.pathname, parentReportName),
                    abstractSP: "Batchwise_Stock_Report",
                    expandedSP: "Batchwise_Stock_Report_Godown",
                    abstractColumns: payload,
                    expandedColumns: payload,
                    createdBy,
                    mobile: isMobileTemplate ? 1 : 0,
                });
                toast.success("Template Saved Successfully ✅");
            }

            setSaveDialogOpen(false);
            setTimeout(() => {
                window.location.reload();
            }, 500);
        } catch (err) {
            console.error("Save template failed:", err);
            toast.error("Save Failed ❌");
        }
    };

    /* ================= POPUP BATCH DETAILS FETCH ================= */
    const loadBatchTransactions = useCallback(
        async (
            selected: NonNullable<typeof selectedBatchItem>,
            targetFromDate = batchFromDate,
            targetToDate = batchToDate
        ) => {
            const productId = selected.productId || "";
            if (!productId) {
                setBatchModalError("Product ID is missing.");
                setBatchTransactions([]);
                return;
            }

            setBatchModalLoading(true);
            setBatchModalError(null);

            try {
                let res;
                const batchParam = selected.apiBatch;

                if (selected.isGodownWise && selected.godownId) {
                    res = await transactionBatchStockService.getTransactionBatchStockByGodown({
                        fromDate: targetFromDate,
                        toDate: targetToDate,
                        Product_Id: productId,
                        Godown_Id: selected.godownId,
                        Batch: batchParam,
                    });
                } else {
                    res = await transactionBatchStockService.getTransactionBatchStock({
                        fromDate: targetFromDate,
                        toDate: targetToDate,
                        Product_Id: productId,
                        Batch: batchParam,
                    });
                }

                const rawData = res.data?.data || [];
                setBatchTransactions(Array.isArray(rawData) ? rawData : []);
            } catch (err: any) {
                console.error("Error fetching batch transactions:", err);
                setBatchModalError(
                    err.response?.data?.message || "Failed to load batch transaction data."
                );
                setBatchTransactions([]);
            } finally {
                setBatchModalLoading(false);
            }
        },
        [batchFromDate, batchToDate]
    );

    useEffect(() => {
        if (!batchModalOpen || !selectedBatchItem) return;
        loadBatchTransactions(selectedBatchItem, batchFromDate, batchToDate);
    }, [batchModalOpen, selectedBatchItem, batchFromDate, batchToDate, loadBatchTransactions]);

    const handleOpenItemBatchModal = (row: typeof processedRows[0]) => {
        const rawBatch = row.rawBatch;
        let displayBatch = "Unassigned";
        let apiBatch = "";

        if (rawBatch !== null && rawBatch !== undefined && String(rawBatch).trim().toLowerCase() !== "null") {
            const trimmed = String(rawBatch).trim();
            if (trimmed !== "" && trimmed !== "—" && trimmed !== "-") {
                displayBatch = trimmed;
                apiBatch = trimmed;
            }
        }

        const isGodown = Boolean(isExpanded || row.godownId);
        const godownId = isGodown ? (row.godownId || selectedGodownId || "10") : "";
        const matchedGodown = godowns.find((g) => String(g.Godown_Id) === String(godownId));
        const godownName =
            row.godownName || (matchedGodown ? matchedGodown.Godown_Name : isGodown ? "Main Location" : "");

        const params = new URLSearchParams({
            productId: String(row.productId || ""),
            productName: String(row.itemName || "Item Details"),
            batchNo: displayBatch,
            apiBatch,
            godownId: String(godownId || ""),
            godownName: String(godownName || ""),
            isGodownWise: isGodown && godownId ? "1" : "0",
            fromDate: String(fromDate || ""),
            toDate: String(toDate || ""),
            qtyMode: String(qtyMode || "qty"),
        });

        window.open(`/batchwisestock/item-details?${params.toString()}`, "_blank");
    };

    /* ===== PROCESSED BATCH LEDGER (SORTED BY DATE) ===== */
    const processedBatchRows = useMemo(() => {
        const isAct = qtyMode === "actQty";

        const sorted = [...batchTransactions].sort((a, b) => {
            const isA_OB =
                a.invoice_no === "OB" ||
                a.ord === 0 ||
                String(a.Particulars || "").toLowerCase().includes("opening balance");
            const isB_OB =
                b.invoice_no === "OB" ||
                b.ord === 0 ||
                String(b.Particulars || "").toLowerCase().includes("opening balance");

            if (isA_OB && !isB_OB) return -1;
            if (!isA_OB && isB_OB) return 1;

            const dateA = a.Ledger_Date ? new Date(a.Ledger_Date).getTime() : 0;
            const dateB = b.Ledger_Date ? new Date(b.Ledger_Date).getTime() : 0;
            if (dateA !== dateB) return dateA - dateB;

            const ordA = Number(a.ord || 0);
            const ordB = Number(b.ord || 0);
            if (ordA !== ordB) return ordA - ordB;

            return Number(a.Trans_Id || 0) - Number(b.Trans_Id || 0);
        });

        let running = 0;
        return sorted.map((row, index) => {
            const inQtyVal = isAct
                ? Number(row.In_Act_Qty !== undefined && row.In_Act_Qty !== null ? row.In_Act_Qty : (row.In_Qty || 0))
                : Number(row.In_Qty || 0);
            const outQtyVal = isAct
                ? Number(row.Out_Act_Qty !== undefined && row.Out_Act_Qty !== null ? row.Out_Act_Qty : (row.Out_Qty || 0))
                : Number(row.Out_Qty || 0);

            running += inQtyVal - outQtyVal;

            return {
                ...row,
                sNo: index + 1,
                inQtyVal,
                outQtyVal,
                clsQtyVal: running,
            };
        });
    }, [batchTransactions, qtyMode]);

    const batchTotals = useMemo(() => {
        let totalIn = 0;
        let totalOut = 0;

        processedBatchRows.forEach((r) => {
            totalIn += r.inQtyVal;
            totalOut += r.outQtyVal;
        });

        const finalCls =
            processedBatchRows.length > 0
                ? processedBatchRows[processedBatchRows.length - 1].clsQtyVal
                : 0;

        return { totalIn, totalOut, finalCls };
    }, [processedBatchRows]);

    /* ================= EXPORT HANDLERS (GRID ONLY) ================= */
    const currentGodownName = useMemo(() => {
        if (!selectedGodownId) return "";
        const found = godowns.find((g) => String(g.Godown_Id) === String(selectedGodownId));
        return found ? found.Godown_Name : "";
    }, [selectedGodownId, godowns]);

    const handleExportExcel = () => {
        const isExp = isExpanded;
        const headers = ["S.No", ...enabledColumns.map((c) => c.label)];
        let serial = 1;

        const exportData = paginatedSourceRows.map((row: any) => {
            if (row.__group) {
                const groupColKey = grouping[row.__level];
                return [
                    "",
                    ...enabledColumns.map((c) => {
                        if (c.key === groupColKey) return row.__value;
                        if (c.isNumeric) return getColumnTotal(c.key, row.__rows);
                        return "";
                    }),
                ];
            }
            return [
                serial++,
                ...enabledColumns.map((c) => (c.isNumeric ? parseNum(row[c.key]) : (row[c.key] ?? "—"))),
            ];
        });

        exportData.push([
            "TOTAL",
            ...enabledColumns.map((c) => (c.isNumeric ? getColumnTotal(c.key) : "")),
        ]);

        const fileName = isExp
            ? `Batchwise_Stock_Report_Expanded_${currentGodownName ? currentGodownName.replace(/[^a-zA-Z0-9_-]/g, "_") + "_" : ""}${fromDate}_to_${toDate}`
            : `Batchwise_Stock_Report_Abstract_${fromDate}_to_${toDate}`;

        exportToExcel(fileName, headers, exportData);
    };

    const handleExportPDF = () => {
        const isExp = isExpanded;
        const headers = ["S.No", ...enabledColumns.map((c) => c.label)];
        let serial = 1;

        const exportData = paginatedSourceRows.map((row: any) => {
            if (row.__group) {
                const groupColKey = grouping[row.__level];
                return [
                    "",
                    ...enabledColumns.map((c) => {
                        if (c.key === groupColKey) return String(row.__value);
                        if (c.isNumeric) return formatNumber(getColumnTotal(c.key, row.__rows));
                        return "";
                    }),
                ];
            }
            return [
                serial++,
                ...enabledColumns.map((c) =>
                    c.isNumeric ? formatNumber(parseNum(row[c.key])) : String(row[c.key] ?? "—")
                ),
            ];
        });

        exportData.push([
            "TOTAL",
            ...enabledColumns.map((c) => (c.isNumeric ? formatNumber(getColumnTotal(c.key)) : "")),
        ]);

        const title = isExp
            ? `Batchwise Stock Report (Expanded - ${currentGodownName || "Godown Wise"}) (${fromDate} to ${toDate})`
            : `Batchwise Stock Report (Abstract) (${fromDate} to ${toDate})`;

        exportToPDF(title, headers, exportData);
    };

    return (
        <>
            <PageHeader
                parentReportName={parentReportName}
                onReportChange={handleReportChange}
                onQuickSave={(parentName) => {
                    setParentReportName(parentName || "BATCHWISE STOCK REPORT");
                    if (!selectedTemplateId) {
                        setReportName("");
                        setIsMobileTemplate(false);
                    }
                    setSaveDialogOpen(true);
                }}
                toggleMode={toggleMode}
                onToggleChange={setToggleMode}
                abstractLabel="Abstract"
                expandedLabel="Expanded"
                onExportExcel={handleExportExcel}
                onExportPDF={handleExportPDF}
                settingsSlot={
                    <Box display="flex" gap={1}>
                        <Tooltip title="Group By">
                            <IconButton
                                size="small"
                                onClick={() => {
                                    setPendingGrouping(grouping);
                                    setGroupDialogOpen(true);
                                }}
                                sx={{ height: 24, width: 24, backgroundColor: "#fff", borderRadius: 0.5 }}
                            >
                                <GroupWorkIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="Column Settings">
                            <IconButton
                                size="small"
                                onClick={(e) => setSettingsAnchor(e.currentTarget)}
                                sx={{ height: 24, width: 24, backgroundColor: "#fff", borderRadius: 0.5 }}
                            >
                                <SettingsIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    </Box>
                }
            />

            <ReportFilterDrawer
                open={drawerOpen}
                onToggle={() => {
                    setTempFromDate(fromDate);
                    setTempToDate(toDate);
                    setTempQtyMode(qtyMode);
                    setTempDataScope(dataScope);
                    setTempSelectedGodownId(selectedGodownId);
                    setDrawerOpen((p) => !p);
                }}
                onClose={() => setDrawerOpen(false)}
                fromDate={tempFromDate}
                toDate={tempToDate}
                onFromDateChange={(val) => setTempFromDate(val)}
                onToDateChange={(val) => setTempToDate(val)}
                onApply={handleApplyFilters}
            >
                {/* GODOWN DROPDOWN FILTER (EXPANDED SIDE ONLY - MATCHING STOCK IN HAND REPORT) */}
                {isExpanded && (
                    <Box mb={2}>
                        <Autocomplete
                            options={godowns}
                            getOptionLabel={(option: GodownMasterItem) => option?.Godown_Name || ""}
                            isOptionEqualToValue={(option: GodownMasterItem, val: GodownMasterItem) =>
                                val != null && String(option?.Godown_Id) === String(val?.Godown_Id)
                            }
                            filterOptions={(options, { inputValue }) => {
                                const search = inputValue
                                    .toLowerCase()
                                    .replace(/\s+/g, "")
                                    .replace(/[^a-z0-9]/gi, "");

                                return options.filter((option: GodownMasterItem) => {
                                    const label = (option?.Godown_Name || "")
                                        .toLowerCase()
                                        .replace(/\s+/g, "")
                                        .replace(/[^a-z0-9]/gi, "");

                                    return label.includes(search);
                                });
                            }}
                            value={
                                godowns.find((g) => String(g.Godown_Id) === String(tempSelectedGodownId)) || null
                            }
                            onChange={(_, newValue: GodownMasterItem | null) => {
                                setTempSelectedGodownId(newValue != null ? String(newValue.Godown_Id) : "");
                            }}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    label="Godown"
                                    placeholder="Search..."
                                />
                            )}
                            sx={{ mb: 2 }}
                        />
                    </Box>
                )}

                {/* QUANTITY TYPE FILTER */}
                <FormControl sx={{ mb: 2.5, display: "block" }}>
                    <FormLabel
                        sx={{
                            fontWeight: 600,
                            color: "#1E3A8A",
                            fontSize: "0.875rem",
                            display: "block",
                            mb: 0.5,
                        }}
                    >
                        Quantity Type
                    </FormLabel>
                    <RadioGroup
                        value={tempQtyMode}
                        onChange={(e) => {
                            const next = e.target.value as "qty" | "actQty";
                            setTempQtyMode(next);
                            setQtyMode(next);
                        }}
                    >
                        <FormControlLabel
                            value="qty"
                            control={
                                <Radio
                                    size="small"
                                    sx={{
                                        color: "#1E3A8A",
                                        "&.Mui-checked": { color: "#1E3A8A" },
                                    }}
                                />
                            }
                            label={
                                <Typography sx={{ fontSize: "0.825rem" }}>
                                    Qty
                                </Typography>
                            }
                        />
                        <FormControlLabel
                            value="actQty"
                            control={
                                <Radio
                                    size="small"
                                    sx={{
                                        color: "#1E3A8A",
                                        "&.Mui-checked": { color: "#1E3A8A" },
                                    }}
                                />
                            }
                            label={
                                <Typography sx={{ fontSize: "0.825rem" }}>
                                    Actual Qty
                                </Typography>
                            }
                        />
                    </RadioGroup>
                </FormControl>

                {/* DATA SCOPE FILTER: ALL DATAS vs BATCH DATAS */}
                <FormControl sx={{ mb: 2, display: "block" }}>
                    <FormLabel
                        sx={{
                            fontWeight: 600,
                            color: "#1E3A8A",
                            fontSize: "0.875rem",
                            display: "block",
                            mb: 0.5,
                        }}
                    >
                        Data View
                    </FormLabel>
                    <RadioGroup
                        value={tempDataScope}
                        onChange={(e) => {
                            const next = e.target.value as "all" | "batch";
                            setTempDataScope(next);
                            setDataScope(next);
                        }}
                    >
                        <FormControlLabel
                            value="all"
                            control={
                                <Radio
                                    size="small"
                                    sx={{
                                        color: "#1E3A8A",
                                        "&.Mui-checked": { color: "#1E3A8A" },
                                    }}
                                />
                            }
                            label={
                                <Typography sx={{ fontSize: "0.825rem" }}>
                                    All datas
                                </Typography>
                            }
                        />
                        <FormControlLabel
                            value="batch"
                            control={
                                <Radio
                                    size="small"
                                    sx={{
                                        color: "#1E3A8A",
                                        "&.Mui-checked": { color: "#1E3A8A" },
                                    }}
                                />
                            }
                            label={
                                <Typography sx={{ fontSize: "0.825rem" }}>
                                    Batch datas
                                </Typography>
                            }
                        />
                    </RadioGroup>
                </FormControl>
            </ReportFilterDrawer>

            <AppLayout fullWidth>
                <Box px={2} pb={1} pt={1}>
                    {loading ? (
                        <Box
                            display="flex"
                            justifyContent="center"
                            alignItems="center"
                            minHeight="300px"
                        >
                            <CircularProgress color="primary" />
                        </Box>
                    ) : (
                        <>
                            <TableContainer
                                component={Paper}
                                elevation={1}
                                sx={{
                                    borderRadius: 2,
                                    border: "1px solid #cbd5e1",
                                    overflow: "auto",
                                    maxHeight: "calc(100vh - 120px)",
                                }}
                            >
                                <Table size="small" stickyHeader>
                                    <TableHead
                                        sx={{
                                            background: "#1E3A8A",
                                            position: "sticky",
                                            top: 0,
                                            zIndex: 3,
                                            "& .MuiTableCell-root": {
                                                bgcolor: "#1E3A8A !important",
                                                color: "#fff !important",
                                                fontWeight: 700,
                                                fontSize: "0.75rem",
                                                borderRight: "1px solid #2448b2",
                                                whiteSpace: "nowrap",
                                                py: 1,
                                            },
                                        }}
                                    >
                                        <TableRow>
                                            <TableCell sx={{ width: 60, textAlign: "center" }}>
                                                S.No
                                            </TableCell>
                                            {enabledColumns.map((col) => (
                                                <TableCell
                                                    key={col.key}
                                                    align={col.isNumeric ? "right" : "left"}
                                                    sx={{
                                                        minWidth: col.key === "itemName" ? 260 : col.isNumeric ? 100 : 140,
                                                        cursor: col.isNumeric ? "default" : "pointer",
                                                    }}
                                                    onClick={(e) => {
                                                        if (col.isNumeric) return;
                                                        setFilterAnchor(e.currentTarget);
                                                        setActiveFilterColumn(col.key);
                                                    }}
                                                >
                                                    <Box
                                                        display="flex"
                                                        alignItems="center"
                                                        justifyContent={col.isNumeric ? "flex-end" : "space-between"}
                                                    >
                                                        <span>{col.label}</span>
                                                        {!col.isNumeric && columnFilters[col.key] !== undefined && (
                                                            <FilterAltIcon
                                                                fontSize="small"
                                                                sx={{ color: "#FDE047", ml: 0.5, fontSize: 16 }}
                                                            />
                                                        )}
                                                    </Box>
                                                </TableCell>
                                            ))}
                                        </TableRow>

                                        {/* TOTAL ROW */}
                                        <TableRow
                                            sx={{
                                                background: "#f3f4f6",
                                                position: "sticky",
                                                top: 36,
                                                zIndex: 2,
                                                "& .MuiTableCell-root": {
                                                    bgcolor: "#f3f4f6 !important",
                                                    color: "#0F172A !important",
                                                    fontWeight: 700,
                                                    fontSize: "0.75rem",
                                                    py: 0.8,
                                                },
                                            }}
                                        >
                                            <TableCell sx={{ fontWeight: 700 }}>TOTAL</TableCell>
                                            {enabledColumns.map((col) => (
                                                <TableCell
                                                    key={col.key}
                                                    align={col.isNumeric ? "right" : "left"}
                                                    sx={{ fontWeight: 700 }}
                                                >
                                                    {col.isNumeric ? formatNumber(getColumnTotal(col.key)) : ""}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    </TableHead>

                                    <TableBody>
                                        {paginatedRows.length === 0 ? (
                                            <TableRow>
                                                <TableCell
                                                    colSpan={enabledColumns.length + 1}
                                                    align="center"
                                                    sx={{ py: 4, color: "#64748B" }}
                                                >
                                                    {isExpanded && !selectedGodownId
                                                        ? "Please select a Godown from Filter to get data"
                                                        : "No Records Found"}
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            (() => {
                                                let serialCounter = (page - 1) * rowsPerPage;
                                                return paginatedRows.map((row: any) => {
                                                    if (row.__group) {
                                                        const expanded =
                                                            expandedLevels.includes(row.__level) ||
                                                            expandedKeys.includes(row.__key);
                                                        const currentGroupKey = grouping[row.__level];
                                                        return (
                                                            <TableRow
                                                                key={row.__key}
                                                                sx={{
                                                                    bgcolor: row.__level === 0 ? "#E0F2FE" : "#F1F5F9",
                                                                    "& .MuiTableCell-root": {
                                                                        fontSize: "0.75rem",
                                                                        py: 0.75,
                                                                        borderRight: "1px solid #cbd5e1",
                                                                        fontWeight: 700,
                                                                    },
                                                                }}
                                                            >
                                                                <TableCell align="center">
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
                                                                {enabledColumns.map((col) => {
                                                                    if (col.key === currentGroupKey) {
                                                                        return (
                                                                            <TableCell key={col.key} sx={{ color: "#0369A1" }}>
                                                                                {row.__value}
                                                                            </TableCell>
                                                                        );
                                                                    }
                                                                    if (col.isNumeric) {
                                                                        return (
                                                                            <TableCell key={col.key} align="right">
                                                                                {formatNumber(getColumnTotal(col.key, row.__rows))}
                                                                            </TableCell>
                                                                        );
                                                                    }
                                                                    return <TableCell key={col.key} />;
                                                                })}
                                                            </TableRow>
                                                        );
                                                    }

                                                    serialCounter += 1;
                                                    return (
                                                        <TableRow
                                                            key={row.id}
                                                            hover
                                                            sx={{
                                                                "&:hover": { bgcolor: "#f8fafc" },
                                                                "& .MuiTableCell-root": {
                                                                    fontSize: "0.75rem",
                                                                    py: 0.8,
                                                                    borderRight: "1px solid #e2e8f0",
                                                                },
                                                            }}
                                                        >
                                                            <TableCell align="center" sx={{ color: "#64748B" }}>
                                                                {serialCounter}
                                                            </TableCell>
                                                            {enabledColumns.map((col) => {
                                                                const val = row[col.key];
                                                                if (col.key === "itemName" || col.key === "batch") {
                                                                    return (
                                                                        <TableCell
                                                                            key={col.key}
                                                                            onClick={() => handleOpenItemBatchModal(row)}
                                                                            sx={{
                                                                                fontWeight: col.key === "itemName" ? 500 : 400,
                                                                                color: col.key === "itemName" ? "#1E3A8A" : "#334155",
                                                                                cursor: "pointer",
                                                                                "&:hover": { color: "#2563EB", fontWeight: 600 },
                                                                            }}
                                                                        >
                                                                            {val ?? "—"}
                                                                        </TableCell>
                                                                    );
                                                                }
                                                                if (col.isNumeric) {
                                                                    const numVal = parseNum(val);
                                                                    return (
                                                                        <TableCell
                                                                            key={col.key}
                                                                            align="right"
                                                                            sx={{
                                                                                color:
                                                                                    col.key === "inQty" && numVal > 0
                                                                                        ? "#16A34A"
                                                                                        : col.key === "outQty" && numVal > 0
                                                                                        ? "#DC2626"
                                                                                        : col.key === "cls"
                                                                                        ? "#1E3A8A"
                                                                                        : "inherit",
                                                                                fontWeight:
                                                                                    col.key === "cls"
                                                                                        ? 700
                                                                                        : (col.key === "inQty" || col.key === "outQty") && numVal > 0
                                                                                        ? 600
                                                                                        : 400,
                                                                            }}
                                                                        >
                                                                            {formatNumber(numVal)}
                                                                        </TableCell>
                                                                    );
                                                                }
                                                                return (
                                                                    <TableCell key={col.key}>
                                                                        {val !== undefined && val !== null && String(val).trim() !== ""
                                                                            ? String(val)
                                                                            : "—"}
                                                                    </TableCell>
                                                                );
                                                            })}
                                                        </TableRow>
                                                    );
                                                });
                                            })()
                                        )}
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
                        </>
                    )}
                </Box>
            </AppLayout>

            {/* Header Filter Menu with Cascading Options */}
            <HeaderFilterMenu
                anchorEl={filterAnchor}
                open={Boolean(filterAnchor) && Boolean(activeFilterColumn)}
                onClose={() => {
                    setFilterAnchor(null);
                    setActiveFilterColumn(null);
                }}
                columnKey={activeFilterColumn}
                columnLabel={columns.find((c) => c.key === activeFilterColumn)?.label || activeFilterColumn || undefined}
                options={[]}
                rows={processedRows}
                columnFilters={columnFilters}
                selectedValues={activeFilterColumn ? columnFilters[activeFilterColumn] : undefined}
                onFilterChange={(newSelected) => {
                    if (!activeFilterColumn) return;
                    setColumnFilters((prev) => {
                        const copy = { ...prev };
                        if (newSelected === undefined) {
                            delete copy[activeFilterColumn];
                        } else {
                            copy[activeFilterColumn] = newSelected;
                        }
                        return copy;
                    });
                    setPage(1);
                }}
            />

            {/* Column Settings Menu */}
            <Menu
                anchorEl={settingsAnchor}
                open={Boolean(settingsAnchor)}
                onClose={() => setSettingsAnchor(null)}
                PaperProps={{ sx: { width: 290, maxHeight: 420 } }}
            >
                <Box px={2} py={1} display="flex" justifyContent="space-between" alignItems="center">
                    <Typography fontWeight={700} fontSize={13}>
                        Column Settings
                    </Typography>
                    <Button size="small" onClick={handleResetSettings} sx={{ textTransform: "none" }}>
                        Reset
                    </Button>
                </Box>
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                    <SortableContext items={columns.map((c) => c.key)} strategy={verticalListSortingStrategy}>
                        {columns.map((col) => (
                            <SortableColumnRow
                                key={col.key}
                                column={col}
                                onToggle={handleToggleColumn}
                            />
                        ))}
                    </SortableContext>
                </DndContext>
            </Menu>

            {/* Group By Dialog */}
            <Dialog open={groupDialogOpen} onClose={() => setGroupDialogOpen(false)} maxWidth="xs" fullWidth>
                <DialogTitle sx={{ color: "#1E3A8A", fontWeight: 700 }}>Group By</DialogTitle>
                <DialogContent>
                    {[0, 1, 2].map((lvl) => (
                        <TextField
                            key={lvl}
                            select
                            fullWidth
                            size="small"
                            margin="dense"
                            label={`Level ${lvl + 1}`}
                            value={pendingGrouping[lvl] || ""}
                            onChange={(e) => {
                                const val = e.target.value;
                                setPendingGrouping((prev) => {
                                    const copy = [...prev];
                                    copy[lvl] = val;
                                    return copy.filter(Boolean);
                                });
                            }}
                        >
                            <MenuItem value="">None</MenuItem>
                            {columns
                                .filter((c) => !c.isNumeric)
                                .map((c) => (
                                    <MenuItem key={c.key} value={c.key}>
                                        {c.label}
                                    </MenuItem>
                                ))}
                        </TextField>
                    ))}
                </DialogContent>
                <DialogActions>
                    <Button
                        onClick={() => {
                            setPendingGrouping([]);
                            setGrouping([]);
                            setExpandedKeys([]);
                            setExpandedLevels([]);
                            setGroupDialogOpen(false);
                        }}
                    >
                        Clear
                    </Button>
                    <Button onClick={() => setGroupDialogOpen(false)}>Cancel</Button>
                    <Button
                        variant="contained"
                        onClick={() => {
                            setGrouping(pendingGrouping);
                            setExpandedKeys([]);
                            setExpandedLevels([]);
                            setGroupDialogOpen(false);
                            setPage(1);
                        }}
                        sx={{ bgcolor: "#1E3A8A" }}
                    >
                        Apply
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Save Template Dialog */}
            <Dialog open={saveDialogOpen} onClose={() => setSaveDialogOpen(false)} maxWidth="xs" fullWidth>
                <DialogTitle sx={{ color: "#1E3A8A", fontWeight: 700 }}>
                    {selectedTemplateId ? "Update Template" : "Save Template"}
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
                <DialogActions>
                    <Button onClick={() => setSaveDialogOpen(false)}>Cancel</Button>
                    <Button variant="contained" onClick={handleQuickSave} sx={{ bgcolor: "#1E3A8A" }}>
                        {selectedTemplateId ? "Update" : "Save"}
                    </Button>
                </DialogActions>
            </Dialog>

            {templateLoading && (
                <Box
                    sx={{
                        position: "fixed",
                        inset: 0,
                        bgcolor: "rgba(255,255,255,0.6)",
                        zIndex: 1300,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <CircularProgress />
                </Box>
            )}

            {/* ================= BATCH TRANSACTION DETAILS POP-UP MODAL ================= */}
            <Dialog
                open={batchModalOpen}
                onClose={() => {
                    setBatchModalOpen(false);
                    setBatchDateAnchorEl(null);
                }}
                maxWidth={false}
                fullWidth
                PaperProps={{
                    sx: {
                        width: "94vw",
                        maxWidth: "1450px",
                        m: 2,
                        borderRadius: 3,
                        boxShadow: "0 20px 45px rgba(0,0,0,0.3)",
                        overflow: "hidden",
                    },
                }}
            >
                {/* Header with Item Name, Batch No, and Date Filter */}
                <DialogTitle
                    sx={{
                        m: 0,
                        p: 2.2,
                        bgcolor: "#1E3A8A",
                        color: "#FFFFFF",
                        display: "flex",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        borderBottom: "1px solid rgba(255, 255, 255, 0.12)",
                    }}
                >
                    <Box sx={{ pr: 2 }}>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1.2, flexWrap: "wrap" }}>
                            <Typography
                                variant="h6"
                                component="span"
                                sx={{
                                    fontWeight: 700,
                                    fontSize: "1.15rem",
                                    color: "#FFFFFF",
                                    letterSpacing: "0.2px",
                                }}
                            >
                                {selectedBatchItem?.productName || "Item Details"}
                            </Typography>

                            <Chip
                                label={`Batch: ${selectedBatchItem?.batchNo ?? "Unassigned"}`}
                                size="small"
                                sx={{
                                    bgcolor: "rgba(255, 255, 255, 0.2)",
                                    color: "#FFFFFF",
                                    fontWeight: 700,
                                    fontSize: "0.78rem",
                                    border: "1px solid rgba(255, 255, 255, 0.35)",
                                    px: 0.5,
                                }}
                            />

                            {selectedBatchItem?.godownName && (
                                <Chip
                                    label={`Godown: ${selectedBatchItem.godownName}`}
                                    size="small"
                                    sx={{
                                        bgcolor: "rgba(255, 255, 255, 0.2)",
                                        color: "#FFFFFF",
                                        fontWeight: 600,
                                        fontSize: "0.72rem",
                                        border: "1px solid rgba(255, 255, 255, 0.25)",
                                    }}
                                />
                            )}

                            <Chip
                                label={qtyMode === "actQty" ? "Mode: Act_qty" : "Mode: Qty"}
                                size="small"
                                sx={{
                                    bgcolor: qtyMode === "actQty" ? "#7C3AED" : "rgba(255, 255, 255, 0.15)",
                                    color: "#FFFFFF",
                                    fontWeight: 600,
                                    fontSize: "0.72rem",
                                    border: "1px solid rgba(255, 255, 255, 0.2)",
                                }}
                            />
                        </Box>

                        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mt: 0.8, flexWrap: "wrap" }}>
                            {/* Interactive Date Filter Badge */}
                            <Tooltip title="Click to change From & To Date for this Batch" arrow>
                                <Box
                                    component="button"
                                    type="button"
                                    onClick={(e) => {
                                        setTempBatchFromDate(batchFromDate);
                                        setTempBatchToDate(batchToDate);
                                        setBatchDateAnchorEl(e.currentTarget);
                                    }}
                                    sx={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 0.8,
                                        px: 1.2,
                                        py: 0.45,
                                        borderRadius: "6px",
                                        bgcolor: isBatchDateCustom ? "rgba(245, 158, 11, 0.28)" : "rgba(255, 255, 255, 0.16)",
                                        border: isBatchDateCustom ? "1.5px solid #F59E0B" : "1px solid rgba(255, 255, 255, 0.35)",
                                        color: "#FFFFFF",
                                        cursor: "pointer",
                                        outline: "none",
                                        boxShadow: isBatchDateCustom ? "0 0 12px rgba(245, 158, 11, 0.35)" : "none",
                                        transition: "all 0.2s ease-in-out",
                                        "&:hover": {
                                            bgcolor: isBatchDateCustom ? "rgba(245, 158, 11, 0.4)" : "rgba(255, 255, 255, 0.28)",
                                            borderColor: "#FFFFFF",
                                            transform: "translateY(-1px)",
                                            boxShadow: "0 3px 8px rgba(0,0,0,0.25)",
                                        },
                                    }}
                                >
                                    <CalendarMonthIcon sx={{ fontSize: 16, color: isBatchDateCustom ? "#FDE047" : "#93C5FD" }} />
                                    <Typography variant="caption" sx={{ color: "#FFFFFF", fontSize: "0.76rem", fontWeight: 500 }}>
                                        From: <strong>{dayjs(batchFromDate).format("DD/MM/YYYY")}</strong> | To:{" "}
                                        <strong>{dayjs(batchToDate).format("DD/MM/YYYY")}</strong>
                                    </Typography>
                                    {isBatchDateCustom && (
                                        <Chip
                                            label="Custom Date"
                                            size="small"
                                            sx={{
                                                height: 18,
                                                fontSize: "0.65rem",
                                                fontWeight: 700,
                                                bgcolor: "#F59E0B",
                                                color: "#1F2937",
                                                lineHeight: 1,
                                                px: 0.3,
                                            }}
                                        />
                                    )}
                                    <Chip
                                        label="Change Date"
                                        size="small"
                                        sx={{
                                            height: 18,
                                            fontSize: "0.65rem",
                                            fontWeight: 600,
                                            bgcolor: "rgba(255, 255, 255, 0.22)",
                                            color: "#FFFFFF",
                                            lineHeight: 1,
                                            px: 0.4,
                                        }}
                                    />
                                </Box>
                            </Tooltip>

                            <Typography variant="caption" sx={{ color: "rgba(255, 255, 255, 0.85)", fontSize: "0.75rem" }}>
                                Total Entries: <strong>{processedBatchRows.length}</strong>
                            </Typography>
                        </Box>
                    </Box>

                    <IconButton
                        aria-label="close"
                        onClick={() => {
                            setBatchModalOpen(false);
                            setBatchDateAnchorEl(null);
                        }}
                        sx={{
                            color: "#FFFFFF",
                            bgcolor: "rgba(255, 255, 255, 0.08)",
                            "&:hover": { bgcolor: "rgba(255, 255, 255, 0.2)" },
                            p: 0.8,
                        }}
                    >
                        <CloseIcon sx={{ fontSize: 20 }} />
                    </IconButton>
                </DialogTitle>

                {/* Batch-specific Date Filter Popover */}
                <Popover
                    open={Boolean(batchDateAnchorEl)}
                    anchorEl={batchDateAnchorEl}
                    onClose={() => setBatchDateAnchorEl(null)}
                    anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
                    transformOrigin={{ vertical: "top", horizontal: "left" }}
                    PaperProps={{
                        sx: {
                            mt: 1,
                            p: 2.2,
                            width: 340,
                            borderRadius: 2.5,
                            boxShadow: "0 12px 30px rgba(0, 0, 0, 0.25)",
                            border: "1px solid #E2E8F0",
                        },
                    }}
                    sx={{ zIndex: 1400 }}
                >
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.8 }}>
                        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                <CalendarMonthIcon sx={{ color: "#1E3A8A", fontSize: 20 }} />
                                <Typography sx={{ fontSize: "0.95rem", fontWeight: 700, color: "#1E293B" }}>
                                    Batch Date Filter
                                </Typography>
                            </Box>
                            {isBatchDateCustom && (
                                <Chip
                                    label="Custom Active"
                                    size="small"
                                    sx={{
                                        height: 20,
                                        fontSize: "0.68rem",
                                        fontWeight: 700,
                                        bgcolor: "#FEF3C7",
                                        color: "#B45309",
                                    }}
                                />
                            )}
                        </Box>

                        <Box sx={{ display: "flex", gap: 1.5 }}>
                            <TextField
                                label="From Date"
                                type="date"
                                size="small"
                                fullWidth
                                value={tempBatchFromDate}
                                onChange={(e) => setTempBatchFromDate(e.target.value)}
                                InputLabelProps={{ shrink: true }}
                                inputProps={{ max: tempBatchToDate || undefined }}
                            />
                            <TextField
                                label="To Date"
                                type="date"
                                size="small"
                                fullWidth
                                value={tempBatchToDate}
                                onChange={(e) => setTempBatchToDate(e.target.value)}
                                InputLabelProps={{ shrink: true }}
                                inputProps={{ min: tempBatchFromDate || undefined }}
                            />
                        </Box>

                        {dayjs(tempBatchFromDate).isAfter(dayjs(tempBatchToDate)) && (
                            <Typography sx={{ color: "#DC2626", fontSize: "0.75rem", fontWeight: 500 }}>
                                * From Date cannot be after To Date.
                            </Typography>
                        )}

                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pt: 1, borderTop: "1px solid #E2E8F0" }}>
                            <Button
                                size="small"
                                color="inherit"
                                onClick={() => {
                                    setBatchFromDate(fromDate);
                                    setBatchToDate(toDate);
                                    setTempBatchFromDate(fromDate);
                                    setTempBatchToDate(toDate);
                                    setIsBatchDateCustom(false);
                                    setBatchDateAnchorEl(null);
                                }}
                                sx={{ textTransform: "none", fontSize: "0.75rem", color: "#64748B" }}
                            >
                                Reset to Report
                            </Button>

                            <Box sx={{ display: "flex", gap: 1 }}>
                                <Button
                                    size="small"
                                    variant="outlined"
                                    onClick={() => setBatchDateAnchorEl(null)}
                                    sx={{ textTransform: "none", fontSize: "0.75rem" }}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    size="small"
                                    variant="contained"
                                    disabled={
                                        !tempBatchFromDate ||
                                        !tempBatchToDate ||
                                        dayjs(tempBatchFromDate).isAfter(dayjs(tempBatchToDate))
                                    }
                                    onClick={() => {
                                        setBatchFromDate(tempBatchFromDate);
                                        setBatchToDate(tempBatchToDate);
                                        setIsBatchDateCustom(tempBatchFromDate !== fromDate || tempBatchToDate !== toDate);
                                        setBatchDateAnchorEl(null);
                                    }}
                                    sx={{
                                        textTransform: "none",
                                        fontSize: "0.75rem",
                                        bgcolor: "#1E3A8A",
                                        "&:hover": { bgcolor: "#1E40AF" },
                                    }}
                                >
                                    Apply Filter
                                </Button>
                            </Box>
                        </Box>
                    </Box>
                </Popover>

                {/* Dialog Content: Table with Vocuher No, Date, Particulars, etc. matching screenshot */}
                <DialogContent sx={{ p: 0, bgcolor: "#FFFFFF", overflowX: "hidden" }}>
                    {batchModalLoading ? (
                        <Box
                            sx={{
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "center",
                                alignItems: "center",
                                py: 8,
                                gap: 1.5,
                            }}
                        >
                            <CircularProgress size={36} sx={{ color: "#1E3A8A" }} />
                            <Typography sx={{ color: "#64748B", fontSize: "0.85rem", fontWeight: 500 }}>
                                Loading batch transactions...
                            </Typography>
                        </Box>
                    ) : batchModalError ? (
                        <Box sx={{ textAlign: "center", py: 5, px: 2 }}>
                            <Typography sx={{ color: "#DC2626", fontWeight: 600, mb: 1 }}>{batchModalError}</Typography>
                            <Button
                                variant="outlined"
                                size="small"
                                onClick={() => {
                                    if (selectedBatchItem) {
                                        loadBatchTransactions(selectedBatchItem, batchFromDate, batchToDate);
                                    }
                                }}
                            >
                                Retry
                            </Button>
                        </Box>
                    ) : processedBatchRows.length === 0 ? (
                        <Box sx={{ textAlign: "center", py: 8 }}>
                            <Typography sx={{ color: "#64748B", fontSize: "0.9rem", fontWeight: 500 }}>
                                No transaction records found for Batch &ldquo;{selectedBatchItem?.batchNo}&rdquo; within the selected date range.
                            </Typography>
                        </Box>
                    ) : (
                        <TableContainer
                            sx={{
                                maxHeight: "68vh",
                                overflowY: "auto",
                                overflowX: "auto",
                            }}
                        >
                            <Table size="small" stickyHeader sx={{ width: "100%", tableLayout: "auto" }}>
                                <TableHead>
                                    {/* ROW 1: COLUMN HEADERS */}
                                    <TableRow sx={{ height: 32 }}>
                                        <TableCell
                                            align="center"
                                            sx={{
                                                bgcolor: "#1E3A8A !important",
                                                color: "#FFFFFF !important",
                                                fontWeight: 700,
                                                fontSize: "0.76rem",
                                                width: 48,
                                                py: 0.4,
                                                whiteSpace: "nowrap",
                                                borderRight: "1px solid rgba(255, 255, 255, 0.1)",
                                                zIndex: 3,
                                            }}
                                        >
                                            S.NO
                                        </TableCell>

                                        <TableCell
                                            sx={{
                                                bgcolor: "#1E3A8A !important",
                                                color: "#FFFFFF !important",
                                                fontWeight: 700,
                                                fontSize: "0.76rem",
                                                width: 95,
                                                py: 0.4,
                                                whiteSpace: "nowrap",
                                                borderRight: "1px solid rgba(255, 255, 255, 0.1)",
                                                zIndex: 3,
                                            }}
                                        >
                                            Date
                                        </TableCell>

                                        <TableCell
                                            sx={{
                                                bgcolor: "#1E3A8A !important",
                                                color: "#FFFFFF !important",
                                                fontWeight: 700,
                                                fontSize: "0.76rem",
                                                width: 130,
                                                py: 0.4,
                                                whiteSpace: "nowrap",
                                                borderRight: "1px solid rgba(255, 255, 255, 0.1)",
                                                zIndex: 3,
                                            }}
                                        >
                                            Vocuher No
                                        </TableCell>

                                        <TableCell
                                            sx={{
                                                bgcolor: "#1E3A8A !important",
                                                color: "#FFFFFF !important",
                                                fontWeight: 700,
                                                fontSize: "0.76rem",
                                                py: 0.4,
                                                borderRight: "1px solid rgba(255, 255, 255, 0.1)",
                                                whiteSpace: "nowrap",
                                                zIndex: 3,
                                            }}
                                        >
                                            Particulars
                                        </TableCell>

                                        <TableCell
                                            sx={{
                                                bgcolor: "#1E3A8A !important",
                                                color: "#FFFFFF !important",
                                                fontWeight: 700,
                                                fontSize: "0.76rem",
                                                py: 0.4,
                                                width: 130,
                                                whiteSpace: "nowrap",
                                                borderRight: "1px solid rgba(255, 255, 255, 0.1)",
                                                zIndex: 3,
                                            }}
                                        >
                                            Voucher Type
                                        </TableCell>

                                        <TableCell
                                            sx={{
                                                bgcolor: "#1E3A8A !important",
                                                color: "#FFFFFF !important",
                                                fontWeight: 700,
                                                fontSize: "0.76rem",
                                                py: 0.4,
                                                minWidth: 180,
                                                whiteSpace: "nowrap",
                                                borderRight: "1px solid rgba(255, 255, 255, 0.1)",
                                                zIndex: 3,
                                            }}
                                        >
                                            Retailer
                                        </TableCell>

                                        <TableCell
                                            align="right"
                                            sx={{
                                                bgcolor: "#1E3A8A !important",
                                                color: "#FFFFFF !important",
                                                fontWeight: 700,
                                                fontSize: "0.76rem",
                                                py: 0.4,
                                                width: 95,
                                                whiteSpace: "nowrap",
                                                borderRight: "1px solid rgba(255, 255, 255, 0.1)",
                                                zIndex: 3,
                                            }}
                                        >
                                            IN
                                        </TableCell>

                                        <TableCell
                                            align="right"
                                            sx={{
                                                bgcolor: "#1E3A8A !important",
                                                color: "#FFFFFF !important",
                                                fontWeight: 700,
                                                fontSize: "0.76rem",
                                                py: 0.4,
                                                width: 95,
                                                whiteSpace: "nowrap",
                                                borderRight: "1px solid rgba(255, 255, 255, 0.1)",
                                                zIndex: 3,
                                            }}
                                        >
                                            OUT
                                        </TableCell>

                                        <TableCell
                                            align="right"
                                            sx={{
                                                bgcolor: "#1E3A8A !important",
                                                color: "#FFFFFF !important",
                                                fontWeight: 700,
                                                fontSize: "0.76rem",
                                                py: 0.4,
                                                width: 100,
                                                whiteSpace: "nowrap",
                                                zIndex: 3,
                                            }}
                                        >
                                            CLS
                                        </TableCell>
                                    </TableRow>

                                    {/* ROW 2: FIXED TOTAL ROW */}
                                    <TableRow
                                        sx={{
                                            height: 32,
                                            "& .MuiTableCell-root": {
                                                bgcolor: "#F1F5F9 !important",
                                                position: "sticky",
                                                top: "32px !important",
                                                zIndex: 2,
                                                py: 0.35,
                                                whiteSpace: "nowrap",
                                                borderBottom: "2px solid #CBD5E1",
                                            },
                                        }}
                                    >
                                        <TableCell align="center" />
                                        <TableCell />
                                        <TableCell />
                                        <TableCell sx={{ fontWeight: 700, color: "#0F172A", fontSize: "0.76rem", whiteSpace: "nowrap" }}>
                                            TOTAL
                                        </TableCell>
                                        <TableCell />
                                        <TableCell />
                                        <TableCell
                                            align="right"
                                            sx={{
                                                fontWeight: 700,
                                                color: "#16A34A",
                                                fontSize: "0.76rem",
                                                whiteSpace: "nowrap",
                                            }}
                                        >
                                            {formatNumber(batchTotals.totalIn)}
                                        </TableCell>
                                        <TableCell
                                            align="right"
                                            sx={{
                                                fontWeight: 700,
                                                color: "#DC2626",
                                                fontSize: "0.76rem",
                                                whiteSpace: "nowrap",
                                            }}
                                        >
                                            {formatNumber(batchTotals.totalOut)}
                                        </TableCell>
                                        <TableCell
                                            align="right"
                                            sx={{
                                                fontWeight: 700,
                                                color: "#1D4ED8",
                                                fontSize: "0.78rem",
                                                whiteSpace: "nowrap",
                                            }}
                                        >
                                            {formatNumber(batchTotals.finalCls)}
                                        </TableCell>
                                    </TableRow>
                                </TableHead>

                                <TableBody>
                                    {processedBatchRows.map((row) => {
                                        const isOB =
                                            row.invoice_no === "OB" ||
                                            String(row.Particulars || "").toLowerCase().includes("opening balance");

                                        return (
                                            <TableRow
                                                key={`${row.Trans_Id || row.sNo}-${row.sNo}`}
                                                hover
                                                sx={{
                                                    height: 32,
                                                    bgcolor: isOB ? "#F8FAFC" : row.sNo % 2 === 0 ? "#FAFAFA" : "#FFFFFF",
                                                    "&:hover": { bgcolor: "#EFF6FF" },
                                                    borderBottom: "1px solid #F1F5F9",
                                                }}
                                            >
                                                <TableCell
                                                    align="center"
                                                    sx={{
                                                        py: 0.35,
                                                        fontSize: "0.75rem",
                                                        color: "#64748B",
                                                        fontWeight: 500,
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    {row.sNo}
                                                </TableCell>

                                                <TableCell
                                                    sx={{
                                                        py: 0.35,
                                                        fontSize: "0.75rem",
                                                        color: "#475569",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    {row.Ledger_Date ? dayjs(row.Ledger_Date).format("DD/MM/YYYY") : "—"}
                                                </TableCell>

                                                <TableCell
                                                    sx={{
                                                        py: 0.35,
                                                        fontSize: "0.75rem",
                                                        color: "#595a5cff",
                                                        fontWeight: row.invoice_no === "OB" ? 500 : 600,
                                                        whiteSpace: "nowrap",
                                                    }}
                                                    title={row.invoice_no || ""}
                                                >
                                                    {row.invoice_no || "—"}
                                                </TableCell>

                                                <TableCell
                                                    sx={{
                                                        py: 0.35,
                                                        whiteSpace: "nowrap",
                                                    }}
                                                    title={row.Particulars || (isOB ? "Opening Balance" : "—")}
                                                >
                                                    <Typography
                                                        component="span"
                                                        sx={{
                                                            fontSize: "0.75rem",
                                                            fontWeight: isOB ? 700 : 500,
                                                            color: isOB ? "#0F172A" : "#1E293B",
                                                            whiteSpace: "nowrap",
                                                        }}
                                                    >
                                                        {row.Particulars || (isOB ? "Opening Balance" : "—")}
                                                    </Typography>
                                                </TableCell>

                                                <TableCell
                                                    sx={{
                                                        py: 0.35,
                                                        fontSize: "0.75rem",
                                                        color: "#334155",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                    title={row.voucher_name || ""}
                                                >
                                                    {row.voucher_name || "—"}
                                                </TableCell>

                                                <TableCell
                                                    sx={{
                                                        py: 0.35,
                                                        fontSize: "0.75rem",
                                                        color: "#334155",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                    title={row.Retailer_Name || ""}
                                                >
                                                    {row.Retailer_Name || "—"}
                                                </TableCell>

                                                <TableCell
                                                    align="right"
                                                    sx={{
                                                        py: 0.35,
                                                        fontSize: "0.75rem",
                                                        fontWeight: row.inQtyVal > 0 ? 600 : 400,
                                                        color: row.inQtyVal > 0 ? "#16A34A" : "#94A3B8",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    {formatNumber(row.inQtyVal)}
                                                </TableCell>

                                                <TableCell
                                                    align="right"
                                                    sx={{
                                                        py: 0.35,
                                                        fontSize: "0.75rem",
                                                        fontWeight: row.outQtyVal > 0 ? 600 : 400,
                                                        color: row.outQtyVal > 0 ? "#DC2626" : "#94A3B8",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    {formatNumber(row.outQtyVal)}
                                                </TableCell>

                                                <TableCell
                                                    align="right"
                                                    sx={{
                                                        py: 0.35,
                                                        fontSize: "0.75rem",
                                                        fontWeight: 700,
                                                        color: "#1D4ED8",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    {formatNumber(row.clsQtyVal)}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
};

export default BatchwiseStockReport;
