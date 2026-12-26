import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    Box,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography,
    CircularProgress,
    Tooltip,
    IconButton,
    Menu,
    Switch,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    TextField,
    MenuItem,
    Checkbox,
    FormControlLabel,
} from "@mui/material";
import SettingsIcon from "@mui/icons-material/Settings";
import GroupWorkIcon from "@mui/icons-material/GroupWork";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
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
    useSortable,
    verticalListSortingStrategy,
    arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import dayjs from "dayjs";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "react-toastify";

import PageHeader from "../../Layout/PageHeader";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import HeaderFilterMenu from "../../Components/HeaderFilterMenu";
import { SortableHeaderLabel } from "../../Components/SortableHeaderLabel";
import CommonPagination from "../../Components/CommonPagination";
import { SettingsService } from "../../services/reportSettings.services";
import { resolveCanonicalParentName } from "../../utils/reportParentRegistry";
import {
    DirectExpenseCostingService,
    DirectExpenseCostingRow,
} from "../../services/directExpenseCosting.service";

/* ================= TYPES & HELPERS ================= */

type ColumnConfig = {
    key: string;
    label: string;
    enabled: boolean;
    order: number;
    isNumeric?: boolean;
    align?: "left" | "right" | "center";
    width?: string | number;
};

type NormalizedRow = DirectExpenseCostingRow & {
    Date_Formatted: string;
    Debit_Cost_Mapping: string;
    Debit_Amount_Num: number;
    Credit_Amount_Num: number;
    Expence_Value_Num: number;
    Unmapped_Amount_Num: number;
};

const PARENT_REPORT_NAME = "Direct Expense Costing Report";
const SP_NAME = "Reporting_Direct_Expense_Costing_SP";

const formatINR = (value: number) =>
    new Intl.NumberFormat("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(Number(value || 0));

const formatDateDisplay = (raw?: string) => {
    if (!raw) return "-";
    const d = dayjs(String(raw).replace("Z", ""));
    return d.isValid() ? d.format("DD-MM-YYYY") : String(raw);
};

const buildDebitCostMapping = (row: DirectExpenseCostingRow): string => {
    const itemName = String(row.Item_Name ?? "").trim();
    const batchNo = String(row.Batch_No ?? "").trim();
    const debitAmt = Number(row["Debit Amount"] ?? 0);
    const sourceType = String(row.Source_Type ?? "");

    if (itemName && batchNo) return `${itemName} (${batchNo})`;
    if (itemName) return itemName;
    if (batchNo) return `(${batchNo})`;
    if (debitAmt > 0 && sourceType === "Payment") {
        return formatINR(debitAmt);
    }
    return "-";
};

export const INITIAL_DIRECT_EXPENSE_COSTING_COLUMNS: ColumnConfig[] = [
    { key: "S.No", label: "S.No", enabled: true, order: 0, align: "center", width: 65 },
    { key: "Date_Formatted", label: "Date", enabled: true, order: 1, align: "center", width: 110 },
    { key: "Voucher No", label: "Voucher No", enabled: true, order: 2, align: "left", width: 155 },
    { key: "Debit-Acc", label: "Debit-Acc", enabled: true, order: 3, align: "left", width: 240 },
    { key: "Debit Amount", label: "Debit Amount", enabled: true, order: 4, isNumeric: true, align: "right", width: 125 },
    { key: "Debit_Cost_Mapping", label: "Cost Mapping", enabled: true, order: 5, align: "left", width: 250 },
    { key: "Credit Amount", label: "Credit Amount", enabled: true, order: 6, isNumeric: true, align: "right", width: 125 },
    { key: "Credit Cost Mapping", label: "Credit Cost Mapping", enabled: true, order: 7, align: "center", width: 135 },
    // Toggleable separate columns (disabled by default, available in Column Settings)
    { key: "Item_Name", label: "Item Name", enabled: false, order: 8, align: "left", width: 200 },
    { key: "Batch_No", label: "Batch No", enabled: false, order: 9, align: "left", width: 140 },
    { key: "Expence_Value", label: "Expence Value", enabled: false, order: 10, isNumeric: true, align: "right", width: 125 },
    { key: "Debit_Cost_Unmapped_Amount", label: "Unmapped Amount", enabled: false, order: 11, isNumeric: true, align: "right", width: 135 },
    { key: "Voucher_Name", label: "Voucher Type", enabled: false, order: 12, align: "left", width: 140 },
    { key: "Source_Type", label: "Source Type", enabled: false, order: 13, align: "center", width: 110 },
    { key: "Remarks", label: "Remarks", enabled: false, order: 14, align: "left", width: 200 },
];

const SortableColumnRow: React.FC<{
    column: ColumnConfig;
    onToggle: (key: string, enabled: boolean) => void;
}> = ({ column, onToggle }) => {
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
            mb={0.5}
            p={0.5}
            sx={{ borderRadius: 1, "&:hover": { backgroundColor: "#f1f5f9" } }}
        >
            <Box {...listeners} {...attributes} sx={{ cursor: "grab", display: "flex", alignItems: "center" }}>
                <DragIndicatorIcon fontSize="small" sx={{ color: "#94a3b8" }} />
            </Box>
            <Typography variant="body2" sx={{ flex: 1, fontSize: "0.82rem" }}>
                {column.label}
            </Typography>
            <Switch
                size="small"
                checked={column.enabled}
                onChange={(e) => onToggle(column.key, e.target.checked)}
            />
        </Box>
    );
};

