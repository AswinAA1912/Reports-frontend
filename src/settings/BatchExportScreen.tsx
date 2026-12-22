import React, { useEffect, useState } from "react";
import {
    Box,
    Paper,
    Typography,
    Button,
    IconButton,
    MenuItem,
    Select,
    FormControl,
    InputLabel,
    Checkbox,
    ListItemText,
    Chip,
    TextField,
    CircularProgress,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Tooltip,
    Alert,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import SaveIcon from "@mui/icons-material/Save";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import TableChartIcon from "@mui/icons-material/TableChart";
import BookmarkBorderIcon from "@mui/icons-material/BookmarkBorder";
import LayersIcon from "@mui/icons-material/Layers";
import TuneIcon from "@mui/icons-material/Tune";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import {
    DndContext,
    closestCenter,
    PointerSensor,
    useSensor,
    useSensors,
    DragEndEvent,
} from "@dnd-kit/core";
import {
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
    arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import dayjs from "dayjs";
import { toast } from "react-toastify";
import jsPDF from "jspdf";
import { preparePdfForTamil, autoTableWithTamil } from "../utils/tamilPdfHelper";
import * as XLSX from "xlsx-js-style";
import Header from "../Layout/Header";
import { MenuService } from "../services/menus.service";
import { SettingsService } from "../services/reportSettings.services";
import {
    registerMenuParentNames,
    resolveCanonicalParentName,
    getParentReportQueryVariants,
    getTemplatesForMenuItem,
    areParentReportsEquivalent,
} from "../utils/reportParentRegistry";
import { SalesReportLedgerService, SalesReportItemService } from "../services/SalesReport.service";
import { onlinePaymentReportService } from "../services/expenseReport.service";
import { mapExpenseData } from "../reports/Expenses/ExpensesReport";
import { OutstandingManagementReportService } from "../services/outstandingManagementReport.service";
import {
    AgingScale,
    getTargetCrDrForMode,
    buildProcessedOutstandingRows,
    buildOutstandingScaleGroups,
    flattenOutstandingGroups,
} from "../reports/Expenses/recievablePayableReport";
import {
    DEFAULT_BASE_COLUMNS as SHET_SHEET_DEFAULT_COLUMNS,
    filterActiveShetSheetItems,
    flattenShetSheetItems,
    groupShetSheetRowsByRemarks,
} from "../reports/Sales/ShetSheetReport";
import {
    INITIAL_STOCK_DIFF_COLUMNS,
    groupStockDifferenceByStockGroup,
} from "../reports/Stock/StockDifferenceReport";
import { RateMasterAdminService } from "../services/rateMasterAdmin.service";
import { RecievablePayableReportService } from "../services/recievablePayableReport.service";
import { cashboxService } from "../services/cashbox.service";
import { OnlineSalesReportService, OnlineSalesReportItemService, onlineSalesReportLOLService, onlineSalesReportItemLOLService } from "../services/OnlineSalesReport.service";
import { OnlinePurchaseReportService, OnlinePurchaseReportItemService } from "../services/OnlinePurchaseReport.service";
import { SaleOrderReport, SaleOrderReportItem, PendingSaleOrderReport, PendingSaleOrderItemReport } from "../services/saleOrderReport.service";
import { PurchaseOrderReport, PurchaseOrderReportItem } from "../services/purchaseOrderReport.service";
import { PendingPurchaseOrderReportService } from "../services/pendingPurchaseOrder.service";
import {
    SalesExpenseDiffService,
    extractOnlineSalesCoolieDatasets,
    buildSalesExpenseDiffData,
} from "../services/salesExpenseDiff.service";
import { bankboxService } from "../services/bankbox.service";
import { DayAbstractReportService } from "../services/dayAbstract.service";
import { StockAbstractReportService } from "../services/dayStockAbstract.service";
import { itemwisestockvaluereportservice, godownwisestockvaluereportservice, stockGroupingService } from "../services/stockValueReport.service";
import {
    avgRate as stockValueAvgRate,
    buildStockValueGroups,
    filterStockValueRows,
    flattenStockValueTree,
    formatQtyWithBag as formatStockValueQtyWithBag,
    formatTotalQtyWithBag as formatStockValueTotalQtyWithBag,
    sortStockValueGroups,
    sortStockValueItems,
    StockValuePresetConfig,
    sum as stockValueSum,
    sumClosingValue as stockValueSumClosingValue,
} from "../reports/Stock/stockValueReport";
import { stockValueReportService } from "../services/stockValueRateMaster.service";
import {
    ShetSheetReportService,
    ShetSheetItem,
} from "../services/ShetSheetReport.service";
import { lollosColumnsService, LolLosColumn } from "../services/lollosColumns.service";
import { StockDifferenceService, StockDifferenceItem } from "../services/Stock Difference.service";
import {
    InwardActivityService,
    INITIAL_INWARD_ACTIVITY_COLUMNS,
    buildInwardActivityRows,
} from "../services/InwardActivityService";

const formatINR = (v: number) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
    }).format(v);

/* ================= EXCEL STYLING & PARENT LABEL HELPERS ================= */

const EXCEL_FILL_HEADER = "FFFF00";
const EXCEL_FILL_GROUP_L1 = "FCD5B4";
const EXCEL_FILL_GROUP_L2 = "DBEAFE";
const EXCEL_FILL_GROUP_L3 = "F1F5F9";
const EXCEL_FILL_TOTAL = "C6E0B4";

const EXCEL_BORDER_THIN = {
    top: { style: "thin", color: { rgb: "000000" } },
    bottom: { style: "thin", color: { rgb: "000000" } },
    left: { style: "thin", color: { rgb: "000000" } },
    right: { style: "thin", color: { rgb: "000000" } },
};

const formatDisplayPeriod = (from: string, to: string): string => {
    const fmt = (d: string) => {
        if (!d) return "";
        const parsed = dayjs(d);
        return parsed.isValid() ? parsed.format("DD.MM.YYYY") : d;
    };
    const f = fmt(from);
    const t = fmt(to);
    if (!f && !t) return "";
    if (!f) return t;
    if (!t || f === t) return f;
    return `${f} - ${t}`;
};

export const applyExcelRowHeight = (ws: XLSX.WorkSheet, heightPt: number = 22) => {
    if (!ws || !ws["!ref"]) return;
    const range = XLSX.utils.decode_range(ws["!ref"]);
    const rowsMeta: Array<{ hpt: number }> = [];
    for (let r = 0; r <= range.e.r; r++) {
        rowsMeta[r] = { hpt: heightPt };
    }
    ws["!rows"] = rowsMeta;
};

const RATE_MASTER_ADMIN_LABELS: Record<string, string> = {
    Product_Name: "Product Name",
    Rate: "List Rate",
    Min_Rate: "Min Rate",
    Max_Rate: "Max Rate",
    COGS: "COGS",
    GP_Percentage_COGS: "COGS %",
    Margin: "Margin",
    Margin_Percentage: "%",
    Product_Id: "Product Id",
    Brand: "Brand",
    Group_ST: "Group ST",
    Grade_Item_Group: "Grade Item Group",
    POS_Group: "POS Group",
    Item_Name_Modified: "Item Name Modified",
    POS_Item_Name: "POS Item Name",
};

const SHET_SHEET_LABELS: Record<string, string> = Object.fromEntries(
    SHET_SHEET_DEFAULT_COLUMNS.map((c) => [c.key, c.label])
);

const PARENT_REPORT_LABELS_BY_KEY: Record<string, Record<string, string>> = {
    "/salesreport": {
        Ledger_Date: "Date",
        invoice_no: "Invoice",
        Retailer_Name: "Customer",
        Item_Count: "Count",
        itemCount: "Count",
        voucher_name: "Voucher",
        Total_Invoice_value: "Amount",
        Created_on: "Created On",
        Product_Name: "Product",
        Bill_Qty: "Quantity",
        Rate: "Rate",
    },
    "/salesexpensediff": {
        Ledger_Date: "Date",
        invoice_no: "Invoice",
        Retailer_Name: "Customer",
        Item_Count: "Count",
        voucher_name: "Voucher",
        Total_Invoice_value: "Amount",
        Created_on: "Created On",
        Actual_Coolie: "Actual Coolie",
        Invoice_Coolie: "Invoice Coolie",
        Diff: "Diff",
        Narration: "Narration",
        Product_Name: "Product",
        Bill_Qty: "Quantity",
        Rate: "Rate",
    },
    "/purchasereport": {
        Ledger_Date: "Date",
        invoice_no: "Invoice",
        Retailer_Name: "Customer",
        Item_Count: "Count",
        itemCount: "Count",
        voucher_name: "Voucher",
        Total_Invoice_value: "Amount",
        Created_on: "Created On",
        Product_Name: "Product",
        Bill_Qty: "Quantity",
        Rate: "Rate",
    },
    "/saleorder": {
        invoice_no: "Invoice No",
        Ledger_Date: "Ledger Date",
        Retailer_Name: "Retailer Name",
        Product_Name: "Product Name",
        Bill_Qty: "Bill Qty",
        Bal_Qty: "Bal Qty",
        itemCount: "Item Count",
        Item_Count: "Item Count",
        Total_Invoice_value: "Total Invoice Value",
    },
    "/pendingsaleorder": {
        invoice_no: "Invoice No",
        Ledger_Date: "Ledger Date",
        Retailer_Name: "Retailer Name",
        Product_Name: "Product Name",
        Bill_Qty: "Bill Qty",
        Bal_Qty: "Bal Qty",
        itemCount: "Item Count",
        Item_Count: "Item Count",
        Total_Invoice_value: "Total Invoice Value",
    },
    "/purchaseorder": {
        invoice_no: "Invoice No",
        Ledger_Date: "Ledger Date",
        Retailer_Name: "Retailer Name",
        Product_Name: "Product Name",
        Bill_Qty: "Bill Qty",
        Bal_Qty: "Bal Qty",
        itemCount: "Item Count",
        Item_Count: "Item Count",
        Total_Invoice_value: "Total Invoice Value",
        OrderStatus: "Order Status",
    },
    "/pendingpurchaseorder": {
        invoice_no: "Invoice No",
        Ledger_Date: "Ledger Date",
        Retailer_Name: "Retailer Name",
        Product_Name: "Product Name",
        Bill_Qty: "Bill Qty",
        Bal_Qty: "Bal Qty",
        itemCount: "Item Count",
        Item_Count: "Item Count",
        Total_Invoice_value: "Total Invoice Value",
    },
    "/stockdifference": Object.fromEntries(
        INITIAL_STOCK_DIFF_COLUMNS.map((c) => [c.key, c.label])
    ),
    "/inwardactivity": Object.fromEntries(
        INITIAL_INWARD_ACTIVITY_COLUMNS.map((c) => [c.key, c.label])
    ),
    "/ratemasteradmin": RATE_MASTER_ADMIN_LABELS,
    "/shetSheet": SHET_SHEET_LABELS,
};

const formatHumanColumnLabel = (key: string): string => {
    const cleaned = String(key || "").replace(/^staff_/, "").trim();
    if (!cleaned) return "";
    return cleaned
        .replace(/_/g, " ")
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\b\w/g, (c) => c.toUpperCase());
};

const isRawColumnLabel = (key: string, label?: string): boolean => {
    const l = String(label || "").trim();
    if (!l) return true;
    if (l.toLowerCase() === String(key || "").trim().toLowerCase()) return true;
    if (l.includes("_")) return true;
    if (/[a-z][A-Z]/.test(l) && !l.includes(" ")) return true;
    return false;
};

export const resolveParentColumnLabel = (
    key: string,
    rawLabel?: string,
    reportRoute?: string,
    lolColumns?: LolLosColumn[]
): string => {
    const routeKey = (reportRoute || "").toLowerCase();
    const routeMap =
        Object.entries(PARENT_REPORT_LABELS_BY_KEY).find(
            ([k]) => k.toLowerCase() === routeKey
        )?.[1] || {};

    // Check lolColumns alias map for Online Sales Report LOL
    if (Array.isArray(lolColumns) && lolColumns.length > 0) {
        if (key === "Diff_Percentage") return "% Diff";
        if (key === "Diff") return "Diff";
        const matched = lolColumns.find(
            (c) => c.ColumnName?.toUpperCase() === String(key || "").toUpperCase()
        );
        if (matched?.Alias_Name && matched.Alias_Name.trim()) {
            return matched.Alias_Name.trim();
        }
    }

    // Route-specific parent label lookup
    const matchedKey = Object.keys(routeMap).find(
        (rk) => rk.toLowerCase() === String(key || "").toLowerCase()
    );
    if (matchedKey) {
        // For ShetSheet and RateMasterAdmin, always prefer exact parent label when rawLabel is raw/case-mismatched
        if (
            isRawColumnLabel(key, rawLabel) ||
            routeKey === "/shetsheet" ||
            routeKey === "/ratemasteradmin"
        ) {
            return routeMap[matchedKey];
        }
    }

    if (!isRawColumnLabel(key, rawLabel)) {
        return String(rawLabel).trim();
    }

    // Common label fallbacks across reports
    const commonMap: Record<string, string> = {
        invoice_no: "Invoice No",
        Ledger_Date: "Ledger Date",
        Retailer_Name: "Retailer Name",
        Product_Name: "Product Name",
        Bill_Qty: "Bill Qty",
        Bal_Qty: "Bal Qty",
        Item_Count: "Item Count",
        itemCount: "Item Count",
        Total_Invoice_value: "Total Invoice Value",
        Created_on: "Created On",
        Created_By: "Created By",
        POS_Item_Name: "POS Item Name",
        List_Rate: "List Rate",
        Diff_Percentage: "% Diff",
        OrderStatus: "Order Status",
    };
    const commonMatch = Object.keys(commonMap).find(
        (ck) => ck.toLowerCase() === String(key || "").toLowerCase()
    );
    if (commonMatch) return commonMap[commonMatch];

    return formatHumanColumnLabel(key);
};

const isSummableTableKey = (key: string): boolean => {
    const k = String(key || "").toLowerCase();
    if (/(?:rate|min_rate|max_rate|cogs|margin|percent|pct|diff_percentage|_id$|id$|year$|days$|mobile|gst)/.test(k)) {
        return false;
    }
    return /(?:qty|quantity|amount|total|value|count|bags|balance|bal|diff|closing|opening|^in$|^out$)/.test(k);
};

/* ================= TYPES ================= */

export interface ReportDefinition {
    key: string;
    name: string;
    path: string;
    parentReportName: string;
    modes: string[];
    exportTypes: string[];
    fetchData: (params: { from: string; to: string; mode: string; templateId?: number | "default" }) => Promise<any>;
}

export interface AvailableMenuReportItem {
    key: string;
    name: string;
    path: string;
    parentReportName: string;
    definition: ReportDefinition;
}

export interface SelectedReportConfig {
    id: string; // unique instance id
    reportKey: string;
    reportName: string;
    path?: string;

    availableModes: string[];
    selectedModes: string[];

    availableTemplates: Array<{ id: number; name: string }>;
    selectedTemplateId: number | "default";

    availableExportTypes: string[];
    selectedExportType: string;
}

export interface SavedPresetTemplate {
    id: string;
    name: string;
    createdAt: string;
    reports: Array<{
        reportKey: string;
        selectedModes: string[];
        selectedTemplateId: number | "default";
        selectedExportType: string;
    }>;
}

const STORAGE_PRESETS_KEY = "pukal_batch_export_presets";

/* ================= DND SORTABLE REPORT ROW ================= */

interface SortableReportRowProps {
    cfg: SelectedReportConfig;
    idx: number;
    onUpdateReport: (id: string, updates: Partial<SelectedReportConfig>) => void;
    onRemoveReport: (id: string) => void;
}

