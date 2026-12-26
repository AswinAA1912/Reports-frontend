import React, { useEffect, useMemo, useState } from "react";
import { useNumericalFilter } from "../../hooks/useNumericalFilter";
import { NumericalFilterMenu } from "../../Components/NumericalFilterMenu";
import { SortableHeaderLabel } from "../../Components/SortableHeaderLabel";
import HeaderFilterMenu from "../../Components/HeaderFilterMenu";
import {
    Box,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
    Menu,
    Button,
    TextField,
    Tooltip,
    IconButton,
    Typography,
    Switch,
    Checkbox,
    FormControlLabel,
    Dialog,
    DialogActions,
    DialogTitle,
    DialogContent,
    Collapse,
    CircularProgress,
} from "@mui/material";
import dayjs from "dayjs";
import SettingsIcon from "@mui/icons-material/Settings";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import { DndContext, closestCenter } from "@dnd-kit/core";
import {
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
    arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "react-toastify";

import AppLayout from "../../Layout/appLayout";
import PageHeader from "../../Layout/PageHeader";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import CommonPagination from "../../Components/CommonPagination";
import { SettingsService } from "../../services/reportSettings.services";
import { resolveCanonicalParentName } from "../../utils/reportParentRegistry";
import { exportToPDF } from "../../utils/exportToPDF";
import { exportToExcel } from "../../utils/exportToExcel";
import {
    SalesExpenseDiffService,
    SalesExpenseAbstractRow,
    GeneralInfoItem,
    extractOnlineSalesCoolieDatasets,
    buildSalesExpenseDiffData,
    computeItemBags,
    getExpenseAccountColumnKey,
    isExpenseAccountColumnKey,
    getExpenseActualColumnKey,
    isExpenseActualColumnKey,
    getExpenseDiffColumnKey,
    isExpenseDiffColumnKey,
    getExpenseAccountNameFromKey,
    getCostCenterColumnKey,
    isCostCenterColumnKey,
} from "../../services/salesExpenseDiff.service";

/* ================= TYPES & CONSTANTS ================= */

type ColumnConfig = {
    key: string;
    label: string;
    enabled: boolean;
    order: number;
    groupBy?: number;
    type?: "date" | "number" | "text";
};

const BASE_NUMERIC_KEYS = [
    "Item_Count",
    "Total_Invoice_value",
    "Actual_Coolie",
    "Invoice_Coolie",
    "Diff",
    "NagalBrokerage",
    "Packing_CH",
    "Amount",
    "Bill_Qty",
    "Bags",
    "Coolie",
    "Rate",
    "Expence_Value_DR",
    "Expence_Value_CR",
];

const BASE_CURRENCY_KEYS = new Set([
    "Total_Invoice_value",
    "Actual_Coolie",
    "Invoice_Coolie",
    "Diff",
    "NagalBrokerage",
    "Packing_CH",
    "Amount",
    "Coolie",
    "Rate",
    "Expence_Value_DR",
    "Expence_Value_CR",
]);

const SKIPPED_DYNAMIC_KEYS = new Set(["_rowKey", "items", "costCenters", "expenses"]);

const DEFAULT_FIXED_COL_KEYS = new Set([
    "sno",
    "Ledger_Date",
    "invoice_no",
    "Retailer_Name",
    "Item_Count",
    "voucher_name",
    "Total_Invoice_value",
    "Actual_Coolie",
    "Invoice_Coolie",
    "Diff",
    "Narration",
]);

const formatCleanColumnLabel = (
    resolvedKey: string,
    savedLabel: any,
    baseLabel?: string
): string => {
    const raw = String(savedLabel ?? "").trim();
    const isRawOrPrefixed =
        !raw ||
        raw === resolvedKey ||
        isExpenseAccountColumnKey(raw) ||
        isExpenseActualColumnKey(raw) ||
        isExpenseDiffColumnKey(raw) ||
        isCostCenterColumnKey(raw) ||
        /^[a-z0-9]+_[a-z0-9_]+$/i.test(raw);
    if (isRawOrPrefixed && baseLabel) return baseLabel;
    if (!isRawOrPrefixed) return raw;
    return resolvedKey
        .replace(/^(exp|expActual|expDiff|cc)__/, "")
        .replace(/_/g, " ")
        .trim();
};

const isSnoCol = (col: { key?: string; label?: string }): boolean => {
    const normKey = (col.key || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const normLabel = (col.label || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    return (
        normKey === "sno" ||
        normKey === "slno" ||
        normKey === "serialno" ||
        normKey === "rowno" ||
        normLabel === "sno" ||
        normLabel === "slno" ||
        normLabel === "serialno" ||
        normLabel === "rowno"
    );
};

export const SALES_EXPENSE_DIFF_INITIAL_COLUMNS: ColumnConfig[] = [
    { key: "sno", label: "S.No", enabled: true, order: 0 },
    { key: "Ledger_Date", label: "Date", enabled: true, order: 1, type: "date" },
    { key: "invoice_no", label: "Invoice", enabled: true, order: 2 },
    { key: "Retailer_Name", label: "Customer", enabled: true, order: 3 },
    { key: "Item_Count", label: "Count", enabled: true, order: 4, type: "number" },
    { key: "voucher_name", label: "Voucher", enabled: true, order: 5, type: "text" },
    { key: "Total_Invoice_value", label: "Amount", enabled: true, order: 6, type: "number" },
    { key: "Actual_Coolie", label: "Actual Coolie", enabled: true, order: 7, type: "number" },
    { key: "Invoice_Coolie", label: "Invoice Coolie", enabled: true, order: 8, type: "number" },
    { key: "Diff", label: "Diff", enabled: true, order: 9, type: "number" },
    { key: "Narration", label: "Narration", enabled: true, order: 10, type: "text" },
    { key: "Created_on", label: "Created On", enabled: false, order: 11, type: "date" },
    { key: "Created_By", label: "Created By", enabled: false, order: 12, type: "text" },
    { key: "Godown_Name", label: "Godown", enabled: false, order: 13, type: "text" },
    { key: "Product_Name", label: "Stock Item Name", enabled: false, order: 14, type: "text" },
    { key: "Bags", label: "Bags", enabled: false, order: 15, type: "number" },
    { key: "Bill_Qty", label: "Qty", enabled: false, order: 16, type: "number" },
    { key: "Amount", label: "Item Amount", enabled: false, order: 17, type: "number" },
    { key: "Coolie", label: "Item Coolie", enabled: false, order: 18, type: "number" },
    { key: "Cost_Center_Name", label: "Cost Center", enabled: false, order: 19, type: "text" },
    { key: "Cost_Category", label: "Cost Category", enabled: false, order: 20, type: "text" },
    { key: "Cost_Category_Allias", label: "Cost Category Alias", enabled: false, order: 21, type: "text" },
    { key: "NagalBrokerage", label: "Nagal Brokerage", enabled: false, order: 22, type: "number" },
    { key: "Packing_CH", label: "Packing Charges", enabled: false, order: 23, type: "number" },
    { key: "Expence_Value_DR", label: "Expense DR", enabled: false, order: 24, type: "number" },
    { key: "Expence_Value_CR", label: "Expense CR", enabled: false, order: 25, type: "number" },
    { key: "Trans_Id", label: "Trans Id", enabled: false, order: 26, type: "text" },
];

const formatINR = (value: number) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
    }).format(Number.isFinite(value) ? value : 0);

const formatISTDateTime = (dateString: any) => {
    if (!dateString) return "-";
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "-";

    const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });

    const parts = formatter.formatToParts(date);
    const getPart = (type: string) =>
        parts.find((p) => p.type === type)?.value || "";

    const day = getPart("day");
    const month = getPart("month");
    const year = getPart("year");
    const hour = getPart("hour");
    const minute = getPart("minute");
    const dayPeriod = getPart("dayPeriod").toLowerCase();
    const ampm =
        dayPeriod.includes("pm") || dayPeriod.includes("p.m")
            ? "p.m."
            : "a.m.";

    return `${day}-${month}-${year} ${hour}.${minute} ${ampm}`;
};