/* ================= COMPONENT ================= */

const DirectExpenseCostingReport: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");

    const [drawerOpen, setDrawerOpen] = useState(false);
    const [fromDate, setFromDate] = useState(today);
    const [toDate, setToDate] = useState(today);
    const [headerDateFrom, setHeaderDateFrom] = useState(today);
    const [headerDateTo, setHeaderDateTo] = useState(today);

    const [loading, setLoading] = useState(false);
    const [rows, setRows] = useState<DirectExpenseCostingRow[]>([]);

    const [columns, setColumns] = useState<ColumnConfig[]>(INITIAL_DIRECT_EXPENSE_COSTING_COLUMNS);
    const [settingsAnchor, setSettingsAnchor] = useState<null | HTMLElement>(null);

    const [groupDialogOpen, setGroupDialogOpen] = useState(false);
    const [grouping, setGrouping] = useState<string[]>([]);
    const [pendingGrouping, setPendingGrouping] = useState<string[]>([]);
    const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
    const [expandedLevels, setExpandedLevels] = useState<number[]>([]);

    const [columnFilters, setColumnFilters] = useState<Record<string, string[] | undefined>>({});
    const [columnFilterAnchor, setColumnFilterAnchor] = useState<null | HTMLElement>(null);
    const [activeFilterColumn, setActiveFilterColumn] = useState("");

    const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);
    const [page, setPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(100);

    // Quick Save Template dialog
    const [saveDialogOpen, setSaveDialogOpen] = useState(false);
    const [templateName, setTemplateName] = useState("");
    const [saveAsMobile, setSaveAsMobile] = useState(false);
    const [savingTemplate, setSavingTemplate] = useState(false);
    const [activeParentName, setActiveParentName] = useState(PARENT_REPORT_NAME);

    const sensors = useSensors(useSensor(PointerSensor));

    const fetchData = useCallback(async (from: string, to: string) => {
        try {
            setLoading(true);
            const res = await DirectExpenseCostingService.getDirectExpenseCosting({
                Fromdate: from,
                Todate: to,
            });
            setRows(res.rows || []);
            setPage(1);
        } catch (error) {
            console.error("Direct Expense Costing load error:", error);
            toast.error("Failed to load Direct Expense Costing report");
            setRows([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData(fromDate, toDate);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const normalizedRows: NormalizedRow[] = useMemo(() => {
        const groupedMap = new Map<
            string,
            {
                base: DirectExpenseCostingRow;
                itemMap: Map<string, string[]>;
                allItems: string[];
                allBatches: string[];
                fallbackMappings: string[];
            }
        >();

        rows.forEach((row, idx) => {
            const vch = String(row["Voucher No"] ?? "").trim();
            const acc = String(row["Debit-Acc"] ?? "").trim();
            const src = String(row.Source_Type ?? "").trim();
            const ref = String(row.Ref_Id ?? "").trim();
            const key = vch ? `${vch}__${acc}__${src}__${ref}` : `__row_${idx}`;

            if (!groupedMap.has(key)) {
                groupedMap.set(key, {
                    base: row,
                    itemMap: new Map(),
                    allItems: [],
                    allBatches: [],
                    fallbackMappings: [],
                });
            }

            const entry = groupedMap.get(key)!;
            const itemName = String(row.Item_Name ?? "").trim();
            const batchNo = String(row.Batch_No ?? "").trim();

            if (itemName && !entry.allItems.includes(itemName)) {
                entry.allItems.push(itemName);
            }
            if (batchNo && !entry.allBatches.includes(batchNo)) {
                entry.allBatches.push(batchNo);
            }

            if (itemName) {
                if (!entry.itemMap.has(itemName)) {
                    entry.itemMap.set(itemName, []);
                }
                const batches = entry.itemMap.get(itemName)!;
                if (batchNo && !batches.includes(batchNo)) {
                    batches.push(batchNo);
                }
            } else {
                const single = buildDebitCostMapping(row);
                if (single && single !== "-" && !entry.fallbackMappings.includes(single)) {
                    entry.fallbackMappings.push(single);
                }
            }
        });

        return Array.from(groupedMap.values()).map((entry, idx) => {
            const { base, itemMap, allItems, allBatches, fallbackMappings } = entry;

            let combinedCostMapping = "-";
            if (itemMap.size > 0) {
                combinedCostMapping = Array.from(itemMap.entries())
                    .map(([item, batches]) =>
                        batches.length > 0 ? `${item} (${batches.join(", ")})` : item
                    )
                    .join(", ");
            } else if (fallbackMappings.length > 0) {
                combinedCostMapping = fallbackMappings.join(", ");
            }

            return {
                ...base,
                "S.No": idx + 1,
                Item_Name: allItems.length > 0 ? allItems.join(", ") : base.Item_Name,
                Batch_No: allBatches.length > 0 ? allBatches.join(", ") : base.Batch_No,
                Date_Formatted: formatDateDisplay(base.Date),
                Debit_Cost_Mapping: combinedCostMapping,
                Debit_Amount_Num: Number(base["Debit Amount"] ?? 0),
                Credit_Amount_Num: Number(base["Credit Amount"] ?? 0),
                Expence_Value_Num: Number(base.Expence_Value ?? 0),
                Unmapped_Amount_Num: Number(base.Debit_Cost_Unmapped_Amount ?? 0),
            };
        });
    }, [rows]);

    const filteredRows = useMemo(() => {
        let data = normalizedRows;

        Object.entries(columnFilters).forEach(([colKey, allowed]) => {
            if (!allowed) return;
            data = data.filter((r) => allowed.includes(String(r[colKey] ?? "")));
        });

        if (sortConfig) {
            const { key, direction } = sortConfig;
            data = [...data].sort((a, b) => {
                const av = a[key];
                const bv = b[key];
                if (typeof av === "number" && typeof bv === "number") {
                    return direction === "asc" ? av - bv : bv - av;
                }
                const cmp = String(av ?? "").localeCompare(String(bv ?? ""), undefined, {
                    numeric: true,
                    sensitivity: "base",
                });
                return direction === "asc" ? cmp : -cmp;
            });
        }

        return data;
    }, [normalizedRows, columnFilters, sortConfig]);

    const buildGroupedData = useCallback(
        (rowsList: NormalizedRow[], level: number, parentKey = ""): any[] => {
            const groupKey = grouping[level];
            if (!groupKey) return rowsList;

            const map = new Map<string, NormalizedRow[]>();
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

    const paginatedRows = useMemo(() => {
        const start = (page - 1) * rowsPerPage;
        return paginatedSourceRows.slice(start, start + rowsPerPage);
    }, [paginatedSourceRows, page, rowsPerPage]);

    const computeTotalsForRows = (list: NormalizedRow[]) =>
        list.reduce(
            (acc, r) => {
                acc.debit += r.Debit_Amount_Num;
                acc.credit += r.Credit_Amount_Num;
                acc.expenceValue += r.Expence_Value_Num;
                acc.unmapped += r.Unmapped_Amount_Num;
                acc.costMappingTotal += r.Expence_Value_Num + r.Unmapped_Amount_Num;
                return acc;
            },
            { debit: 0, credit: 0, expenceValue: 0, unmapped: 0, costMappingTotal: 0 }
        );

    const totals = useMemo(() => computeTotalsForRows(filteredRows), [filteredRows]);

    const visibleColumns = useMemo(
        () => [...columns].filter((c) => c.enabled).sort((a, b) => a.order - b.order),
        [columns]
    );

    const enabledColumns = useMemo(
        () => [...columns].filter((c) => c.enabled).sort((a, b) => a.order - b.order),
        [columns]
    );

    const disabledColumns = useMemo(
        () => [...columns].filter((c) => !c.enabled).sort((a, b) => a.order - b.order),
        [columns]
    );

    const handleToggleColumn = (key: string, enabled: boolean) => {
        setColumns((prev) =>
            prev.map((col) => (col.key === key ? { ...col, enabled } : col))
        );
    };

    const handleDragEnd = (event: any) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        setColumns((prev) => {
            const sorted = [...prev].sort((a, b) => a.order - b.order);
            const oldIndex = sorted.findIndex((c) => c.key === active.id);
            const newIndex = sorted.findIndex((c) => c.key === over.id);
            if (oldIndex < 0 || newIndex < 0) return prev;
            return arrayMove(sorted, oldIndex, newIndex).map((col, idx) => ({
                ...col,
                order: idx,
            }));
        });
    };

    const handleSort = (key: string) => {
        setSortConfig((prev) => {
            if (prev?.key === key) {
                if (prev.direction === "asc") return { key, direction: "desc" };
                return null;
            }
            return { key, direction: "asc" };
        });
    };

    const getCellDisplayValue = (row: NormalizedRow, col: ColumnConfig): string => {
        if (col.isNumeric) {
            const val = Number(row[col.key] ?? 0);
            return val === 0 ? "-" : formatINR(val);
        }
        const raw = row[col.key];
        if (raw === null || raw === undefined || raw === "") return "-";
        return String(raw);
    };

    /* ================= EXPORT ================= */

    const handleExportExcel = () => {
        if (!filteredRows.length) {
            toast.warning("No data to export");
            return;
        }
        const totalRow: Record<string, any> = {};
        visibleColumns.forEach((col, idx) => {
            if (idx === 0) totalRow[col.label] = "Total";
            else if (col.key === "Debit Amount") totalRow[col.label] = totals.debit;
            else if (col.key === "Credit Amount") totalRow[col.label] = totals.credit;
            else if (col.key === "Expence_Value") totalRow[col.label] = totals.expenceValue;
            else if (col.key === "Debit_Cost_Unmapped_Amount") totalRow[col.label] = totals.unmapped;
            else if (col.key === "Debit_Cost_Mapping") totalRow[col.label] = totals.costMappingTotal;
            else totalRow[col.label] = "";
        });

        const exportRows = [
            totalRow,
            ...paginatedSourceRows.map((row: any) => {
                const obj: Record<string, any> = {};
                if (row.__group) {
                    const groupColKey = grouping[row.__level];
                    const gTotals = computeTotalsForRows(row.__rows);
                    visibleColumns.forEach((col) => {
                        if (col.key === groupColKey) obj[col.label] = row.__value;
                        else if (col.key === "Debit Amount") obj[col.label] = gTotals.debit;
                        else if (col.key === "Credit Amount") obj[col.label] = gTotals.credit;
                        else if (col.key === "Expence_Value") obj[col.label] = gTotals.expenceValue;
                        else if (col.key === "Debit_Cost_Unmapped_Amount") obj[col.label] = gTotals.unmapped;
                        else if (col.key === "Debit_Cost_Mapping") obj[col.label] = gTotals.costMappingTotal;
                        else obj[col.label] = "";
                    });
                } else {
                    visibleColumns.forEach((col) => {
                        obj[col.label] = col.isNumeric ? Number(row[col.key] ?? 0) : getCellDisplayValue(row, col);
                    });
                }
                return obj;
            }),
        ];

        const ws = XLSX.utils.json_to_sheet(exportRows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Direct Expenses");
        XLSX.writeFile(wb, `Direct_Expense_Costing_${fromDate}_to_${toDate}.xlsx`);
    };

    const handleExportPDF = () => {
        if (!filteredRows.length) {
            toast.warning("No data to export");
            return;
        }
        const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
        doc.setFontSize(13);
        doc.text(`Direct Expense Costing Report (${fromDate} to ${toDate})`, 30, 30);

        const head = [visibleColumns.map((c) => c.label)];
        const totalSummaryRow = visibleColumns.map((col, idx) => {
            if (idx === 0) return "Total";
            if (col.key === "Debit Amount") return formatINR(totals.debit);
            if (col.key === "Credit Amount") return formatINR(totals.credit);
            if (col.key === "Expence_Value") return formatINR(totals.expenceValue);
            if (col.key === "Debit_Cost_Unmapped_Amount") return formatINR(totals.unmapped);
            if (col.key === "Debit_Cost_Mapping") return formatINR(totals.costMappingTotal);
            return "";
        });

        const body = [
            totalSummaryRow,
            ...paginatedSourceRows.map((row: any) => {
                if (row.__group) {
                    const groupColKey = grouping[row.__level];
                    const gTotals = computeTotalsForRows(row.__rows);
                    return visibleColumns.map((col) => {
                        if (col.key === groupColKey) return String(row.__value);
                        if (col.key === "Debit Amount") return formatINR(gTotals.debit);
                        if (col.key === "Credit Amount") return formatINR(gTotals.credit);
                        if (col.key === "Expence_Value") return formatINR(gTotals.expenceValue);
                        if (col.key === "Debit_Cost_Unmapped_Amount") return formatINR(gTotals.unmapped);
                        if (col.key === "Debit_Cost_Mapping") return formatINR(gTotals.costMappingTotal);
                        return "";
                    });
                }
                return visibleColumns.map((col) => getCellDisplayValue(row, col));
            }),
        ];

        autoTable(doc, {
            head,
            body,
            startY: 45,
            styles: { fontSize: 7.5, cellPadding: 3 },
            headStyles: { fillColor: [30, 58, 138] },
        });
        doc.save(`Direct_Expense_Costing_${fromDate}_to_${toDate}.pdf`);
    };

    /* ================= TEMPLATES ================= */

    const handleReportChange = async (report: any) => {
        if (!report?.Report_Id) {
            setColumns(INITIAL_DIRECT_EXPENSE_COSTING_COLUMNS);
            setGrouping([]);
            setPendingGrouping([]);
            setExpandedKeys([]);
            setExpandedLevels([]);
            return;
        }
        try {
            const typeId = report.templates?.[0]?.Type_Id ?? 1;
            const res = await SettingsService.getReportEditData({
                reportId: report.Report_Id,
                typeId,
            });
            if (!res.data?.success) return;

            const savedCols = res.data.data?.columns || [];
            if (Array.isArray(savedCols) && savedCols.length > 0) {
                const savedMap = new Map<string, any>(savedCols.map((c: any) => [c.key, c]));
                setColumns((prev) =>
                    prev
                        .map((col) => {
                            const match = savedMap.get(col.key);
                            return match
                                ? { ...col, enabled: Boolean(match.enabled), order: match.order ?? col.order }
                                : { ...col, enabled: false };
                        })
                        .sort((a, b) => a.order - b.order)
                );

                const autoGroups = savedCols
                    .filter((c: any) => Number(c.groupBy || 0) > 0 && Boolean(c.enabled))
                    .sort((a: any, b: any) => Number(a.groupBy) - Number(b.groupBy))
                    .map((c: any) => c.key);
                setGrouping(autoGroups);
                setPendingGrouping(autoGroups);
                setExpandedKeys([]);
                setExpandedLevels([]);
            }

            toast.success(`Loaded template: ${report.Report_Name}`);
        } catch (err) {
            console.error(err);
            toast.error("Failed to load template");
        }
    };

    const handleOpenQuickSave = (parentName: string) => {
        setActiveParentName(resolveCanonicalParentName(window.location.pathname, parentName || PARENT_REPORT_NAME));
        setTemplateName("");
        setSaveAsMobile(false);
        setSaveDialogOpen(true);
    };

    const handleSaveTemplate = async () => {
        if (!templateName.trim()) {
            toast.warning("Enter a template name");
            return;
        }
        try {
            setSavingTemplate(true);
            const userData = localStorage.getItem("user");
            const parsedUser = userData ? JSON.parse(userData) : null;
            const createdBy = parsedUser?.id || 0;

            const mappedCols = columns.map((c) => ({
                key: c.key,
                label: c.label,
                enabled: c.enabled,
                order: c.order,
                groupBy: grouping.includes(c.key) ? grouping.indexOf(c.key) + 1 : 0,
                dataType: c.isNumeric ? "decimal" : "nvarchar",
            }));

            const res = await SettingsService.saveReportSettings({
                reportName: templateName.trim(),
                parentReport: activeParentName,
                abstractSP: SP_NAME,
                expandedSP: SP_NAME,
                abstractColumns: mappedCols,
                expandedColumns: mappedCols,
                createdBy,
                mobile: saveAsMobile ? 1 : 0,
            });

            if (res.data?.success) {
                toast.success("Template saved successfully");
                setSaveDialogOpen(false);
            } else {
                toast.error(res.data?.message || "Failed to save template");
            }
        } catch (err) {
            console.error(err);
            toast.error("Error saving template");
        } finally {
            setSavingTemplate(false);
        }
    };

    const uniqueValuesForActiveColumn = useMemo(() => {
        if (!activeFilterColumn) return [];
        const set = new Set<string>();
        normalizedRows.forEach((r) => set.add(String(r[activeFilterColumn] ?? "")));
        return Array.from(set).sort();
    }, [activeFilterColumn, normalizedRows]);

    /* ================= RENDER ================= */

    return (
        <Box
            sx={{
                height: "100%",
                maxHeight: "100%",
                width: "100%",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                backgroundColor: "#f1f5f9",
            }}
        >
            <PageHeader
                parentReportName={PARENT_REPORT_NAME}
                onExportExcel={handleExportExcel}
                onExportPDF={handleExportPDF}
                onReportChange={handleReportChange}
                onQuickSave={handleOpenQuickSave}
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

            <ReportFilterDrawer
                open={drawerOpen}
                onToggle={() => setDrawerOpen((prev) => !prev)}
                onClose={() => setDrawerOpen(false)}
                fromDate={fromDate}
                toDate={toDate}
                onFromDateChange={setFromDate}
                onToDateChange={setToDate}
                onApply={() => {
                    fetchData(fromDate, toDate);
                    setDrawerOpen(false);
                }}
            />

            {/* MAIN CONTENT */}
            <Box
                sx={{
                    flex: 1,
                    minHeight: 0,
                    p: 1,
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                }}
            >
                <Paper
                    sx={{
                        flex: 1,
                        minHeight: 0,
                        display: "flex",
                        flexDirection: "column",
                        borderRadius: 1.5,
                        overflow: "hidden",
                        border: "1px solid #cbd5e1",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
                    }}
                >
                    {loading ? (
                        <Box flex={1} display="flex" alignItems="center" justifyContent="center">
                            <CircularProgress />
                        </Box>
                    ) : (
                        <>
                            <TableContainer sx={{ flex: 1, minHeight: 0, overflow: "auto" }}>
                                <Table stickyHeader size="small">
                                    <TableHead
                                        sx={{
                                            background: "#1E3A8A",
                                            position: "sticky",
                                            top: 0,
                                            zIndex: 3,
                                        }}
                                    >
                                        <TableRow>
                                            {visibleColumns.map((col) => (
                                                <TableCell
                                                    key={col.key}
                                                    align={col.align || "left"}
                                                    sx={{
                                                        backgroundColor: "#1E3A8A",
                                                        color: "#fff",
                                                        fontWeight: 700,
                                                        fontSize: "0.78rem",
                                                        whiteSpace: "nowrap",
                                                        minWidth: col.width,
                                                        borderRight: "1px solid rgba(255,255,255,0.18)",
                                                        py: 0.9,
                                                    }}
                                                >
                                                    {col.isNumeric ? (
                                                        <SortableHeaderLabel
                                                            label={col.label}
                                                            columnKey={col.key}
                                                            sortConfig={sortConfig}
                                                            onSort={handleSort}
                                                            isFiltered={columnFilters[col.key] !== undefined}
                                                            onOpenFilter={(e) => {
                                                                setActiveFilterColumn(col.key);
                                                                setColumnFilterAnchor(e.currentTarget);
                                                            }}
                                                        />
                                                    ) : (
                                                        <Box
                                                            sx={{
                                                                display: "inline-flex",
                                                                alignItems: "center",
                                                                justifyContent: col.align === "center" ? "center" : "flex-start",
                                                                gap: 0.5,
                                                                width: "100%",
                                                                cursor: "pointer",
                                                            }}
                                                            onClick={(e) => {
                                                                setActiveFilterColumn(col.key);
                                                                if (col.key === "Date_Formatted") {
                                                                    setHeaderDateFrom(fromDate);
                                                                    setHeaderDateTo(toDate);
                                                                }
                                                                setColumnFilterAnchor(e.currentTarget);
                                                            }}
                                                        >
                                                            <span>{col.label}</span>
                                                            {columnFilters[col.key] !== undefined && (
                                                                <FilterAltIcon sx={{ fontSize: "0.9rem", color: "#fff" }} />
                                                            )}
                                                        </Box>
                                                    )}
                                                </TableCell>
                                            ))}
                                        </TableRow>

                                        {/* FIXED TOTAL ROW BELOW HEADER */}
                                        {filteredRows.length > 0 && (
                                            <TableRow
                                                sx={{
                                                    backgroundColor: "#f3f4f6",
                                                    "& td": {
                                                        fontWeight: 700,
                                                        fontSize: "0.78rem",
                                                        color: "#0F172A",
                                                        borderBottom: "2px solid #cbd5e1",
                                                        borderRight: "1px solid #e2e8f0",
                                                        backgroundColor: "#f3f4f6",
                                                        py: 0.75,
                                                    },
                                                }}
                                            >
                                                {visibleColumns.map((col, idx) => {
                                                    if (idx === 0) {
                                                        return (
                                                            <TableCell key={col.key} align={col.align || "center"}>
                                                                Total
                                                            </TableCell>
                                                        );
                                                    }
                                                    if (col.key === "Debit Amount") {
                                                        return (
                                                            <TableCell key={col.key} align="right">
                                                                {formatINR(totals.debit)}
                                                            </TableCell>
                                                        );
                                                    }
                                                    if (col.key === "Credit Amount") {
                                                        return (
                                                            <TableCell key={col.key} align="right">
                                                                {formatINR(totals.credit)}
                                                            </TableCell>
                                                        );
                                                    }
                                                    if (col.key === "Debit_Cost_Mapping") {
                                                        return (
                                                            <TableCell key={col.key} align={col.align || "left"}>
                                                                {formatINR(totals.costMappingTotal)}
                                                            </TableCell>
                                                        );
                                                    }
                                                    if (col.key === "Expence_Value") {
                                                        return (
                                                            <TableCell key={col.key} align="right">
                                                                {formatINR(totals.expenceValue)}
                                                            </TableCell>
                                                        );
                                                    }
                                                    if (col.key === "Debit_Cost_Unmapped_Amount") {
                                                        return (
                                                            <TableCell key={col.key} align="right">
                                                                {formatINR(totals.unmapped)}
                                                            </TableCell>
                                                        );
                                                    }
                                                    return <TableCell key={col.key} />;
                                                })}
                                            </TableRow>
                                        )}
                                    </TableHead>

                                    <TableBody>
                                        {paginatedRows.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={visibleColumns.length} align="center" sx={{ py: 4 }}>
                                                    <Typography color="text.secondary">
                                                        No records found for selected date range
                                                    </Typography>
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            paginatedRows.map((row: any, idx: number) => {
                                                if (row.__group) {
                                                    const expanded =
                                                        expandedLevels.includes(row.__level) ||
                                                        expandedKeys.includes(row.__key);
                                                    const currentGroupKey = grouping[row.__level];
                                                    const gTotals = computeTotalsForRows(row.__rows);
                                                    return (
                                                        <TableRow
                                                            key={row.__key}
                                                            sx={{
                                                                backgroundColor: row.__level === 0 ? "#E0F2FE" : "#F1F5F9",
                                                                "& td": {
                                                                    fontWeight: 700,
                                                                    fontSize: "0.78rem",
                                                                    borderRight: "1px solid #cbd5e1",
                                                                    py: 0.65,
                                                                },
                                                            }}
                                                        >
                                                            {visibleColumns.map((col, colIdx) => {
                                                                if (colIdx === 0) {
                                                                    return (
                                                                        <TableCell key={col.key} align="center">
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
                                                                    );
                                                                }
                                                                if (col.key === currentGroupKey) {
                                                                    return (
                                                                        <TableCell key={col.key} sx={{ color: "#0369A1" }}>
                                                                            {row.__value}
                                                                        </TableCell>
                                                                    );
                                                                }
                                                                if (col.key === "Debit Amount") {
                                                                    return (
                                                                        <TableCell key={col.key} align="right">
                                                                            {formatINR(gTotals.debit)}
                                                                        </TableCell>
                                                                    );
                                                                }
                                                                if (col.key === "Credit Amount") {
                                                                    return (
                                                                        <TableCell key={col.key} align="right">
                                                                            {formatINR(gTotals.credit)}
                                                                        </TableCell>
                                                                    );
                                                                }
                                                                if (col.key === "Debit_Cost_Mapping") {
                                                                    return (
                                                                        <TableCell key={col.key} align="right">
                                                                            {formatINR(gTotals.costMappingTotal)}
                                                                        </TableCell>
                                                                    );
                                                                }
                                                                if (col.key === "Expence_Value") {
                                                                    return (
                                                                        <TableCell key={col.key} align="right">
                                                                            {formatINR(gTotals.expenceValue)}
                                                                        </TableCell>
                                                                    );
                                                                }
                                                                if (col.key === "Debit_Cost_Unmapped_Amount") {
                                                                    return (
                                                                        <TableCell key={col.key} align="right">
                                                                            {formatINR(gTotals.unmapped)}
                                                                        </TableCell>
                                                                    );
                                                                }
                                                                return <TableCell key={col.key} />;
                                                            })}
                                                        </TableRow>
                                                    );
                                                }

                                                return (
                                                    <TableRow
                                                        key={`${row.Source_Type}-${row.Ref_Id}-${row.Item_Id ?? "none"}-${idx}`}
                                                        hover
                                                        sx={{
                                                            backgroundColor: idx % 2 === 1 ? "#f8fafc" : "#fff",
                                                            "& td": {
                                                                fontSize: "0.78rem",
                                                                borderRight: "1px solid #e2e8f0",
                                                                py: 0.65,
                                                            },
                                                        }}
                                                    >
                                                        {visibleColumns.map((col) => (
                                                            <TableCell key={col.key} align={col.align || "left"}>
                                                                {getCellDisplayValue(row, col)}
                                                            </TableCell>
                                                        ))}
                                                    </TableRow>
                                                );
                                            })
                                        )}
                                    </TableBody>
                                </Table>
                            </TableContainer>

                            <CommonPagination
                                totalRows={paginatedSourceRows.length}
                                page={page}
                                rowsPerPage={rowsPerPage}
                                onPageChange={setPage}
                                onRowsPerPageChange={(n) => {
                                    setRowsPerPage(n);
                                    setPage(1);
                                }}
                            />
                        </>
                    )}
                </Paper>
            </Box>

            {/* COLUMN FILTER MENU */}
            <HeaderFilterMenu
                anchorEl={columnFilterAnchor}
                open={Boolean(columnFilterAnchor)}
                onClose={() => setColumnFilterAnchor(null)}
                columnKey={activeFilterColumn}
                columnLabel={columns.find((c) => c.key === activeFilterColumn)?.label}
                options={uniqueValuesForActiveColumn}
                rows={normalizedRows}
                columnFilters={columnFilters}
                selectedValues={columnFilters[activeFilterColumn]}
                onFilterChange={(selected) => {
                    setColumnFilters((prev) => ({
                        ...prev,
                        [activeFilterColumn]: selected,
                    }));
                    setPage(1);
                }}
                isDateColumn={activeFilterColumn === "Date_Formatted"}
                dateFrom={headerDateFrom}
                dateTo={headerDateTo}
                onDateChange={({ from, to }) => {
                    setHeaderDateFrom(from);
                    setHeaderDateTo(to);
                }}
                onApplyDate={() => {
                    const nextFrom = headerDateFrom || fromDate;
                    const nextTo = headerDateTo || toDate;
                    setFromDate(nextFrom);
                    setToDate(nextTo);
                    fetchData(nextFrom, nextTo);
                    setColumnFilterAnchor(null);
                }}
            />

            {/* GROUP BY DIALOG */}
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
                            {enabledColumns
                                .filter((c) => !c.isNumeric && c.key !== "S.No")
                                .map((c) => {
                                    const isUsedInOtherLevel = pendingGrouping.some(
                                        (selectedKey, idx) => idx !== lvl && selectedKey === c.key
                                    );
                                    return (
                                        <MenuItem key={c.key} value={c.key} disabled={isUsedInOtherLevel}>
                                            {c.label}
                                        </MenuItem>
                                    );
                                })}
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

            {/* COLUMN SETTINGS MENU */}
            <Menu
                anchorEl={settingsAnchor}
                open={Boolean(settingsAnchor)}
                onClose={() => setSettingsAnchor(null)}
                PaperProps={{ sx: { width: 290, maxHeight: 480, p: 1.5 } }}
            >
                <Typography variant="subtitle2" fontWeight={700} mb={1}>
                    Column Settings
                </Typography>

                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                    <SortableContext items={enabledColumns.map((c) => c.key)} strategy={verticalListSortingStrategy}>
                        <Typography variant="caption" color="text.secondary" fontWeight={600}>
                            Enabled Columns
                        </Typography>
                        {enabledColumns.map((col) => (
                            <SortableColumnRow key={col.key} column={col} onToggle={handleToggleColumn} />
                        ))}
                    </SortableContext>
                </DndContext>

                {disabledColumns.length > 0 && (
                    <Box mt={1.5} pt={1} borderTop="1px solid #e2e8f0">
                        <Typography variant="caption" color="text.secondary" fontWeight={600}>
                            Disabled Columns
                        </Typography>
                        {disabledColumns.map((col) => (
                            <Box key={col.key} display="flex" alignItems="center" justifyContent="space-between" py={0.25} px={0.5}>
                                <Typography variant="body2" sx={{ fontSize: "0.82rem", color: "#64748b" }}>
                                    {col.label}
                                </Typography>
                                <Switch
                                    size="small"
                                    checked={false}
                                    onChange={(e) => handleToggleColumn(col.key, e.target.checked)}
                                />
                            </Box>
                        ))}
                    </Box>
                )}

                <Box mt={1.5} display="flex" justifyContent="space-between">
                    <Button
                        size="small"
                        onClick={() => setColumns(INITIAL_DIRECT_EXPENSE_COSTING_COLUMNS)}
                    >
                        Reset
                    </Button>
                    <Button size="small" variant="contained" onClick={() => setSettingsAnchor(null)}>
                        Done
                    </Button>
                </Box>
            </Menu>

            {/* SAVE TEMPLATE DIALOG */}
            <Dialog open={saveDialogOpen} onClose={() => setSaveDialogOpen(false)} fullWidth maxWidth="xs">
                <DialogTitle>Save Report Template</DialogTitle>
                <DialogContent>
                    <Box display="flex" flexDirection="column" gap={2} mt={1}>
                        <TextField
                            label="Template Name"
                            size="small"
                            value={templateName}
                            onChange={(e) => setTemplateName(e.target.value)}
                            fullWidth
                            autoFocus
                        />
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={saveAsMobile}
                                    onChange={(e) => setSaveAsMobile(e.target.checked)}
                                />
                            }
                            label="Use for Mobile"
                        />
                    </Box>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setSaveDialogOpen(false)}>Cancel</Button>
                    <Button
                        variant="contained"
                        onClick={handleSaveTemplate}
                        disabled={savingTemplate}
                    >
                        {savingTemplate ? "Saving..." : "Save Template"}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default DirectExpenseCostingReport;