const SortableReportRow: React.FC<SortableReportRowProps> = ({
    cfg,
    idx,
    onUpdateReport,
    onRemoveReport,
}) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: cfg.id,
    });

    const style: React.CSSProperties = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
        backgroundColor: isDragging ? "#e2e8f0" : undefined,
    };

    return (
        <TableRow
            ref={setNodeRef}
            style={style}
            hover
            sx={{ "&:nth-of-type(even)": { bgcolor: "#f8fafc" } }}
        >
            {/* Drag Handle & S.No */}
            <TableCell align="center">
                <Box display="flex" alignItems="center" justifyContent="center" gap={0.5}>
                    <Box
                        {...attributes}
                        {...listeners}
                        sx={{
                            cursor: "grab",
                            display: "flex",
                            alignItems: "center",
                            color: "#94a3b8",
                            "&:hover": { color: "#1E3A8A" },
                            "&:active": { cursor: "grabbing" },
                        }}
                    >
                        <DragIndicatorIcon fontSize="small" />
                    </Box>
                    <Chip
                        label={`#${idx + 1}`}
                        size="small"
                        sx={{
                            bgcolor: "#e2e8f0",
                            color: "#1e293b",
                            fontWeight: 700,
                            height: 22,
                            fontSize: "0.75rem",
                        }}
                    />
                </Box>
            </TableCell>

            {/* Report Name */}
            <TableCell>
                <Typography fontWeight={700} fontSize="0.88rem" color="#0f172a">
                    {cfg.reportName}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                    {cfg.reportKey}
                </Typography>
            </TableCell>

            {/* Multi-select Modes */}
            <TableCell>
                <FormControl size="small" fullWidth>
                    <Select
                        multiple
                        value={cfg.selectedModes}
                        onChange={(e) => {
                            const val = typeof e.target.value === "string" ? e.target.value.split(",") : e.target.value;
                            onUpdateReport(cfg.id, { selectedModes: val.length ? val : [cfg.availableModes[0]] });
                        }}
                        renderValue={(selected) => (
                            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                                {selected.map((v) => (
                                    <Chip key={v} label={v} size="small" color="primary" sx={{ height: 22, fontSize: "0.72rem" }} />
                                ))}
                            </Box>
                        )}
                        sx={{ fontSize: "0.82rem", bgcolor: "#fff" }}
                    >
                        {cfg.availableModes.map((m) => (
                            <MenuItem key={m} value={m}>
                                <Checkbox checked={cfg.selectedModes.indexOf(m) > -1} size="small" />
                                <ListItemText primary={m} primaryTypographyProps={{ fontSize: "0.82rem" }} />
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
            </TableCell>

            {/* Saved Template Selector */}
            <TableCell>
                <FormControl size="small" fullWidth>
                    <Select
                        value={cfg.selectedTemplateId}
                        onChange={(e) => onUpdateReport(cfg.id, { selectedTemplateId: e.target.value as any })}
                        sx={{ fontSize: "0.82rem", bgcolor: "#fff" }}
                    >
                        <MenuItem value="default" sx={{ fontSize: "0.82rem" }}>Default Columns</MenuItem>
                        {cfg.availableTemplates.map((t) => (
                            <MenuItem key={t.id} value={t.id} sx={{ fontSize: "0.82rem" }}>
                                {t.name}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
            </TableCell>

            {/* Export Type / Style */}
            <TableCell>
                <FormControl size="small" fullWidth>
                    <Select
                        value={cfg.selectedExportType}
                        onChange={(e) => onUpdateReport(cfg.id, { selectedExportType: e.target.value })}
                        sx={{ fontSize: "0.82rem", bgcolor: "#fff" }}
                    >
                        {cfg.availableExportTypes.map((et) => (
                            <MenuItem key={et} value={et} sx={{ fontSize: "0.82rem" }}>
                                {et}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
            </TableCell>

            {/* Action */}
            <TableCell align="center">
                <Tooltip title="Remove Report">
                    <IconButton size="small" color="error" onClick={() => onRemoveReport(cfg.id)}>
                        <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
            </TableCell>
        </TableRow>
    );
};

/* ================= CASH BOX HELPER CONSTANTS & FUNCTIONS ================= */

interface CashBoxGroupConfig {
    key: string;
    label: string;
    side: "debit" | "credit";
    masterKey: "Cash" | "Bank" | "LedgerGrp" | "DEX" | "IDEX" | "Others";
}

const CASHBOX_DEBIT_GROUPS: CashBoxGroupConfig[] = [
    { key: "cash_paid", label: "Cash Transfer (Paid)", side: "debit", masterKey: "Cash" },
    { key: "bank_dep", label: "Bank Deposit (Contra)", side: "debit", masterKey: "Bank" },
    { key: "ledger_pay", label: "Ledger Groups (Payment)", side: "debit", masterKey: "LedgerGrp" },
    { key: "dex_deb", label: "Direct Expenses", side: "debit", masterKey: "DEX" },
    { key: "idex_deb", label: "In-Direct Expenses", side: "debit", masterKey: "IDEX" },
    { key: "others_deb", label: "Others", side: "debit", masterKey: "Others" }
];

const CASHBOX_CREDIT_GROUPS: CashBoxGroupConfig[] = [
    { key: "cash_rec", label: "Cash Transfer (Received)", side: "credit", masterKey: "Cash" },
    { key: "bank_rec", label: "Bank Received (Contra)", side: "credit", masterKey: "Bank" },
    { key: "ledger_rec", label: "Ledger Groups (Receipts)", side: "credit", masterKey: "LedgerGrp" },
    { key: "dex_cred", label: "Direct Expenses- Income", side: "credit", masterKey: "DEX" },
    { key: "idex_cred", label: "InDirect Expenses- Income", side: "credit", masterKey: "IDEX" },
    { key: "others_cred", label: "Others", side: "credit", masterKey: "Others" }
];

/* ================= GLOBAL EXPORT FORMATTING HELPERS ================= */

/**
 * Checks if a string looks like an ISO date or if column key indicates date.
 * Formats as "DD-MM-YYYY" or "DD-MM-YYYY h:mm A" (12-hour format).
 */
export const formatExportDate = (val: any, colKey?: string): string | null => {
    if (val === undefined || val === null || val === "") return null;
    if (typeof val !== "string" && !(val instanceof Date)) return null;

    const str = String(val).trim();
    // Match ISO formats like YYYY-MM-DD, YYYY-MM-DDTHH:mm:ss, YYYY-MM-DDTHH:mm:ss.sssZ, etc.
    const isoDateRegex = /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
    const isDateCol = colKey && /(?:date|created_on|created_at|updated_on|updated_at|do_date|ledger_date|payment_date|inv_date|invoice_date)/i.test(colKey);

    if (isoDateRegex.test(str) || (isDateCol && dayjs(str).isValid())) {
        const d = dayjs(str);
        if (!d.isValid()) return str;

        // If time is present and not 00:00:00, format in 12-hour format with AM/PM, else date only
        const hasTime = (str.includes("T") || /\s\d{2}:\d{2}/.test(str)) && !/[T\s]00:00:00/.test(str);
        return hasTime ? d.format("DD-MM-YYYY h:mm A") : d.format("DD-MM-YYYY");
    }
    return null;
};

/**
 * Cleans corrupted / legacy non-Unicode glyphs and symbols from any text field (item name, staff/transport, retailer, etc.).
 * Fallbacks to cleaner fields if current value contains corrupted legacy glyphs.
 * NOTE: Tamil Unicode characters (range \u0B80-\u0BFF) are fully preserved.
 */
export const cleanExportText = (val: any, colKey?: string, row?: any): string => {
    if (val === undefined || val === null) return "";
    let str = String(val).trim();
    if (!str) return "";

    // If key is related to item/product name and row has a cleaner fallback
    const isItemCol = colKey && /(?:item_name|product_name|pos_item_name|stock_item)/i.test(colKey);
    if (isItemCol && row) {
        // Only consider garbled if it contains specific legacy corruption symbols, NOT Tamil characters
        const hasGarble = /[•*µÆ¿©®™§¶±×÷=≠~]/.test(str);
        if (hasGarble) {
            const cleanerCandidate = row.Product_Name || row.Stock_Item || row.Item_Name || row.Item_Name_Modified;
            if (cleanerCandidate && typeof cleanerCandidate === "string" && cleanerCandidate.trim()) {
                const alt = cleanerCandidate.trim();
                if (!/[•*µÆ¿©®™§¶±×÷≠]/.test(alt)) {
                    str = alt;
                }
            }
        }
    }

    // Clean rogue legacy font encoding characters across ALL columns and reports
    // Characters like •, *, µ, Æ, ¿, ©, ®, ™, §, ¶, ±, ×, ÷, ¢, £, ¥, ¬, ¦, «, », etc.
    // Tamil characters (\u0B80-\u0BFF) are strictly kept intact!
    str = str
        .replace(/[•*µÆ¿©®™§¶±×÷≠¢£¥¬¦«»]/g, " ")
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, "")
        .replace(/\s*=\s*/g, " ")
        .replace(/\s{2,}/g, " ")
        .trim();

    return str;
};

/**
 * Computes dynamic column widths and styles for PDF autoTable to guarantee:
 * 1. The table NEVER exceeds the page width (297mm landscape - 20mm margins = 277mm printable).
 * 2. Columns with extensive content (like Retailer/Party, Product, Staff/Transport, Narration)
 *    are assigned sufficient width and wrap onto 2-3 lines (`overflow: 'linebreak'`).
 * 3. The last column is never clipped or pushed off the page edge.
 */
export const getDynamicTableStyles = (
    headers: string[],
    colConfigs: Array<{ key?: string; label?: string }>,
    printableWidth: number = 277
) => {
    const totalCols = headers.length; // includes S.No
    // Enhanced font size and cell padding for clearer, sharper Tamil and English rendering
    const pdfFontSize = totalCols > 15 ? 8.5 : totalCols > 12 ? 9.5 : totalCols > 9 ? 10.5 : 12;
    const cellPad = totalCols > 15 ? 1.2 : totalCols > 12 ? 1.6 : 2.2;

    // Relative weight calculation
    const weights: number[] = [0.8]; // S.No index 0

    colConfigs.forEach((c) => {
        const k = String(c.key || c.label || "").toLowerCase();
        if (/(?:s_no|sno|idx)/.test(k)) {
            weights.push(0.8);
        } else if (/(?:date|do_date|created_on|inv_date|invoice_date|ledger_date)/.test(k)) {
            weights.push(1.4);
        } else if (/(?:bags|qty|quantity|rate|billedrate|itemrate|amount|total|diff)/.test(k)) {
            weights.push(1.1);
        } else if (/(?:trip_no|status|uom|follow_up)/.test(k)) {
            weights.push(1.2);
        } else if (/(?:do_inv_no|invoice_no|inv_no)/.test(k)) {
            weights.push(2.0);
        } else if (/(?:vouchertypeget|voucher_type|branch)/.test(k)) {
            weights.push(1.8);
        } else if (/(?:godown|godown_name)/.test(k)) {
            weights.push(1.8);
        } else if (/(?:staff_load|loadman|load_man)/.test(k)) {
            weights.push(2.2);
        } else if (/(?:staff_transport|transport)/.test(k)) {
            weights.push(4.2); // Sufficient width to prevent truncation and allow 2-3 line wrapping
        } else if (/(?:retailer|retailernameget|party|party_name|narration)/.test(k)) {
            weights.push(4.0); // Wide columns that wrap across 2-3 lines
        } else if (/(?:product_name|pos_item_name|item_name|stock_item)/.test(k)) {
            weights.push(4.5); // Ample space for Tamil script item names
        } else if (/(?:staff_)/.test(k)) {
            weights.push(3.0);
        } else {
            weights.push(2.2);
        }
    });

    const sumWeights = weights.reduce((a, b) => a + b, 0);
    const columnStyles: Record<number, { cellWidth: number; halign?: "left" | "center" | "right" }> = {};

    // Distribute printableWidth precisely across all columns
    weights.forEach((w, idx) => {
        const widthMm = (w / sumWeights) * printableWidth;
        const colCfg = idx > 0 ? colConfigs[idx - 1] : null;
        let halign: "left" | "center" | "right" = "left";

        if (idx === 0) {
            halign = "center";
        } else if (colCfg) {
            const k = String(colCfg.key || colCfg.label || "").toLowerCase();
            if (/(?:date|do_date|created_on|trip_no)/.test(k)) {
                halign = "center";
            } else if (/(?:bags|qty|quantity|amount|rate|value|total|balance|bal)/.test(k)) {
                halign = "right";
            }
        }

        columnStyles[idx] = {
            cellWidth: widthMm,
            halign,
        };
    });

    return { pdfFontSize, cellPad, columnStyles };
};

/**
 * Universal cell formatter for table exports (PDF & Excel)
 */
export const formatExportCellValue = (val: any, colKey: string, row: any, forPdf: boolean = false): any => {
    if (val === undefined || val === null || val === "") return "";

    // 1. Date formatting
    const formattedDate = formatExportDate(val, colKey);
    if (formattedDate !== null) return formattedDate;

    // 2. Numeric formatting (single digit after decimal)
    if (typeof val === "number") {
        return forPdf ? val.toFixed(1) : Number(val.toFixed(1));
    }
    const num = Number(val);
    const isNumCol = /(?:rate|qty|quantity|amount|total|value|balance|bal|cogs|margin|percent|pct|bags)/i.test(colKey);
    if (!isNaN(num) && typeof val !== "boolean" && isNumCol) {
        return forPdf ? num.toFixed(1) : Number(num.toFixed(1));
    }

    // 3. Text cleaning
    return cleanExportText(val, colKey, row);
};

const styleCashBoxWorksheet = (ws: XLSX.WorkSheet) => {
    if (!ws || !ws["!ref"]) return;
    const range = XLSX.utils.decode_range(ws["!ref"]);

    const borderStyle = {
        top: { style: "thin", color: { rgb: "CFCFCF" } },
        bottom: { style: "thin", color: { rgb: "CFCFCF" } },
        left: { style: "thin", color: { rgb: "CFCFCF" } },
        right: { style: "thin", color: { rgb: "CFCFCF" } }
    };

    for (let R = range.s.r; R <= range.e.r; ++R) {
        const particularsCellDebit = ws[XLSX.utils.encode_cell({ r: R, c: 0 })];
        const particularsCellCredit = ws[XLSX.utils.encode_cell({ r: R, c: 2 })];

        const particularsValDebit = particularsCellDebit ? String(particularsCellDebit.v || "").trim() : "";
        const particularsValCredit = particularsCellCredit ? String(particularsCellCredit.v || "").trim() : "";

        for (let C = range.s.c; C <= range.e.c; ++C) {
            const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
            const cell = ws[cellAddress];
            if (!cell) continue;

            cell.s = cell.s || {};
            cell.s.font = { name: "prosans", sz: 10, color: { rgb: "000000" } };
            cell.s.border = borderStyle;

            if (R === 0) {
                cell.s.font = { name: "prosans", sz: 12, bold: true, color: { rgb: "000000" } };
                cell.s.fill = { fgColor: { rgb: EXCEL_FILL_HEADER } };
                cell.s.alignment = { horizontal: "center", vertical: "center" };
            } else if (R === 2) {
                cell.s.font = { name: "prosans", sz: 10.5, bold: true, color: { rgb: "000000" } };
                cell.s.fill = { fgColor: { rgb: EXCEL_FILL_HEADER } };
                cell.s.alignment = { horizontal: "center", vertical: "center" };
            } else {
                const isDebitOpeningOrClosing = particularsValDebit === "Opening Balance" || particularsValDebit === "Closing Balance";
                const isCreditOpeningOrClosing = particularsValCredit === "Opening Balance" || particularsValCredit === "Closing Balance";
                const isDebitGroupHeader = CASHBOX_DEBIT_GROUPS.some(g => g.label === particularsValDebit);
                const isCreditGroupHeader = CASHBOX_CREDIT_GROUPS.some(g => g.label === particularsValCredit);

                if (isDebitOpeningOrClosing || isCreditOpeningOrClosing) {
                    cell.s.font = { name: "prosans", sz: 10.5, bold: true, color: { rgb: "000000" } };
                    cell.s.fill = { fgColor: { rgb: EXCEL_FILL_TOTAL } };
                } else if (isDebitGroupHeader || isCreditGroupHeader) {
                    cell.s.font = { name: "prosans", sz: 10.5, bold: true, color: { rgb: "1E3A8A" } };
                    cell.s.fill = { fgColor: { rgb: EXCEL_FILL_GROUP_L1 } };
                }

                if (C === 1 || C === 3) {
                    cell.s.alignment = { horizontal: "right" };
                    if (typeof cell.v === "number") {
                        cell.s.numFmt = "₹#,##0.00";
                    }
                }
            }
        }
    }
};

const parseCashBoxData = (reportData: any) => {
    if (!reportData) return null;
    const obList = reportData.OB || [];
    const allCashAccIds = new Set((reportData.Cash || []).map((acc: any) => String(acc.Acc_Id).trim()));
    const allTx = reportData.Data1 || [];

    const cashInvoiceKeys = new Set<string>();
    allTx.forEach((tx: any) => {
        const isCreditCash = tx.Credit_Ac_Id && allCashAccIds.has(String(tx.Credit_Ac_Id).trim());
        const isDebitCash = tx.Debit_Ac_Id && allCashAccIds.has(String(tx.Debit_Ac_Id).trim());
        if (isCreditCash || isDebitCash) {
            const key = tx.invoice_no || tx.Trans_Id || "";
            if (key) cashInvoiceKeys.add(key);
        }
    });

    const cleanTx = allTx.filter((tx: any) => {
        const key = tx.invoice_no || tx.Trans_Id || "";
        return key && cashInvoiceKeys.has(key);
    });

    const matchingOpposingAccIds = new Set<string>();
    const nonCashAccIds = new Set<string>();

    (reportData.LedgerGrp || []).forEach((acc: any) => nonCashAccIds.add(String(acc.Acc_Id)));
    (reportData.DEX || []).forEach((acc: any) => nonCashAccIds.add(String(acc.Acc_Id)));
    (reportData.IDEX || []).forEach((acc: any) => nonCashAccIds.add(String(acc.Acc_Id)));

    cleanTx.forEach((tx: any) => {
        const isDebitCash = tx.Debit_Ac_Id && allCashAccIds.has(String(tx.Debit_Ac_Id));
        const isCreditCash = tx.Credit_Ac_Id && allCashAccIds.has(String(tx.Credit_Ac_Id));
        if (isDebitCash && tx.Credit_Ac_Id) matchingOpposingAccIds.add(String(tx.Credit_Ac_Id));
        if (isCreditCash && tx.Debit_Ac_Id) matchingOpposingAccIds.add(String(tx.Debit_Ac_Id));
    });

    const masterMap: Record<string, any[]> = {
        Cash: reportData.Cash || [],
        Bank: (reportData.Bank || []).filter((acc: any) => matchingOpposingAccIds.has(String(acc.Acc_Id)) && !allCashAccIds.has(String(acc.Acc_Id))),
        LedgerGrp: (reportData.LedgerGrp || []).filter((acc: any) => matchingOpposingAccIds.has(String(acc.Acc_Id)) && !allCashAccIds.has(String(acc.Acc_Id))),
        DEX: (reportData.DEX || []).filter((acc: any) => matchingOpposingAccIds.has(String(acc.Acc_Id)) && !allCashAccIds.has(String(acc.Acc_Id))),
        IDEX: (reportData.IDEX || []).filter((acc: any) => matchingOpposingAccIds.has(String(acc.Acc_Id)) && !allCashAccIds.has(String(acc.Acc_Id))),
        Others: []
    };

    let opening = 0;
    obList.forEach((ob: any) => {
        opening += Number(ob.OB_Amount) || 0;
    });

    const getGroupData = (config: CashBoxGroupConfig) => {
        const masters = masterMap[config.masterKey] || [];
        const masterIds = new Set(masters.map((m: any) => String(m.Acc_Id).trim()));

        const matched = cleanTx.filter((tx: any) => {
            if (config.masterKey === "Cash") {
                if (config.side === "debit") {
                    return tx.Credit_Ac_Id && allCashAccIds.has(String(tx.Credit_Ac_Id).trim());
                } else {
                    return tx.Debit_Ac_Id && allCashAccIds.has(String(tx.Debit_Ac_Id).trim());
                }
            }
            if (config.side === "debit") {
                return tx.Debit_Ac_Id && masterIds.has(String(tx.Debit_Ac_Id).trim());
            } else {
                return tx.Credit_Ac_Id && masterIds.has(String(tx.Credit_Ac_Id).trim());
            }
        });

        const subLedgerMap: Record<string, { accId: string; name: string; amount: number }> = {};
        matched.forEach((tx: any) => {
            const accId = config.side === "debit" ? String(tx.Debit_Ac_Id).trim() : String(tx.Credit_Ac_Id).trim();
            const amount = Number(config.side === "debit" ? tx.Dr_Amount : tx.Cr_Amount) || 0;

            if (!subLedgerMap[accId]) {
                const allLists = [
                    ...(reportData.Cash || []),
                    ...(reportData.Bank || []),
                    ...(reportData.LedgerGrp || []),
                    ...(reportData.DEX || []),
                    ...(reportData.IDEX || [])
                ];
                const found = allLists.find((m: any) => String(m.Acc_Id).trim() === accId);
                subLedgerMap[accId] = {
                    accId,
                    name: found ? found.Account_name : (tx.Particulars || `Account (${accId})`),
                    amount: 0
                };
            }
            subLedgerMap[accId].amount += amount;
        });

        const subLedgers = Object.values(subLedgerMap)
            .filter((s) => s.amount !== 0)
            .sort((a, b) => b.amount - a.amount);
        const total = subLedgers.reduce((sum, s) => sum + s.amount, 0);
        return { subLedgers, total };
    };

    const debitGroups = CASHBOX_DEBIT_GROUPS.map((grp) => ({ ...grp, ...getGroupData(grp) }));
    const creditGroups = CASHBOX_CREDIT_GROUPS.map((grp) => ({ ...grp, ...getGroupData(grp) }));
    const totalDebits = debitGroups.reduce((sum, g) => sum + g.total, 0);
    const totalCredits = creditGroups.reduce((sum, g) => sum + g.total, 0);

    let closing = 0;
    const clsList = reportData.Cls || [];
    if (clsList.length > 0) {
        let sum = 0;
        clsList.forEach((c: any) => {
            sum += Number(c.CL_Amount) || 0;
        });
        closing = opening + sum;
    } else {
        closing = opening + totalCredits - totalDebits;
    }

    return { debitGroups, creditGroups, opening, closing };
};

/* ================= REPORT CATALOG DEFINITIONS ================= */

const CUSTOM_CATALOG_OVERRIDES: Record<string, Partial<ReportDefinition>> = {
    // 1. RATE MASTER ADMIN
    "/ratemasteradmin": {
        modes: ["Default"],
        exportTypes: ["Standard"],
        fetchData: async ({ to, templateId }) => {
            const res = await RateMasterAdminService.getReport({ Todate: to });
            let data1: any[] = [];
            let data2: any[] = [];
            if (res.data?.success && res.data.data) {
                data1 = (res.data.data.Data1 || []).map((row: any) => {
                    const listRate = Number(row.Rate ?? 0);
                    const minRate = Number(row.Min_Rate ?? 0);
                    const margin = listRate - minRate;
                    const marginPercent = listRate !== 0 ? (margin / listRate) * 100 : 0;
                    return {
                        ...row,
                        Margin: margin,
                        Margin_Percentage: Number(marginPercent.toFixed(2))
                    };
                });
                data2 = res.data.data.Data2 || [];
            }

            // Updated filter matches mapped Product IDs from Data2
            const mappedIds = new Set(data2.map((d: any) => String(d.Product_Id)));
            const filteredRows = data1.filter((r: any) => mappedIds.has(String(r.Product_Id)));

            // Check if template columns, grouping, and aggregationMode apply
            let templateCols: any[] = [];
            let groupingCols: string[] = [];
            let aggregationMode: Record<string, "sum" | "avg"> = {};
            if (templateId && templateId !== "default") {
                try {
                    const tRes = await SettingsService.getReportEditData({ reportId: Number(templateId), typeId: 1 });
                    if (tRes.data?.success && tRes.data.data) {
                        const rawPreset = tRes.data.data.reportInfo?.Preset_Config || tRes.data.data.Preset_Config;
                        if (rawPreset) {
                            try {
                                const dbConfig = typeof rawPreset === "string" ? JSON.parse(rawPreset) : rawPreset;
                                if (dbConfig?.aggregationMode) aggregationMode = dbConfig.aggregationMode;
                            } catch (e) {
                                console.warn("Failed to parse db Preset_Config in RateMasterAdmin export", e);
                            }
                        }
                        if (Object.keys(aggregationMode).length === 0) {
                            const localAgg = localStorage.getItem(`template_aggMode_${templateId}`);
                            if (localAgg) {
                                try { aggregationMode = JSON.parse(localAgg); } catch (e) { /* ignore */ }
                            }
                        }

                        if (tRes.data.data.columns) {
                            templateCols = tRes.data.data.columns
                                .filter((c: any) => c.enabled)
                                .sort((a: any, b: any) => a.order - b.order)
                                .map((c: any) => ({
                                    ...c,
                                    label: resolveParentColumnLabel(c.key, c.label, "/ratemasteradmin"),
                                }));
                            groupingCols = templateCols
                                .filter((c: any) => c.groupBy && c.groupBy > 0)
                                .sort((a: any, b: any) => (a.groupBy || 0) - (b.groupBy || 0))
                                .map((c: any) => c.key);
                        }
                    }
                } catch (e) {
                    console.warn("Could not load template for RateMasterAdmin:", e);
                }
            }

            return {
                type: "rateMasterAdmin",
                title: "Rate Master Admin",
                rows: filteredRows,
                templateCols,
                groupingCols,
                aggregationMode,
                toDate: to
            };
        }
    },

    // 2. EXPENSE REPORT
    "/expense": {
        modes: ["Direct", "Indirect"],
        exportTypes: ["Management", "Normal"],
        fetchData: async ({ from, to, mode }) => {
            const res = await onlinePaymentReportService.getOnlinePaymentReport({ Fromdate: from, Todate: to });
            const mapped = mapExpenseData(
                res.Summary || [],
                res.DirectExpense || [],
                res.IndirectExpense || []
            );
            return {
                type: "expense",
                title: `${mode} Expenses`,
                mode,
                raw: res,
                mapped,
                from,
                to
            };
        }
    },

    // 3. RECIEVABLE PAYABLE
    "/recievablepayable": {
        modes: ["Recievable", "Payable", "Debtors (Receivable)", "Creditors (Payable)"],
        exportTypes: ["Standard"],
        fetchData: async ({ to, mode, templateId }) => {
            // Check if mode is Outstanding Management style (Recievable / Payable / Abstract / Expanded)
            const isOutstandingStyle = mode === "Recievable" || mode === "Payable" || mode === "Abstract" || mode === "Expanded";
            if (isOutstandingStyle) {
                const res = await OutstandingManagementReportService.getRecievablePayableMgt({ Todate: to });
                const list: any[] = Array.isArray(res)
                    ? res
                    : (res.data && Array.isArray(res.data) ? res.data : (res as any)?.data?.data || []);

                const targetCrDr = getTargetCrDrForMode(mode);
                const isRecievable = targetCrDr === "DR";
                const amountColumnTitle = isRecievable ? "Recievable Amt" : "Payable Amt";
                const reportTitle = isRecievable ? "Recievable Payable - Recievable" : "Recievable Payable - Payable";

                let scales: AgingScale[] = [{ id: "s1", from: 0, to: "" }];
                if (templateId && templateId !== "default") {
                    const savedScalesJson = localStorage.getItem(`template_scales_${templateId}`);
                    if (savedScalesJson) {
                        try {
                            const parsed = JSON.parse(savedScalesJson);
                            if (Array.isArray(parsed) && parsed.length > 0) {
                                scales = parsed;
                            }
                        } catch (e) {
                            // ignore
                        }
                    }
                }

                const processedData = buildProcessedOutstandingRows(list, targetCrDr, to, scales);
                const grandTotalAmount = processedData.reduce((acc, row) => acc + (row.Bal_Amount || 0), 0);
                const groupedData = buildOutstandingScaleGroups(processedData, scales);
                const flattenedRows = flattenOutstandingGroups(groupedData, scales);

                return {
                    type: "outstandingManagement",
                    title: reportTitle,
                    amountColumnTitle,
                    grandTotalAmount,
                    flattenedRows,
                    toDate: to
                };
            }

            const isReceivable = mode.toLowerCase().includes("debtor") || mode.toLowerCase().includes("receivable");
            const apiCall = isReceivable
                ? RecievablePayableReportService.getReceivables
                : RecievablePayableReportService.getPayables;

            const res = await apiCall({ Todate: to });
            const rawList = res.data?.data || [];

            const formatted = rawList.map((r: any) => {
                const debit = r.CR_DR === "DR" ? Number(r.Bal_Amount) || 0 : 0;
                const credit = r.CR_DR === "CR" ? Number(r.Bal_Amount) || 0 : 0;
                return {
                    ...r,
                    Debit_Amount: debit,
                    Credit_Amount: credit
                };
            });

            return {
                type: "recievablePayable",
                title: isReceivable ? "Debtors (Receivable) Report" : "Creditors (Payable) Report",
                isReceivable,
                rows: formatted,
                toDate: to
            };
        }
    },

    // 4. CASH BOX
    "/cashbox": {
        modes: ["Abstract", "Expanded"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, mode }) => {
            if (mode === "Abstract") {
                const res = await cashboxService.getCashBoxReport({ Fromdate: from, Todate: to });
                const parsed = parseCashBoxData(res);
                return {
                    type: "cashboxAbstract",
                    title: "Cash Box Transaction",
                    parsed,
                    from,
                    to
                };
            } else {
                const res = await cashboxService.getCashBoxDetailedReport({ Fromdate: from, Todate: to });
                return {
                    type: "cashboxExpanded",
                    title: "Cash Box Detailed Transaction",
                    detailedData: res,
                    from,
                    to
                };
            }
        }
    },

    // 5. ONLINE SALES REPORT
    "/salesreport": {
        modes: ["Abstract", "Expanded"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, mode, templateId }) => {
            const isExp = mode === "Expanded";
            const service = isExp ? OnlineSalesReportItemService.getReportsitem : OnlineSalesReportService.getReports;
            const res = await service({ Fromdate: from, Todate: to });
            const rows = res.data?.data || [];

            let templateCols: any[] = [];
            if (templateId && templateId !== "default") {
                try {
                    const tRes = await SettingsService.getReportEditData({ reportId: Number(templateId), typeId: isExp ? 2 : 1 });
                    if (tRes.data?.success && tRes.data.data?.columns) {
                        templateCols = tRes.data.data.columns.filter((c: any) => c.enabled).sort((a: any, b: any) => a.order - b.order);
                    }
                } catch (e) {
                    console.warn(e);
                }
            }

            return {
                type: "table",
                title: `Online Sales Report (${mode})`,
                rows,
                templateCols: templateCols.length > 0
                    ? templateCols
                    : (isExp
                        ? [
                            { key: "Ledger_Date", label: "Date" },
                            { key: "invoice_no", label: "Invoice" },
                            { key: "Retailer_Name", label: "Customer" },
                            { key: "Product_Name", label: "Product" },
                            { key: "Bill_Qty", label: "Quantity" },
                            { key: "Rate", label: "Rate" },
                            { key: "Total_Invoice_value", label: "Amount" },
                            { key: "Created_on", label: "Created On" },
                        ]
                        : [
                            { key: "Ledger_Date", label: "Date" },
                            { key: "invoice_no", label: "Invoice" },
                            { key: "Retailer_Name", label: "Customer" },
                            { key: "Item_Count", label: "Count" },
                            { key: "Total_Invoice_value", label: "Amount" },
                            { key: "Created_on", label: "Created On" },
                        ]),
                reportRoute: "/salesreport",
            };
        }
    },

    // 5B. SALES EXPENSE DIFF
    "/salesexpensediff": {
        modes: ["Abstract"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, templateId }) => {
            const res = await SalesExpenseDiffService.getOnlineSalesCoolie({
                Fromdate: from,
                Todate: to,
            });
            const datasets = extractOnlineSalesCoolieDatasets(res);
            const { abstractRows: rows } = buildSalesExpenseDiffData(datasets);

            let templateCols: any[] = [];
            if (templateId && templateId !== "default") {
                try {
                    const tRes = await SettingsService.getReportEditData({
                        reportId: Number(templateId),
                        typeId: 1,
                    });
                    if (tRes.data?.success && tRes.data.data?.columns) {
                        templateCols = tRes.data.data.columns
                            .filter((c: any) => c.enabled)
                            .sort((a: any, b: any) => a.order - b.order);
                    }
                } catch (e) {
                    console.warn(e);
                }
            }

            return {
                type: "table",
                title: "Sales Expense Diff",
                rows,
                templateCols: templateCols.length > 0
                    ? templateCols
                    : [
                        { key: "Ledger_Date", label: "Date" },
                        { key: "invoice_no", label: "Invoice" },
                        { key: "Retailer_Name", label: "Customer" },
                        { key: "Item_Count", label: "Count" },
                        { key: "voucher_name", label: "Voucher" },
                        { key: "Total_Invoice_value", label: "Amount" },
                        { key: "Actual_Coolie", label: "Actual Coolie" },
                        { key: "Invoice_Coolie", label: "Invoice Coolie" },
                        { key: "Diff", label: "Diff" },
                        { key: "Narration", label: "Narration" },
                    ],
                reportRoute: "/salesexpensediff",
            };
        }
    },

    // 6. ONLINE SALES REPORT LOL
    "/salesreportlol": {
        modes: ["Abstract", "Expanded"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, mode, templateId }) => {
            const isExp = mode === "Expanded";
            const service = isExp ? onlineSalesReportItemLOLService.getReportsItemLOL : onlineSalesReportLOLService.getReportsLOL;
            const [res, lolRes] = await Promise.all([
                service({ Fromdate: from, Todate: to }),
                lollosColumnsService.getLolColumns().catch(() => ({ data: { data: [] as LolLosColumn[] } })),
            ]);
            const rawRows = res.data?.data || [];
            const lolColumns: LolLosColumn[] = lolRes.data?.data || [];

            let rows = rawRows.map((row: any) => {
                const r = Number(row.Rate) || 0;
                const rm = Number(row.List_Rate ?? row.Rate_Master_Rate ?? row.Rate_Master ?? row.rate_master_rate ?? row.RateMasterRate ?? 0);
                const diff = Number((rm - r).toFixed(2));
                const diffPercent = rm !== 0 ? Number((((rm - r) / rm) * 100).toFixed(2)) : 0;
                return {
                    ...row,
                    Diff: diff,
                    Diff_Percentage: `${diffPercent.toFixed(2)}%`,
                };
            });

            let templateCols: any[] = [];
            let templateName = "";
            let savedRangeFilter: Record<string, [number, number]> | null = null;
            let savedColFilters: Record<string, string[] | undefined> | null = null;
            let savedHideZeroDiff: boolean | null = null;
            let savedDiffFilterMode: string | null = null;

            if (templateId && templateId !== "default") {
                try {
                    const tRes = await SettingsService.getReportEditData({ reportId: Number(templateId), typeId: isExp ? 2 : 1 });
                    if (tRes.data?.success && tRes.data.data) {
                        templateName = tRes.data.data.reportInfo?.Report_Name || "";
                        if (tRes.data.data.columns) {
                            templateCols = tRes.data.data.columns.filter((c: any) => c.enabled).sort((a: any, b: any) => a.order - b.order);
                        }
                        // Check DB Preset_Config
                        const rawPresetConfig = tRes.data.data.reportInfo?.Preset_Config;
                        if (rawPresetConfig) {
                            try {
                                const dbConfig = typeof rawPresetConfig === "string" ? JSON.parse(rawPresetConfig) : rawPresetConfig;
                                if (dbConfig && typeof dbConfig === "object") {
                                    if (dbConfig.diffFilterMode) savedDiffFilterMode = dbConfig.diffFilterMode;
                                    if (dbConfig.hideZeroDiff !== undefined) savedHideZeroDiff = dbConfig.hideZeroDiff;
                                    if (dbConfig.rangeFilter) savedRangeFilter = dbConfig.rangeFilter;
                                    if (dbConfig.columnFilters) savedColFilters = dbConfig.columnFilters;
                                }
                            } catch (e) {
                                console.warn("Failed to parse db Preset_Config in BatchExport", e);
                            }
                        }
                    }
                } catch (e) {
                    console.warn(e);
                }

                // Fallback to localStorage if not loaded from database
                if (!savedRangeFilter) {
                    const rfJson = localStorage.getItem(`template_rangeFilter_${templateId}`);
                    if (rfJson) {
                        try { savedRangeFilter = JSON.parse(rfJson); } catch (e) { /* ignore */ }
                    }
                }

                if (!savedColFilters) {
                    const cfJson = localStorage.getItem(`template_colFilters_${templateId}`);
                    if (cfJson) {
                        try { savedColFilters = JSON.parse(cfJson); } catch (e) { /* ignore */ }
                    }
                }

                if (!savedDiffFilterMode) {
                    savedDiffFilterMode = localStorage.getItem(`template_diffFilterMode_${templateId}`);
                }
                if (savedHideZeroDiff === null) {
                    const hz = localStorage.getItem(`template_hideZeroDiff_${templateId}`);
                    if (hz !== null) {
                        savedHideZeroDiff = hz === "true";
                    }
                }
            }

            // Apply column categorical filters if saved in template
            if (savedColFilters) {
                rows = rows.filter((row: any) => {
                    for (const [key, values] of Object.entries(savedColFilters!)) {
                        if (values === undefined || !Array.isArray(values) || values.length === 0) continue;
                        const rawVal = row[key];
                        const formattedVal = key === "Created_on"
                            ? (rawVal ? dayjs(rawVal).format("DD/MM/YYYY HH:mm") : "-")
                            : key === "Ledger_Date"
                                ? (rawVal ? dayjs(rawVal).format("DD/MM/YYYY") : "-")
                                : String(rawVal ?? "");
                        const match = values.some((v: any) => {
                            const target = String(v ?? "").trim();
                            return target === formattedVal.trim() || target === String(rawVal ?? "").trim();
                        });
                        if (!match) return false;
                    }
                    return true;
                });
            }

            // Apply numerical range filters (scaling filters) if saved in template
            if (savedRangeFilter) {
                for (const [key, range] of Object.entries(savedRangeFilter)) {
                    if (range && Array.isArray(range)) {
                        rows = rows.filter((r: any) => {
                            const val = Number(r[key]);
                            return isNaN(val) || (val >= range[0] && val <= range[1]);
                        });
                    }
                }
            }

            // Apply Diff filter:
            // 1. If diffFilterMode === "outlier_2" or template name is "Rate Check" / mentions outlier:
            //    Filter only items with differences below -2 and above +2 (Diff < -2 or Diff > 2)
            // 2. Else if diffFilterMode === "non_zero" or hideZeroDiff === true or template name contains "diff":
            //    Filter out 0 Diff rows (Diff !== 0)
            const isRateCheck = templateName.toLowerCase().includes("rate check");
            const isDiffOutlier = savedDiffFilterMode === "outlier_2" || isRateCheck;

            if (isDiffOutlier) {
                // Show only items with differences of below -2 and above +2
                rows = rows.filter((r: any) => {
                    const d = Number(r.Diff || 0);
                    return d < -2 || d > 2;
                });
            } else {
                const shouldFilterZeroDiff = savedHideZeroDiff === true ||
                    savedDiffFilterMode === "non_zero" ||
                    templateName.toLowerCase().includes("diff") ||
                    (savedRangeFilter !== null && "Diff" in savedRangeFilter);

                if (shouldFilterZeroDiff) {
                    rows = rows.filter((r: any) => r.Diff !== 0 && Number(r.Diff) !== 0);
                }
            }

            return {
                type: "table",
                title: `Online Sales Report LOL (${mode})`,
                rows,
                templateCols: templateCols.length > 0
                    ? templateCols
                    : (isExp
                        ? [
                            { key: "Ledger_Date", label: resolveParentColumnLabel("Ledger_Date", undefined, "/salesreportlol", lolColumns) },
                            { key: "invoice_no", label: resolveParentColumnLabel("invoice_no", undefined, "/salesreportlol", lolColumns) },
                            { key: "Retailer_Name", label: resolveParentColumnLabel("Retailer_Name", undefined, "/salesreportlol", lolColumns) },
                            { key: "Product_Name", label: resolveParentColumnLabel("Product_Name", undefined, "/salesreportlol", lolColumns) },
                            { key: "Bill_Qty", label: resolveParentColumnLabel("Bill_Qty", undefined, "/salesreportlol", lolColumns) },
                            { key: "Rate", label: resolveParentColumnLabel("Rate", undefined, "/salesreportlol", lolColumns) },
                            { key: "Amount", label: resolveParentColumnLabel("Amount", undefined, "/salesreportlol", lolColumns) },
                        ]
                        : [
                            { key: "Ledger_Date", label: resolveParentColumnLabel("Ledger_Date", undefined, "/salesreportlol", lolColumns) },
                            { key: "invoice_no", label: resolveParentColumnLabel("invoice_no", undefined, "/salesreportlol", lolColumns) },
                            { key: "Retailer_Name", label: resolveParentColumnLabel("Retailer_Name", undefined, "/salesreportlol", lolColumns) },
                            { key: "Item_Count", label: resolveParentColumnLabel("Item_Count", undefined, "/salesreportlol", lolColumns) },
                            { key: "Total_Invoice_value", label: resolveParentColumnLabel("Total_Invoice_value", undefined, "/salesreportlol", lolColumns) },
                        ]),
                reportRoute: "/salesreportlol",
                lolColumns,
            };
        }
    },

    // 7. ONLINE PUR REPORT
    "/purchasereport": {
        modes: ["Abstract", "Expanded"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, mode, templateId }) => {
            const isExp = mode === "Expanded";
            const service = isExp ? OnlinePurchaseReportItemService.getReportsitem : OnlinePurchaseReportService.getReports;
            const res = await service({ Fromdate: from, Todate: to });
            const rows = res.data?.data || [];

            let templateCols: any[] = [];
            if (templateId && templateId !== "default") {
                try {
                    const tRes = await SettingsService.getReportEditData({ reportId: Number(templateId), typeId: isExp ? 2 : 1 });
                    if (tRes.data?.success && tRes.data.data?.columns) {
                        templateCols = tRes.data.data.columns.filter((c: any) => c.enabled).sort((a: any, b: any) => a.order - b.order);
                    }
                } catch (e) {
                    console.warn(e);
                }
            }

            return {
                type: "table",
                title: `Online Purchase Report (${mode})`,
                rows,
                templateCols: templateCols.length > 0
                    ? templateCols
                    : (isExp
                        ? [
                            { key: "Ledger_Date", label: "Date" },
                            { key: "invoice_no", label: "Invoice" },
                            { key: "Retailer_Name", label: "Customer" },
                            { key: "Product_Name", label: "Product" },
                            { key: "Bill_Qty", label: "Quantity" },
                            { key: "Rate", label: "Rate" },
                            { key: "Total_Invoice_value", label: "Amount" },
                        ]
                        : [
                            { key: "Ledger_Date", label: "Date" },
                            { key: "invoice_no", label: "Invoice" },
                            { key: "Retailer_Name", label: "Customer" },
                            { key: "Item_Count", label: "Count" },
                            { key: "Total_Invoice_value", label: "Amount" },
                        ]),
                reportRoute: "/purchasereport",
            };
        }
    },

    // 8. SALES ANALYTICS (SALES REPORT LR)
    "/salesreportlr": {
        modes: ["Abstract", "Expanded"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, mode }) => {
            const isExp = mode === "Expanded";
            const service = isExp ? SalesReportItemService.getReports : SalesReportLedgerService.getReports;
            const res = await service({ Fromdate: from, Todate: to });
            return { type: "table", title: `Sales Analytics (${mode})`, rows: res.data?.data || [] };
        }
    },

    // 9. OUTSTANDING MANAGEMENT
    "/outstandingmanagement": {
        modes: ["Recievable", "Payable"],
        exportTypes: ["Standard"],
        fetchData: async ({ to, mode, templateId }) => {
            const res = await OutstandingManagementReportService.getRecievablePayableMgt({ Todate: to });
            const list: any[] = Array.isArray(res)
                ? res
                : (res.data && Array.isArray(res.data) ? res.data : (res as any)?.data?.data || []);

            const targetCrDr = getTargetCrDrForMode(mode);
            const isRecievable = targetCrDr === "DR";
            const amountColumnTitle = isRecievable ? "Recievable Amt" : "Payable Amt";
            const reportTitle = isRecievable ? "Outstanding Management - Receivable" : "Outstanding Management - Payable";

            // Load scales (default 0 to MAX, or from template)
            let scales: AgingScale[] = [{ id: "s1", from: 0, to: "" }];
            if (templateId && templateId !== "default") {
                const savedScalesJson = localStorage.getItem(`template_scales_${templateId}`);
                if (savedScalesJson) {
                    try {
                        const parsed = JSON.parse(savedScalesJson);
                        if (Array.isArray(parsed) && parsed.length > 0) {
                            scales = parsed;
                        }
                    } catch (e) {
                        // ignore
                    }
                }
                if (scales.length === 1 && scales[0].to === "") {
                    try {
                        const tRes = await SettingsService.getReportEditData({ reportId: Number(templateId), typeId: 1 });
                        const templateCols = tRes.data?.data?.columns || [];
                        const scaleCols = templateCols.filter((c: any) => c.key && c.key.startsWith("SCALE_"));
                        if (scaleCols.length > 0) {
                            scales = scaleCols.map((c: any, sIdx: number) => {
                                const parts = c.key.replace("SCALE_", "").split("_");
                                return {
                                    id: `s-${sIdx + 1}`,
                                    from: parts[0] === "" ? 0 : Number(parts[0]),
                                    to: parts[1] === "" || parts[1] === "MAX" ? "" : Number(parts[1])
                                };
                            });
                        }
                    } catch (e) {
                        // ignore
                    }
                }
            }

            const processedData = buildProcessedOutstandingRows(list, targetCrDr, to, scales);
            const grandTotalAmount = processedData.reduce((acc, row) => acc + (row.Bal_Amount || 0), 0);
            const groupedData = buildOutstandingScaleGroups(processedData, scales);
            const flattenedRows = flattenOutstandingGroups(groupedData, scales);

            return {
                type: "outstandingManagement",
                title: reportTitle,
                amountColumnTitle,
                grandTotalAmount,
                flattenedRows,
                toDate: to
            };
        }
    },

    // 10. SALE ORDER REPORT
    "/saleorder": {
        modes: ["Abstract", "Expanded"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, mode }) => {
            const isExp = mode === "Expanded";
            const service = isExp ? SaleOrderReportItem.getSaleOrderItem : SaleOrderReport.getSaleOrder;
            const res = await service({ Fromdate: from, Todate: to });
            const rows = res.data?.data?.data || res.data?.data || [];
            return { type: "table", title: `Sale Order Report (${mode})`, rows: Array.isArray(rows) ? rows : [] };
        }
    },

    // 11. PENDING SALE ORDER
    "/pendingsaleorder": {
        modes: ["Abstract", "Expanded"],
        exportTypes: ["Standard"],
        fetchData: async ({ to, mode }) => {
            const isExp = mode === "Expanded";
            const service = isExp ? PendingSaleOrderItemReport.getPendingSaleOrderItem : PendingSaleOrderReport.getPendingSaleOrder;
            const res = await service({ Todate: to });
            const rows = res.data?.data?.data || res.data?.data || [];
            return { type: "table", title: `Pending Sale Order (${mode})`, rows: Array.isArray(rows) ? rows : [] };
        }
    },

    // 12. PURCHASE ORDER
    "/purchaseorder": {
        modes: ["Abstract", "Expanded"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, mode }) => {
            const isExp = mode === "Expanded";
            const service = isExp ? PurchaseOrderReportItem.getPurchaseOrderItem : PurchaseOrderReport.getPurchaseOrder;
            const res = await service({ Fromdate: from, Todate: to });
            const rows = res.data?.data?.data || res.data?.data || [];
            return { type: "table", title: `Purchase Order Report (${mode})`, rows: Array.isArray(rows) ? rows : [] };
        }
    },

    // 12B. PENDING PURCHASE ORDER
    "/pendingpurchaseorder": {
        modes: ["Abstract", "Expanded"],
        exportTypes: ["Standard"],
        fetchData: async ({ to, mode, templateId }) => {
            const isExp = mode === "Expanded";
            const monthStart = dayjs().startOf("month").format("YYYY-MM-DD");
            const res = await PendingPurchaseOrderReportService.getPendingPurchaseOrder({
                Fromdate: monthStart,
                Todate: to,
            });
            const rawPayload = res.data?.data as any;
            const apiRowsRaw = Array.isArray(rawPayload?.data)
                ? rawPayload.data
                : Array.isArray(rawPayload)
                    ? rawPayload
                    : [];

            const isPendingItem = (it: any) => {
                const ordered = Number(it?.Bill_Qty ?? 0);
                const arrived = Number(it?.inwardQuantity ?? 0);
                const pendingInward =
                    it?.pendingInwardQty !== undefined && it?.pendingInwardQty !== null
                        ? Number(it.pendingInwardQty)
                        : ordered - arrived;
                return arrived < ordered || pendingInward > 0;
            };

            const isPendingPO = (po: any) => {
                if (String(po?.statusGet ?? "").trim().toLowerCase() === "nill") return false;
                const products = Array.isArray(po?.Products_List) ? po.Products_List : [];
                if (products.length > 0) return products.some(isPendingItem);
                const tripStatus = String(po?.tripStatusGet ?? "").trim().toLowerCase();
                return tripStatus ? tripStatus !== "completed" : true;
            };

            const normalizePoRow = (row: any) => {
                const {
                    Products_List,
                    Staff_Involved_List,
                    ConvertedInvoice,
                    tripDetails,
                    tripMappings,
                    parameters,
                    tripAssigned,
                    ...rest
                } = row;
                return {
                    ...rest,
                    invoice_no: row.invoice_no ?? row.Po_Inv_No ?? row.PO_No ?? row.PO_Id,
                    Ledger_Date: row.Po_Date ?? row.PO_Date ?? row.Ledger_Date ?? row.Po_Inv_Date ?? row.Order_Date,
                    Product_Name: row.Product_Name ?? row.Item_Name,
                    Bal_Qty: row.Bal_Qty ?? row.pendingInwardQty ?? row.pendingInvoiceWeight,
                };
            };

            const pendingOrders = apiRowsRaw.filter(isPendingPO);
            let rows: any[] = [];
            if (isExp) {
                pendingOrders.forEach((po: any) => {
                    const products = (Array.isArray(po.Products_List) ? po.Products_List : []).filter(isPendingItem);
                    products.forEach((item: any) => {
                        rows.push(normalizePoRow({ ...po, ...item }));
                    });
                });
            } else {
                rows = pendingOrders.map((po: any) => {
                    const cnt = Array.isArray(po.Products_List)
                        ? po.Products_List.filter(isPendingItem).length
                        : (po.itemCount ?? po.Item_Count ?? 0);
                    return {
                        ...normalizePoRow(po),
                        itemCount: cnt,
                        Item_Count: cnt,
                    };
                });
            }

            let templateCols: any[] = [];
            if (templateId && templateId !== "default") {
                try {
                    const tRes = await SettingsService.getReportEditData({
                        reportId: Number(templateId),
                        typeId: isExp ? 2 : 1,
                    });
                    if (tRes.data?.success && tRes.data.data?.columns) {
                        templateCols = tRes.data.data.columns
                            .filter((c: any) => c.enabled)
                            .sort((a: any, b: any) => a.order - b.order);
                    }
                } catch (e) {
                    console.warn(e);
                }
            }

            return {
                type: "table",
                title: `Pending Purchase Order (${mode})`,
                rows,
                templateCols: templateCols.length > 0
                    ? templateCols
                    : (isExp
                        ? [
                            { key: "Ledger_Date", label: "Ledger Date" },
                            { key: "invoice_no", label: "Invoice No" },
                            { key: "Product_Name", label: "Product Name" },
                            { key: "Bill_Qty", label: "Bill Qty" },
                            { key: "Rate", label: "Rate" },
                            { key: "Amount", label: "Amount" },
                            { key: "Retailer_Name", label: "Retailer Name" },
                        ]
                        : [
                            { key: "Ledger_Date", label: "Ledger Date" },
                            { key: "invoice_no", label: "Invoice No" },
                            { key: "Retailer_Name", label: "Retailer Name" },
                            { key: "Item_Count", label: "Item Count" },
                            { key: "Total_Invoice_value", label: "Total Invoice Value" },
                        ]),
                reportRoute: "/pendingpurchaseorder",
            };
        }
    },

    // 13. BANK ABSTRACT
    "/bankabstract": {
        modes: ["Abstract", "Expanded"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, mode }) => {
            if (mode === "Abstract") {
                const res = await bankboxService.getBankBoxReport({ Fromdate: from, Todate: to });
                const parsed = parseCashBoxData(res);
                return { type: "cashboxAbstract", title: "Bank Box Transaction", parsed, from, to };
            } else {
                const res = await bankboxService.getBankBoxDetailedReport({ Fromdate: from, Todate: to });
                return { type: "cashboxExpanded", title: "Bank Box Detailed Transaction", detailedData: res, from, to };
            }
        }
    },

    // 14. DAY ABSTRACT
    "/dayabstract": {
        modes: ["Abstract"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to }) => {
            const res = await DayAbstractReportService.getDayAbstractReport({ Fromdate: from, Todate: to });
            const list = res.Data3 || [];
            return { type: "table", title: "Day Abstract Report", rows: list };
        }
    },

    // 15. STOCK ABSTRACT
    "/stockabstract": {
        modes: ["Abstract"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to }) => {
            const res = await StockAbstractReportService.getStockAbstractReport({ Fromdate: from, Todate: to });
            const list = res.Data4 || [];
            return { type: "table", title: "Stock Abstract Report", rows: list };
        }
    },

    // 16. STOCK VALUE
    "/stockvalue": {
        modes: ["Itemwise", "Godownwise"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, mode, templateId }) => {
            const isGodown = mode === "Godownwise" || mode === "Expanded";
            const reportNameParam = isGodown ? "StockValue-Godown" : "StockValue";

            let templateCfg: Partial<StockValuePresetConfig> | null = null;
            if (templateId && templateId !== "default") {
                try {
                    const tRes = await SettingsService.getReportEditData({
                        reportId: Number(templateId),
                        typeId: isGodown ? 2 : 1,
                    });
                    const dataObj = tRes.data?.data || {};
                    let rawPreset =
                        dataObj.reportInfo?.Preset_Config ??
                        dataObj.Preset_Config ??
                        dataObj.reportInfo?.presetConfig ??
                        dataObj.presetConfig;

                    if (!rawPreset) {
                        const altRes = await SettingsService.getReportEditData({
                            reportId: Number(templateId),
                            typeId: isGodown ? 1 : 2,
                        });
                        const altData = altRes.data?.data || {};
                        rawPreset =
                            altData.reportInfo?.Preset_Config ??
                            altData.Preset_Config ??
                            altData.reportInfo?.presetConfig ??
                            altData.presetConfig;
                    }

                    if (rawPreset) {
                        try {
                            templateCfg =
                                typeof rawPreset === "string"
                                    ? JSON.parse(rawPreset)
                                    : rawPreset;
                        } catch (e) {
                            console.warn("Failed to parse StockValue Preset_Config in BatchExport", e);
                        }
                    }
                } catch (e) {
                    console.warn("Could not load StockValue template in BatchExport:", e);
                }
            }

            const selectedFilters = templateCfg?.selectedFilters || {};
            const selectedLevel2ByType = templateCfg?.selectedLevel2ByType || {};
            const stockFilter = templateCfg?.stockFilter || "hasValues";
            const nameFilter = templateCfg?.nameFilter;
            const rangeFilter = templateCfg?.rangeFilter;
            const sortConfig = templateCfg?.sortConfig || null;

            const cfgRes = await stockGroupingService
                .getGroupingConfig(reportNameParam)
                .catch(() => ({ data: { data: [] as any[] } }));
            const cfg = cfgRes.data?.data || [];

            const groupConfig = cfg
                .filter((g: any) => g.isGroupFilter)
                .sort((a: any, b: any) => (a.Level_Id ?? 0) - (b.Level_Id ?? 0));

            const filtersOnly = cfg.filter((g: any) => g.isGroupFilter === false);
            const filterLevels: Record<number, any[]> = {};
            filtersOnly.forEach((f: any) => {
                const lvl = f.FilterLevel || 1;
                if (!filterLevels[lvl]) filterLevels[lvl] = [];
                filterLevels[lvl].push(f);
            });

            const lvl2 = cfg.filter((g: any) => g.FilterLevel === 2 && g.isGroupFilter === false);
            const level2Meta = lvl2
                .filter((l: any) => l.filterType)
                .map((l: any) => ({
                    columnName: l.columnName,
                    type: Number(l.filterType),
                }));
            const level2TypeOrder = Array.from(new Set(level2Meta.map((m: any) => m.type))).sort(
                (a: number, b: number) => a - b
            );

            const payload: any = {
                Fromdate: from,
                Todate: to,
            };

            let rawRows: any[] = [];
            if (!isGodown) {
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
                rawRows = res.data?.data || [];
            } else {
                const godownFilter = (filterLevels[1] || []).find(
                    (f: any) => f.columnName === "Godown_Id" || f.columnName === "Godown_Name"
                );
                const godownId =
                    selectedFilters["Godown_Id"] ||
                    selectedFilters["Godown_Name"] ||
                    (godownFilter ? selectedFilters[godownFilter.columnName] : undefined);

                if (godownId && (!Array.isArray(godownId) || godownId.length > 0)) {
                    const resolvedGodownId = Array.isArray(godownId) ? godownId[0] : godownId;
                    payload.Godown_Id = resolvedGodownId;
                    payload.godown_Id = resolvedGodownId;
                }

                const res = await godownwisestockvaluereportservice.getGodownwiseReports(payload);
                rawRows = res.data?.data || [];
            }

            const filteredRows = filterStockValueRows(rawRows, {
                selectedFilters,
                filterLevels,
                selectedLevel2ByType,
                level2Meta,
                level2TypeOrder,
                stockFilter,
                nameFilter,
                rangeFilter,
            });

            const hasGrouping = groupConfig.length > 0;
            if (hasGrouping) {
                const built = buildStockValueGroups(filteredRows, groupConfig, isGodown);
                const sorted = sortStockValueGroups(built, sortConfig);

                const expandedMap: Record<string, boolean> = {
                    ...(templateCfg?.expanded || {}),
                };
                if (Array.isArray(templateCfg?.expandedGroupPaths)) {
                    templateCfg.expandedGroupPaths.forEach((p) => {
                        if (p) expandedMap[p] = true;
                    });
                }

                const flattenedRows = flattenStockValueTree(
                    sorted,
                    expandedMap,
                    templateCfg?.expandedLevels
                );

                return {
                    type: "stockValue",
                    title: `Stock Value (${mode})`,
                    hasGrouping: true,
                    flattenedRows,
                    rawRows: filteredRows,
                    totals: {
                        rateAvg: stockValueAvgRate(filteredRows),
                        balance: formatStockValueTotalQtyWithBag(
                            stockValueSum(filteredRows, "Bal_Qty"),
                            filteredRows,
                            "Bal_Qty"
                        ),
                        closingValue: stockValueSumClosingValue(filteredRows),
                    },
                    fromDate: from,
                    toDate: to,
                };
            }

            const sortedItems = sortStockValueItems(filteredRows, sortConfig);
            return {
                type: "stockValue",
                title: `Stock Value (${mode})`,
                hasGrouping: false,
                flattenedRows: [],
                rawRows: sortedItems,
                totals: {
                    opening: formatStockValueTotalQtyWithBag(
                        stockValueSum(sortedItems, "OB_Bal_Qty"),
                        sortedItems,
                        "OB_Bal_Qty"
                    ),
                    inQty: formatStockValueTotalQtyWithBag(
                        stockValueSum(sortedItems, "Pur_Qty"),
                        sortedItems,
                        "Pur_Qty"
                    ),
                    outQty: formatStockValueTotalQtyWithBag(
                        stockValueSum(sortedItems, "Sal_Qty"),
                        sortedItems,
                        "Sal_Qty"
                    ),
                    rateAvg: stockValueAvgRate(sortedItems),
                    balance: formatStockValueTotalQtyWithBag(
                        stockValueSum(sortedItems, "Bal_Qty"),
                        sortedItems,
                        "Bal_Qty"
                    ),
                    closingValue: stockValueSumClosingValue(sortedItems),
                },
                fromDate: from,
                toDate: to,
            };
        }
    },

    // 17. RATE MASTER
    "/ratemaster": {
        modes: ["Default"],
        exportTypes: ["Standard"],
        fetchData: async ({ from }) => {
            const res = await stockValueReportService.getPosRates({ FromDate: from });
            const rows = res.data?.data?.posRateMaster || [];
            return { type: "table", title: "Rate Master", rows };
        }
    },

    // 18. SHET SHEET REPORT
    "/shetSheet": {
        modes: ["Default"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, templateId }) => {
            let isAllDetails = false;
            let status = "pending";
            let templateCols: any[] = [];
            let savedColFilters: Record<string, string[] | undefined> | null = null;
            let savedRangeFilter: Record<string, [number, number]> | null = null;

            if (templateId && templateId !== "default") {
                try {
                    const tRes = await SettingsService.getReportEditData({
                        reportId: Number(templateId),
                        typeId: 1,
                    });
                    if (tRes.data?.success && tRes.data.data) {
                        const rawPresetConfig = tRes.data.data.reportInfo?.Preset_Config;
                        if (rawPresetConfig) {
                            try {
                                const dbConfig = typeof rawPresetConfig === "string" ? JSON.parse(rawPresetConfig) : rawPresetConfig;
                                if (dbConfig && typeof dbConfig === "object") {
                                    if (dbConfig.allDetails !== undefined) isAllDetails = Boolean(dbConfig.allDetails);
                                    if (dbConfig.status) status = dbConfig.status;
                                    if (dbConfig.columnFilters) savedColFilters = dbConfig.columnFilters;
                                    if (dbConfig.rangeFilter) savedRangeFilter = dbConfig.rangeFilter;
                                }
                            } catch (e) {
                                console.warn("Failed to parse db Preset_Config for ShetSheet", e);
                            }
                        }
                        if (tRes.data.data.columns) {
                            templateCols = tRes.data.data.columns
                                .filter((c: any) => c.enabled)
                                .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
                        }
                    }
                } catch (e) {
                    console.warn("Could not load template for ShetSheet:", e);
                }

                // Fallback to localStorage if not specified in db Preset_Config
                const savedAll = localStorage.getItem(`template_allDetails_${templateId}`);
                if (savedAll !== null && isAllDetails === false) {
                    isAllDetails = savedAll === "true";
                }
                const savedStatus = localStorage.getItem(`template_status_${templateId}`);
                if (savedStatus && status === "pending") {
                    status = savedStatus;
                }
                if (!savedColFilters) {
                    const cfJson = localStorage.getItem(`template_colFilters_${templateId}`);
                    if (cfJson) {
                        try { savedColFilters = JSON.parse(cfJson); } catch (e) { /* ignore */ }
                    }
                }
                if (!savedRangeFilter) {
                    const rfJson = localStorage.getItem(`template_rangeFilter_${templateId}`);
                    if (rfJson) {
                        try { savedRangeFilter = JSON.parse(rfJson); } catch (e) { /* ignore */ }
                    }
                }
            }

            const effectiveFrom = isAllDetails ? dayjs(to).subtract(60, "day").format("YYYY-MM-DD") : from;

            const res = await ShetSheetReportService.getShetSheetReport({
                Fromdate: effectiveFrom,
                Todate: to,
                allDetails: isAllDetails,
                status,
            });
            const rawItems: ShetSheetItem[] = res.data?.data || (Array.isArray(res.data) ? (res.data as any) : []);
            // Dynamically apply parent ShetSheetReport active item filter (excludes Cancel_status === "0")
            const activeItems = filterActiveShetSheetItems(rawItems);

            // Fallback default columns dynamically matching ShetSheetReport.tsx
            const rawActiveCols = templateCols.length > 0
                ? templateCols
                : SHET_SHEET_DEFAULT_COLUMNS.filter((c) => c.enabled);
            const activeCols = rawActiveCols.map((c: any) => ({
                ...c,
                label: resolveParentColumnLabel(c.key, c.label, "/shetSheet"),
            }));

            const isDetailedStock = activeCols.some((c: any) =>
                ["Product_Name", "Bill_Qty", "Act_Qty", "billedRate", "itemRate", "UOM"].includes(c.key)
            );

            // Pivot Flattening dynamically shared from ShetSheetReport.tsx
            const flattened = flattenShetSheetItems(activeItems, isDetailedStock);

            // Apply saved header column filters if present
            let filteredShetRows = flattened;
            if (savedColFilters) {
                filteredShetRows = filteredShetRows.filter((row: any) => {
                    for (const [key, values] of Object.entries(savedColFilters!)) {
                        if (values === undefined || !Array.isArray(values) || values.length === 0) continue;
                        const rawVal = row[key];
                        const strVal = rawVal !== undefined && rawVal !== null ? String(rawVal) : "";
                        if (!values.includes(strVal)) return false;
                    }
                    return true;
                });
            }
            if (savedRangeFilter) {
                filteredShetRows = filteredShetRows.filter((row: any) => {
                    for (const [colKey, range] of Object.entries(savedRangeFilter!)) {
                        if (range && Array.isArray(range)) {
                            const num = Number(row[colKey] || 0);
                            if (num < range[0] || num > range[1]) return false;
                        }
                    }
                    return true;
                });
            }

            // Group by Remarks dynamically shared from ShetSheetReport.tsx
            const groupedData = groupShetSheetRowsByRemarks(filteredShetRows);

            return {
                type: "shetSheet",
                title: "Shet Sheet Pending Report",
                activeCols,
                groupedData,
                fromDate: from,
                toDate: to,
            };
        }
    },

    // 19. STOCK DIFFERENCE REPORT
    "/stockdifference": {
        modes: ["Default"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, templateId }) => {
            let godownId = 0;
            let templateCols: any[] = [];
            let savedColFilters: Record<string, string[] | undefined> | null = null;
            let savedRangeFilter: Record<string, [number, number]> | null = null;

            if (templateId && templateId !== "default") {
                try {
                    const tRes = await SettingsService.getReportEditData({
                        reportId: Number(templateId),
                        typeId: 1,
                    });
                    if (tRes.data?.success && tRes.data.data) {
                        const info = tRes.data.data.reportInfo || tRes.data.data;
                        const rawPreset = info?.Preset_Config;
                        if (rawPreset) {
                            try {
                                const dbConfig = typeof rawPreset === "string" ? JSON.parse(rawPreset) : rawPreset;
                                if (dbConfig && typeof dbConfig === "object") {
                                    if (dbConfig.godownId) godownId = Number(dbConfig.godownId);
                                    if (dbConfig.columnFilters) savedColFilters = dbConfig.columnFilters;
                                    if (dbConfig.rangeFilter) savedRangeFilter = dbConfig.rangeFilter;
                                }
                            } catch (e) {
                                console.warn("Failed to parse db Preset_Config in StockDifference export", e);
                            }
                        }

                        if (!godownId && info?.Abstract_SP && !isNaN(Number(info.Abstract_SP))) {
                            godownId = Number(info.Abstract_SP);
                        }
                        const cols = tRes.data.data.columns || [];
                        if (Array.isArray(cols) && cols.length > 0) {
                            templateCols = cols.filter((c: any) => c.enabled).sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
                        }
                    }
                } catch (e) {
                    console.warn("Could not load template for Stock Difference Report:", e);
                }

                if (!godownId) {
                    const storedGodownId = localStorage.getItem(`template_godown_${templateId}`);
                    if (storedGodownId && !isNaN(Number(storedGodownId))) {
                        godownId = Number(storedGodownId);
                    }
                }
            }

            const res = await StockDifferenceService.getReport({
                Fromdate: from,
                Todate: to,
                Godown_Id: godownId,
            });
            const rawItems: StockDifferenceItem[] = res.data?.data || (Array.isArray(res.data) ? (res.data as any) : []);

            const activeCols = templateCols.length > 0
                ? templateCols
                : INITIAL_STOCK_DIFF_COLUMNS.filter((c) => c.enabled);

            let filteredItems = rawItems;
            if (savedColFilters) {
                filteredItems = filteredItems.filter((row: any) => {
                    for (const [key, values] of Object.entries(savedColFilters!)) {
                        if (values === undefined || !Array.isArray(values) || values.length === 0) continue;
                        const rawVal = row[key];
                        const strVal = rawVal !== undefined && rawVal !== null ? String(rawVal) : "";
                        if (!values.includes(strVal)) return false;
                    }
                    return true;
                });
            }
            if (savedRangeFilter) {
                filteredItems = filteredItems.filter((row: any) => {
                    for (const [colKey, range] of Object.entries(savedRangeFilter!)) {
                        if (range && Array.isArray(range)) {
                            const num = Number(row[colKey] || 0);
                            if (num < range[0] || num > range[1]) return false;
                        }
                    }
                    return true;
                });
            }

            // Group by Stock_Group dynamically shared from StockDifferenceReport.tsx
            const groupedData = groupStockDifferenceByStockGroup(filteredItems);

            return {
                type: "stockDifference",
                title: "Stock Difference Report",
                activeCols,
                groupedData,
                rawRows: rawItems,
                fromDate: from,
                toDate: to,
            };
        }
    },

    // 20. INWARD ACTIVITY REPORT
    "/inwardactivity": {
        modes: ["Default"],
        exportTypes: ["Standard"],
        fetchData: async ({ from, to, templateId }) => {
            const res = await InwardActivityService.getInwardActivity({
                Fromdate: from,
                Todate: to,
            });
            const list = Array.isArray(res.data?.data)
                ? res.data.data
                : Array.isArray(res.data)
                    ? res.data
                    : [];
            let rows = buildInwardActivityRows(list);

            let templateCols: any[] = INITIAL_INWARD_ACTIVITY_COLUMNS.map((c) => ({
                key: c.key,
                label: c.label,
                enabled: c.enabled,
                order: c.order,
            }));

            if (templateId && templateId !== "default") {
                try {
                    const tRes = await SettingsService.getReportEditData({
                        reportId: Number(templateId),
                        typeId: 1,
                    });
                    if (tRes.data?.success && tRes.data.data) {
                        const cols = tRes.data.data.columns || [];
                        if (Array.isArray(cols) && cols.length > 0) {
                            templateCols = cols
                                .filter((c: any) => Number(c.enabled) === 1 || c.enabled === true)
                                .sort((a: any, b: any) => Number(a.order ?? 0) - Number(b.order ?? 0));
                        }
                        const info = tRes.data.data.reportInfo || tRes.data.data;
                        const rawPreset = info?.Preset_Config;
                        if (rawPreset) {
                            const cfg = typeof rawPreset === "string" ? JSON.parse(rawPreset) : rawPreset;
                            if (cfg?.columnFilters) {
                                rows = rows.filter((row: any) => {
                                    for (const [k, vals] of Object.entries(cfg.columnFilters as Record<string, string[]>)) {
                                        if (Array.isArray(vals) && vals.length > 0 && !vals.includes(String(row[k] ?? ""))) {
                                            return false;
                                        }
                                    }
                                    return true;
                                });
                            }
                            if (cfg?.rangeFilter) {
                                rows = rows.filter((row: any) => {
                                    for (const [k, range] of Object.entries(cfg.rangeFilter as Record<string, [number, number]>)) {
                                        if (Array.isArray(range)) {
                                            const num = Number(row[k] ?? 0);
                                            if (num < range[0] || num > range[1]) return false;
                                        }
                                    }
                                    return true;
                                });
                            }
                        }
                    }
                } catch (e) {
                    console.warn("Failed to load template details for Inward Activity export:", e);
                }
            }

            return {
                type: "table",
                title: "Inward Activity",
                rows,
                templateCols,
            };
        }
    }
};