/* ================= SORTABLE COLUMN ITEM ================= */

const SortableColumnItem: React.FC<{
    column: ColumnConfig;
    showFilter: boolean;
    onToggle: (key: string) => void;
}> = ({ column, showFilter, onToggle }) => {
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
            <IconButton
                size="small"
                {...listeners}
                {...attributes}
                sx={{ cursor: "grab" }}
            >
                <DragIndicatorIcon fontSize="small" />
            </IconButton>

            <Box display="flex" alignItems="center" gap={1} sx={{ flex: 1 }}>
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

/* ================= MAIN COMPONENT ================= */

const SalesExpenseDiff: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");

    const [rawAbstract, setRawAbstract] = useState<SalesExpenseAbstractRow[]>([]);
    const [expandedInvoices, setExpandedInvoices] = useState<Record<string, boolean>>({});
    const [itemsByRowKey, setItemsByRowKey] = useState<Record<string, GeneralInfoItem[]>>({});

    const [page, setPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(100);

    const [filterAnchor, setFilterAnchor] = useState<null | HTMLElement>(null);
    const [activeHeader, setActiveHeader] = useState<string | null>(null);
    const [settingsAnchor, setSettingsAnchor] = useState<null | HTMLElement>(null);
    const [drawerOpen, setDrawerOpen] = useState(false);

    const [columnFilters, setColumnFilters] = useState<Record<string, any>>({
        Ledger_Date: {
            from: today,
            to: today,
        },
    });
    const [diffFilterMode, setDiffFilterMode] = useState<"all" | "non_zero" | "zero">("all");
    const [tempDiffFilterMode, setTempDiffFilterMode] = useState<"all" | "non_zero" | "zero">("all");
    const [tempFromDate, setTempFromDate] = useState(today);
    const [tempToDate, setTempToDate] = useState(today);

    const [columns, setColumns] = useState<ColumnConfig[]>(
        SALES_EXPENSE_DIFF_INITIAL_COLUMNS
    );
    const [templateConfig, setTemplateConfig] = useState<ColumnConfig[] | null>(null);
    const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
    const [isEditTemplate, setIsEditTemplate] = useState(false);
    const [saveDialogOpen, setSaveDialogOpen] = useState(false);
    const [reportName, setReportName] = useState("");
    const [isMobileTemplate, setIsMobileTemplate] = useState(false);
    const [parentReportName, setParentReportName] = useState("SALES EXPENSE DIFF");
    const [templateLoading, setTemplateLoading] = useState(false);
    const [dataLoading, setDataLoading] = useState(false);

    useEffect(() => {
        if (drawerOpen) {
            setTempFromDate(columnFilters?.Ledger_Date?.from || today);
            setTempToDate(columnFilters?.Ledger_Date?.to || today);
            setTempDiffFilterMode(diffFilterMode);
        }
    }, [drawerOpen, columnFilters, diffFilterMode, today]);

    /* ================= COLUMN HELPERS ================= */

    const generateColumns = (
        data: any[],
        baseColumns: ColumnConfig[],
        discoveredCostCenterCategories: string[] = [],
        discoveredExpenseAccounts: string[] = []
    ): ColumnConfig[] => {
        const existingKeys = new Set(
            baseColumns.map((c) =>
                (c.key || "").toLowerCase().replace(/[^a-z0-9]/g, "")
            )
        );

        const costCenterCols: ColumnConfig[] = [];
        discoveredCostCenterCategories.forEach((catName) => {
            const key = getCostCenterColumnKey(catName);
            const norm = key.toLowerCase().replace(/[^a-z0-9]/g, "");
            if (existingKeys.has(norm)) return;
            existingKeys.add(norm);
            costCenterCols.push({
                key,
                label: catName,
                enabled: false,
                order: baseColumns.length + costCenterCols.length,
                type: "text",
            });
        });

        const expenseCols: ColumnConfig[] = [];
        discoveredExpenseAccounts.forEach((accName) => {
            const key = getExpenseAccountColumnKey(accName);
            const norm = key.toLowerCase().replace(/[^a-z0-9]/g, "");
            if (existingKeys.has(norm)) return;
            existingKeys.add(norm);
            expenseCols.push({
                key,
                label: accName,
                enabled: false,
                order: baseColumns.length + costCenterCols.length + expenseCols.length,
                type: "number",
            });
        });

        if (!data.length) return [...baseColumns, ...costCenterCols, ...expenseCols];

        const dynamicCols: ColumnConfig[] = [];
        data.forEach((row) => {
            if (!row || typeof row !== "object") return;
            Object.entries(row).forEach(([key, val]) => {
                if (
                    isSnoCol({ key }) ||
                    SKIPPED_DYNAMIC_KEYS.has(key) ||
                    isExpenseActualColumnKey(key) ||
                    isExpenseAccountColumnKey(key) ||
                    isExpenseDiffColumnKey(key) ||
                    isCostCenterColumnKey(key)
                ) {
                    return;
                }
                if (val !== null && typeof val === "object") return;
                const norm = key.toLowerCase().replace(/[^a-z0-9]/g, "");
                if (existingKeys.has(norm)) return;
                existingKeys.add(norm);
                const isIdLike = /(^|_)Id$/i.test(key) || key === "Created_By";
                const isNum = !isIdLike && typeof val === "number";
                dynamicCols.push({
                    key,
                    label: key
                        .replace(/_/g, " ")
                        .replace(/\b\w/g, (c) => c.toUpperCase()),
                    enabled: false,
                    order:
                        baseColumns.length +
                        costCenterCols.length +
                        expenseCols.length +
                        dynamicCols.length,
                    type: isNum ? "number" : "text",
                });
            });
        });

        return [...baseColumns, ...costCenterCols, ...expenseCols, ...dynamicCols];
    };

    const mergeColumns = (
        newCols: ColumnConfig[],
        currentCols: ColumnConfig[]
    ): ColumnConfig[] => {
        let hasSno = false;
        const seen = new Set<string>();
        const deduplicatedNewCols = newCols.filter((col) => {
            if (isSnoCol(col)) {
                if (hasSno) return false;
                hasSno = true;
                return true;
            }
            const normKey = (col.key || "").toLowerCase().replace(/[^a-z0-9]/g, "");
            if (!normKey || seen.has(normKey)) return false;
            seen.add(normKey);
            return true;
        });

        return deduplicatedNewCols.map((col) => {
            const existing = currentCols.find(
                (c) =>
                    (c.key || "").toLowerCase().replace(/[^a-z0-9]/g, "") ===
                    (col.key || "").toLowerCase().replace(/[^a-z0-9]/g, "")
            );
            return {
                ...col,
                enabled: existing ? existing.enabled : col.enabled,
                order: existing ? existing.order : col.order,
                groupBy: existing ? existing.groupBy : col.groupBy,
            };
        });
    };

    const applyTemplateToColumns = (
        baseCols: ColumnConfig[],
        templateCols: ColumnConfig[]
    ): ColumnConfig[] => {
        const seenTemplateKeys = new Set<string>();
        const uniqueTemplateCols: ColumnConfig[] = [];

        for (const t of templateCols) {
            if (isSnoCol(t)) continue;
            const normKey = (t.key || "").toLowerCase().replace(/[^a-z0-9]/g, "");
            if (!normKey || seenTemplateKeys.has(normKey)) continue;
            seenTemplateKeys.add(normKey);
            uniqueTemplateCols.push(t);
        }

        const templateSno = templateCols.find((t) => isSnoCol(t));
        const snoEnabled = templateSno
            ? templateSno.enabled === true ||
              Number(templateSno.enabled) === 1 ||
              String(templateSno.enabled).toLowerCase() === "true"
            : true;
        const snoCol: ColumnConfig = {
            key: "sno",
            label: "S.No",
            enabled: snoEnabled,
            order: 0,
        };

        const merged = uniqueTemplateCols.map((col) => {
            const base = baseCols.find(
                (b) =>
                    (b.key || "").toLowerCase().replace(/[^a-z0-9]/g, "") ===
                    (col.key || "").toLowerCase().replace(/[^a-z0-9]/g, "")
            );
            const isColEnabled =
                col.enabled === true ||
                Number(col.enabled) === 1 ||
                String(col.enabled).toLowerCase() === "true";
            const resolvedKey = base?.key || col.key;
            const resolvedLabel = formatCleanColumnLabel(
                resolvedKey,
                col.label,
                base?.label
            );
            return {
                key: resolvedKey,
                label: resolvedLabel,
                enabled: isColEnabled,
                order: Number(col.order ?? 0),
                groupBy: Number(col.groupBy ?? 0),
                type:
                    base?.type ||
                    (isExpenseAccountColumnKey(resolvedKey) ? "number" : undefined),
            };
        });

        const missingBase = baseCols
            .filter(
                (b) =>
                    !isSnoCol(b) &&
                    !seenTemplateKeys.has(
                        (b.key || "").toLowerCase().replace(/[^a-z0-9]/g, "")
                    )
            )
            .map((b) => ({
                ...b,
                enabled: false,
            }));

        return [snoCol, ...merged, ...missingBase];
    };

    const enabledColumns = useMemo(() => {
        const seen = new Set<string>();
        let hasSno = false;
        return columns
            .filter((c) => {
                if (!c.enabled) return false;
                if (isSnoCol(c)) {
                    if (hasSno) return false;
                    hasSno = true;
                    return true;
                }
                const normKey = (c.key || "").toLowerCase().replace(/[^a-z0-9]/g, "");
                if (seen.has(normKey)) return false;
                seen.add(normKey);
                return true;
            })
            .sort((a, b) => a.order - b.order);
    }, [columns]);

    /**
     * When any Expense account column (e.g. "Cash Discount @ 1%") is enabled,
     * expand it in the Main Table into 3 side-by-side columns:
     * Actual <Account>, Invoice <Account>, and <Account> Diff.
     */
    const displayColumns = useMemo(() => {
        const out: ColumnConfig[] = [];
        enabledColumns.forEach((col) => {
            if (isExpenseAccountColumnKey(col.key)) {
                const slug = getExpenseAccountNameFromKey(col.key) || col.label;
                const accLabel = col.label || slug.replace(/_/g, " ");
                out.push(
                    {
                        key: getExpenseActualColumnKey(slug),
                        label: `Actual ${accLabel}`,
                        enabled: true,
                        order: col.order,
                        type: "number",
                    },
                    {
                        key: col.key,
                        label: `Invoice ${accLabel}`,
                        enabled: true,
                        order: col.order,
                        type: "number",
                    },
                    {
                        key: getExpenseDiffColumnKey(slug),
                        label: `${accLabel} Diff`,
                        enabled: true,
                        order: col.order,
                        type: "number",
                    }
                );
            } else {
                out.push(col);
            }
        });
        return out;
    }, [enabledColumns]);

    const useFixedTableLayout = useMemo(
        () =>
            displayColumns.length <= 11 &&
            displayColumns.every((c) => DEFAULT_FIXED_COL_KEYS.has(c.key)),
        [displayColumns]
    );

    /* ================= LOAD SINGLE 3-DATASET API DATA ================= */

    useEffect(() => {
        let active = true;
        const fromDate = columnFilters?.Ledger_Date?.from || today;
        const toDate = columnFilters?.Ledger_Date?.to || today;

        setDataLoading(true);
        setExpandedInvoices({});

        SalesExpenseDiffService.getOnlineSalesCoolie({
            Fromdate: fromDate,
            Todate: toDate,
        })
            .then((res) => {
                if (!active) return;
                const datasets = extractOnlineSalesCoolieDatasets(res);
                const built = buildSalesExpenseDiffData(datasets);

                setRawAbstract(built.abstractRows);
                setItemsByRowKey(built.itemsByRowKey);

                let cols = generateColumns(
                    built.abstractRows,
                    SALES_EXPENSE_DIFF_INITIAL_COLUMNS,
                    built.costCenterCategories,
                    built.expenseAccounts
                );
                if (templateConfig?.length) {
                    cols = applyTemplateToColumns(cols, templateConfig);
                }
                setColumns((prev) => mergeColumns(cols, prev));
                setPage(1);
            })
            .catch((err) => {
                if (!active) return;
                console.error("SalesExpenseDiff load error:", err);
                toast.error("Failed to load Sales Expense Diff report ❌");
            })
            .finally(() => {
                if (active) setDataLoading(false);
            });

        return () => {
            active = false;
        };
    }, [columnFilters["Ledger_Date"], templateConfig, today]);

    /* ================= ROW CLICK: TOGGLE INVOICE EXPANSION ================= */

    const handleToggleInvoiceRow = (rowKey: string) => {
        const key = String(rowKey || "").trim();
        if (!key) return;
        setExpandedInvoices((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const getColumnCellSx = (colKey: string) => {
        if (!useFixedTableLayout) {
            switch (colKey) {
                case "sno":
                    return { minWidth: "56px" };
                case "Ledger_Date":
                    return { minWidth: "90px" };
                case "invoice_no":
                    return { minWidth: "130px" };
                case "Retailer_Name":
                    return { minWidth: "200px", maxWidth: "280px" };
                case "Item_Count":
                    return { minWidth: "68px" };
                case "voucher_name":
                    return { minWidth: "120px" };
                case "Total_Invoice_value":
                    return { minWidth: "110px" };
                case "Actual_Coolie":
                case "Invoice_Coolie":
                    return { minWidth: "115px" };
                case "Diff":
                    return { minWidth: "90px" };
                case "Narration":
                    return { minWidth: "170px", maxWidth: "260px" };
                case "Created_on":
                    return { minWidth: "140px" };
                default:
                    if (
                        isExpenseActualColumnKey(colKey) ||
                        isExpenseAccountColumnKey(colKey) ||
                        isExpenseDiffColumnKey(colKey)
                    ) {
                        return { minWidth: "165px" };
                    }
                    return { minWidth: "115px" };
            }
        }

        switch (colKey) {
            case "sno":
                return { width: "4%", minWidth: "52px" };
            case "Ledger_Date":
                return { width: "7%", minWidth: "82px" };
            case "invoice_no":
                return { width: "11%", minWidth: "116px" };
            case "Retailer_Name":
                return { width: "18%", minWidth: "160px" };
            case "Item_Count":
                return { width: "5%", minWidth: "56px" };
            case "voucher_name":
                return { width: "10%", minWidth: "108px" };
            case "Total_Invoice_value":
                return { width: "9%", minWidth: "92px" };
            case "Actual_Coolie":
                return { width: "8%", minWidth: "88px" };
            case "Invoice_Coolie":
                return { width: "8%", minWidth: "88px" };
            case "Diff":
                return { width: "6%", minWidth: "78px" };
            case "Narration":
                return { width: "14%", minWidth: "145px" };
            case "Created_on":
                return { width: "11%", minWidth: "128px" };
            default:
                return { width: "9%", minWidth: "100px" };
        }
    };

    /* ================= FILTERING & SORTING ================= */

    const applyFilters = (rows: SalesExpenseAbstractRow[]) => {
        return rows.filter((row) => {
            if (diffFilterMode === "non_zero" && Number(row.Diff || 0) === 0) {
                return false;
            }
            if (diffFilterMode === "zero" && Number(row.Diff || 0) !== 0) {
                return false;
            }

            return Object.entries(columnFilters).every(([key, value]) => {
                if (value === "" || value === null || value === undefined) return true;

                if (key === "Ledger_Date" && value) {
                    const rowDate = dayjs(row[key]).startOf("day");
                    const from = value?.from ? dayjs(value.from).startOf("day") : null;
                    const to = value?.to ? dayjs(value.to).endOf("day") : null;
                    if (from && rowDate.isBefore(from)) return false;
                    if (to && rowDate.isAfter(to)) return false;
                    return true;
                }

                if (Array.isArray(value)) {
                    if (value.length === 0) return false;
                    return value.includes(String(row[key] ?? "")) || value.includes(row[key]);
                }

                return String(row[key] ?? "")
                    .toLowerCase()
                    .includes(String(value).toLowerCase());
            });
        });
    };

    const preNumericalRows = useMemo(
        () => applyFilters(rawAbstract),
        [rawAbstract, columnFilters, diffFilterMode]
    );

    const numericKeys = useMemo(() => {
        const set = new Set<string>(BASE_NUMERIC_KEYS);
        columns.forEach((c) => {
            if (
                c.type === "number" ||
                isExpenseAccountColumnKey(c.key) ||
                isExpenseActualColumnKey(c.key) ||
                isExpenseDiffColumnKey(c.key)
            ) {
                set.add(c.key);
            }
        });
        displayColumns.forEach((c) => {
            if (
                c.type === "number" ||
                isExpenseAccountColumnKey(c.key) ||
                isExpenseActualColumnKey(c.key) ||
                isExpenseDiffColumnKey(c.key)
            ) {
                set.add(c.key);
            }
        });
        return Array.from(set);
    }, [columns, displayColumns]);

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
    } = useNumericalFilter(preNumericalRows, numericKeys);

    const filteredRows = useMemo(() => {
        if (numSortConfig) return numFilteredAndSortedRows;
        return [...numFilteredAndSortedRows].sort(
            (a, b) => dayjs(b.Ledger_Date).valueOf() - dayjs(a.Ledger_Date).valueOf()
        );
    }, [numFilteredAndSortedRows, numSortConfig]);

    const paginatedRows = useMemo(
        () => filteredRows.slice((page - 1) * rowsPerPage, page * rowsPerPage),
        [filteredRows, page, rowsPerPage]
    );

    const isNumericCol = (key: string) =>
        numericKeys.includes(key) ||
        isExpenseAccountColumnKey(key) ||
        isExpenseActualColumnKey(key) ||
        isExpenseDiffColumnKey(key);

    const isCurrencyCol = (key: string) =>
        BASE_CURRENCY_KEYS.has(key) ||
        isExpenseAccountColumnKey(key) ||
        isExpenseActualColumnKey(key) ||
        isExpenseDiffColumnKey(key);

    const getTotal = (rows: any[], key: string) =>
        rows.reduce((sum, r) => sum + (Number(r[key]) || 0), 0);

    /* ================= EXPORTS ================= */

    const handleExportPDF = () => {
        const headers = displayColumns.map((c) => c.label);
        const data = filteredRows.map((row, idx) =>
            displayColumns.map((c) => {
                if (isSnoCol(c)) return idx + 1;
                switch (c.key) {
                    case "Ledger_Date":
                        return row.Ledger_Date ? dayjs(row.Ledger_Date).format("DD/MM/YYYY") : "";
                    case "Created_on":
                        return formatISTDateTime(row.Created_on);
                    default:
                        return row[c.key] ?? "";
                }
            })
        );
        exportToPDF("Sales Expense Diff Report", headers, data);
    };

    const handleExportExcel = () => {
        const headers = displayColumns.map((c) => c.label);
        const data = filteredRows.map((row, idx) =>
            displayColumns.map((c) => {
                if (isSnoCol(c)) return idx + 1;
                switch (c.key) {
                    case "Ledger_Date":
                        return row.Ledger_Date ? dayjs(row.Ledger_Date).format("DD/MM/YYYY") : "";
                    case "Created_on":
                        return formatISTDateTime(row.Created_on);
                    default:
                        return row[c.key] ?? "";
                }
            })
        );
        exportToExcel("Sales Expense Diff Report", headers, data);
    };

    /* ================= TEMPLATES ================= */

    const loadTemplate = async (reportId: number, tName?: string) => {
        try {
            setTemplateLoading(true);
            setSelectedTemplateId(reportId);
            setIsEditTemplate(true);
            if (tName) setReportName(tName);

            const res = await SettingsService.getReportEditData({
                reportId,
                typeId: 1,
            });
            const info = res?.data?.data?.reportInfo || res?.data?.data;
            if (!tName && info?.Report_Name) {
                setReportName(info.Report_Name);
            }
            if (info) {
                setIsMobileTemplate(
                    info.Mobile === 1 ||
                    info.Mobile === true ||
                    info.mobile === 1 ||
                    info.mobile === true
                );
            }

            const cols = res?.data?.data?.columns || [];
            setTemplateConfig(cols);
            setColumns((prev) =>
                applyTemplateToColumns(
                    prev.length > 0 ? prev : SALES_EXPENSE_DIFF_INITIAL_COLUMNS,
                    cols
                )
            );

            const rawPreset = info?.Preset_Config;
            if (rawPreset) {
                try {
                    const parsedPreset =
                        typeof rawPreset === "string" ? JSON.parse(rawPreset) : rawPreset;
                    if (parsedPreset && typeof parsedPreset === "object") {
                        if (parsedPreset.diffFilterMode) {
                            setDiffFilterMode(parsedPreset.diffFilterMode);
                            setTempDiffFilterMode(parsedPreset.diffFilterMode);
                        }
                        if (parsedPreset.columnFilters) {
                            setColumnFilters(parsedPreset.columnFilters);
                        }
                        if (parsedPreset.rangeFilter) {
                            setNumRangeFilter(parsedPreset.rangeFilter);
                        }
                    }
                } catch {
                    // ignore invalid preset JSON
                }
            }

            toast.success("Template Loaded ✅");
        } catch (err) {
            console.error(err);
            toast.error("Failed to load template ❌");
        } finally {
            setTemplateLoading(false);
        }
    };

    const handleQuickSave = async () => {
        try {
            if (!reportName.trim()) {
                toast.error("Enter Report Name");
                return;
            }
            const userData = JSON.parse(localStorage.getItem("user") || "{}");
            const createdBy = Number(
                userData?.id || localStorage.getItem("userId") || 1
            );

            // Deduplicate and order columns cleanly for backend storage
            const sortedForSave = [
                ...columns.filter((c) => c.enabled).sort((a, b) => a.order - b.order),
                ...columns.filter((c) => !c.enabled).sort((a, b) => a.order - b.order),
            ];
            const seenKeys = new Set<string>();
            const cleanCols: any[] = [];
            sortedForSave.forEach((c) => {
                const rawKey = isSnoCol(c) ? "sno" : c.key;
                const norm = String(rawKey).toLowerCase().replace(/[^a-z0-9]/g, "");
                if (!norm || seenKeys.has(norm)) return;
                seenKeys.add(norm);
                cleanCols.push({
                    key: rawKey,
                    label: isSnoCol(c) ? "S.No" : c.label,
                    enabled: c.enabled ? 1 : 0,
                    order: cleanCols.length,
                    groupBy: c.groupBy ?? 0,
                    dataType: "nvarchar",
                });
            });

            const presetConfig = {
                diffFilterMode,
                columnFilters,
                rangeFilter: numRangeFilter,
            };

            if (isEditTemplate && selectedTemplateId) {
                const res1 = await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 1,
                    reportName: reportName.trim(),
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: cleanCols,
                    presetConfig,
                });
                if (res1?.data?.success === false) {
                    throw new Error(res1.data.message || "Update Failed");
                }
                await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 2,
                    reportName: reportName.trim(),
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: cleanCols,
                    presetConfig,
                });
                toast.success("Template Updated Successfully ✅");
            } else {
                const res = await SettingsService.saveReportSettings({
                    reportName: reportName.trim(),
                    parentReport: resolveCanonicalParentName(
                        window.location.pathname,
                        parentReportName || "SALES EXPENSE DIFF"
                    ),
                    abstractSP: "externalAPI/onlineSalesCoolie",
                    expandedSP: "externalAPI/onlineSalesCoolie",
                    createdBy,
                    mobile: isMobileTemplate ? 1 : 0,
                    abstractColumns: cleanCols,
                    expandedColumns: cleanCols,
                    presetConfig,
                });
                if (res?.data?.success === false) {
                    throw new Error(res.data.message || "Save Failed");
                }
                const newReportId =
                    (res as any)?.data?.reportId ||
                    (res as any)?.data?.data?.Report_Id;
                if (newReportId) {
                    setSelectedTemplateId(Number(newReportId));
                    setIsEditTemplate(true);
                }
                toast.success("Template Saved ✅");
            }
            setSaveDialogOpen(false);
            if (typeof window !== "undefined" && typeof window.location?.reload === "function") {
                setTimeout(() => {
                    window.location.reload();
                }, 500);
            }
        } catch (err: any) {
            console.error(err);
            const msg = err?.response?.data?.message || err?.message || "Save Failed ❌";
            toast.error(msg);
        }
    };

    /* ================= RENDER ================= */

    return (
        <>
            <PageHeader
                parentReportName="SALES EXPENSE DIFF"
                onExportPDF={handleExportPDF}
                onExportExcel={handleExportExcel}
                onReportChange={(template) => {
                    if (!template) {
                        if (selectedTemplateId === null && !isEditTemplate) return;
                        setSelectedTemplateId(null);
                        setIsEditTemplate(false);
                        setReportName("");
                        setIsMobileTemplate(false);
                        setTemplateConfig(null);
                        setColumns(SALES_EXPENSE_DIFF_INITIAL_COLUMNS);
                        return;
                    }
                    setIsMobileTemplate(
                        template.Mobile === 1 ||
                        template.Mobile === true ||
                        template.mobile === 1 ||
                        template.mobile === true
                    );
                    loadTemplate(template.Report_Id, template.Report_Name);
                }}
                onQuickSave={(parentName) => {
                    setParentReportName(parentName || "SALES EXPENSE DIFF");
                    if (!isEditTemplate) {
                        setReportName("");
                        setIsMobileTemplate(false);
                    }
                    setSaveDialogOpen(true);
                }}
                settingsSlot={
                    <Box display="flex" gap={1}>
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
                onToggle={() => setDrawerOpen((p) => !p)}
                onClose={() => setDrawerOpen(false)}
                fromDate={tempFromDate}
                toDate={tempToDate}
                onFromDateChange={(v) => setTempFromDate(v)}
                onToDateChange={(v) => setTempToDate(v)}
                onApply={() => {
                    setColumnFilters((prev) => ({
                        ...prev,
                        Ledger_Date: {
                            from: tempFromDate,
                            to: tempToDate,
                        },
                    }));
                    setDiffFilterMode(tempDiffFilterMode);
                    setPage(1);
                    setDrawerOpen(false);
                }}
            >
            </ReportFilterDrawer>

            {(templateLoading || dataLoading) && (
                <Box
                    sx={{
                        position: "fixed",
                        top: 0,
                        left: 0,
                        width: "100%",
                        height: "100%",
                        background: "rgba(255,255,255,0.6)",
                        zIndex: 9999,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <CircularProgress />
                </Box>
            )}

            <AppLayout fullWidth>
                <Box sx={{ mt: 1 }}>
                    <Box sx={{ overflow: "hidden", maxHeight: "calc(100vh - 100px)" }}>
                        <TableContainer
                            component={Paper}
                            sx={{
                                borderRadius: 0,
                                position: "relative",
                                maxHeight: "calc(100vh - 100px)",
                                overflow: "auto",
                            }}
                        >
                            <Table
                                size="small"
                                sx={{
                                    width: "100%",
                                    tableLayout: useFixedTableLayout ? "fixed" : "auto",
                                }}
                            >
                                <TableHead
                                    sx={{
                                        background: "#1E3A8A",
                                        position: "sticky",
                                        top: 0,
                                        zIndex: 2,
                                    }}
                                >
                                    <TableRow>
                                        {displayColumns.map((col) => (
                                            <TableCell
                                                key={col.key}
                                                align={isNumericCol(col.key) ? "right" : "left"}
                                                sx={{
                                                    ...getColumnCellSx(col.key),
                                                    color: "#fff",
                                                    fontSize: "0.75rem",
                                                    fontWeight: 600,
                                                    cursor: "pointer",
                                                    whiteSpace: "nowrap",
                                                    overflow: "hidden",
                                                    textOverflow: "ellipsis",
                                                    px: 1.25,
                                                    py: 0.9,
                                                }}
                                                onClick={(e) => {
                                                    if (isNumericCol(col.key)) {
                                                        openNumFilter(e, col.key);
                                                    } else if (!isSnoCol(col)) {
                                                        setActiveHeader(col.key);
                                                        setFilterAnchor(e.currentTarget);
                                                    }
                                                }}
                                            >
                                                {isNumericCol(col.key) ? (
                                                    <SortableHeaderLabel
                                                        label={col.label}
                                                        columnKey={col.key}
                                                        sortConfig={numSortConfig}
                                                        onSort={handleNumSort}
                                                        isFiltered={Boolean(columnFilters[col.key] !== undefined || numRangeFilter?.[col.key])}
                                                        onOpenFilter={(e) => openNumFilter(e, col.key)}
                                                    />
                                                ) : (
                                                    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.4 }}>
                                                        <span>{col.label}</span>
                                                        {col.key !== "Ledger_Date" && columnFilters[col.key] !== undefined && (
                                                            <FilterAltIcon sx={{ fontSize: "0.9rem", color: "#fff" }} />
                                                        )}
                                                    </Box>
                                                )}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                </TableHead>

                                {/* STICKY TOTAL ROW */}
                                <TableBody>
                                    <TableRow
                                        sx={{
                                            background: "#f3f4f6",
                                            fontWeight: 600,
                                            position: "sticky",
                                            top: 37,
                                            zIndex: 2,
                                        }}
                                    >
                                        <TableCell sx={{ ...getColumnCellSx("sno"), fontWeight: 700, px: 1, py: 0.75 }}>Total</TableCell>
                                        {displayColumns.slice(1).map((col) => {
                                            if (col.type === "number" || isNumericCol(col.key)) {
                                                const value = getTotal(filteredRows, col.key);
                                                return (
                                                    <TableCell
                                                        key={col.key}
                                                        align="right"
                                                        sx={{ ...getColumnCellSx(col.key), fontWeight: 700, px: 1, py: 0.75 }}
                                                    >
                                                        {isCurrencyCol(col.key)
                                                            ? formatINR(value)
                                                            : value.toFixed(2)}
                                                    </TableCell>
                                                );
                                            }
                                            return (
                                                <TableCell
                                                    key={col.key}
                                                    align={isNumericCol(col.key) ? "right" : "left"}
                                                    sx={{ ...getColumnCellSx(col.key), px: 1, py: 0.75 }}
                                                />
                                            );
                                        })}
                                    </TableRow>
                                </TableBody>

                                {/* ABSTRACT DATA ROWS + CLICK-TO-EXPAND MAPPED ITEMS */}
                                <TableBody
                                    sx={{
                                        "& .MuiTableCell-root": {
                                            fontSize: "12px",
                                            padding: "7px 8px",
                                            verticalAlign: "middle",
                                        },
                                    }}
                                >
                                    {paginatedRows.length === 0 ? (
                                        <TableRow>
                                            <TableCell
                                                colSpan={displayColumns.length}
                                                align="center"
                                                sx={{ py: 4, color: "#64748b" }}
                                            >
                                                No sales records found for the selected filter.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        paginatedRows.map((row, idx) => {
                                            const invKey = String(row.invoice_no || "").trim();
                                            const transId = String(row.Trans_Id || "").trim();
                                            const rowKey = String(row._rowKey || transId || invKey).trim();
                                            const isExpanded = Boolean(expandedInvoices[rowKey]);
                                            const itemsForInvoice = itemsByRowKey[rowKey] || [];
                                            const diffNum = Number(row.Diff || 0);

                                            return (
                                                <React.Fragment key={rowKey || idx}>
                                                    <TableRow
                                                        hover
                                                        onClick={() => handleToggleInvoiceRow(rowKey)}
                                                        sx={{
                                                            cursor: "pointer",
                                                            backgroundColor: isExpanded
                                                                ? "#EFF6FF"
                                                                : idx % 2 === 1
                                                                    ? "#F8FAFC"
                                                                    : "#FFFFFF",
                                                            "& td": {
                                                                borderBottom: isExpanded
                                                                    ? "none"
                                                                    : "1px solid #E2E8F0",
                                                            },
                                                        }}
                                                    >
                                                        {displayColumns.map((col) => {
                                                            const align = isNumericCol(col.key)
                                                                ? "right"
                                                                : "left";
                                                            const colSx = getColumnCellSx(col.key);

                                                            if (isSnoCol(col)) {
                                                                return (
                                                                    <TableCell key={col.key} align={align} sx={colSx}>
                                                                        <Box
                                                                            display="inline-flex"
                                                                            alignItems="center"
                                                                            gap={0.5}
                                                                        >
                                                                            <IconButton
                                                                                size="small"
                                                                                aria-label={`Expand ${invKey}`}
                                                                                sx={{ p: 0.25 }}
                                                                            >
                                                                                {isExpanded ? (
                                                                                    <KeyboardArrowUpIcon fontSize="small" />
                                                                                ) : (
                                                                                    <KeyboardArrowDownIcon fontSize="small" />
                                                                                )}
                                                                            </IconButton>
                                                                            {(page - 1) * rowsPerPage + idx + 1}
                                                                        </Box>
                                                                    </TableCell>
                                                                );
                                                            }

                                                            switch (col.key) {
                                                                case "Ledger_Date":
                                                                    return (
                                                                        <TableCell key={col.key} align={align} sx={{ ...colSx, whiteSpace: "nowrap" }}>
                                                                            {row.Ledger_Date
                                                                                ? dayjs(row.Ledger_Date).format(
                                                                                    "DD/MM/YYYY"
                                                                                )
                                                                                : "-"}
                                                                        </TableCell>
                                                                    );
                                                                case "invoice_no":
                                                                    return (
                                                                        <TableCell key={col.key} align={align} sx={{ ...colSx, whiteSpace: "nowrap", fontWeight: 500 }}>
                                                                            {row.invoice_no}
                                                                        </TableCell>
                                                                    );
                                                                case "Retailer_Name":
                                                                    return (
                                                                        <TableCell key={col.key} align={align} sx={colSx}>
                                                                            <Tooltip title={String(row.Retailer_Name || "")} placement="top-start" arrow disableHoverListener={!row.Retailer_Name}>
                                                                                <Box
                                                                                    sx={{
                                                                                        display: "-webkit-box",
                                                                                        WebkitLineClamp: 2,
                                                                                        WebkitBoxOrient: "vertical",
                                                                                        overflow: "hidden",
                                                                                        textOverflow: "ellipsis",
                                                                                        lineHeight: 1.35,
                                                                                        wordBreak: "break-word",
                                                                                    }}
                                                                                >
                                                                                    {row.Retailer_Name ?? ""}
                                                                                </Box>
                                                                            </Tooltip>
                                                                        </TableCell>
                                                                    );
                                                                case "Created_on":
                                                                    return (
                                                                        <TableCell key={col.key} align={align} sx={{ ...colSx, whiteSpace: "nowrap" }}>
                                                                            {formatISTDateTime(row.Created_on)}
                                                                        </TableCell>
                                                                    );
                                                                case "Total_Invoice_value":
                                                                case "Actual_Coolie":
                                                                case "Invoice_Coolie":
                                                                    return (
                                                                        <TableCell key={col.key} align="right" sx={{ ...colSx, whiteSpace: "nowrap" }}>
                                                                            {formatINR(Number(row[col.key] || 0))}
                                                                        </TableCell>
                                                                    );
                                                                case "Diff":
                                                                    return (
                                                                        <TableCell
                                                                            key={col.key}
                                                                            align="right"
                                                                            sx={{
                                                                                ...colSx,
                                                                                whiteSpace: "nowrap",
                                                                                fontWeight: 700,
                                                                                color:
                                                                                    diffNum > 0
                                                                                        ? "#DC2626"
                                                                                        : diffNum < 0
                                                                                            ? "#D97706"
                                                                                            : "#15803D",
                                                                            }}
                                                                        >
                                                                            {formatINR(diffNum)}
                                                                        </TableCell>
                                                                    );
                                                                case "Narration": {
                                                                    const narrationText = String(row.Narration ?? "").trim();
                                                                    return (
                                                                        <TableCell key={col.key} align="left" sx={colSx}>
                                                                            <Tooltip title={narrationText} placement="top-start" arrow disableHoverListener={!narrationText}>
                                                                                <Box
                                                                                    sx={{
                                                                                        display: "-webkit-box",
                                                                                        WebkitLineClamp: 2,
                                                                                        WebkitBoxOrient: "vertical",
                                                                                        overflow: "hidden",
                                                                                        textOverflow: "ellipsis",
                                                                                        lineHeight: 1.35,
                                                                                        maxHeight: "calc(1.35em * 2)",
                                                                                        whiteSpace: "normal",
                                                                                        wordBreak: "break-word",
                                                                                    }}
                                                                                >
                                                                                    {narrationText}
                                                                                </Box>
                                                                            </Tooltip>
                                                                        </TableCell>
                                                                    );
                                                                }
                                                                default:
                                                                    if (isExpenseDiffColumnKey(col.key)) {
                                                                        const expDiff = Number(row[col.key] || 0);
                                                                        return (
                                                                            <TableCell
                                                                                key={col.key}
                                                                                align="right"
                                                                                sx={{
                                                                                    ...colSx,
                                                                                    whiteSpace: "nowrap",
                                                                                    fontWeight: 700,
                                                                                    color:
                                                                                        expDiff > 0
                                                                                            ? "#DC2626"
                                                                                            : expDiff < 0
                                                                                                ? "#D97706"
                                                                                                : "#15803D",
                                                                                }}
                                                                            >
                                                                                {formatINR(expDiff)}
                                                                            </TableCell>
                                                                        );
                                                                    }
                                                                    if (isCurrencyCol(col.key)) {
                                                                        return (
                                                                            <TableCell key={col.key} align="right" sx={{ ...colSx, whiteSpace: "nowrap" }}>
                                                                                {formatINR(Number(row[col.key] || 0))}
                                                                            </TableCell>
                                                                        );
                                                                    }
                                                                    return (
                                                                        <TableCell key={col.key} align={align} sx={colSx}>
                                                                            {row[col.key] ?? ""}
                                                                        </TableCell>
                                                                    );
                                                            }
                                                        })}
                                                    </TableRow>

                                                    {/* EXPANDED MAPPED INVOICE ITEMS ROW */}
                                                    <TableRow sx={{ backgroundColor: "#F8FAFC" }}>
                                                        <TableCell
                                                            colSpan={displayColumns.length}
                                                            sx={{
                                                                padding: "0 !important",
                                                                px: isExpanded ? { xs: 1, md: 2 } : 0,
                                                                borderBottom: isExpanded
                                                                    ? "2px solid #CBD5E1"
                                                                    : "none",
                                                            }}
                                                        >
                                                            <Collapse
                                                                in={isExpanded}
                                                                timeout="auto"
                                                                unmountOnExit
                                                            >
                                                                <Box
                                                                    sx={{
                                                                        my: 1,
                                                                        p: 1,
                                                                        bgcolor: "#FFFFFF",
                                                                        borderRadius: 1,
                                                                        border: "1px solid #CBD5E1",
                                                                        borderLeft: "4px solid #1E3A8A",
                                                                    }}
                                                                >
                                                                    {itemsForInvoice.length === 0 ? (
                                                                        <Typography
                                                                            fontSize="0.78rem"
                                                                            color="#64748B"
                                                                            align="center"
                                                                            py={1.5}
                                                                        >
                                                                            No expanded items mapped to{" "}
                                                                            {invKey}.
                                                                        </Typography>
                                                                    ) : (
                                                                        <TableContainer
                                                                            component={Paper}
                                                                            variant="outlined"
                                                                        >
                                                                            <Table size="small">
                                                                                <TableHead>
                                                                                    <TableRow sx={{ bgcolor: "#E2E8F0" }}>
                                                                                        <TableCell align="center" sx={{ fontWeight: 700, width: "10%" }}>
                                                                                            S.No
                                                                                        </TableCell>
                                                                                        <TableCell align="left" sx={{ fontWeight: 700, width: "60%" }}>
                                                                                            Stock Item Name
                                                                                        </TableCell>
                                                                                        <TableCell align="center" sx={{ fontWeight: 700, width: "15%" }}>
                                                                                            Bags
                                                                                        </TableCell>
                                                                                        <TableCell align="center" sx={{ fontWeight: 700, width: "15%" }}>
                                                                                            Qty
                                                                                        </TableCell>
                                                                                    </TableRow>
                                                                                </TableHead>
                                                                                <TableBody>
                                                                                    {itemsForInvoice.map(
                                                                                        (item, itemIdx) => (
                                                                                            <TableRow key={itemIdx}>
                                                                                                <TableCell align="center">
                                                                                                    {itemIdx + 1}
                                                                                                </TableCell>
                                                                                                <TableCell align="left">
                                                                                                    {item.Product_Name}
                                                                                                </TableCell>
                                                                                                <TableCell align="center">
                                                                                                    {computeItemBags(item)}
                                                                                                </TableCell>
                                                                                                <TableCell align="center">
                                                                                                    {Number(
                                                                                                        item.Bill_Qty || 0
                                                                                                    )}
                                                                                                </TableCell>
                                                                                            </TableRow>
                                                                                        )
                                                                                    )}
                                                                                </TableBody>
                                                                            </Table>
                                                                        </TableContainer>
                                                                    )}
                                                                </Box>
                                                            </Collapse>
                                                        </TableCell>
                                                    </TableRow>
                                                </React.Fragment>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Box>

                    <CommonPagination
                        totalRows={filteredRows.length}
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
                        open={Boolean(filterAnchor)}
                        onClose={() => setFilterAnchor(null)}
                        columnKey={activeHeader}
                        columnLabel={activeHeader || undefined}
                        rows={rawAbstract}
                        columnFilters={columnFilters}
                        options={
                            activeHeader
                                ? Array.from(
                                    new Set(
                                        rawAbstract
                                            .map((r) => r[activeHeader])
                                            .filter(Boolean)
                                            .map(String)
                                    )
                                )
                                : []
                        }
                        selectedValues={
                            activeHeader ? columnFilters[activeHeader] : undefined
                        }
                        onFilterChange={(newSelected) => {
                            if (!activeHeader) return;
                            setColumnFilters((prev) => {
                                const copy = { ...prev };
                                if (newSelected === undefined) {
                                    delete copy[activeHeader];
                                } else {
                                    copy[activeHeader] = newSelected;
                                }
                                return copy;
                            });
                            setPage(1);
                        }}
                        isDateColumn={activeHeader === "Ledger_Date"}
                        dateFrom={columnFilters[activeHeader || ""]?.from || ""}
                        dateTo={columnFilters[activeHeader || ""]?.to || ""}
                        onDateChange={(dates) =>
                            setColumnFilters((prev) => ({
                                ...prev,
                                [activeHeader!]: {
                                    ...prev[activeHeader!],
                                    from: dates.from,
                                    to: dates.to,
                                },
                            }))
                        }
                        onApplyDate={() => setFilterAnchor(null)}
                    />
                </Box>
            </AppLayout>

            {/* ===== COLUMN SETTINGS MENU ===== */}
            <Menu
                anchorEl={settingsAnchor}
                open={Boolean(settingsAnchor)}
                onClose={() => setSettingsAnchor(null)}
                PaperProps={{
                    sx: {
                        width: 280,
                        maxHeight: 420,
                    },
                }}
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
                        setColumns((prev) => {
                            const enabledCols = prev
                                .filter((c) => c.enabled)
                                .sort((a, b) => a.order - b.order);
                            const oldIndex = enabledCols.findIndex((c) => c.key === active.id);
                            const newIndex = enabledCols.findIndex((c) => c.key === over.id);
                            const reordered = arrayMove(enabledCols, oldIndex, newIndex);
                            return prev.map((col) => {
                                const idx = reordered.findIndex((r) => r.key === col.key);
                                return idx !== -1 ? { ...col, order: idx } : col;
                            });
                        });
                    }}
                >
                    <SortableContext
                        items={columns.filter((c) => c.enabled).map((c) => c.key)}
                        strategy={verticalListSortingStrategy}
                    >
                        {columns
                            .filter((c) => c.enabled)
                            .sort((a, b) => a.order - b.order)
                            .map((col) => (
                                <SortableColumnItem
                                    key={col.key}
                                    column={col}
                                    showFilter={
                                        col.key === "Ledger_Date"
                                            ? !!columnFilters[col.key]?.from ||
                                            !!columnFilters[col.key]?.to
                                            : columnFilters[col.key] !== undefined
                                    }
                                    onToggle={() =>
                                        setColumns((prev) =>
                                            prev.map((c) =>
                                                c.key === col.key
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

                {columns
                    .filter((c) => !c.enabled)
                    .sort((a, b) => a.order - b.order)
                    .map((col) => (
                        <Box
                            key={col.key}
                            display="flex"
                            alignItems="center"
                            gap={1}
                            px={1}
                            py={0.5}
                            mb={1}
                        >
                            <Box sx={{ flex: 1 }}>
                                <Typography fontSize="0.75rem">{col.label}</Typography>
                            </Box>
                            <Switch
                                size="medium"
                                checked={false}
                                onChange={() =>
                                    setColumns((prev) => {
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

            {/* ===== SAVE TEMPLATE DIALOG ===== */}
            <Dialog open={saveDialogOpen} onClose={() => setSaveDialogOpen(false)}>
                <DialogTitle>
                    {isEditTemplate ? "Edit Template" : "Create Template"}
                </DialogTitle>
                <DialogContent>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1 }}>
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
        </>
    );
};

export default SalesExpenseDiff;