/* ================= COMPONENT ================= */

const BatchExportScreen: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");

    /* Date range */
    const [fromDate, setFromDate] = useState<string>(today);
    const [toDate, setToDate] = useState<string>(today);

    /* Selected Reports to Export */
    const [selectedReports, setSelectedReports] = useState<SelectedReportConfig[]>([]);

    /* Available Report Menu Options */
    const [availableMenuReports, setAvailableMenuReports] = useState<AvailableMenuReportItem[]>([]);

    /* Saved Preset Templates */
    const [presetTemplates, setPresetTemplates] = useState<SavedPresetTemplate[]>([]);
    const [selectedPresetId, setSelectedPresetId] = useState<string>("");

    /* Save Preset Dialog */
    const [saveDialogOpen, setSaveDialogOpen] = useState<boolean>(false);
    const [presetNameInput, setPresetNameInput] = useState<string>("");

    /* Loading state */
    const [exporting, setExporting] = useState<boolean>(false);
    const [exportStatusText, setExportStatusText] = useState<string>("");
    const [loadingPreset, setLoadingPreset] = useState<boolean>(false);

    /* DnD Sensors for Reordering Reports */
    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: { distance: 5 },
        })
    );

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        setSelectedReports((prev) => {
            const oldIndex = prev.findIndex((item) => item.id === active.id);
            const newIndex = prev.findIndex((item) => item.id === over.id);
            if (oldIndex !== -1 && newIndex !== -1) {
                return arrayMove(prev, oldIndex, newIndex);
            }
            return prev;
        });
    };

    /* Initialize available reports & presets */
    useEffect(() => {
        // Load presets from backend database (tbl_ERP_Report) with fallback to localStorage
        SettingsService.getBatchPresets()
            .then((res) => {
                if (res.data?.success && Array.isArray(res.data.data) && res.data.data.length > 0) {
                    setPresetTemplates(res.data.data);
                } else {
                    // Fallback to local storage if DB has no presets yet
                    const saved = localStorage.getItem(STORAGE_PRESETS_KEY);
                    if (saved) {
                        const localPresets = JSON.parse(saved);
                        setPresetTemplates(localPresets);
                    }
                }
            })
            .catch((e) => {
                console.warn("Failed to load export presets from DB, checking localStorage:", e);
                try {
                    const saved = localStorage.getItem(STORAGE_PRESETS_KEY);
                    if (saved) {
                        setPresetTemplates(JSON.parse(saved));
                    }
                } catch (err) {
                    console.error("Failed to load export presets:", err);
                }
            });

        // Fetch menus and list ALL available report submenus dynamically
        Promise.all([
            MenuService.getMenus(),
            SettingsService.getMenuSP().catch(() => ({ data: { success: false, data: [] } }))
        ])
            .then(([resMenus, resSP]) => {
                const menus = resMenus.data?.data || [];
                registerMenuParentNames(menus);
                const spMappings = (resSP.data?.data || []) as any[];

                const found: Array<{
                    key: string;
                    name: string;
                    path: string;
                    parentReportName: string;
                    definition: ReportDefinition;
                }> = [];

                // 1. Scan MenuService menus
                menus.forEach((m: any) => {
                    const subList = m.SubMenu || (m.SubRoutes ? [m] : []);
                    subList.forEach((sub: any) => {
                        const path = sub.rUrl || sub.path || "";
                        const name = sub.name || sub.label || "";
                        if (!path || !name) return;

                        // Check if override exists (normalize key by removing slashes/dashes and lowercasing)
                        const cleanPath = path.toLowerCase().replace(/\/+/g, "/").trim();
                        const overrideKey = Object.keys(CUSTOM_CATALOG_OVERRIDES).find((k) =>
                            cleanPath === k.toLowerCase() ||
                            cleanPath.endsWith(k.toLowerCase()) ||
                            name.trim().toLowerCase() === k.replace("/", "").toLowerCase()
                        );
                        const override = overrideKey ? CUSTOM_CATALOG_OVERRIDES[overrideKey] : undefined;

                        // Find matching SP mapping if available
                        const spMatch = spMappings.find((sp) =>
                            areParentReportsEquivalent(sp.Report_Name, name) ||
                            areParentReportsEquivalent(sp.Report_Name, path)
                        );

                        const modes = override?.modes || (spMatch ? ["Abstract", "Expanded"] : ["Default"]);
                        const exportTypes = override?.exportTypes || ["Standard"];
                        const key = path.replace(/[\/\-_]/g, "").toLowerCase() || name.replace(/[\s\-_]/g, "").toLowerCase();

                        if (!found.some((x) => x.path.toLowerCase() === path.toLowerCase())) {
                            found.push({
                                key,
                                name,
                                path,
                                parentReportName: name,
                                definition: {
                                    key,
                                    name,
                                    path,
                                    parentReportName: name,
                                    modes,
                                    exportTypes,
                                    fetchData: override?.fetchData || (async ({ from, to, mode, templateId }) => {
                                        if (spMatch) {
                                            const spName = mode === "Expanded" && spMatch.Expanded_SP ? spMatch.Expanded_SP : (spMatch.Abstract_SP || spMatch.Expanded_SP);
                                            if (spName) {
                                                const res = await SettingsService.executeSP({
                                                    spName,
                                                    params: { Fromdate: from, Todate: to }
                                                });
                                                const rows = res.data?.data || [];

                                                // If template selected, fetch enabled columns
                                                let templateCols: any[] = [];
                                                if (templateId && templateId !== "default") {
                                                    try {
                                                        const tRes = await SettingsService.getReportEditData({
                                                            reportId: Number(templateId),
                                                            typeId: mode === "Expanded" ? 2 : 1
                                                        });
                                                        if (tRes.data?.success && tRes.data.data?.columns) {
                                                            templateCols = tRes.data.data.columns.filter((c: any) => c.enabled).sort((a: any, b: any) => a.order - b.order);
                                                        }
                                                    } catch (e) {
                                                        console.warn(e);
                                                    }
                                                }

                                                return {
                                                    type: "table",
                                                    title: `${name} (${mode})`,
                                                    rows,
                                                    templateCols,
                                                    reportRoute: path,
                                                };
                                            }
                                        }
                                        return { type: "table", title: `${name} (${mode})`, rows: [] };
                                    })
                                }
                            });
                        }
                    });
                });

                // 2. Also register any custom reports in CUSTOM_CATALOG_OVERRIDES that might not appear in MenuService
                const customNames: Record<string, string> = {
                    "/ratemasteradmin": "Rate Master Admin",
                    "/expense": "Expenses Report",
                    "/recievablepayable": "Receivable & Payable Report",
                    "/cashbox": "Cash Box Report",
                    "/salesreport": "Online Sales Report",
                    "/salesexpensediff": "Sales Expense Diff",
                    "/salesreportlol": "Online Sales Report LOL",
                    "/purchasereport": "Online Purchase Report",
                    "/salesreportlr": "Sales Analytics Report",
                    "/outstandingmanagement": "Outstanding Management Report",
                    "/saleorder": "Sale Order Report",
                    "/pendingsaleorder": "Pending Sale Order",
                    "/purchaseorder": "Purchase Order Report",
                    "/pendingpurchaseorder": "Pending Purchase Order",
                    "/bankabstract": "Bank Abstract Report",
                    "/dayabstract": "Day Abstract Report",
                    "/stockabstract": "Stock Abstract Report",
                    "/stockvalue": "Stock Value Report",
                    "/ratemaster": "Rate Master",
                    "/shetSheet": "Shet Sheet Report",
                    "/stockdifference": "Stock Difference Report",
                    "/inwardactivity": "Inward Activity",
                };

                Object.entries(CUSTOM_CATALOG_OVERRIDES).forEach(([cPath, cDef]) => {
                    const normPath = cPath.toLowerCase();
                    if (!found.some((f) => f.path.toLowerCase() === normPath || f.key === normPath.replace(/[\/\-_]/g, ""))) {
                        const defaultName = resolveCanonicalParentName(cPath, customNames[normPath]);
                        const key = normPath.replace(/[\/\-_]/g, "");
                        found.push({
                            key,
                            name: defaultName,
                            path: cPath,
                            parentReportName: defaultName,
                            definition: {
                                key,
                                name: defaultName,
                                path: cPath,
                                parentReportName: defaultName,
                                modes: cDef.modes || ["Default"],
                                exportTypes: cDef.exportTypes || ["Standard"],
                                fetchData: cDef.fetchData!
                            }
                        });
                    }
                });

                setAvailableMenuReports(found);
            })
            .catch((err) => {
                console.error("Failed to load menus in BatchExportScreen:", err);
            });
    }, []);

    /* Helper: Fetch templates with unified registry aliases & reportList merge */
    const fetchTemplatesForParent = async (parentReportName: string, reportPath?: string) => {
        const templates: Array<{ id: number; name: string }> = [];
        const addTemplate = (t: any) => {
            const id = Number(t?.Report_Id ?? t?.id);
            const name = String(t?.Report_Name ?? t?.name ?? "").trim();
            if (!isNaN(id) && name && !templates.some((ex) => ex.id === id)) {
                templates.push({ id, name });
            }
        };

        const variants = getParentReportQueryVariants(parentReportName, reportPath);
        for (const variant of variants.slice(0, 8)) {
            try {
                const res = await SettingsService.getReportsByParent(variant);
                const data = res.data?.data || [];
                if (Array.isArray(data)) {
                    data.forEach(addTemplate);
                }
            } catch {
                // Try next variant
            }
        }

        // Always merge matching entries from full reportList so templates saved under any alias appear
        try {
            const listRes = await SettingsService.getReportList();
            const allData = listRes.data?.data ?? (Array.isArray(listRes.data) ? listRes.data : {});
            const matched = getTemplatesForMenuItem(allData, parentReportName, reportPath);
            matched.forEach(addTemplate);
        } catch (err) {
            console.warn("Dynamic template discovery error:", err);
        }

        return templates;
    };

    /* Add report to selection */
    const handleAddReport = async (reportKey: string) => {
        const item = availableMenuReports.find((c) => c.key === reportKey);
        if (!item) return;

        const cat = item.definition;

        // Fetch templates for this report
        const templates = await fetchTemplatesForParent(cat.parentReportName, cat.path);

        const newConfig: SelectedReportConfig = {
            id: `${cat.key}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            reportKey: cat.key,
            reportName: cat.name,
            path: cat.path,
            availableModes: cat.modes,
            selectedModes: [cat.modes[0]],
            availableTemplates: templates,
            selectedTemplateId: "default",
            availableExportTypes: cat.exportTypes,
            selectedExportType: cat.exportTypes[0]
        };

        setSelectedReports((prev) => [...prev, newConfig]);
    };

    /* Remove report */
    const handleRemoveReport = (id: string) => {
        setSelectedReports((prev) => prev.filter((r) => r.id !== id));
    };

    /* Update report config */
    const handleUpdateReport = (id: string, updates: Partial<SelectedReportConfig>) => {
        setSelectedReports((prev) =>
            prev.map((r) => (r.id === id ? { ...r, ...updates } : r))
        );

        if (updates.selectedTemplateId && updates.selectedTemplateId !== "default") {
            const targetReport = selectedReports.find((r) => r.id === id);
            if (targetReport && targetReport.reportKey === "stockvalue") {
                const tplId = Number(updates.selectedTemplateId);
                SettingsService.getReportEditData({ reportId: tplId, typeId: 1 })
                    .then((res) => {
                        const dataObj = res.data?.data || {};
                        const rawPreset =
                            dataObj.reportInfo?.Preset_Config ??
                            dataObj.Preset_Config ??
                            dataObj.reportInfo?.presetConfig ??
                            dataObj.presetConfig;
                        const cfg = rawPreset
                            ? (typeof rawPreset === "string" ? JSON.parse(rawPreset) : rawPreset)
                            : null;
                        if (cfg?.toggleMode === "Expanded") {
                            setSelectedReports((prev) =>
                                prev.map((r) => (r.id === id ? { ...r, selectedModes: ["Godownwise"] } : r))
                            );
                        } else if (cfg?.toggleMode === "Abstract") {
                            setSelectedReports((prev) =>
                                prev.map((r) => (r.id === id ? { ...r, selectedModes: ["Itemwise"] } : r))
                            );
                        }
                    })
                    .catch(() => {
                        // ignore mode auto-sync failure
                    });
            }
        }
    };

    /* Open Save/Edit Preset Dialog */
    const handleOpenSavePresetDialog = () => {
        if (selectedReports.length === 0) {
            toast.error("Add at least one report before saving preset");
            return;
        }

        const existingPreset = presetTemplates.find((p) => p.id === selectedPresetId);
        if (existingPreset) {
            // Pre-fill with the loaded preset's name so it opens in Edit mode
            setPresetNameInput(existingPreset.name);
        } else {
            setPresetNameInput("");
        }
        setSaveDialogOpen(true);
    };

    /* Save current selection as Preset Template (or update existing) */
    const handleSavePreset = async () => {
        if (!presetNameInput.trim()) {
            toast.error("Please provide a preset template name");
            return;
        }
        if (selectedReports.length === 0) {
            toast.error("Add at least one report before saving preset");
            return;
        }

        const existingPreset = presetTemplates.find((p) => p.id === selectedPresetId);
        const userData = JSON.parse(localStorage.getItem("user") || "{}");
        const createdBy = userData?.id || 0;

        const reportsPayload = selectedReports.map((r) => ({
            reportKey: r.reportKey,
            selectedModes: r.selectedModes,
            selectedTemplateId: r.selectedTemplateId,
            selectedExportType: r.selectedExportType,
        }));

        try {
            if (existingPreset) {
                // Update the existing preset in database
                const res = await SettingsService.saveBatchPreset({
                    id: selectedPresetId,
                    name: presetNameInput.trim(),
                    reports: reportsPayload,
                    createdBy
                });

                const updatedPreset: SavedPresetTemplate = {
                    ...existingPreset,
                    id: res.data?.data?.id || existingPreset.id,
                    name: presetNameInput.trim(),
                    createdAt: res.data?.data?.createdAt || dayjs().format("DD-MM-YYYY HH:mm"),
                    reports: reportsPayload,
                };

                const updatedList = presetTemplates.map((p) =>
                    p.id === selectedPresetId ? updatedPreset : p
                );
                setPresetTemplates(updatedList);
                localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(updatedList));
                setPresetNameInput("");
                setSaveDialogOpen(false);
                toast.success(`Preset "${updatedPreset.name}" updated successfully! ✅`);
            } else {
                // Create a new preset in database
                const res = await SettingsService.saveBatchPreset({
                    name: presetNameInput.trim(),
                    reports: reportsPayload,
                    createdBy
                });

                const newPreset: SavedPresetTemplate = {
                    id: String(res.data?.data?.id || `preset_${Date.now()}`),
                    name: presetNameInput.trim(),
                    createdAt: res.data?.data?.createdAt || dayjs().format("DD-MM-YYYY HH:mm"),
                    reports: reportsPayload,
                };

                const updated = [...presetTemplates, newPreset];
                setPresetTemplates(updated);
                localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(updated));
                setSelectedPresetId(newPreset.id);
                setPresetNameInput("");
                setSaveDialogOpen(false);
                toast.success(`Preset "${newPreset.name}" saved successfully ✅`);
            }
        } catch (saveErr) {
            console.error("Save preset to DB error:", saveErr);
            toast.error("Failed to save preset ❌");
        }
    };

    /* Load Preset */
    const handleApplyPreset = async (presetId: string) => {
        setSelectedPresetId(presetId);
        if (!presetId) {
            return;
        }

        const preset = presetTemplates.find((p) => p.id === presetId);
        if (!preset) return;

        setLoadingPreset(true);
        try {
            const reconstructed: SelectedReportConfig[] = [];

            for (const item of preset.reports) {
                const foundMenu = availableMenuReports.find((c) =>
                    c.key === item.reportKey ||
                    c.path.toLowerCase().replace(/[\/\-_]/g, "") === item.reportKey.toLowerCase().replace(/[\/\-_]/g, "") ||
                    c.name.toLowerCase().replace(/[\s\-_]/g, "") === item.reportKey.toLowerCase().replace(/[\s\-_]/g, "")
                );
                const cat = foundMenu?.definition;
                if (!cat) continue;

                const templates = await fetchTemplatesForParent(cat.parentReportName, cat.path);

                reconstructed.push({
                    id: `${cat.key}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                    reportKey: cat.key,
                    reportName: cat.name,
                    path: cat.path,
                    availableModes: cat.modes,
                    selectedModes: item.selectedModes.length ? item.selectedModes : [cat.modes[0]],
                    availableTemplates: templates,
                    selectedTemplateId: item.selectedTemplateId ?? "default",
                    availableExportTypes: cat.exportTypes,
                    selectedExportType: item.selectedExportType || cat.exportTypes[0]
                });
            }

            setSelectedReports(reconstructed);
            toast.info(`Loaded preset: ${preset.name}`);
        } catch (err) {
            console.error("Failed to apply preset:", err);
            toast.error("Failed to load preset");
        } finally {
            setLoadingPreset(false);
        }
    };

    /* Delete Preset */
    const handleDeletePreset = async (presetId: string) => {
        try {
            if (presetId && !String(presetId).startsWith("preset_")) {
                await SettingsService.deleteBatchPreset(presetId);
            }
        } catch (e) {
            console.error("Delete preset from DB failed:", e);
        }

        const updated = presetTemplates.filter((p) => p.id !== presetId);
        setPresetTemplates(updated);
        localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(updated));
        if (selectedPresetId === presetId) {
            setSelectedPresetId("");
        }
        toast.success("Preset removed");
    };

    /* ================= BATCH EXPORT EXCEL ================= */

    const handleExportSingleExcel = async () => {
        if (!selectedReports.length) {
            toast.warning("Please select at least one report to export.");
            return;
        }

        try {
            setExporting(true);
            setExportStatusText("Initializing Excel Workbook...");

            const wb = XLSX.utils.book_new();

            for (let i = 0; i < selectedReports.length; i++) {
                const cfg = selectedReports[i];
                const item = availableMenuReports.find((c) =>
                    c.key === cfg.reportKey ||
                    c.path.toLowerCase().replace(/[\/\-_]/g, "") === cfg.reportKey.toLowerCase().replace(/[\/\-_]/g, "") ||
                    c.name.toLowerCase().replace(/[\s\-_]/g, "") === cfg.reportKey.toLowerCase().replace(/[\s\-_]/g, "")
                );
                const cat = item?.definition;
                if (!cat) continue;

                for (const mode of cfg.selectedModes) {
                    const templateName = cfg.selectedTemplateId !== "default"
                        ? cfg.availableTemplates.find((t) => String(t.id) === String(cfg.selectedTemplateId))?.name
                        : null;
                    const fullReportTitle = templateName
                        ? `${cfg.reportName} - ${mode} - ${templateName}`
                        : `${cfg.reportName} - ${mode}`;

                    setExportStatusText(`Fetching ${fullReportTitle}...`);

                    const data = await cat.fetchData({
                        from: fromDate,
                        to: toDate,
                        mode,
                        templateId: cfg.selectedTemplateId
                    });

                    // 1. EXPENSE REPORT
                    if (data.type === "expense") {
                        const isDirect = mode === "Direct";
                        const sectionData = data.mapped?.[isDirect ? "Direct" : "Indirect"] || data.raw?.[isDirect ? "Direct" : "Indirect"] || { groups: [] };

                        if (cfg.selectedExportType === "Management") {
                            // Bright Yellow Management Layout
                            const formatDisplayDate = (dStr: string) => {
                                if (!dStr) return "";
                                const d = dayjs(dStr);
                                return d.isValid() ? d.format("DD.MM.YYYY") : dStr;
                            };
                            const dateHeader = fromDate === toDate
                                ? formatDisplayDate(toDate)
                                : `${formatDisplayDate(fromDate)} - ${formatDisplayDate(toDate)}`;

                            const borderAll = EXCEL_BORDER_THIN;
                            const headerStyle = {
                                font: { bold: true, sz: 12, name: "prosans", color: { rgb: "000000" } },
                                fill: { fgColor: { rgb: EXCEL_FILL_HEADER } },
                                alignment: { horizontal: "center", vertical: "center" },
                                border: borderAll
                            };
                            const colHeaderStyle = {
                                font: { bold: true, sz: 12, name: "prosans", color: { rgb: "000000" } },
                                fill: { fgColor: { rgb: EXCEL_FILL_HEADER } },
                                alignment: { horizontal: "center", vertical: "center" },
                                border: borderAll
                            };
                            const groupStyle = {
                                font: { bold: true, sz: 11, name: "prosans", color: { rgb: "FF0000" } },
                                fill: { fgColor: { rgb: EXCEL_FILL_GROUP_L1 } },
                                alignment: { horizontal: "left", vertical: "center" },
                                border: borderAll
                            };
                            const groupAmountStyle = {
                                font: { bold: true, sz: 11, name: "prosans", color: { rgb: "FF0000" } },
                                fill: { fgColor: { rgb: EXCEL_FILL_GROUP_L1 } },
                                alignment: { horizontal: "right", vertical: "center" },
                                border: borderAll,
                                numFmt: "#,##0.00"
                            };
                            const subGroupStyle = {
                                font: { sz: 11, name: "prosans", color: { rgb: "000000" } },
                                alignment: { horizontal: "left", vertical: "center" },
                                border: borderAll
                            };
                            const amountStyle = {
                                font: { sz: 11, name: "prosans", color: { rgb: "000000" } },
                                alignment: { horizontal: "right", vertical: "center" },
                                border: borderAll,
                                numFmt: "#,##0.00"
                            };
                            const footerTitleStyle = {
                                font: { bold: true, sz: 12, name: "prosans", color: { rgb: "000000" } },
                                fill: { fgColor: { rgb: EXCEL_FILL_HEADER } },
                                alignment: { horizontal: "center", vertical: "center" },
                                border: borderAll
                            };
                            const footerAmountStyle = {
                                font: { bold: true, sz: 12, name: "prosans", color: { rgb: "FF0000" } },
                                fill: { fgColor: { rgb: EXCEL_FILL_HEADER } },
                                alignment: { horizontal: "right", vertical: "center" },
                                border: borderAll,
                                numFmt: "#,##0.00"
                            };

                            const titleText = fullReportTitle;
                            const rows: any[][] = [];

                            rows.push([{ v: titleText, s: headerStyle }, { v: "", s: headerStyle }]);
                            rows.push([{ v: dateHeader, s: headerStyle }, { v: "", s: headerStyle }]);
                            rows.push([{ v: "Particulars", s: colHeaderStyle }, { v: "Amount", s: colHeaderStyle }]);

                            let grandTotal = 0;
                            sectionData.groups.forEach((group: any) => {
                                const groupTotal = (group.subGroups || []).reduce(
                                    (sum: number, sub: any) => sum + Number(sub.balance || 0),
                                    0
                                );
                                rows.push([
                                    { v: group.name.toUpperCase(), s: groupStyle },
                                    { v: groupTotal, t: "n", s: groupAmountStyle }
                                ]);
                                (group.subGroups || []).forEach((sub: any) => {
                                    const amt = Number(sub.balance || 0);
                                    grandTotal += amt;
                                    rows.push([
                                        { v: `    ${sub.name}`, s: subGroupStyle },
                                        { v: amt, t: "n", s: amountStyle }
                                    ]);
                                });
                            });

                            rows.push([
                                { v: "Grand Total", s: footerTitleStyle },
                                { v: grandTotal, t: "n", s: footerAmountStyle }
                            ]);

                            const ws = XLSX.utils.aoa_to_sheet(rows);
                            ws["!merges"] = [
                                { s: { r: 0, c: 0 }, e: { r: 0, c: 1 } },
                                { s: { r: 1, c: 0 }, e: { r: 1, c: 1 } }
                            ];
                            ws["!cols"] = [{ wch: 45 }, { wch: 20 }];

                            const sheetName = `${mode}_Expenses`.substring(0, 31);
                            XLSX.utils.book_append_sheet(wb, ws, sheetName);
                        } else {
                            // Normal Flat Detailed List with highlighted header, subheader & total
                            const exportAoa: any[][] = [];
                            const headers = ["Group", "Sub Group", "Date", "Invoice No", "Voucher", "Debit", "Credit", "Remarks"];
                            exportAoa.push([fullReportTitle]);
                            exportAoa.push([formatDisplayPeriod(fromDate, toDate)]);
                            exportAoa.push(headers);

                            let totalDebit = 0;
                            let totalCredit = 0;
                            const detailRows: any[][] = [];
                            sectionData.groups.forEach((g: any) => {
                                (g.subGroups || []).forEach((sg: any) => {
                                    (sg.ledgers || []).forEach((l: any) => {
                                        const dr = l.entryType === "DR" ? Number(l.amount || 0) : 0;
                                        const cr = l.entryType === "CR" ? Number(l.amount || 0) : 0;
                                        totalDebit += dr;
                                        totalCredit += cr;
                                        detailRows.push([
                                            g.name,
                                            sg.name,
                                            l.payment_date ? dayjs(l.payment_date).format("DD-MM-YYYY") : "",
                                            l.payment_invoice_no || "",
                                            l.voucher_name || "",
                                            dr,
                                            cr,
                                            l.remarks || "",
                                        ]);
                                    });
                                });
                            });

                            exportAoa.push(["Total", "", "", "", "", Number(totalDebit.toFixed(2)), Number(totalCredit.toFixed(2)), ""]);
                            detailRows.forEach((r) => exportAoa.push(r));

                            const ws = XLSX.utils.aoa_to_sheet(exportAoa);
                            ws["!merges"] = [
                                { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
                                { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } },
                            ];
                            const range = XLSX.utils.decode_range(ws["!ref"] || "A1:H1");
                            for (let R = range.s.r; R <= range.e.r; ++R) {
                                for (let C = range.s.c; C <= range.e.c; ++C) {
                                    const cell = ws[XLSX.utils.encode_cell({ r: R, c: C })];
                                    if (!cell) continue;
                                    if (R <= 2) {
                                        cell.s = {
                                            fill: { fgColor: { rgb: EXCEL_FILL_HEADER } },
                                            font: { name: "prosans", sz: R === 0 ? 12 : 11, bold: true, color: { rgb: "000000" } },
                                            alignment: { horizontal: "center", vertical: "center" },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                    } else if (R === 3) {
                                        cell.s = {
                                            fill: { fgColor: { rgb: EXCEL_FILL_TOTAL } },
                                            font: { name: "prosans", sz: 11, bold: true, color: { rgb: "000000" } },
                                            alignment: { horizontal: C === 5 || C === 6 ? "right" : "left", vertical: "center" },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                        if (typeof cell.v === "number") cell.s.numFmt = "#,##0.00";
                                    } else {
                                        cell.s = {
                                            font: { name: "prosans", sz: 10.5, color: { rgb: "000000" } },
                                            alignment: { horizontal: C === 5 || C === 6 ? "right" : C === 2 ? "center" : "left", vertical: "center" },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                        if (typeof cell.v === "number") cell.s.numFmt = "#,##0.00";
                                    }
                                }
                            }
                            ws["!cols"] = [{ wch: 24 }, { wch: 28 }, { wch: 13 }, { wch: 18 }, { wch: 18 }, { wch: 15 }, { wch: 15 }, { wch: 24 }];
                            const sheetName = `${mode}_Exp_Normal`.substring(0, 31);
                            XLSX.utils.book_append_sheet(wb, ws, sheetName);
                        }
                    }
                    // 2. RATE MASTER ADMIN
                    else if (data.type === "rateMasterAdmin") {
                        const rawRows = data.rows || [];
                        const templateCols = data.templateCols || [];
                        const groupingCols = data.groupingCols || [];
                        const aggMode: Record<string, "sum" | "avg"> = data.aggregationMode || {};

                        // Enabled columns projection with exact parent labels
                        const rawEnabledCols = templateCols.length > 0
                            ? templateCols
                            : [
                                { key: "Product_Name", label: "Product Name" },
                                { key: "Min_Rate", label: "Min Rate", isNumeric: true },
                                { key: "Rate", label: "List Rate", isNumeric: true },
                                { key: "Margin", label: "Margin", isNumeric: true },
                                { key: "Margin_Percentage", label: "%", isNumeric: true },
                                { key: "COGS", label: "COGS", isNumeric: true },
                                { key: "GP_Percentage_COGS", label: "COGS %", isNumeric: true },
                                { key: "Max_Rate", label: "Max Rate", isNumeric: true }
                            ];
                        const enabledCols = rawEnabledCols.map((c: any) => ({
                            ...c,
                            label: resolveParentColumnLabel(c.key, c.label, "/ratemasteradmin"),
                        }));

                        const exportAoa: any[][] = [];
                        const colCount = enabledCols.length + 1;
                        exportAoa.push([fullReportTitle]);
                        exportAoa.push([formatDisplayPeriod(fromDate, toDate)]);
                        const headerRow = ["S.No", ...enabledCols.map((c: any) => c.label)];
                        exportAoa.push(headerRow);

                        let serial = 1;
                        const isGroupedSummary = groupingCols.length > 0;
                        if (isGroupedSummary) {
                            // Group by first grouping col - output only grouped summary rows
                            const grpKey = groupingCols[0];
                            const groupMap = new Map<string, any[]>();
                            rawRows.forEach((r: any) => {
                                const val = String(r[grpKey] ?? "Others");
                                if (!groupMap.has(val)) groupMap.set(val, []);
                                groupMap.get(val)!.push(r);
                            });

                            groupMap.forEach((grpRows, val) => {
                                const groupRow = [
                                    serial++,
                                    ...enabledCols.map((c: any) => {
                                        if (c.key === grpKey) {
                                            return val;
                                        }
                                        const numKey = c.key;
                                        const isNumberCol = Boolean(c.isNumeric) || ["Rate", "Min_Rate", "Max_Rate", "COGS", "Margin", "Margin_Percentage", "GP_Percentage_COGS"].includes(numKey);
                                        if (isNumberCol) {
                                            const sum = grpRows.reduce((s: number, r: any) => s + (Number(r[numKey]) || 0), 0);
                                            const isAvg = aggMode[numKey] === "avg" || numKey === "GP_Percentage_COGS" || numKey === "Margin_Percentage";
                                            const finalNum = isAvg
                                                ? (sum / grpRows.length)
                                                : sum;
                                            return Number(finalNum.toFixed(2));
                                        }
                                        return "";
                                    })
                                ];
                                exportAoa.push(groupRow);
                            });
                        } else {
                            rawRows.forEach((r: any) => {
                                exportAoa.push([
                                    serial++,
                                    ...enabledCols.map((c: any) => {
                                        return formatExportCellValue(r[c.key], c.key, r, false);
                                    })
                                ]);
                            });
                        }

                        const ws = XLSX.utils.aoa_to_sheet(exportAoa.length ? exportAoa : [["No records found"]]);

                        if (exportAoa.length > 0) {
                            ws["!merges"] = [
                                { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
                                { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
                            ];
                            const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");

                            for (let R = range.s.r; R <= range.e.r; ++R) {
                                for (let C = range.s.c; C <= range.e.c; ++C) {
                                    const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
                                    const cell = ws[cellRef];
                                    if (!cell) continue;

                                    if (R <= 2) {
                                        cell.s = {
                                            fill: { fgColor: { rgb: EXCEL_FILL_HEADER } },
                                            font: { name: "prosans", sz: R === 0 ? 12 : 11, bold: true, color: { rgb: "000000" } },
                                            alignment: { horizontal: "center", vertical: "center" },
                                            border: EXCEL_BORDER_THIN
                                        };
                                    } else if (isGroupedSummary) {
                                        const isNumeric = typeof cell.v === "number";
                                        cell.s = {
                                            fill: { fgColor: { rgb: EXCEL_FILL_GROUP_L1 } },
                                            font: { name: "prosans", sz: 11, bold: C === 1, color: { rgb: C === 1 ? "1E3A8A" : "000000" } },
                                            alignment: {
                                                horizontal: C === 0 ? "center" : isNumeric ? "right" : "left",
                                                vertical: "center"
                                            },
                                            border: EXCEL_BORDER_THIN
                                        };
                                    } else {
                                        const isNumeric = typeof cell.v === "number";
                                        cell.s = {
                                            font: { name: "prosans", sz: 11, color: { rgb: "000000" } },
                                            alignment: {
                                                horizontal: C === 0 ? "center" : isNumeric ? "right" : "left",
                                                vertical: "center"
                                            },
                                            border: EXCEL_BORDER_THIN
                                        };
                                    }
                                }
                            }

                            const colWidths: Array<{ wch: number }> = [{ wch: 7 }];
                            enabledCols.forEach((c: any) => {
                                let maxLen = (c.label || "").length;
                                rawRows.slice(0, 50).forEach((r: any) => {
                                    const l = String(r[c.key] ?? "").length;
                                    if (l > maxLen) maxLen = l;
                                });
                                colWidths.push({ wch: Math.min(Math.max(maxLen + 3, 10), 38) });
                            });
                            ws["!cols"] = colWidths;
                        }

                        XLSX.utils.book_append_sheet(wb, ws, "Rate_Master_Admin".substring(0, 31));
                    }
                    // 3. RECIEVABLE PAYABLE
                    else if (data.type === "recievablePayable") {
                        const rows = data.rows || [];
                        const groupMap = new Map<string, any[]>();
                        rows.forEach((r: any) => {
                            const grp = r.Group_Name || "No Group";
                            if (!groupMap.has(grp)) groupMap.set(grp, []);
                            groupMap.get(grp)!.push(r);
                        });

                        const exportAoa: any[][] = [];
                        exportAoa.push([fullReportTitle]);
                        exportAoa.push([formatDisplayPeriod(fromDate, toDate)]);
                        exportAoa.push(["S.No", "Account Name", "Invoice Date", "Invoice No", "Recievable", "Payable"]);

                        const groupRowIndices = new Set<number>();
                        let totalDebit = 0;
                        let totalCredit = 0;
                        let sNo = 1;

                        const bodyAoa: any[][] = [];
                        groupMap.forEach((items, grpName) => {
                            let subDeb = 0;
                            let subCred = 0;
                            items.forEach((it: any) => {
                                subDeb += Number(it.Debit_Amount) || 0;
                                subCred += Number(it.Credit_Amount) || 0;
                            });
                            totalDebit += subDeb;
                            totalCredit += subCred;

                            groupRowIndices.add(4 + bodyAoa.length);
                            bodyAoa.push(["", grpName, "", "", subDeb !== 0 ? subDeb : "", subCred !== 0 ? subCred : ""]);

                            items.forEach((it: any) => {
                                bodyAoa.push([
                                    sNo++,
                                    it.Account_name || "",
                                    it.invoice_date ? dayjs(it.invoice_date).format("DD/MM/YYYY") : "",
                                    it.invoice_no || "",
                                    it.Debit_Amount || 0,
                                    it.Credit_Amount || 0
                                ]);
                            });
                        });

                        const bal = data.isReceivable ? totalDebit - totalCredit : totalCredit - totalDebit;
                        exportAoa.push(["", `Grand Total (Bal: ${formatINR(bal)})`, "", "", totalDebit, totalCredit]);
                        bodyAoa.forEach((r) => exportAoa.push(r));

                        const ws = XLSX.utils.aoa_to_sheet(exportAoa);
                        ws["!merges"] = [
                            { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
                            { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
                        ];
                        const range = XLSX.utils.decode_range(ws["!ref"] || "A1:F1");
                        for (let R = range.s.r; R <= range.e.r; ++R) {
                            const isGrp = groupRowIndices.has(R);
                            for (let C = range.s.c; C <= range.e.c; ++C) {
                                const cell = ws[XLSX.utils.encode_cell({ r: R, c: C })];
                                if (!cell) continue;
                                if (R <= 2) {
                                    cell.s = {
                                        fill: { fgColor: { rgb: EXCEL_FILL_HEADER } },
                                        font: { name: "prosans", sz: R === 0 ? 12 : 11, bold: true, color: { rgb: "000000" } },
                                        alignment: { horizontal: "center", vertical: "center" },
                                        border: EXCEL_BORDER_THIN,
                                    };
                                } else if (R === 3) {
                                    cell.s = {
                                        fill: { fgColor: { rgb: EXCEL_FILL_TOTAL } },
                                        font: { name: "prosans", sz: 11.5, bold: true, color: { rgb: "000000" } },
                                        alignment: { horizontal: C >= 4 ? "right" : "left", vertical: "center" },
                                        border: EXCEL_BORDER_THIN,
                                    };
                                    if (typeof cell.v === "number") cell.s.numFmt = "#,##0.00";
                                } else if (isGrp) {
                                    cell.s = {
                                        fill: { fgColor: { rgb: EXCEL_FILL_GROUP_L1 } },
                                        font: { name: "prosans", sz: 11, bold: true, color: { rgb: "000000" } },
                                        alignment: { horizontal: C >= 4 ? "right" : "left", vertical: "center" },
                                        border: EXCEL_BORDER_THIN,
                                    };
                                    if (typeof cell.v === "number") cell.s.numFmt = "#,##0.00";
                                } else {
                                    cell.s = {
                                        font: { name: "prosans", sz: 10.5, color: { rgb: "000000" } },
                                        alignment: { horizontal: C === 0 || C === 2 ? "center" : C >= 4 ? "right" : "left", vertical: "center" },
                                        border: EXCEL_BORDER_THIN,
                                    };
                                    if (typeof cell.v === "number") cell.s.numFmt = "#,##0.00";
                                }
                            }
                        }
                        ws["!cols"] = [{ wch: 7 }, { wch: 36 }, { wch: 14 }, { wch: 18 }, { wch: 16 }, { wch: 16 }];
                        const safeTitle = (data.isReceivable ? "Debtors_Receivable" : "Creditors_Payable").substring(0, 31);
                        XLSX.utils.book_append_sheet(wb, ws, safeTitle);
                    }
                    // 4. CASH BOX ABSTRACT
                    else if (data.type === "cashboxAbstract") {
                        const parsed = data.parsed;
                        const excelData: any[][] = [];
                        const dateStr = fromDate === toDate
                            ? dayjs(fromDate).format("DD-MM-YYYY")
                            : `${dayjs(fromDate).format("DD-MM-YYYY")} TO ${dayjs(toDate).format("DD-MM-YYYY")}`;

                        excelData.push([`CASH BOX TRANSACTION - ${dateStr}`]);
                        excelData.push([]);
                        excelData.push(["Particulars (Debit)", "Debit Amt", "Particulars (Credit)", "Credit amt"]);
                        excelData.push(["", "", "Opening Balance", parsed?.opening ?? 0]);

                        const debitGroups = parsed?.debitGroups || [];
                        const creditGroups = parsed?.creditGroups || [];
                        const maxGrp = Math.max(debitGroups.length, creditGroups.length);

                        for (let idx = 0; idx < maxGrp; idx++) {
                            const leftGroup = debitGroups[idx] || { label: "", total: "", subLedgers: [] };
                            const rightGroup = creditGroups[idx] || { label: "", total: "", subLedgers: [] };

                            excelData.push([
                                leftGroup.label,
                                leftGroup.total || "",
                                rightGroup.label,
                                rightGroup.total || ""
                            ]);

                            const maxSubRows = Math.max(leftGroup.subLedgers?.length || 0, rightGroup.subLedgers?.length || 0);
                            for (let sIdx = 0; sIdx < maxSubRows; sIdx++) {
                                const leftSub = leftGroup.subLedgers?.[sIdx];
                                const rightSub = rightGroup.subLedgers?.[sIdx];
                                excelData.push([
                                    leftSub ? `  ${sIdx + 1}. ${leftSub.name}` : "",
                                    leftSub ? leftSub.amount : "",
                                    rightSub ? `  ${sIdx + 1}. ${rightSub.name}` : "",
                                    rightSub ? rightSub.amount : ""
                                ]);
                            }
                        }

                        excelData.push(["", "", "Closing Balance", parsed?.closing ?? 0]);

                        const ws = XLSX.utils.aoa_to_sheet(excelData);
                        styleCashBoxWorksheet(ws);
                        ws["!cols"] = [{ wch: 35 }, { wch: 18 }, { wch: 35 }, { wch: 18 }];
                        XLSX.utils.book_append_sheet(wb, ws, "Cash_Box_Abstract".substring(0, 31));
                    }
                    // 5. CASH BOX EXPANDED
                    else if (data.type === "cashboxExpanded") {
                        const detailedData = data.detailedData;
                        const rows = detailedData?.Data || [];
                        const keys = rows.length ? Object.keys(rows[0]).slice(0, 15) : [];
                        const exportAoa: any[][] = [];
                        const headers = keys.length ? ["S.No", ...keys.map((k) => resolveParentColumnLabel(k))] : ["Message"];
                        exportAoa.push([fullReportTitle]);
                        exportAoa.push([formatDisplayPeriod(fromDate, toDate)]);
                        exportAoa.push(headers);
                        if (rows.length) {
                            rows.forEach((r: any, idx: number) => {
                                exportAoa.push([idx + 1, ...keys.map((k) => formatExportCellValue(r[k], k, r, false))]);
                            });
                        } else {
                            exportAoa.push(["No records"]);
                        }
                        const ws = XLSX.utils.aoa_to_sheet(exportAoa);
                        if (headers.length > 1) {
                            ws["!merges"] = [
                                { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
                                { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } },
                            ];
                        }
                        const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");
                        for (let R = range.s.r; R <= range.e.r; ++R) {
                            for (let C = range.s.c; C <= range.e.c; ++C) {
                                const cell = ws[XLSX.utils.encode_cell({ r: R, c: C })];
                                if (!cell) continue;
                                if (R <= 2) {
                                    cell.s = {
                                        fill: { fgColor: { rgb: EXCEL_FILL_HEADER } },
                                        font: { name: "prosans", sz: R === 0 ? 12 : 11, bold: true, color: { rgb: "000000" } },
                                        alignment: { horizontal: "center", vertical: "center" },
                                        border: EXCEL_BORDER_THIN,
                                    };
                                } else {
                                    const isNumeric = typeof cell.v === "number";
                                    cell.s = {
                                        font: { name: "prosans", sz: 10.5, color: { rgb: "000000" } },
                                        alignment: { horizontal: C === 0 ? "center" : isNumeric ? "right" : "left", vertical: "center" },
                                        border: EXCEL_BORDER_THIN,
                                    };
                                }
                            }
                        }
                        XLSX.utils.book_append_sheet(wb, ws, "Cash_Box_Expanded".substring(0, 31));
                    }
                    // 6. OUTSTANDING MANAGEMENT
                    else if (data.type === "outstandingManagement") {
                        const exportAoa: any[][] = [];
                        exportAoa.push([fullReportTitle]);
                        exportAoa.push(["Account Name", "Days", data.amountColumnTitle]);
                        exportAoa.push(["Total", "", data.grandTotalAmount]);

                        const flattenedRows = data.flattenedRows || [];
                        flattenedRows.forEach((row: any) => {
                            if (row.__group) {
                                exportAoa.push([row.__label, "", row.__subtotal]);
                            } else {
                                const accDisplay = row.invoice_count && row.invoice_count > 1
                                    ? `${row.Account_name} (${row.invoice_count})`
                                    : row.Account_name;
                                exportAoa.push([accDisplay, row.days, row.Bal_Amount]);
                            }
                        });

                        const worksheet = XLSX.utils.aoa_to_sheet(exportAoa);
                        worksheet["!merges"] = [
                            { s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }
                        ];

                        // Styling cells with professional report theme (#1E3A8A)
                        const range = XLSX.utils.decode_range(worksheet["!ref"] || "A1:C1");
                        for (let R = range.s.r; R <= range.e.r; ++R) {
                            for (let C = range.s.c; C <= range.e.c; ++C) {
                                const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
                                const cell = worksheet[cellRef];
                                if (!cell) continue;

                                cell.s = {
                                    font: { name: "prosans", sz: 11 },
                                    border: {
                                        top: { style: "thin", color: { rgb: "000000" } },
                                        bottom: { style: "thin", color: { rgb: "000000" } },
                                        left: { style: "thin", color: { rgb: "000000" } },
                                        right: { style: "thin", color: { rgb: "000000" } },
                                    },
                                };

                                if (R === 0) {
                                    cell.s.fill = { fgColor: { rgb: EXCEL_FILL_HEADER } };
                                    cell.s.font = { name: "prosans", sz: 12, bold: true, color: { rgb: "000000" } };
                                    cell.s.alignment = { horizontal: "center", vertical: "center" };
                                } else if (R === 1) {
                                    cell.s.fill = { fgColor: { rgb: EXCEL_FILL_HEADER } };
                                    cell.s.font = { name: "prosans", sz: 12, bold: true, color: { rgb: "000000" } };
                                    cell.s.alignment = { horizontal: C === 0 ? "left" : "center", vertical: "center" };
                                } else if (R === 2) {
                                    cell.s.fill = { fgColor: { rgb: EXCEL_FILL_TOTAL } };
                                    cell.s.font = { name: "prosans", sz: 12, bold: true, color: { rgb: "000000" } };
                                    cell.s.alignment = { horizontal: C === 0 ? "left" : "right", vertical: "center" };
                                } else {
                                    const rowData = flattenedRows[R - 3];
                                    if (rowData && rowData.__group) {
                                        cell.s.fill = { fgColor: { rgb: EXCEL_FILL_GROUP_L1 } };
                                        cell.s.font = { name: "prosans", sz: 11, bold: true, color: { rgb: "000000" } };
                                        cell.s.alignment = { horizontal: C === 0 ? "left" : "right", vertical: "center" };
                                    } else {
                                        if (C === 1) cell.s.alignment = { horizontal: "center" };
                                        if (C === 2) cell.s.alignment = { horizontal: "right" };
                                    }
                                }
                            }
                        }

                        worksheet["!cols"] = [{ wch: 45 }, { wch: 12 }, { wch: 20 }];
                        const safeTitle = `${cfg.reportName.replace(/[^a-zA-Z0-9]/g, "")}_${mode}`.substring(0, 31);
                        XLSX.utils.book_append_sheet(wb, worksheet, safeTitle);
                    }
                    // 7. SHET SHEET REPORT (EXCEL)
                    else if (data.type === "shetSheet") {
                        const activeCols: any[] = data.activeCols || [];
                        const groupedData: any[] = data.groupedData || [];

                        const exportAoa: any[][] = [];
                        exportAoa.push([fullReportTitle]);
                        exportAoa.push(["S.No", ...activeCols.map((c: any) => c.label)]);

                        groupedData.forEach((grp: any) => {
                            exportAoa.push([grp.groupName]);
                            grp.items.forEach((item: any, idx: number) => {
                                const rowData = [
                                    idx + 1,
                                    ...activeCols.map((c: any) => {
                                        return formatExportCellValue(item[c.key], c.key, item, false);
                                    }),
                                ];
                                exportAoa.push(rowData);
                            });
                        });

                        const ws = XLSX.utils.aoa_to_sheet(exportAoa);
                        ws["!merges"] = [
                            { s: { r: 0, c: 0 }, e: { r: 0, c: activeCols.length } },
                        ];

                        const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");
                        let currentGroupRow = -1;

                        for (let R = range.s.r; R <= range.e.r; ++R) {
                            const firstCell = ws[XLSX.utils.encode_cell({ r: R, c: 0 })];
                            const isGroup = firstCell && groupedData.some((g: any) => g.groupName === firstCell.v);
                            if (isGroup) {
                                currentGroupRow = R;
                                if (!ws["!merges"]) ws["!merges"] = [];
                                ws["!merges"].push({ s: { r: R, c: 0 }, e: { r: R, c: activeCols.length } });
                            }

                            for (let C = range.s.c; C <= range.e.c; ++C) {
                                const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
                                const cell = ws[cellRef];
                                if (!cell) continue;

                                cell.s = {
                                    font: { name: "prosans", sz: 11 },
                                    border: {
                                        top: { style: "thin", color: { rgb: "000000" } },
                                        bottom: { style: "thin", color: { rgb: "000000" } },
                                        left: { style: "thin", color: { rgb: "000000" } },
                                        right: { style: "thin", color: { rgb: "000000" } },
                                    },
                                };

                                if (R === 0) {
                                    cell.s.fill = { fgColor: { rgb: EXCEL_FILL_HEADER } };
                                    cell.s.font = { name: "prosans", sz: 12, bold: true, color: { rgb: "000000" } };
                                    cell.s.alignment = { horizontal: "center", vertical: "center" };
                                } else if (R === 1) {
                                    const colCfg = C >= 1 ? activeCols[C - 1] : null;
                                    cell.s.fill = { fgColor: { rgb: EXCEL_FILL_HEADER } };
                                    cell.s.font = { name: "prosans", sz: 12, bold: true, color: { rgb: "000000" } };
                                    cell.s.alignment = { horizontal: C === 0 || colCfg?.key === "Bags" ? "center" : "left", vertical: "center" };
                                } else if (R === currentGroupRow) {
                                    cell.s.fill = { fgColor: { rgb: EXCEL_FILL_GROUP_L2 } };
                                    cell.s.font = { name: "prosans", sz: 11, bold: true, color: { rgb: "1E3A8A" } };
                                    cell.s.alignment = { horizontal: "left", vertical: "center" };
                                } else {
                                    const colCfg = C >= 1 ? activeCols[C - 1] : null;
                                    if (colCfg?.key === "Bags") {
                                        // Bags column: bold alone, no background fill color
                                        cell.s.font = { name: "prosans", sz: 11, bold: true, color: { rgb: "000000" } };
                                        cell.s.alignment = { horizontal: "center", vertical: "center" };
                                    } else if (C === 0 || C === 1) {
                                        cell.s.alignment = { horizontal: "center", vertical: "center" };
                                    }
                                }
                            }
                        }

                        // Dynamic column widths for Excel
                        const colWidths: Array<{ wch: number }> = [{ wch: 8 }]; // S.No
                        activeCols.forEach((c: any) => {
                            let maxLen = (c.label || "").length;
                            groupedData.forEach((grp: any) => {
                                (grp.items || []).slice(0, 100).forEach((item: any) => {
                                    const l = String(item[c.key] ?? "").length;
                                    if (l > maxLen) maxLen = l;
                                });
                            });
                            colWidths.push({ wch: Math.min(Math.max(maxLen + 3, 10), 38) });
                        });
                        ws["!cols"] = colWidths;
                        const safeTitle = `${cfg.reportName.replace(/[^a-zA-Z0-9]/g, "")}`.substring(0, 31);
                        XLSX.utils.book_append_sheet(wb, ws, safeTitle);
                    }
                    // 8. STOCK DIFFERENCE REPORT (Excel)
                    else if (data.type === "stockDifference") {
                        const activeCols: any[] = data.activeCols || [];
                        const groupedData: any[] = data.groupedData || [];

                        const headers = ["S.No", "Stock Group", ...activeCols.map((c: any) => resolveParentColumnLabel(c.key, c.label, "/stockdifference"))];
                        const exportAoa: any[][] = [];
                        exportAoa.push([fullReportTitle]);
                        exportAoa.push([formatDisplayPeriod(fromDate, toDate)]);
                        exportAoa.push(headers);

                        // Grand Total row right under headers
                        const totalRow: any[] = ["", "Total"];
                        activeCols.forEach((c: any) => {
                            if (/(?:System_Qty|Actual_Qty|Difference_Qty)/i.test(c.key)) {
                                const grandSum = groupedData.reduce(
                                    (acc: number, grp: any) =>
                                        acc +
                                        (grp.rows || []).reduce(
                                            (s: number, r: any) => s + Number(r[c.key] || 0),
                                            0
                                        ),
                                    0
                                );
                                totalRow.push(Number(grandSum.toFixed(1)));
                            } else {
                                totalRow.push("");
                            }
                        });
                        exportAoa.push(totalRow);

                        let serial = 1;
                        const groupRowIndices: number[] = [];

                        groupedData.forEach((grp: any) => {
                            const groupRowIndex = exportAoa.length;
                            groupRowIndices.push(groupRowIndex);

                            const groupRow: any[] = [
                                "",
                                grp.groupName,
                            ];

                            activeCols.forEach((c: any) => {
                                if (/(?:System_Qty|Actual_Qty|Difference_Qty)/i.test(c.key)) {
                                    const sum = (grp.rows || []).reduce(
                                        (s: number, r: any) => s + Number(r[c.key] || 0),
                                        0
                                    );
                                    groupRow.push(Number(sum.toFixed(1)));
                                } else {
                                    groupRow.push("");
                                }
                            });
                            exportAoa.push(groupRow);

                            (grp.rows || []).forEach((row: any) => {
                                const normalRow: any[] = [serial++, ""];
                                activeCols.forEach((c: any) => {
                                    normalRow.push(formatExportCellValue(row[c.key], c.key, row, false));
                                });
                                exportAoa.push(normalRow);
                            });
                        });

                        const ws = XLSX.utils.aoa_to_sheet(exportAoa.length ? exportAoa : [["No records found"]]);

                        if (exportAoa.length > 0) {
                            ws["!merges"] = [
                                { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
                                { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } },
                            ];
                            const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");

                            for (let R = range.s.r; R <= range.e.r; ++R) {
                                const isBannerOrHeader = R <= 2;
                                const isTotal = R === 3;
                                const isGroup = groupRowIndices.includes(R);

                                for (let C = range.s.c; C <= range.e.c; ++C) {
                                    const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
                                    const cell = ws[cellRef];
                                    if (!cell) continue;

                                    if (isBannerOrHeader) {
                                        cell.s = {
                                            fill: { fgColor: { rgb: EXCEL_FILL_HEADER } },
                                            font: { name: "prosans", sz: R === 0 ? 12 : 11, bold: true, color: { rgb: "000000" } },
                                            alignment: { horizontal: R < 2 || C === 0 ? "center" : "left", vertical: "center" },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                    } else if (isTotal) {
                                        cell.s = {
                                            fill: { fgColor: { rgb: EXCEL_FILL_TOTAL } },
                                            font: { name: "prosans", sz: 11.5, bold: true, color: { rgb: "000000" } },
                                            alignment: { horizontal: C === 0 ? "center" : typeof cell.v === "number" ? "right" : "left", vertical: "center" },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                    } else if (isGroup) {
                                        cell.s = {
                                            fill: { fgColor: { rgb: EXCEL_FILL_GROUP_L1 } },
                                            font: { name: "prosans", sz: 11, bold: true, color: { rgb: "1E3A8A" } },
                                            alignment: { horizontal: C === 0 ? "center" : typeof cell.v === "number" ? "right" : "left", vertical: "center" },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                    } else {
                                        const isNumeric = typeof cell.v === "number";
                                        cell.s = {
                                            font: { name: "prosans", sz: 11, color: { rgb: "000000" } },
                                            alignment: {
                                                horizontal: C === 0 ? "center" : isNumeric ? "right" : "left",
                                                vertical: "center",
                                            },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                    }
                                }
                            }

                            // Dynamic column widths
                            const colWidths: Array<{ wch: number }> = [{ wch: 7 }, { wch: 18 }]; // S.No, Stock Group
                            activeCols.forEach((c) => {
                                let maxLen = (c.label || "").length;
                                (data.rawRows || []).slice(0, 100).forEach((r: any) => {
                                    const l = String(r[c.key] ?? "").length;
                                    if (l > maxLen) maxLen = l;
                                });
                                colWidths.push({ wch: Math.min(Math.max(maxLen + 3, 10), 38) });
                            });
                            ws["!cols"] = colWidths;
                        }

                        const safeTitle = `${cfg.reportName.replace(/[^a-zA-Z0-9]/g, "")}`.substring(0, 31);
                        XLSX.utils.book_append_sheet(wb, ws, safeTitle);
                    }
                    // 8B. STOCK VALUE REPORT (Excel)
                    else if (data.type === "stockValue") {
                        const exportAoa: any[][] = [];
                        const groupRowDepthMap = new Map<number, number>();
                        const dateBanner = formatDisplayPeriod(fromDate, toDate);
                        const colCount = data.hasGrouping ? 5 : 8;

                        exportAoa.push([fullReportTitle]);
                        exportAoa.push([dateBanner]);

                        if (data.hasGrouping) {
                            const flattenedRows = data.flattenedRows || [];
                            exportAoa.push(["S.No", "Name", "Rate Avg", "Balance", "Closing Value"]);
                            exportAoa.push([
                                "",
                                "TOTAL",
                                Number((data.totals?.rateAvg ?? 0).toFixed(2)),
                                data.totals?.balance ?? "0.00",
                                Number((data.totals?.closingValue ?? 0).toFixed(2)),
                            ]);

                            flattenedRows.forEach((row: any) => {
                                if (row.kind === "group") {
                                    groupRowDepthMap.set(exportAoa.length, Number(row.depth ?? 0));
                                    exportAoa.push([
                                        "",
                                        `${"   ".repeat(row.depth)}${row.node.key}`,
                                        Number((row.rateAvg ?? 0).toFixed(2)),
                                        formatStockValueTotalQtyWithBag(row.balance, row.node.rows, "Bal_Qty"),
                                        Number((row.closingValue ?? 0).toFixed(2)),
                                    ]);
                                } else {
                                    exportAoa.push([
                                        row.serial,
                                        `${"   ".repeat(row.depth)}${cleanExportText(row.item.stock_item_name, "stock_item_name", row.item)}`,
                                        Number((row.rate ?? 0).toFixed(2)),
                                        formatStockValueQtyWithBag(row.balance, row.item),
                                        Number((row.closingValue ?? 0).toFixed(2)),
                                    ]);
                                }
                            });
                        } else {
                            const rawRows = data.rawRows || [];
                            exportAoa.push(["S.No", "Item", "Opening", "In", "Out", "Rate Avg", "Closing", "Closing Value"]);
                            exportAoa.push([
                                "",
                                "TOTAL",
                                data.totals?.opening ?? "0.00",
                                data.totals?.inQty ?? "0.00",
                                data.totals?.outQty ?? "0.00",
                                Number((data.totals?.rateAvg ?? 0).toFixed(2)),
                                data.totals?.balance ?? "0.00",
                                Number((data.totals?.closingValue ?? 0).toFixed(2)),
                            ]);

                            rawRows.forEach((r: any, idx: number) => {
                                const clRate = Number(r.CL_Rate || 0);
                                const bal = Number(r.Bal_Qty || 0);
                                exportAoa.push([
                                    idx + 1,
                                    cleanExportText(r.stock_item_name, "stock_item_name", r),
                                    formatStockValueQtyWithBag(r.OB_Bal_Qty, r),
                                    formatStockValueQtyWithBag(r.Pur_Qty, r),
                                    formatStockValueQtyWithBag(r.Sal_Qty, r),
                                    Number(clRate.toFixed(2)),
                                    formatStockValueQtyWithBag(r.Bal_Qty, r),
                                    Number((bal * clRate).toFixed(2)),
                                ]);
                            });
                        }

                        const ws = XLSX.utils.aoa_to_sheet(exportAoa.length ? exportAoa : [["No records found"]]);

                        if (exportAoa.length > 0) {
                            ws["!merges"] = [
                                { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
                                { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
                            ];
                            const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");

                            for (let R = range.s.r; R <= range.e.r; ++R) {
                                const isBannerOrHeader = R <= 2;
                                const isTotal = R === 3;
                                const groupDepth = groupRowDepthMap.get(R);
                                const isGroup = groupDepth !== undefined;

                                for (let C = range.s.c; C <= range.e.c; ++C) {
                                    const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
                                    const cell = ws[cellRef];
                                    if (!cell) continue;

                                    if (isBannerOrHeader) {
                                        cell.s = {
                                            fill: { fgColor: { rgb: EXCEL_FILL_HEADER } },
                                            font: { name: "prosans", sz: R === 0 ? 12 : 11, bold: true, color: { rgb: "000000" } },
                                            alignment: { horizontal: R < 2 ? "center" : C === 0 ? "center" : C >= 2 ? "right" : "left", vertical: "center" },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                    } else if (isTotal) {
                                        cell.s = {
                                            fill: { fgColor: { rgb: EXCEL_FILL_TOTAL } },
                                            font: { name: "prosans", sz: 11.5, bold: true, color: { rgb: "000000" } },
                                            alignment: { horizontal: C === 0 ? "center" : C >= 2 ? "right" : "left", vertical: "center" },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                        if (typeof cell.v === "number" && (C === 2 || C === 4 || C === 5 || C === 7)) {
                                            cell.s.numFmt = "₹#,##0.00";
                                        }
                                    } else if (isGroup) {
                                        const isFirstGroup = groupDepth === 0;
                                        const isSecondGroup = groupDepth === 1;
                                        cell.s = {
                                            fill: {
                                                fgColor: {
                                                    rgb: isFirstGroup ? EXCEL_FILL_GROUP_L1 : isSecondGroup ? EXCEL_FILL_GROUP_L2 : EXCEL_FILL_GROUP_L3,
                                                },
                                            },
                                            font: {
                                                name: "prosans",
                                                sz: isFirstGroup ? 11.5 : 10.5,
                                                bold: isFirstGroup || isSecondGroup,
                                                color: {
                                                    rgb: isFirstGroup ? "1E3A8A" : isSecondGroup ? "1E3A8A" : "475569",
                                                },
                                            },
                                            alignment: { horizontal: C === 0 ? "center" : C >= 2 ? "right" : "left", vertical: "center" },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                        if (typeof cell.v === "number" && (C === 2 || C === 4)) {
                                            cell.s.numFmt = "₹#,##0.00";
                                        }
                                    } else {
                                        cell.s = {
                                            font: { name: "prosans", sz: 10.5, color: { rgb: "000000" } },
                                            alignment: { horizontal: C === 0 ? "center" : C >= 2 ? "right" : "left", vertical: "center" },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                        if (typeof cell.v === "number" && (C === 2 || C === 4 || C === 5 || C === 7)) {
                                            cell.s.numFmt = "₹#,##0.00";
                                        }
                                    }
                                }
                            }

                            ws["!cols"] = data.hasGrouping
                                ? [{ wch: 8 }, { wch: 42 }, { wch: 16 }, { wch: 22 }, { wch: 20 }]
                                : [{ wch: 8 }, { wch: 36 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 15 }, { wch: 18 }, { wch: 18 }];
                        }

                        const safeTitle = `${cfg.reportName.replace(/[^a-zA-Z0-9]/g, "")}_${mode}`.substring(0, 31);
                        XLSX.utils.book_append_sheet(wb, ws, safeTitle);
                    }
                    // 9. STANDARD TABLE ROWS (Supports Template Columns, Parent Labels & Highlighted Header/Subheader/Total)
                    else {
                        const rawRows = data.rows || [];
                        const templateCols = data.templateCols || [];
                        const routeForLabels = data.reportRoute || cfg.path;
                        const lolColumns = data.lolColumns;

                        // Determine columns to display with exact parent headings
                        let colsToUse: Array<{ key: string; label: string }> = [];
                        if (templateCols.length > 0) {
                            colsToUse = templateCols
                                .filter((c: any) => String(c.key || "").toLowerCase() !== "sno")
                                .map((c: any) => ({
                                    key: c.key,
                                    label: resolveParentColumnLabel(c.key, c.label, routeForLabels, lolColumns),
                                }));
                        } else if (rawRows.length > 0) {
                            const keys = Object.keys(rawRows[0])
                                .filter((k) => k.toLowerCase() !== "sno")
                                .slice(0, 15);
                            colsToUse = keys.map((k) => ({
                                key: k,
                                label: resolveParentColumnLabel(k, undefined, routeForLabels, lolColumns),
                            }));
                        }

                        const headerFontSize = 12;
                        const fontSize = 11;

                        const exportAoa: any[][] = [];
                        const headerRow = ["S.No", ...colsToUse.map((c) => c.label)];
                        const totalColsCount = headerRow.length;

                        exportAoa.push([fullReportTitle]);
                        exportAoa.push([formatDisplayPeriod(fromDate, toDate)]);
                        exportAoa.push(headerRow);

                        const hasSummableCols = colsToUse.some((c) => isSummableTableKey(c.key));
                        if (hasSummableCols && rawRows.length > 0) {
                            const totalRow: any[] = ["Total"];
                            colsToUse.forEach((c) => {
                                if (isSummableTableKey(c.key)) {
                                    const sum = rawRows.reduce((s: number, r: any) => {
                                        const v = Number(r[c.key]);
                                        return !isNaN(v) ? s + v : s;
                                    }, 0);
                                    totalRow.push(Number(sum.toFixed(2)));
                                } else {
                                    totalRow.push("");
                                }
                            });
                            exportAoa.push(totalRow);
                        }

                        rawRows.forEach((r: any, idx: number) => {
                            const row = [
                                idx + 1,
                                ...colsToUse.map((c) => {
                                    return formatExportCellValue(r[c.key], c.key, r, false);
                                }),
                            ];
                            exportAoa.push(row);
                        });

                        const ws = XLSX.utils.aoa_to_sheet(exportAoa.length ? exportAoa : [["No records found"]]);

                        if (exportAoa.length > 0) {
                            if (totalColsCount > 1) {
                                ws["!merges"] = [
                                    { s: { r: 0, c: 0 }, e: { r: 0, c: totalColsCount - 1 } },
                                    { s: { r: 1, c: 0 }, e: { r: 1, c: totalColsCount - 1 } },
                                ];
                            }
                            const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");
                            const totalRowIdx = hasSummableCols && rawRows.length > 0 ? 3 : -1;

                            for (let R = range.s.r; R <= range.e.r; ++R) {
                                for (let C = range.s.c; C <= range.e.c; ++C) {
                                    const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
                                    const cell = ws[cellRef];
                                    if (!cell) continue;

                                    if (R <= 2) {
                                        cell.s = {
                                            fill: { fgColor: { rgb: EXCEL_FILL_HEADER } },
                                            font: { name: "prosans", sz: R === 0 ? headerFontSize : 11, bold: true, color: { rgb: "000000" } },
                                            alignment: { horizontal: "center", vertical: "center" },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                    } else if (R === totalRowIdx) {
                                        const isNumeric = typeof cell.v === "number";
                                        cell.s = {
                                            fill: { fgColor: { rgb: EXCEL_FILL_TOTAL } },
                                            font: { name: "prosans", sz: 11, bold: true, color: { rgb: "000000" } },
                                            alignment: {
                                                horizontal: C === 0 ? "center" : isNumeric ? "right" : "left",
                                                vertical: "center",
                                            },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                    } else {
                                        const isNumeric = typeof cell.v === "number";
                                        cell.s = {
                                            font: { name: "prosans", sz: fontSize, color: { rgb: "000000" } },
                                            alignment: {
                                                horizontal: C === 0 ? "center" : isNumeric ? "right" : "left",
                                                vertical: "center",
                                            },
                                            border: EXCEL_BORDER_THIN,
                                        };
                                    }
                                }
                            }

                            // Dynamic column widths
                            const colWidths: Array<{ wch: number }> = [{ wch: 8 }]; // S.No / Total
                            colsToUse.forEach((c) => {
                                let maxLen = (c.label || "").length;
                                rawRows.slice(0, 100).forEach((r: any) => {
                                    const l = String(r[c.key] ?? "").length;
                                    if (l > maxLen) maxLen = l;
                                });
                                colWidths.push({ wch: Math.min(Math.max(maxLen + 3, 10), 38) });
                            });
                            ws["!cols"] = colWidths;
                        }

                        const safeTitle = `${cfg.reportName.replace(/[^a-zA-Z0-9]/g, "")}_${mode}`.substring(0, 31);
                        XLSX.utils.book_append_sheet(wb, ws, safeTitle);
                    }
                }
            }

            // Apply uniform row height 22 across every row in all exported Excel worksheets
            wb.SheetNames.forEach((sName) => {
                applyExcelRowHeight(wb.Sheets[sName], 22);
            });

            setExportStatusText("Finalizing Excel file...");
            XLSX.writeFile(wb, `Consolidated_Report_${dayjs().format("YYYYMMDD_HHmm")}.xlsx`);
            toast.success("Single Excel Workbook downloaded successfully! 🎉");
        } catch (err) {
            console.error("Batch Excel Export error:", err);
            toast.error("Failed to generate consolidated Excel export.");
        } finally {
            setExporting(false);
            setExportStatusText("");
        }
    };

    /* ================= BATCH EXPORT PDF ================= */

    const handleExportSinglePDF = async () => {
        if (!selectedReports.length) {
            toast.warning("Please select at least one report to export.");
            return;
        }

        try {
            setExporting(true);
            setExportStatusText("Initializing PDF Document & Loading Tamil Font...");

            const doc = new jsPDF("landscape", "mm", "a4");
            const activeFontName = await preparePdfForTamil(doc);

            let isFirstPage = true;

            for (let i = 0; i < selectedReports.length; i++) {
                const cfg = selectedReports[i];
                const item = availableMenuReports.find((c) =>
                    c.key === cfg.reportKey ||
                    c.path.toLowerCase().replace(/[\/\-_]/g, "") === cfg.reportKey.toLowerCase().replace(/[\/\-_]/g, "") ||
                    c.name.toLowerCase().replace(/[\s\-_]/g, "") === cfg.reportKey.toLowerCase().replace(/[\s\-_]/g, "")
                );
                const cat = item?.definition;
                if (!cat) continue;

                for (const mode of cfg.selectedModes) {
                    const templateName = cfg.selectedTemplateId !== "default"
                        ? cfg.availableTemplates.find((t) => String(t.id) === String(cfg.selectedTemplateId))?.name
                        : null;
                    const fullReportTitle = templateName
                        ? `${cfg.reportName} - ${mode} - ${templateName}`
                        : `${cfg.reportName} - ${mode}`;

                    setExportStatusText(`Fetching & Rendering ${fullReportTitle}...`);

                    if (!isFirstPage) {
                        doc.addPage();
                    }
                    isFirstPage = false;

                    const data = await cat.fetchData({
                        from: fromDate,
                        to: toDate,
                        mode,
                        templateId: cfg.selectedTemplateId
                    });

                    // 1. EXPENSE REPORT
                    if (data.type === "expense") {
                        const isDirect = mode === "Direct";
                        const sectionData = data.mapped?.[isDirect ? "Direct" : "Indirect"] || data.raw?.[isDirect ? "Direct" : "Indirect"] || { groups: [] };

                        if (cfg.selectedExportType === "Management") {
                            // Yellow Management View matching ExpensesReport.tsx
                            const formatDisplayDate = (dStr: string) => {
                                if (!dStr) return "";
                                const d = dayjs(dStr);
                                return d.isValid() ? d.format("DD.MM.YYYY") : dStr;
                            };
                            const dateHeader = fromDate === toDate
                                ? formatDisplayDate(toDate)
                                : `${formatDisplayDate(fromDate)} - ${formatDisplayDate(toDate)}`;
                            const titleText = fullReportTitle;

                            const bodyRows: any[] = [];
                            let grandTotal = 0;

                            sectionData.groups.forEach((g: any) => {
                                bodyRows.push([
                                    { content: g.name.toUpperCase(), styles: { fontStyle: "bold", fontSize: 9.5, textColor: [0, 0, 0] } },
                                    { content: "", styles: { halign: "right", textColor: [0, 0, 0] } }
                                ]);
                                (g.subGroups || []).forEach((sg: any) => {
                                    const b = Number(sg.balance || 0);
                                    grandTotal += b;
                                    bodyRows.push([
                                        { content: `    ${sg.name}`, styles: { fontSize: 9, textColor: [0, 0, 0] } },
                                        { content: b.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), styles: { halign: "right", fontSize: 9, textColor: [0, 0, 0] } }
                                    ]);
                                });
                            });

                            autoTableWithTamil(doc, {
                                startY: 15,
                                margin: { left: 20, right: 20 },
                                theme: "grid",
                                styles: {
                                    font: activeFontName,
                                    lineColor: [0, 0, 0],
                                    lineWidth: 0.2,
                                    cellPadding: 2,
                                    textColor: [0, 0, 0]
                                },
                                head: [
                                    [
                                        {
                                            content: titleText,
                                            colSpan: 2,
                                            styles: { font: activeFontName, halign: "center", fontStyle: "bold", fontSize: 12, fillColor: [255, 255, 0], textColor: [0, 0, 0] }
                                        }
                                    ],
                                    [
                                        {
                                            content: dateHeader,
                                            colSpan: 2,
                                            styles: { font: activeFontName, halign: "center", fontStyle: "bold", fontSize: 10, fillColor: [255, 255, 0], textColor: [0, 0, 0] }
                                        }
                                    ],
                                    [
                                        { content: "Particulars", styles: { font: activeFontName, halign: "center", fontStyle: "bold", fontSize: 9.5, fillColor: [255, 255, 255], textColor: [0, 0, 0] } },
                                        { content: "Amount", styles: { font: activeFontName, halign: "center", fontStyle: "bold", fontSize: 9.5, fillColor: [255, 255, 255], textColor: [0, 0, 0] } }
                                    ]
                                ],
                                body: bodyRows,
                                foot: [
                                    [
                                        { content: "Grand Total", styles: { font: activeFontName, halign: "center", fontStyle: "bold", fontSize: 11, fillColor: [255, 255, 0], textColor: [0, 0, 0] } },
                                        { content: grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), styles: { font: activeFontName, halign: "right", fontStyle: "bold", fontSize: 11, fillColor: [255, 255, 0], textColor: [0, 0, 0] } }
                                    ]
                                ],
                                columnStyles: {
                                    0: { cellWidth: 160 },
                                    1: { cellWidth: 80 }
                                }
                            });
                        } else {
                            // Normal PDF format
                            doc.setFillColor(30, 58, 138);
                            doc.rect(0, 0, 297, 18, "F");
                            doc.setTextColor(255, 255, 255);
                            doc.setFontSize(13);
                            doc.text(fullReportTitle, 14, 12);
                            doc.setFontSize(9);
                            doc.text(`Period: ${fromDate} to ${toDate}`, 210, 12);

                            const flat: any[] = [];
                            sectionData.groups.forEach((g: any) => {
                                (g.subGroups || []).forEach((sg: any) => {
                                    (sg.ledgers || []).forEach((l: any, idx: number) => {
                                        flat.push([
                                            idx + 1,
                                            g.name,
                                            sg.name,
                                            l.payment_date ? dayjs(l.payment_date).format("DD-MM-YYYY") : "",
                                            l.voucher_name || "",
                                            l.entryType === "DR" ? formatINR(l.amount) : "-",
                                            l.entryType === "CR" ? formatINR(l.amount) : "-"
                                        ]);
                                    });
                                });
                            });

                            autoTableWithTamil(doc, {
                                startY: 25,
                                head: [["S.No", "Group", "Account", "Date", "Voucher", "Debit", "Credit"]],
                                body: flat,
                                theme: "grid",
                                styles: {
                                    font: activeFontName,
                                    fontSize: 8,
                                    cellPadding: 2,
                                    lineColor: [0, 0, 0],
                                    lineWidth: 0.2,
                                    textColor: [0, 0, 0]
                                },
                                headStyles: {
                                    font: activeFontName,
                                    fillColor: [255, 255, 0],
                                    textColor: [0, 0, 0],
                                    fontStyle: "bold",
                                    lineColor: [0, 0, 0],
                                    lineWidth: 0.2
                                },
                                didParseCell: (cellData) => {
                                    if (cellData.column.index === 0) {
                                        cellData.cell.styles.halign = "center";
                                    } else if (cellData.column.index === 5 || cellData.column.index === 6) {
                                        cellData.cell.styles.halign = "right";
                                    }
                                }
                            });
                        }
                    }
                    // 2. RATE MASTER ADMIN
                    else if (data.type === "rateMasterAdmin") {
                        doc.setFillColor(30, 58, 138);
                        doc.rect(0, 0, 297, 18, "F");
                        doc.setTextColor(255, 255, 255);
                        doc.setFontSize(13);
                        doc.text(fullReportTitle, 14, 12);
                        doc.setFontSize(9);
                        doc.text(`As of Date: ${toDate}`, 220, 12);

                        const rawRows = data.rows || [];
                        const templateCols = data.templateCols || [];
                        const groupingCols = data.groupingCols || [];
                        const aggMode: Record<string, "sum" | "avg"> = data.aggregationMode || {};

                        // Enabled columns projection matching user desired table format
                        const enabledCols = templateCols.length > 0
                            ? templateCols
                            : [
                                { key: "Product_Name", label: "Product" },
                                { key: "Min_Rate", label: "Min Rate", isNumeric: true },
                                { key: "Rate", label: "List Rate", isNumeric: true },
                                { key: "Margin", label: "Margin", isNumeric: true },
                                { key: "Margin_Percentage", label: "%", isNumeric: true }
                            ];

                        const headers = ["S.No", ...enabledCols.map((c: any) => c.label)];
                        let serial = 1;
                        const body: any[] = [];
                        const groupRowIndices: number[] = [];

                        if (groupingCols.length > 0) {
                            // Group by first grouping col - output only grouped summary rows
                            const grpKey = groupingCols[0];
                            const groupMap = new Map<string, any[]>();
                            rawRows.forEach((r: any) => {
                                const val = String(r[grpKey] ?? "Others");
                                if (!groupMap.has(val)) groupMap.set(val, []);
                                groupMap.get(val)!.push(r);
                            });

                            groupMap.forEach((grpRows, val) => {
                                const groupRow = [
                                    String(serial++),
                                    ...enabledCols.map((c: any) => {
                                        if (c.key === grpKey) {
                                            return val;
                                        }
                                        const numKey = c.key;
                                        const isNumberCol = Boolean(c.isNumeric) || ["Rate", "Min_Rate", "Max_Rate", "COGS", "Margin", "Margin_Percentage", "GP_Percentage_COGS"].includes(numKey);
                                        if (isNumberCol) {
                                            const sum = grpRows.reduce((s: number, r: any) => s + (Number(r[numKey]) || 0), 0);
                                            const isAvg = aggMode[numKey] === "avg" || numKey === "GP_Percentage_COGS" || numKey === "Margin_Percentage";
                                            const finalNum = isAvg
                                                ? (sum / grpRows.length)
                                                : sum;
                                            return numKey === "GP_Percentage_COGS" || numKey === "Margin_Percentage"
                                                ? `${finalNum.toFixed(2)}%`
                                                : ["Rate", "Min_Rate", "Max_Rate", "COGS", "Margin"].includes(numKey)
                                                    ? formatINR(finalNum)
                                                    : finalNum.toFixed(2);
                                        }
                                        return "";
                                    })
                                ];
                                body.push(groupRow);
                            });
                        } else {
                            rawRows.forEach((r: any) => {
                                body.push([
                                    String(serial++),
                                    ...enabledCols.map((c: any) => {
                                        return formatExportCellValue(r[c.key], c.key, r, true);
                                    })
                                ]);
                            });
                        }

                        const { pdfFontSize, cellPad, columnStyles } = getDynamicTableStyles(headers, enabledCols, 277);

                        autoTableWithTamil(doc, {
                            startY: 25,
                            head: [headers],
                            body,
                            theme: "grid",
                            margin: { left: 10, right: 10 },
                            tableWidth: 277,
                            styles: {
                                font: activeFontName,
                                fontSize: pdfFontSize,
                                cellPadding: cellPad,
                                overflow: "linebreak",
                                lineColor: [0, 0, 0],
                                lineWidth: 0.2,
                                textColor: [0, 0, 0]
                            },
                            headStyles: {
                                font: activeFontName,
                                fillColor: [255, 255, 0], // Yellow Header (#FFFF00)
                                textColor: [0, 0, 0], // Black Bold text
                                fontStyle: "bold",
                                lineColor: [0, 0, 0],
                                lineWidth: 0.2
                            },
                            columnStyles,
                            didParseCell: (cellData) => {
                                if (groupRowIndices.includes(cellData.row.index)) {
                                    cellData.cell.styles.fillColor = [219, 234, 254];
                                    cellData.cell.styles.textColor = [30, 58, 138];
                                    cellData.cell.styles.fontStyle = "bold";
                                }
                            }
                        });
                    }
                    // 3. RECIEVABLE PAYABLE
                    else if (data.type === "recievablePayable") {
                        doc.setFillColor(30, 58, 138);
                        doc.rect(0, 0, 297, 18, "F");
                        doc.setTextColor(255, 255, 255);
                        doc.setFontSize(13);
                        doc.text(`${fullReportTitle} - As of ${dayjs(toDate).format("DD/MM/YYYY")}`, 14, 12);

                        const rows = data.rows || [];
                        const groupMap = new Map<string, any[]>();
                        rows.forEach((r: any) => {
                            const grp = r.Group_Name || "No Group";
                            if (!groupMap.has(grp)) groupMap.set(grp, []);
                            groupMap.get(grp)!.push(r);
                        });

                        const tableHeaders = [["S.No", "Account Name", "Invoice Date", "Invoice No", "Recievable", "Payable"]];
                        const tableBody: any[] = [];
                        let totalDebit = 0;
                        let totalCredit = 0;
                        let sNo = 1;
                        const headerIndices = new Set<number>();

                        groupMap.forEach((items, grpName) => {
                            let subDeb = 0;
                            let subCred = 0;
                            items.forEach((it: any) => {
                                subDeb += Number(it.Debit_Amount) || 0;
                                subCred += Number(it.Credit_Amount) || 0;
                            });
                            totalDebit += subDeb;
                            totalCredit += subCred;

                            headerIndices.add(tableBody.length);
                            tableBody.push([
                                "",
                                grpName,
                                "",
                                "",
                                subDeb !== 0 ? subDeb.toFixed(2) : "0.00",
                                subCred !== 0 ? subCred.toFixed(2) : "0.00"
                            ]);

                            items.forEach((it: any) => {
                                tableBody.push([
                                    sNo++,
                                    it.Account_name || "",
                                    it.invoice_date ? dayjs(it.invoice_date).format("DD/MM/YYYY") : "",
                                    it.invoice_no || "",
                                    it.Debit_Amount ? Number(it.Debit_Amount).toFixed(2) : "0.00",
                                    it.Credit_Amount ? Number(it.Credit_Amount).toFixed(2) : "0.00"
                                ]);
                            });
                        });

                        const bal = data.isReceivable ? totalDebit - totalCredit : totalCredit - totalDebit;
                        tableBody.push([
                            "",
                            `Grand Total (Bal: ${formatINR(bal)})`,
                            "",
                            "",
                            totalDebit.toFixed(2),
                            totalCredit.toFixed(2)
                        ]);

                        autoTableWithTamil(doc, {
                            startY: 25,
                            head: tableHeaders,
                            body: tableBody,
                            theme: "grid",
                            styles: {
                                font: activeFontName,
                                fontSize: 8,
                                cellPadding: 2,
                                lineColor: [0, 0, 0],
                                lineWidth: 0.2,
                                textColor: [0, 0, 0]
                            },
                            headStyles: {
                                font: activeFontName,
                                fillColor: [255, 255, 0],
                                textColor: [0, 0, 0],
                                fontStyle: "bold",
                                lineColor: [0, 0, 0],
                                lineWidth: 0.2
                            },
                            didParseCell: (cellData) => {
                                if (cellData.row.index === tableBody.length - 1) {
                                    cellData.cell.styles.fontStyle = "bold";
                                    cellData.cell.styles.fillColor = [241, 245, 249];
                                    if (cellData.column.index === 4 || cellData.column.index === 5) cellData.cell.styles.halign = "right";
                                } else if (headerIndices.has(cellData.row.index)) {
                                    cellData.cell.styles.fontStyle = "bold";
                                    cellData.cell.styles.fillColor = [226, 232, 240];
                                    cellData.cell.styles.textColor = [30, 58, 138];
                                    if (cellData.column.index === 4 || cellData.column.index === 5) cellData.cell.styles.halign = "right";
                                } else if (cellData.column.index === 4 || cellData.column.index === 5) {
                                    cellData.cell.styles.halign = "right";
                                }
                                if (cellData.column.index === 0) {
                                    cellData.cell.styles.halign = "center";
                                }
                            }
                        });
                    }
                    // 4. CASH BOX ABSTRACT
                    else if (data.type === "cashboxAbstract") {
                        const parsed = data.parsed;
                        const dateStr = fromDate === toDate
                            ? dayjs(fromDate).format("DD-MM-YYYY")
                            : `${dayjs(fromDate).format("DD-MM-YYYY")} TO ${dayjs(toDate).format("DD-MM-YYYY")}`;

                        doc.setFillColor(30, 58, 138);
                        doc.rect(0, 0, 297, 18, "F");
                        doc.setTextColor(255, 255, 255);
                        doc.setFontSize(13);
                        doc.text(`${fullReportTitle} - ${dateStr}`, 14, 12);

                        const formatNum = (v: number) => (v === 0 ? "-" : formatINR(v));
                        const pdfBody: any[][] = [];
                        pdfBody.push(["", "", "Opening Balance", formatNum(parsed?.opening ?? 0)]);

                        const debitGroups = parsed?.debitGroups || [];
                        const creditGroups = parsed?.creditGroups || [];
                        const maxGrp = Math.max(debitGroups.length, creditGroups.length);

                        for (let idx = 0; idx < maxGrp; idx++) {
                            const leftGroup = debitGroups[idx] || { label: "", total: 0, subLedgers: [] };
                            const rightGroup = creditGroups[idx] || { label: "", total: 0, subLedgers: [] };

                            pdfBody.push([
                                leftGroup.label,
                                leftGroup.total ? formatNum(leftGroup.total) : "-",
                                rightGroup.label,
                                rightGroup.total ? formatNum(rightGroup.total) : "-"
                            ]);

                            const maxSubRows = Math.max(leftGroup.subLedgers?.length || 0, rightGroup.subLedgers?.length || 0);
                            for (let sIdx = 0; sIdx < maxSubRows; sIdx++) {
                                const leftSub = leftGroup.subLedgers?.[sIdx];
                                const rightSub = rightGroup.subLedgers?.[sIdx];
                                pdfBody.push([
                                    leftSub ? `  ${sIdx + 1}. ${leftSub.name}` : "",
                                    leftSub ? formatNum(leftSub.amount) : "",
                                    rightSub ? `  ${sIdx + 1}. ${rightSub.name}` : "",
                                    rightSub ? formatNum(rightSub.amount) : ""
                                ]);
                            }
                        }

                        pdfBody.push(["", "", "Closing Balance", formatNum(parsed?.closing ?? 0)]);

                        autoTableWithTamil(doc, {
                            startY: 25,
                            head: [["Particulars (Debit)", "Debit Amt", "Particulars (Credit)", "Credit amt"]],
                            body: pdfBody,
                            styles: {
                                font: activeFontName,
                                fontSize: 7.5,
                                cellPadding: 1.5,
                                lineColor: [0, 0, 0],
                                lineWidth: 0.2,
                                textColor: [0, 0, 0]
                            },
                            headStyles: {
                                font: activeFontName,
                                fillColor: [255, 255, 0],
                                textColor: [0, 0, 0],
                                fontStyle: "bold",
                                lineColor: [0, 0, 0],
                                lineWidth: 0.2
                            },
                            theme: "grid",
                            didParseCell: (cellData) => {
                                const valL = cellData.row.cells[0]?.text?.[0] || "";
                                const valR = cellData.row.cells[2]?.text?.[0] || "";
                                const isOpeningOrClosing = valL === "Opening Balance" || valR === "Opening Balance" || valL === "Closing Balance" || valR === "Closing Balance";
                                const isGroupHeader = CASHBOX_DEBIT_GROUPS.some(g => g.label === valL) || CASHBOX_CREDIT_GROUPS.some(g => g.label === valR);

                                if (isOpeningOrClosing) {
                                    cellData.cell.styles.fillColor = [238, 238, 238];
                                    cellData.cell.styles.fontStyle = "bold";
                                    cellData.cell.styles.textColor = [180, 83, 9];
                                } else if (isGroupHeader) {
                                    cellData.cell.styles.fillColor = [226, 232, 240];
                                    cellData.cell.styles.fontStyle = "bold";
                                    cellData.cell.styles.textColor = [30, 58, 138];
                                }
                            }
                        });
                    }
                    // 5. CASH BOX EXPANDED
                    else if (data.type === "cashboxExpanded") {
                        doc.setFillColor(30, 58, 138);
                        doc.rect(0, 0, 297, 18, "F");
                        doc.setTextColor(255, 255, 255);
                        doc.setFontSize(13);
                        doc.text(`${fullReportTitle} - ${fromDate} to ${toDate}`, 14, 12);

                        const rows = data.detailedData?.Data || [];
                        const keys = rows.length > 0 ? Object.keys(rows[0]).slice(0, 8) : [];
                        const head = [keys.map(k => k.replace(/_/g, " ").toUpperCase())];
                        const body = rows.map((r: any) => keys.map(k => String(r[k] ?? "")));

                        autoTableWithTamil(doc, {
                            startY: 25,
                            head,
                            body,
                            theme: "grid",
                            styles: {
                                font: activeFontName,
                                fontSize: 7,
                                cellPadding: 1.5,
                                lineColor: [0, 0, 0],
                                lineWidth: 0.2,
                                textColor: [0, 0, 0]
                            },
                            headStyles: {
                                font: activeFontName,
                                fillColor: [255, 255, 0],
                                textColor: [0, 0, 0],
                                fontStyle: "bold",
                                lineColor: [0, 0, 0],
                                lineWidth: 0.2
                            }
                        });
                    }
                    // 6. OUTSTANDING MANAGEMENT / RECIEVABLE PAYABLE MGT
                    else if (data.type === "outstandingManagement") {
                        doc.setFillColor(30, 58, 138);
                        doc.rect(0, 0, 297, 18, "F");
                        doc.setTextColor(255, 255, 255);
                        doc.setFontSize(13);
                        doc.text(`${fullReportTitle} - As of ${dayjs(toDate).format("DD/MM/YYYY")}`, 14, 12);

                        const formatNumber = (num: number) => {
                            return new Intl.NumberFormat("en-IN", {
                                maximumFractionDigits: 2,
                                minimumFractionDigits: 0,
                            }).format(num || 0);
                        };

                        const tableBody: any[] = [];
                        tableBody.push(["Total", "", formatNumber(data.grandTotalAmount)]);

                        const flattenedRows = data.flattenedRows || [];
                        flattenedRows.forEach((row: any) => {
                            if (row.__group) {
                                tableBody.push([row.__label, "", formatNumber(row.__subtotal)]);
                            } else {
                                const accDisplay = row.invoice_count && row.invoice_count > 1
                                    ? `${row.Account_name} (${row.invoice_count})`
                                    : (row.Account_name || "-");
                                tableBody.push([
                                    "    " + accDisplay,
                                    row.days !== undefined ? String(row.days) : "-",
                                    formatNumber(row.Bal_Amount),
                                ]);
                            }
                        });

                        autoTableWithTamil(doc, {
                            startY: 18,
                            head: [["Account Name", "Days", data.amountColumnTitle]],
                            body: tableBody,
                            theme: "grid",
                            styles: {
                                font: activeFontName,
                                fontSize: 8.5,
                                cellPadding: 2,
                                lineColor: [0, 0, 0],
                                lineWidth: 0.2,
                                textColor: [0, 0, 0]
                            },
                            headStyles: {
                                font: activeFontName,
                                fillColor: [255, 255, 0],
                                textColor: [0, 0, 0],
                                fontStyle: "bold",
                                lineColor: [0, 0, 0],
                                lineWidth: 0.2
                            },
                            didParseCell: (cellData) => {
                                if (cellData.row.index === 0) {
                                    cellData.cell.styles.fillColor = [239, 246, 255];
                                    cellData.cell.styles.textColor = [30, 58, 138];
                                    cellData.cell.styles.fontStyle = "bold";
                                } else {
                                    const rowData = flattenedRows[cellData.row.index - 1];
                                    if (rowData && rowData.__group) {
                                        cellData.cell.styles.fillColor = [241, 245, 249];
                                        cellData.cell.styles.textColor = [15, 23, 42];
                                        cellData.cell.styles.fontStyle = "bold";
                                    }
                                }
                                if (cellData.column.index === 1) cellData.cell.styles.halign = "center";
                                if (cellData.column.index === 2) cellData.cell.styles.halign = "right";
                            },
                        });
                    }
                    // 7. SHET SHEET REPORT (PDF)
                    else if (data.type === "shetSheet") {
                        const activeCols: any[] = data.activeCols || [];
                        const groupedData: any[] = data.groupedData || [];

                        doc.setFillColor(30, 58, 138);
                        doc.rect(0, 0, 297, 18, "F");
                        doc.setTextColor(255, 255, 255);
                        doc.setFontSize(13);
                        doc.text(fullReportTitle, 14, 12);
                        doc.setFontSize(9);
                        doc.text(`Period: ${fromDate} to ${toDate}`, 210, 12);

                        const headRow = ["S.No", ...activeCols.map((c: any) => c.label)];
                        const tableHead = [headRow];
                        const tableBody: any[] = [];
                        const groupRowIndices: number[] = [];

                        groupedData.forEach((grp: any) => {
                            groupRowIndices.push(tableBody.length);
                            tableBody.push([
                                {
                                    content: `${grp.groupName} (Total Bags: ${grp.totalBags || 0})`,
                                    colSpan: headRow.length,
                                    styles: {
                                        fillColor: [219, 234, 254],
                                        textColor: [30, 58, 138],
                                        fontStyle: "bold",
                                        halign: "left",
                                    },
                                },
                            ]);
                            grp.items.forEach((item: any, idx: number) => {
                                tableBody.push([
                                    idx + 1,
                                    ...activeCols.map((c: any) => {
                                        return formatExportCellValue(item[c.key], c.key, item, true);
                                    }),
                                ]);
                            });
                        });

                        const { pdfFontSize, cellPad, columnStyles } = getDynamicTableStyles(headRow, activeCols, 277);

                        autoTableWithTamil(doc, {
                            startY: 22,
                            head: tableHead,
                            body: tableBody,
                            theme: "grid",
                            margin: { left: 10, right: 10 },
                            tableWidth: 277,
                            styles: {
                                font: activeFontName,
                                fontSize: pdfFontSize,
                                cellPadding: cellPad,
                                overflow: "linebreak",
                                lineColor: [0, 0, 0],
                                lineWidth: 0.15,
                                textColor: [0, 0, 0]
                            },
                            headStyles: {
                                font: activeFontName,
                                fillColor: [255, 255, 0],
                                textColor: [0, 0, 0],
                                fontStyle: "bold",
                                lineColor: [0, 0, 0],
                                lineWidth: 0.2
                            },
                            columnStyles,
                            didParseCell: (cellData) => {
                                if (groupRowIndices.includes(cellData.row.index)) {
                                    cellData.cell.styles.fillColor = [219, 234, 254];
                                    cellData.cell.styles.textColor = [30, 58, 138];
                                    cellData.cell.styles.fontStyle = "bold";
                                }
                            },
                        });
                    }
                    // 8. STOCK DIFFERENCE REPORT (PDF)
                    else if (data.type === "stockDifference") {
                        const activeCols: any[] = data.activeCols || [];
                        const groupedData: any[] = data.groupedData || [];

                        // Header banner matching parent screen theme
                        doc.setFillColor(30, 58, 138);
                        doc.rect(0, 0, 297, 18, "F");
                        doc.setTextColor(255, 255, 255);
                        doc.setFontSize(13);
                        doc.text(fullReportTitle, 14, 12);
                        doc.setFontSize(9);
                        doc.text(`Period: ${fromDate} to ${toDate}`, 210, 12);

                        const headRow = ["S.No", "Stock Group", ...activeCols.map((c: any) => c.label)];
                        const tableHead = [headRow];
                        const tableBody: any[] = [];
                        const groupRowIndices: number[] = [];

                        let serial = 1;
                        groupedData.forEach((grp: any) => {
                            groupRowIndices.push(tableBody.length);

                            const groupRow: any[] = [
                                "",
                                grp.groupName,
                                ...activeCols.map((c: any) => {
                                    if (/(?:System_Qty|Actual_Qty|Difference_Qty)/i.test(c.key)) {
                                        const sum = (grp.rows || []).reduce(
                                            (s: number, r: any) => s + Number(r[c.key] || 0),
                                            0
                                        );
                                        return sum.toFixed(1);
                                    }
                                    return String((grp.rows || []).length);
                                }),
                            ];
                            tableBody.push(groupRow);

                            (grp.rows || []).forEach((row: any) => {
                                tableBody.push([
                                    serial++,
                                    "",
                                    ...activeCols.map((c: any) => {
                                        return formatExportCellValue(row[c.key], c.key, row, true);
                                    }),
                                ]);
                            });
                        });

                        // Calculate dynamic font size and column widths based on column count & printable width
                        const allColConfigs = [{ key: "Stock_Group", label: "Stock Group" }, ...activeCols];
                        const { pdfFontSize, cellPad, columnStyles } = getDynamicTableStyles(headRow, allColConfigs, 277);

                        autoTableWithTamil(doc, {
                            startY: 22,
                            head: tableHead,
                            body: tableBody,
                            theme: "grid",
                            margin: { left: 10, right: 10 },
                            tableWidth: 277,
                            styles: {
                                font: activeFontName,
                                fontSize: pdfFontSize,
                                cellPadding: cellPad,
                                overflow: "linebreak",
                                lineColor: [203, 213, 225],
                                lineWidth: 0.15,
                                textColor: [0, 0, 0],
                            },
                            headStyles: {
                                font: activeFontName,
                                fillColor: [30, 58, 138], // Parent report header theme (#1E3A8A)
                                textColor: [255, 255, 255], // White text
                                fontStyle: "bold",
                                lineColor: [36, 72, 178],
                                lineWidth: 0.2,
                            },
                            columnStyles,
                            didParseCell: (cellData) => {
                                if (groupRowIndices.includes(cellData.row.index)) {
                                    cellData.cell.styles.fillColor = [241, 245, 249]; // Light slate group row (#F1F5F9)
                                    cellData.cell.styles.textColor = [15, 23, 42]; // Dark text
                                    cellData.cell.styles.fontStyle = "bold";
                                }
                            },
                        });
                    }
                    // 8B. STOCK VALUE REPORT (PDF)
                    else if (data.type === "stockValue") {
                        doc.setFillColor(30, 58, 138);
                        doc.rect(0, 0, 297, 18, "F");
                        doc.setTextColor(255, 255, 255);
                        doc.setFontSize(13);
                        doc.text(fullReportTitle, 14, 12);
                        doc.setFontSize(9);
                        doc.text(`Period: ${fromDate} to ${toDate}`, 210, 12);

                        const fmtPdfNum = (v: number) =>
                            Number(v || 0).toLocaleString("en-IN", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                            });

                        if (data.hasGrouping) {
                            const flattenedRows = data.flattenedRows || [];
                            const headRow = ["S.No", "Name", "Rate Avg", "Balance", "Closing Value"];
                            const body: any[] = [];
                            const groupRowDepthMap = new Map<number, number>();

                            body.push([
                                "",
                                "TOTAL",
                                fmtPdfNum(data.totals?.rateAvg ?? 0),
                                data.totals?.balance ?? "0.00",
                                fmtPdfNum(data.totals?.closingValue ?? 0),
                            ]);

                            flattenedRows.forEach((row: any) => {
                                if (row.kind === "group") {
                                    groupRowDepthMap.set(body.length, Number(row.depth ?? 0));
                                    body.push([
                                        "",
                                        `${"   ".repeat(row.depth)}${row.node.key}`,
                                        fmtPdfNum(row.rateAvg ?? 0),
                                        formatStockValueTotalQtyWithBag(row.balance, row.node.rows, "Bal_Qty"),
                                        fmtPdfNum(row.closingValue ?? 0),
                                    ]);
                                } else {
                                    body.push([
                                        String(row.serial),
                                        `${"   ".repeat(row.depth)}${cleanExportText(row.item.stock_item_name, "stock_item_name", row.item)}`,
                                        fmtPdfNum(row.rate ?? 0),
                                        formatStockValueQtyWithBag(row.balance, row.item),
                                        fmtPdfNum(row.closingValue ?? 0),
                                    ]);
                                }
                            });

                            autoTableWithTamil(doc, {
                                startY: 22,
                                head: [headRow],
                                body,
                                theme: "grid",
                                margin: { left: 10, right: 10 },
                                tableWidth: 277,
                                styles: {
                                    font: activeFontName,
                                    fontSize: 9,
                                    cellPadding: 2,
                                    overflow: "linebreak",
                                    lineColor: [203, 213, 225],
                                    lineWidth: 0.15,
                                    textColor: [0, 0, 0],
                                },
                                headStyles: {
                                    font: activeFontName,
                                    fillColor: [30, 58, 138],
                                    textColor: [255, 255, 255],
                                    fontStyle: "bold",
                                    lineColor: [36, 72, 178],
                                    lineWidth: 0.2,
                                },
                                columnStyles: {
                                    0: { cellWidth: 16, halign: "center" },
                                    1: { cellWidth: 121, halign: "left" },
                                    2: { cellWidth: 44, halign: "right" },
                                    3: { cellWidth: 48, halign: "right" },
                                    4: { cellWidth: 48, halign: "right" },
                                },
                                didParseCell: (cellData) => {
                                    if (cellData.section === "head" && cellData.column.index >= 2) {
                                        cellData.cell.styles.halign = "right";
                                    }
                                    if (cellData.section === "body") {
                                        const groupDepth = groupRowDepthMap.get(cellData.row.index);
                                        if (cellData.row.index === 0) {
                                            cellData.cell.styles.fillColor = [224, 231, 255];
                                            cellData.cell.styles.textColor = [30, 58, 138];
                                            cellData.cell.styles.fontStyle = "bold";
                                            cellData.cell.styles.fontSize = 9.5;
                                        } else if (groupDepth === 0) {
                                            cellData.cell.styles.fillColor = [219, 234, 254];
                                            cellData.cell.styles.textColor = [30, 58, 138];
                                            cellData.cell.styles.fontStyle = "bold";
                                            cellData.cell.styles.fontSize = 9.5;
                                        } else if (groupDepth === 1) {
                                            cellData.cell.styles.fillColor = [241, 245, 249];
                                            cellData.cell.styles.textColor = [51, 65, 85];
                                            cellData.cell.styles.fontStyle = "bold";
                                            cellData.cell.styles.fontSize = 8.8;
                                        } else if (groupDepth !== undefined) {
                                            cellData.cell.styles.fillColor = [248, 250, 252];
                                            cellData.cell.styles.textColor = [71, 85, 105];
                                            cellData.cell.styles.fontStyle = "normal";
                                            cellData.cell.styles.fontSize = 8.5;
                                        }
                                    }
                                },
                            });
                        } else {
                            const rawRows = data.rawRows || [];
                            const headRow = ["S.No", "Item", "Opening", "In", "Out", "Rate Avg", "Closing", "Closing Value"];
                            const body: any[] = [
                                [
                                    "",
                                    "TOTAL",
                                    data.totals?.opening ?? "0.00",
                                    data.totals?.inQty ?? "0.00",
                                    data.totals?.outQty ?? "0.00",
                                    fmtPdfNum(data.totals?.rateAvg ?? 0),
                                    data.totals?.balance ?? "0.00",
                                    fmtPdfNum(data.totals?.closingValue ?? 0),
                                ],
                                ...rawRows.map((r: any, idx: number) => {
                                    const clRate = Number(r.CL_Rate || 0);
                                    const bal = Number(r.Bal_Qty || 0);
                                    return [
                                        String(idx + 1),
                                        cleanExportText(r.stock_item_name, "stock_item_name", r),
                                        formatStockValueQtyWithBag(r.OB_Bal_Qty, r),
                                        formatStockValueQtyWithBag(r.Pur_Qty, r),
                                        formatStockValueQtyWithBag(r.Sal_Qty, r),
                                        fmtPdfNum(clRate),
                                        formatStockValueQtyWithBag(r.Bal_Qty, r),
                                        fmtPdfNum(bal * clRate),
                                    ];
                                }),
                            ];

                            autoTableWithTamil(doc, {
                                startY: 22,
                                head: [headRow],
                                body,
                                theme: "grid",
                                margin: { left: 10, right: 10 },
                                tableWidth: 277,
                                styles: {
                                    font: activeFontName,
                                    fontSize: 8.5,
                                    cellPadding: 2,
                                    overflow: "linebreak",
                                    lineColor: [203, 213, 225],
                                    lineWidth: 0.15,
                                    textColor: [0, 0, 0],
                                },
                                headStyles: {
                                    font: activeFontName,
                                    fillColor: [30, 58, 138],
                                    textColor: [255, 255, 255],
                                    fontStyle: "bold",
                                },
                                didParseCell: (cellData) => {
                                    if (cellData.column.index === 0) cellData.cell.styles.halign = "center";
                                    if (cellData.column.index >= 2) cellData.cell.styles.halign = "right";
                                    if (cellData.section === "body" && cellData.row.index === 0) {
                                        cellData.cell.styles.fillColor = [239, 246, 255];
                                        cellData.cell.styles.textColor = [30, 58, 138];
                                        cellData.cell.styles.fontStyle = "bold";
                                    }
                                },
                            });
                        }
                    }
                    // 9. STANDARD TABLE ROWS (Supports Template Columns & Yellow Header Box Layout)
                    else {
                        doc.setFillColor(30, 58, 138);
                        doc.rect(0, 0, 297, 18, "F");
                        doc.setTextColor(255, 255, 255);
                        doc.setFontSize(13);
                        doc.text(fullReportTitle, 14, 12);
                        doc.setFontSize(9);
                        doc.text(`Period: ${fromDate} to ${toDate}`, 210, 12);

                        const rawRows = data.rows || [];
                        const templateCols = data.templateCols || [];

                        if (rawRows.length === 0) {
                            doc.setTextColor(100, 100, 100);
                            doc.text("No records found for this period.", 14, 35);
                        } else {
                            let colsToUse: Array<{ key: string; label: string }> = [];
                            if (templateCols.length > 0) {
                                colsToUse = templateCols.map((c: any) => ({
                                    key: c.key,
                                    label: c.label || c.key,
                                }));
                            } else {
                                const keys = Object.keys(rawRows[0]).slice(0, 15);
                                colsToUse = keys.map((k) => ({
                                    key: k,
                                    label: k.replace(/_/g, " ").toUpperCase(),
                                }));
                            }

                            const headRow = ["S.No", ...colsToUse.map((c) => c.label)];
                            const head = [headRow];
                            const { pdfFontSize, cellPad, columnStyles } = getDynamicTableStyles(headRow, colsToUse, 277);

                            const body = rawRows.map((r: any, idx: number) => [
                                idx + 1,
                                ...colsToUse.map((c) => {
                                    return formatExportCellValue(r[c.key], c.key, r, true);
                                }),
                            ]);

                            autoTableWithTamil(doc, {
                                startY: 25,
                                head,
                                body,
                                theme: "grid",
                                margin: { left: 10, right: 10 },
                                tableWidth: 277,
                                styles: {
                                    font: activeFontName,
                                    fontSize: pdfFontSize,
                                    cellPadding: cellPad,
                                    overflow: "linebreak",
                                    lineColor: [0, 0, 0],
                                    lineWidth: 0.15,
                                    textColor: [0, 0, 0],
                                },
                                headStyles: {
                                    font: activeFontName,
                                    fillColor: [255, 255, 0], // Yellow Header (#FFFF00)
                                    textColor: [0, 0, 0], // Black text
                                    fontStyle: "bold",
                                    lineColor: [0, 0, 0],
                                    lineWidth: 0.2,
                                },
                                columnStyles,
                            });
                        }
                    }
                }
            }

            setExportStatusText("Saving PDF...");
            doc.save(`Consolidated_Report_${dayjs().format("YYYYMMDD_HHmm")}.pdf`);
            toast.success("Single PDF Document downloaded successfully! 🎉");
        } catch (err) {
            console.error("Batch PDF Export error:", err);
            toast.error("Failed to generate consolidated PDF export.");
        } finally {
            setExporting(false);
            setExportStatusText("");
        }
    };

    return (
        <Box sx={{ height: "100vh", width: "100%", bgcolor: "#f8fafc", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <Header />

            <Box sx={{ p: { xs: 1.5, sm: 2, md: 3 }, width: "100%", maxWidth: "100%", boxSizing: "border-box", flex: 1, display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden" }}>
                {/* Header Title Section */}
                <Box display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2} mb={3}>
                    <Box>
                        <Typography variant="h5" fontWeight={700} color="#1E3A8A" display="flex" alignItems="center" gap={1}>
                            <LayersIcon /> Consolidated Batch Export
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Bundle multiple reports with customized modes, templates, and export types into a single PDF or Excel file.
                        </Typography>
                    </Box>

                    {/* Action Buttons */}
                    <Box display="flex" gap={1.5} alignItems="center" flexWrap="wrap">
                        {/* Save / Update Preset Button */}
                        <Button
                            variant="outlined"
                            startIcon={<SaveIcon />}
                            disabled={selectedReports.length === 0}
                            onClick={handleOpenSavePresetDialog}
                            sx={{ textTransform: "none", fontWeight: 600, borderColor: "#1E3A8A", color: "#1E3A8A" }}
                        >
                            {selectedPresetId ? "Update Preset" : "Save as Preset"}
                        </Button>

                        <Button
                            variant="contained"
                            color="success"
                            startIcon={<TableChartIcon />}
                            disabled={exporting || selectedReports.length === 0}
                            onClick={handleExportSingleExcel}
                            sx={{ textTransform: "none", fontWeight: 700 }}
                        >
                            Export Single Excel
                        </Button>

                        <Button
                            variant="contained"
                            color="error"
                            startIcon={<PictureAsPdfIcon />}
                            disabled={exporting || selectedReports.length === 0}
                            onClick={handleExportSinglePDF}
                            sx={{ textTransform: "none", fontWeight: 700 }}
                        >
                            Export Single PDF
                        </Button>
                    </Box>
                </Box>

                {/* Progress Alert */}
                {exporting && (
                    <Alert severity="info" icon={<CircularProgress size={20} />} sx={{ mb: 3 }}>
                        {exportStatusText}
                    </Alert>
                )}

                {/* Controls Bar: Preset Selector + Date Pickers + Add Report Dropdown */}
                <Paper sx={{ p: 2, mb: 3, borderRadius: 2, border: "1px solid #e2e8f0" }}>
                    <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "1fr 1fr", md: "1.2fr 1fr 1fr 1.5fr" }} gap={2} alignItems="center">
                        {/* Saved Preset Dropdown */}
                        <FormControl size="small" fullWidth disabled={loadingPreset}>
                            <InputLabel id="preset-select-label">
                                {loadingPreset ? "Loading Preset..." : "Load Saved Preset"}
                            </InputLabel>
                            <Select
                                labelId="preset-select-label"
                                label={loadingPreset ? "Loading Preset..." : "Load Saved Preset"}
                                value={selectedPresetId}
                                onChange={(e) => handleApplyPreset(e.target.value)}
                                endAdornment={
                                    loadingPreset ? (
                                        <Box sx={{ display: "flex", alignItems: "center", mr: 2 }}>
                                            <CircularProgress size={18} thickness={5} sx={{ color: "#1E3A8A" }} />
                                        </Box>
                                    ) : null
                                }
                            >
                                <MenuItem value="">
                                    <em>None (Custom Configuration)</em>
                                </MenuItem>
                                {presetTemplates.map((p) => (
                                    <MenuItem key={p.id} value={p.id}>
                                        <Box display="flex" justifyContent="space-between" width="100%" alignItems="center">
                                            <span>{p.name}</span>
                                            <IconButton
                                                size="small"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleDeletePreset(p.id);
                                                }}
                                                sx={{ ml: 1, p: 0.2 }}
                                            >
                                                <DeleteOutlineIcon fontSize="small" color="error" />
                                            </IconButton>
                                        </Box>
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        {/* From Date */}
                        <TextField
                            size="small"
                            type="date"
                            label="From Date"
                            value={fromDate}
                            onChange={(e) => setFromDate(e.target.value)}
                            InputLabelProps={{ shrink: true }}
                            fullWidth
                        />

                        {/* To Date */}
                        <TextField
                            size="small"
                            type="date"
                            label="To Date"
                            value={toDate}
                            onChange={(e) => setToDate(e.target.value)}
                            InputLabelProps={{ shrink: true }}
                            fullWidth
                        />

                        {/* Add Report Dropdown */}
                        <FormControl size="small" fullWidth>
                            <InputLabel id="add-report-label">+ Add Report to Batch</InputLabel>
                            <Select
                                labelId="add-report-label"
                                label="+ Add Report to Batch"
                                value=""
                                onChange={(e) => handleAddReport(e.target.value as string)}
                            >
                                {availableMenuReports.map((r) => (
                                    <MenuItem key={r.key} value={r.key}>
                                        {r.name}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    </Box>
                </Paper>

                {/* Selected Reports Table with Dedicated Scroll Container */}
                <Box display="flex" justifyContent="space-between" alignItems="center" mb={1.5} flexShrink={0}>
                    <Typography variant="subtitle1" fontWeight={700} color="#334155">
                        Selected Reports for Export ({selectedReports.length})
                    </Typography>
                    {selectedReports.length > 0 && (
                        <Button
                            size="small"
                            color="error"
                            onClick={() => setSelectedReports([])}
                            sx={{ textTransform: "none", fontSize: "0.8rem" }}
                        >
                            Clear All
                        </Button>
                    )}
                </Box>

                {selectedReports.length === 0 ? (
                    <Paper
                        sx={{
                            p: 6,
                            textAlign: "center",
                            borderRadius: 2,
                            border: "2px dashed #cbd5e1",
                            backgroundColor: "#f8fafc",
                            flexShrink: 0
                        }}
                    >
                        {loadingPreset ? (
                            <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", py: 4 }}>
                                <CircularProgress size={36} sx={{ color: "#1E3A8A", mb: 2 }} />
                                <Typography fontWeight={600} color="#1E3A8A">
                                    Loading preset configuration & templates...
                                </Typography>
                            </Box>
                        ) : (
                            <>
                                <TuneIcon sx={{ fontSize: 48, color: "#94a3b8", mb: 1 }} />
                                <Typography fontWeight={600} color="#64748b">
                                    No reports added yet
                                </Typography>
                                <Typography variant="body2" color="#94a3b8" mb={2}>
                                    Use the dropdown above to choose reports, configure modes, templates, and export formats.
                                </Typography>
                            </>
                        )}
                    </Paper>
                ) : (
                    <Box sx={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
                        {loadingPreset && (
                            <Box
                                sx={{
                                    position: "absolute",
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    bottom: 0,
                                    bgcolor: "rgba(255, 255, 255, 0.7)",
                                    zIndex: 10,
                                    display: "flex",
                                    flexDirection: "column",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    backdropFilter: "blur(2px)",
                                    borderRadius: 2,
                                }}
                            >
                                <CircularProgress size={40} sx={{ color: "#1E3A8A", mb: 1.5 }} />
                                <Typography fontWeight={600} color="#1E3A8A" fontSize="0.9rem">
                                    Loading Preset Configuration...
                                </Typography>
                            </Box>
                        )}
                        <TableContainer
                            component={Paper}
                            variant="outlined"
                            sx={{
                                flex: 1,
                                minHeight: 0,
                                overflowY: "auto",
                                overflowX: "auto",
                                borderRadius: 2,
                                borderColor: "#cbd5e1",
                                boxShadow: "0 1px 3px 0 rgb(0 0 0 / 0.1)",
                                "&::-webkit-scrollbar": {
                                    width: "8px",
                                    height: "8px",
                                },
                                "&::-webkit-scrollbar-thumb": {
                                    backgroundColor: "#94a3b8",
                                    borderRadius: "4px",
                                },
                            }}
                        >
                            <DndContext
                                sensors={sensors}
                                collisionDetection={closestCenter}
                                onDragEnd={handleDragEnd}
                            >
                                <Table stickyHeader size="small" sx={{ width: "100%" }}>
                                    <TableHead>
                                        <TableRow sx={{ "& th": { bgcolor: "#1E3A8A", color: "#ffffff", fontWeight: 700, fontSize: "0.82rem", py: 1.2 } }}>
                                            <TableCell sx={{ width: "8%", minWidth: 80 }} align="center">S.No</TableCell>
                                            <TableCell sx={{ width: "24%", minWidth: 180 }}>Report Name</TableCell>
                                            <TableCell sx={{ width: "26%", minWidth: 200 }}>Report Mode(s)</TableCell>
                                            <TableCell sx={{ width: "22%", minWidth: 180 }}>Saved Template</TableCell>
                                            <TableCell sx={{ width: "14%", minWidth: 140 }}>Export Style</TableCell>
                                            <TableCell sx={{ width: "6%", minWidth: 70 }} align="center">Action</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        <SortableContext
                                            items={selectedReports.map((r) => r.id)}
                                            strategy={verticalListSortingStrategy}
                                        >
                                            {selectedReports.map((cfg, idx) => (
                                                <SortableReportRow
                                                    key={cfg.id}
                                                    cfg={cfg}
                                                    idx={idx}
                                                    onUpdateReport={handleUpdateReport}
                                                    onRemoveReport={handleRemoveReport}
                                                />
                                            ))}
                                        </SortableContext>
                                    </TableBody>
                                </Table>
                            </DndContext>
                        </TableContainer>
                    </Box>
                )}
            </Box>

            {/* Save / Edit Preset Dialog */}
            <Dialog open={saveDialogOpen} onClose={() => setSaveDialogOpen(false)} maxWidth="xs" fullWidth>
                <DialogTitle sx={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 1 }}>
                    <BookmarkBorderIcon color="primary" /> {selectedPresetId ? "Edit / Update Batch Export Preset" : "Save Batch Export Preset"}
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" mb={2}>
                        {selectedPresetId
                            ? `Update "${presetNameInput || "the selected preset"}" with the current set of ${selectedReports.length} report(s) and configurations.`
                            : `Save this set of ${selectedReports.length} report(s) and their options as a template to quickly reuse in the future.`}
                    </Typography>
                    <TextField
                        autoFocus
                        size="small"
                        label="Preset Template Name"
                        placeholder="e.g. Daily Management Pack"
                        fullWidth
                        value={presetNameInput}
                        onChange={(e) => setPresetNameInput(e.target.value)}
                    />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setSaveDialogOpen(false)} sx={{ textTransform: "none", color: "#64748b" }}>
                        Cancel
                    </Button>
                    <Button
                        variant="contained"
                        onClick={handleSavePreset}
                        sx={{ textTransform: "none", bgcolor: "#1E3A8A", "&:hover": { bgcolor: "#172554" } }}
                    >
                        {selectedPresetId ? "Update Preset" : "Save Preset"}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default BatchExportScreen;
