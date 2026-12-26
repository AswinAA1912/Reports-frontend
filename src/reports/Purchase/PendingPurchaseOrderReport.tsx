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
    IconButton,
    Menu,
    TextField,
    MenuItem,
    Typography,
    Tooltip,
    Button,
    Switch,
    Checkbox,
    FormControlLabel,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    CircularProgress,
} from "@mui/material";
import dayjs from "dayjs";
import SettingsIcon from "@mui/icons-material/Settings";
import { SettingsService } from "../../services/reportSettings.services";
import { toast } from "react-toastify";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import GroupWorkIcon from "@mui/icons-material/GroupWork";
import AppLayout, { useToggleMode } from "../../Layout/appLayout";
import PageHeader from "../../Layout/PageHeader";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import CommonPagination from "../../Components/CommonPagination";
import { DndContext, closestCenter } from "@dnd-kit/core";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import {
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
    arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import {
    PendingPurchaseOrderReportService,
} from "../../services/pendingPurchaseOrder.service";

const ABSTRACT_DEFAULT_KEYS = [
    "Ledger_Date",
    "invoice_no",
    "Retailer_Name",
    "itemCount",
    "Total_Invoice_value",
];

const EXPANDED_DEFAULT_KEYS = [
    "Ledger_Date",
    "invoice_no",
    "Product_Name",
    "Bill_Qty",
    "Arrived_Qty",
    "Pending_Qty",
    "Rate",
    "Amount",
    "Retailer_Name",
];

const NUMERIC_KEYS = [
    "Bill_Qty",
    "Arrived_Qty",
    "Pending_Qty",
    "Bal_Qty",
    "Rate",
    "Item_Rate",
    "Taxable_Rate",
    "Free_Qty",
    "Total_Qty",
    "Amount",
    "Taxable_Amount",
    "Tax_Rate",
    "Cgst",
    "Cgst_Amo",
    "Sgst",
    "Sgst_Amo",
    "Igst",
    "Igst_Amo",
    "Final_Amo",
    "Total_Before_Tax",
    "Total_Tax",
    "CSGT_Total",
    "SGST_Total",
    "IGST_Total",
    "Round_off",
    "Total_Invoice_value",
    "itemCount",
    "inwardQuantity",
    "pendingInwardQty",
    "pendingInvoiceWeight",
    "convertedQuantity",
];

const formatCreatedOn = (dateString: any): string => {
    if (!dateString) return "-";
    if (
        typeof dateString === "string" &&
        (dateString.includes("a.m.") || dateString.includes("p.m."))
    ) {
        return dateString;
    }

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

/* ================= TYPES ================= */

type ColumnConfig = {
    key: string;
    label: string;
    enabled: boolean;
    isNumeric?: boolean;
    order: number;
};

type FiltersMap = {
    Date: { to: string; from?: string };
    abstractColumnFilters: Record<string, string[] | undefined>;
    expandedColumnFilters: Record<string, string[] | undefined>;
};

/* ================= HELPERS ================= */

const buildAbstractData = (rows: any[]) => {
    const map: Record<string, any> = {};

    rows.forEach((row) => {
        if (!map[row.invoice_no]) {
            map[row.invoice_no] = {
                ...row,
                itemCount: row.itemCount ?? row.Item_Count ?? 0,
            };
        } else if (!row.itemCount && !row.Item_Count) {
            map[row.invoice_no].itemCount += 1;
        }
    });

    return Object.values(map);
};

type DynamicColumnMeta = {
    key: string;
    label: string;
    isNumeric: boolean;
};

const getItemQuantities = (it: any) => {
    const orderedQty = Number(it?.Bill_Qty ?? 0);
    const arrivedQty = Number(it?.inwardQuantity ?? 0);
    const pendingQty =
        it?.pendingInwardQty !== undefined && it?.pendingInwardQty !== null
            ? Number(it.pendingInwardQty)
            : Math.max(0, orderedQty - arrivedQty);
    return { orderedQty, arrivedQty, pendingQty };
};

const extractStaffFields = (
    po: any,
    staffMetaMap: Map<string, DynamicColumnMeta>
): Record<string, string> => {
    const staffList = Array.isArray(po?.Staff_Involved_List)
        ? po.Staff_Involved_List
        : [];
    const staffValuesByKey: Record<string, string[]> = {};

    staffList.forEach((staff: any) => {
        const empType = String(staff?.EmpType ?? "").trim();
        const empName = String(staff?.EmpName ?? "").trim();
        if (!empType || !empName) return;

        const staffKey = `staff_${empType}`;
        if (!staffMetaMap.has(staffKey)) {
            staffMetaMap.set(staffKey, {
                key: staffKey,
                label: empType,
                isNumeric: false,
            });
        }

        if (!staffValuesByKey[staffKey]) {
            staffValuesByKey[staffKey] = [];
        }
        if (!staffValuesByKey[staffKey].includes(empName)) {
            staffValuesByKey[staffKey].push(empName);
        }
    });

    const staffFields: Record<string, string> = {};
    Object.entries(staffValuesByKey).forEach(([key, names]) => {
        if (names.length > 0) {
            staffFields[key] = names.join(", ");
        }
    });
    return staffFields;
};

const extractParameterFields = (
    item: any,
    paramMetaMap: Map<string, DynamicColumnMeta>
): Record<string, string | number> => {
    const paramsList = Array.isArray(item?.parameters) ? item.parameters : [];
    const paramValuesByKey: Record<string, string[]> = {};

    paramsList.forEach((param: any) => {
        const paramName = String(param?.parameterNameGet ?? "").trim();
        const rawVal = param?.ParameterValueOne;
        const trimmedVal =
            rawVal !== undefined && rawVal !== null
                ? String(rawVal).trim()
                : "";
        if (!paramName || trimmedVal === "") return;

        const paramKey = `param_${paramName}`;
        const isParamNumeric =
            String(param?.parameterDataType ?? "").trim().toLowerCase() ===
            "number";

        if (!paramMetaMap.has(paramKey)) {
            paramMetaMap.set(paramKey, {
                key: paramKey,
                label: paramName,
                isNumeric: isParamNumeric,
            });
        } else if (!isParamNumeric) {
            paramMetaMap.get(paramKey)!.isNumeric = false;
        }

        if (!paramValuesByKey[paramKey]) {
            paramValuesByKey[paramKey] = [];
        }
        paramValuesByKey[paramKey].push(trimmedVal);
    });

    const paramFields: Record<string, string | number> = {};
    Object.entries(paramValuesByKey).forEach(([key, vals]) => {
        const meta = paramMetaMap.get(key);
        if (vals.length === 1) {
            const singleVal = vals[0];
            const numVal = Number(singleVal);
            if (meta?.isNumeric && !isNaN(numVal)) {
                paramFields[key] = numVal;
            } else {
                if (meta && meta.isNumeric && isNaN(numVal)) {
                    meta.isNumeric = false;
                }
                paramFields[key] = singleVal;
            }
        } else if (vals.length > 1) {
            if (meta) {
                meta.isNumeric = false;
            }
            paramFields[key] = vals.join(", ");
        }
    });

    return paramFields;
};

const formatFieldLabel = (key: string): string =>
    key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const extractNestedArrayFields = (
    items: any,
    prefix: string,
    labelPrefix: string,
    metaMap: Map<string, DynamicColumnMeta>
): Record<string, string | number> => {
    const list = Array.isArray(items) ? items : [];
    const valuesByKey: Record<string, string[]> = {};
    const numericCandidateByKey: Record<string, boolean> = {};

    list.forEach((entry: any) => {
        if (!entry || typeof entry !== "object") return;

        Object.keys(entry).forEach((rawKey) => {
            const val = entry[rawKey];
            if (Array.isArray(val) || (typeof val === "object" && val !== null)) {
                return;
            }
            const trimmedVal =
                val !== undefined && val !== null ? String(val).trim() : "";
            if (!trimmedVal) return;

            const colKey = `${prefix}_${rawKey}`;
            const isNum = typeof val === "number" && !isNaN(val);

            if (!metaMap.has(colKey)) {
                metaMap.set(colKey, {
                    key: colKey,
                    label: `${labelPrefix} ${formatFieldLabel(rawKey)}`,
                    isNumeric: isNum,
                });
            } else if (!isNum) {
                metaMap.get(colKey)!.isNumeric = false;
            }

            if (numericCandidateByKey[colKey] === undefined) {
                numericCandidateByKey[colKey] = isNum;
            } else if (!isNum) {
                numericCandidateByKey[colKey] = false;
            }

            if (!valuesByKey[colKey]) {
                valuesByKey[colKey] = [];
            }
            if (!valuesByKey[colKey].includes(trimmedVal)) {
                valuesByKey[colKey].push(trimmedVal);
            }
        });
    });

    const out: Record<string, string | number> = {};
    Object.entries(valuesByKey).forEach(([colKey, vals]) => {
        const meta = metaMap.get(colKey);
        if (vals.length === 1) {
            const numVal = Number(vals[0]);
            if (meta?.isNumeric && numericCandidateByKey[colKey] && !isNaN(numVal)) {
                out[colKey] = numVal;
            } else {
                if (meta && !numericCandidateByKey[colKey]) {
                    meta.isNumeric = false;
                }
                out[colKey] = vals[0];
            }
        } else if (vals.length > 1) {
            if (meta) {
                meta.isNumeric = false;
            }
            out[colKey] = vals.join(", ");
        }
    });

    return out;
};

const extractPoAbstractParameterFields = (
    products: any[],
    paramMetaMap: Map<string, DynamicColumnMeta>
): Record<string, string | number> => {
    const valuesByKey: Record<string, string[]> = {};
    const singleNumValueByKey: Record<string, number | null> = {};

    products.forEach((item: any) => {
        const itemParams = extractParameterFields(item, paramMetaMap);
        Object.entries(itemParams).forEach(([key, val]) => {
            const strVal = String(val).trim();
            if (!strVal) return;

            if (!valuesByKey[key]) {
                valuesByKey[key] = [];
            }
            if (!valuesByKey[key].includes(strVal)) {
                valuesByKey[key].push(strVal);
            }

            if (typeof val === "number" && !isNaN(val)) {
                singleNumValueByKey[key] =
                    singleNumValueByKey[key] === undefined ? val : null;
            } else {
                singleNumValueByKey[key] = null;
            }
        });
    });

    const out: Record<string, string | number> = {};
    Object.entries(valuesByKey).forEach(([key, vals]) => {
        const meta = paramMetaMap.get(key);
        if (vals.length === 1 && singleNumValueByKey[key] !== null && meta?.isNumeric) {
            out[key] = singleNumValueByKey[key] as number;
        } else {
            if (vals.length > 1 && meta) {
                meta.isNumeric = false;
            }
            out[key] = vals.join(", ");
        }
    });

    return out;
};

const buildColumnsFromApi = (
    rows: any[],
    mode: "Abstract" | "Expanded",
    dynamicEnabledColumns: DynamicColumnMeta[] = [],
    dynamicOptionalColumns: DynamicColumnMeta[] = []
): ColumnConfig[] => {
    if (!rows.length) return [];

    const defaults =
        mode === "Abstract" ? ABSTRACT_DEFAULT_KEYS : EXPANDED_DEFAULT_KEYS;

    const dynamicEnabledMap = new Map<string, DynamicColumnMeta>(
        dynamicEnabledColumns.map((col) => [col.key, col])
    );
    const dynamicMetaMap = new Map<string, DynamicColumnMeta>(
        [...dynamicEnabledColumns, ...dynamicOptionalColumns].map((col) => [
            col.key,
            col,
        ])
    );

    const normalizeKey = (key: string) => {
        if (key === "Item_Count") return "itemCount";
        if (key.includes("Reatailer")) return key.replace(/Reatailer/g, "Retailer");
        return key;
    };

    const keySet = new Set<string>();

    rows.forEach((row) => {
        Object.keys(row).forEach((k) => {
            keySet.add(normalizeKey(k));
        });
    });

    if (mode === "Abstract") {
        keySet.add("itemCount");
    }

    dynamicMetaMap.forEach((_, colKey) => {
        keySet.add(colKey);
    });

    const keys = Array.from(keySet).filter((key) =>
        rows.every((r) => typeof r[key] !== "object" || r[key] === null)
    );

    const dynamicEnabledKeys = dynamicEnabledColumns
        .map((d) => d.key)
        .filter((k) => keys.includes(k) && !defaults.includes(k));

    const orderedKeys = [
        ...defaults.filter((k) => keys.includes(k)),
        ...dynamicEnabledKeys,
        ...keys.filter(
            (k) => !defaults.includes(k) && !dynamicEnabledKeys.includes(k)
        ),
    ];

    return orderedKeys.map((key, index) => {
        const dynamicMeta = dynamicMetaMap.get(key);
        return {
            key,
            label: dynamicMeta
                ? dynamicMeta.label
                : key === "invoice_no"
                ? "Invoice No"
                : key === "Ledger_Date"
                ? "Ledger Date"
                : key === "Retailer_Name"
                ? "Retailer Name"
                : key === "Product_Name"
                ? "Product Name"
                : key === "Bill_Qty"
                ? "Bill Qty"
                : key === "Arrived_Qty"
                ? "Arrived Qty"
                : key === "Pending_Qty"
                ? "Pending Qty"
                : key === "Bal_Qty"
                ? "Bal Qty"
                : key === "itemCount"
                ? "Item Count"
                : key === "Total_Invoice_value"
                ? "Total Invoice Value"
                : formatFieldLabel(key),
            enabled:
                defaults.includes(key) ||
                dynamicEnabledMap.has(key) ||
                key === "invoice_no",
            isNumeric: NUMERIC_KEYS.includes(key) || Boolean(dynamicMeta?.isNumeric),
            order: index,
        };
    });
};

const NESTED_PO_KEYS = new Set([
    "Products_List",
    "Staff_Involved_List",
    "ConvertedInvoice",
    "tripDetails",
    "tripMappings",
    "parameters",
    "tripAssigned",
]);

const stripNestedFields = (obj: Record<string, any>) => {
    const out: Record<string, any> = {};
    Object.keys(obj || {}).forEach((k) => {
        if (NESTED_PO_KEYS.has(k)) return;
        const val = obj[k];
        if (Array.isArray(val) || (typeof val === "object" && val !== null)) return;
        out[k] = val;
    });
    return out;
};

const isPendingItem = (it: any): boolean => {
    const { orderedQty, arrivedQty, pendingQty } = getItemQuantities(it);
    return arrivedQty < orderedQty || pendingQty > 0;
};

const isPendingPO = (po: any): boolean => {
    const products = Array.isArray(po?.Products_List) ? po.Products_List : [];
    if (products.length > 0) {
        return products.some(isPendingItem);
    }
    const tripStatus = String(po?.tripStatusGet ?? "").trim().toLowerCase();
    if (tripStatus) {
        return tripStatus !== "completed";
    }
    return true;
};

const normalizeRow = (row: any) => {
    const newRow: any = {};

    Object.keys(row).forEach((key) => {
        if (NESTED_PO_KEYS.has(key)) return;
        const val = row[key];
        if (Array.isArray(val) || (typeof val === "object" && val !== null)) return;

        let newKey = key;

        if (key === "Item_Count") newKey = "itemCount";
        if (key.includes("Reatailer")) {
            newKey = key.replace(/Reatailer/g, "Retailer");
        }

        newRow[newKey] = val;
    });

    if (newRow.invoice_no === undefined) {
        newRow.invoice_no = row.Po_Inv_No ?? row.PO_No ?? row.PO_Id;
    }
    newRow.Ledger_Date =
        row.Po_Date ?? row.PO_Date ?? row.Ledger_Date ?? row.Po_Inv_Date ?? row.Order_Date;
    delete newRow.Po_Date;
    delete newRow.PO_Date;
    if (newRow.Product_Name === undefined && row.Item_Name !== undefined) {
        newRow.Product_Name = row.Item_Name;
    }
    if (newRow.Rate === undefined && row.Item_Rate !== undefined) {
        newRow.Rate = row.Item_Rate;
    }
    if (newRow.Bal_Qty === undefined) {
        newRow.Bal_Qty = row.pendingInwardQty ?? row.pendingInvoiceWeight;
    }
    if (newRow.Amount === undefined && row.Total_Amount !== undefined) {
        newRow.Amount = row.Total_Amount;
    }
    if (newRow.Total_Invoice_value === undefined && row.Total_Invoice_Value !== undefined) {
        newRow.Total_Invoice_value = row.Total_Invoice_Value;
    }

    return newRow;
};

/* ================= COMPONENT ================= */

const PendingPurchaseOrder: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");
    const monthStart = dayjs().startOf("month").format("YYYY-MM-DD");
    const { toggleMode, setToggleMode } = useToggleMode();

    /* ===== DATA ===== */
    const [abstractRows, setAbstractRows] = useState<any[]>([]);
    const [expandedRows, setExpandedRows] = useState<any[]>([]);
    const rawRows =
        toggleMode === "Expanded" ? expandedRows : abstractRows;

    const [showCancelledOnly, setShowCancelledOnly] = useState(false);
    const reportTitleName = showCancelledOnly
        ? "Cancelled Purchase Order"
        : "Pending Purchase Order";

    /* ===== COLUMNS ===== */
    const [abstractColumns, setAbstractColumns] = useState<ColumnConfig[]>([]);
    const [expandedColumns, setExpandedColumns] = useState<ColumnConfig[]>([]);
    const columns =
        toggleMode === "Expanded" ? expandedColumns : abstractColumns;
    const setColumns =
        toggleMode === "Expanded" ? setExpandedColumns : setAbstractColumns;

    /* ===== UI STATE ===== */
    const [page, setPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(100);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [settingsAnchor, setSettingsAnchor] =
        useState<null | HTMLElement>(null);
    const [filterAnchor, setFilterAnchor] =
        useState<null | HTMLElement>(null);
    const [activeHeader, setActiveHeader] = useState<string | null>(null);

    /* ===== FILTERS ===== */
    const [filters, setFilters] = useState<FiltersMap>({
        Date: { from: monthStart, to: today },
        abstractColumnFilters: {},
        expandedColumnFilters: {},
    });
    const activeColumnFilters =
        toggleMode === "Expanded"
            ? filters.expandedColumnFilters
            : filters.abstractColumnFilters;
    const tableContainerRef = React.useRef<HTMLDivElement | null>(null);

    /* ===== GROUPING STATE ===== */
    const [groupDialogOpen, setGroupDialogOpen] = useState(false);
    const [abstractGrouping, setAbstractGrouping] = useState<string[]>([]);
    const [expandedGrouping, setExpandedGrouping] = useState<string[]>([]);
    const [abstractLoaded, setAbstractLoaded] = useState(false);
    const [expandedLoaded, setExpandedLoaded] = useState(false);

    const [abstractPendingGrouping, setAbstractPendingGrouping] = useState<string[]>([]);
    const [expandedPendingGrouping, setExpandedPendingGrouping] = useState<string[]>([]);

    const [abstractExpandedKeys, setAbstractExpandedKeys] = useState<string[]>([]);
    const [expandedExpandedKeys, setExpandedExpandedKeys] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [templateConfig, setTemplateConfig] = useState<{
        abstract: ColumnConfig[];
        expanded: ColumnConfig[];
    } | null>(null);
    const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
    const [isEditTemplate, setIsEditTemplate] = useState(false);
    const [saveDialogOpen, setSaveDialogOpen] = useState(false);
    const [reportName, setReportName] = useState("");
    const [isMobileTemplate, setIsMobileTemplate] = useState(false);
    const [parentReportName, setParentReportName] = useState("PENDING PURCHASE ORDER");
    const [spConfig] = useState({
        abstractSP: "Reporting_Online_Purchase_Order_VW",
        expandedSP: "Reporting_Online_Purchase_Order_Item_VW",
    });

    const [tempDateFilter, setTempDateFilter] = useState({
        from: monthStart,
        to: today,
    });

    const HEADER_HEIGHT = 36;

    /* ================= LOAD DATA ================= */

    useEffect(() => {
        if (abstractLoaded && expandedLoaded) {
            setLoading(false);
            return;
        }

        let isCancelled = false;
        setLoading(true);

        PendingPurchaseOrderReportService.getPendingPurchaseOrder({
            Fromdate: filters.Date.from || filters.Date.to,
            Todate: filters.Date.to,
        })
            .then((res) => {
                if (isCancelled) return;

                const rawPayload = res.data?.data as any;
                const apiRowsRaw = Array.isArray(rawPayload?.data)
                    ? rawPayload.data
                    : Array.isArray(rawPayload)
                    ? rawPayload
                    : [];

                const pendingOrders = apiRowsRaw.filter(isPendingPO);

                // ===== BUILD EXPANDED DATA & COLUMNS =====
                const itemWiseRows: any[] = [];
                const paramMetaMap = new Map<string, DynamicColumnMeta>();
                const staffMetaMap = new Map<string, DynamicColumnMeta>();
                const expandedNestedMetaMap = new Map<string, DynamicColumnMeta>();

                pendingOrders.forEach((po: any) => {
                    const products = (
                        Array.isArray(po.Products_List) ? po.Products_List : []
                    ).filter(isPendingItem);
                    if (!products.length) return;

                    const poScalar = stripNestedFields(po);
                    const staffFields = extractStaffFields(po, staffMetaMap);
                    const poNestedFields = {
                        ...extractNestedArrayFields(
                            po.ConvertedInvoice,
                            "ConvertedInvoice",
                            "Converted Invoice",
                            expandedNestedMetaMap
                        ),
                        ...extractNestedArrayFields(
                            po.tripDetails,
                            "tripDetails",
                            "Trip Details",
                            expandedNestedMetaMap
                        ),
                        ...extractNestedArrayFields(
                            po.tripMappings,
                            "tripMappings",
                            "Trip Mappings",
                            expandedNestedMetaMap
                        ),
                    };

                    products.forEach((item: any) => {
                        const itemScalar = stripNestedFields(item);
                        const { arrivedQty, pendingQty } =
                            getItemQuantities(item);
                        const paramFields = extractParameterFields(
                            item,
                            paramMetaMap
                        );
                        const itemNestedFields = extractNestedArrayFields(
                            item.tripAssigned,
                            "tripAssigned",
                            "Trip Assigned",
                            expandedNestedMetaMap
                        );

                        itemWiseRows.push(
                            normalizeRow({
                                ...poScalar,
                                ...itemScalar,
                                Arrived_Qty: arrivedQty,
                                Pending_Qty: pendingQty,
                                ...paramFields,
                                ...staffFields,
                                ...poNestedFields,
                                ...itemNestedFields,
                            })
                        );
                    });
                });

                itemWiseRows.sort((a: any, b: any) => {
                    const dateA = dayjs(a.Ledger_Date);
                    const dateB = dayjs(b.Ledger_Date);
                    if (!dateA.isValid()) return 1;
                    if (!dateB.isValid()) return -1;
                    return dateB.valueOf() - dateA.valueOf();
                });

                const dynamicExpandedColumns: DynamicColumnMeta[] = [
                    ...Array.from(paramMetaMap.values()),
                    ...Array.from(staffMetaMap.values()),
                ];

                const rawExpandedCols = buildColumnsFromApi(
                    itemWiseRows,
                    "Expanded",
                    dynamicExpandedColumns,
                    Array.from(expandedNestedMetaMap.values())
                );
                const finalExpandedCols = templateConfig?.expanded?.length
                    ? applyTemplateToColumns(
                          rawExpandedCols,
                          templateConfig.expanded
                      )
                    : rawExpandedCols;

                setExpandedRows(itemWiseRows);
                setExpandedColumns(finalExpandedCols);
                setExpandedLoaded(true);

                // ===== BUILD ABSTRACT DATA & COLUMNS =====
                const abstractParamMetaMap = new Map<string, DynamicColumnMeta>();
                const abstractStaffMetaMap = new Map<string, DynamicColumnMeta>();
                const abstractNestedMetaMap = new Map<string, DynamicColumnMeta>();

                const abstractInput = pendingOrders.map((po: any) => {
                    const pendingProducts = Array.isArray(po.Products_List)
                        ? po.Products_List.filter(isPendingItem)
                        : [];
                    const billQty = pendingProducts.reduce(
                        (sum: number, it: any) =>
                            sum + getItemQuantities(it).orderedQty,
                        0
                    );
                    const arrivedQty = pendingProducts.reduce(
                        (sum: number, it: any) =>
                            sum + getItemQuantities(it).arrivedQty,
                        0
                    );
                    const pendingQty = pendingProducts.reduce(
                        (sum: number, it: any) =>
                            sum + getItemQuantities(it).pendingQty,
                        0
                    );

                    const staffFields = extractStaffFields(
                        po,
                        abstractStaffMetaMap
                    );
                    const paramFields = extractPoAbstractParameterFields(
                        pendingProducts,
                        abstractParamMetaMap
                    );
                    const poNestedFields = {
                        ...extractNestedArrayFields(
                            po.ConvertedInvoice,
                            "ConvertedInvoice",
                            "Converted Invoice",
                            abstractNestedMetaMap
                        ),
                        ...extractNestedArrayFields(
                            po.tripDetails,
                            "tripDetails",
                            "Trip Details",
                            abstractNestedMetaMap
                        ),
                        ...extractNestedArrayFields(
                            po.tripMappings,
                            "tripMappings",
                            "Trip Mappings",
                            abstractNestedMetaMap
                        ),
                    };

                    return normalizeRow({
                        ...stripNestedFields(po),
                        Bill_Qty: billQty,
                        Arrived_Qty: arrivedQty,
                        Pending_Qty: pendingQty,
                        itemCount: Array.isArray(po.Products_List)
                            ? pendingProducts.length
                            : po.itemCount ?? po.Item_Count ?? 0,
                        ...paramFields,
                        ...staffFields,
                        ...poNestedFields,
                    });
                });

                const abstractData = buildAbstractData(abstractInput);

                abstractData.sort((a: any, b: any) => {
                    const dateA = dayjs(a.Ledger_Date);
                    const dateB = dayjs(b.Ledger_Date);
                    if (!dateA.isValid()) return 1;
                    if (!dateB.isValid()) return -1;
                    return dateB.valueOf() - dateA.valueOf();
                });

                const abstractOptionalDynamicCols: DynamicColumnMeta[] = [
                    ...Array.from(abstractParamMetaMap.values()),
                    ...Array.from(abstractStaffMetaMap.values()),
                    ...Array.from(abstractNestedMetaMap.values()),
                ];

                const rawAbstractCols = buildColumnsFromApi(
                    abstractData,
                    "Abstract",
                    [],
                    abstractOptionalDynamicCols
                );
                const finalAbstractCols = templateConfig?.abstract?.length
                    ? applyTemplateToColumns(
                          rawAbstractCols,
                          templateConfig.abstract
                      )
                    : rawAbstractCols;

                setAbstractRows(abstractData);
                setAbstractColumns(finalAbstractCols);
                setAbstractLoaded(true);

                setPage(1);
            })
            .catch((err) => {
                if (isCancelled) return;
                console.error("Pending Purchase Order Report API Error:", err);
                setAbstractLoaded(true);
                setExpandedLoaded(true);
            })
            .finally(() => {
                if (!isCancelled) {
                    setLoading(false);
                }
            });

        return () => {
            isCancelled = true;
        };
    }, [
        filters.Date.from,
        filters.Date.to,
        templateConfig,
        abstractLoaded,
        expandedLoaded,
    ]);

    // ===== RESET ONLY WHEN DATE FILTER / TEMPLATE CHANGE =====
    useEffect(() => {
        setAbstractLoaded(false);
        setExpandedLoaded(false);
    }, [filters.Date.from, filters.Date.to, templateConfig]);

    const appliedGroupBy =
        toggleMode === "Expanded" ? expandedGrouping : abstractGrouping;

    const setAppliedGroupBy =
        toggleMode === "Expanded" ? setExpandedGrouping : setAbstractGrouping;

    const pendingGroupBy =
        toggleMode === "Expanded"
            ? expandedPendingGrouping
            : abstractPendingGrouping;

    const setPendingGroupBy =
        toggleMode === "Expanded"
            ? setExpandedPendingGrouping
            : setAbstractPendingGrouping;

    const expandedKeys =
        toggleMode === "Expanded" ? expandedExpandedKeys : abstractExpandedKeys;

    const setExpandedKeys =
        toggleMode === "Expanded"
            ? setExpandedExpandedKeys
            : setAbstractExpandedKeys;

    /* ================= FILTERING ================= */

    const filteredRows = useMemo(() => {
        return rawRows.filter((row) => {
            const statusCancel = String(row.Status_Cancel ?? "").trim().toLowerCase();
            const convertStatus = String(row.Convert_Status ?? "").trim().toLowerCase();
            const statusGet = String(row.statusGet ?? "").trim().toLowerCase();
            const isCancelled =
                statusCancel === "cancelled" ||
                convertStatus === "cancelled" ||
                statusGet === "nill";

            if (showCancelledOnly) {
                if (!isCancelled) return false;
            } else {
                if (isCancelled) return false;
                if (convertStatus && convertStatus !== "pending") return false;
            }

            for (const [key, values] of Object.entries(activeColumnFilters)) {
                if (key === "Ledger_Date") continue;
                if (values === undefined) continue;
                const rowValue = String(row[key] ?? "");
                if (!values.includes(rowValue)) return false;
            }

            return true;
        });
    }, [rawRows, activeColumnFilters, showCancelledOnly]);

    const allNumericKeys = useMemo(() => {
        const set = new Set(NUMERIC_KEYS);
        columns.forEach((c) => {
            if (c.isNumeric) set.add(c.key);
        });
        return Array.from(set);
    }, [columns]);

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
        filteredAndSortedData: numFilteredAndSortedRows,
        getMinMax,
        clearRangeFilter,
    } = useNumericalFilter(filteredRows, allNumericKeys);

    // Reset transient UI state (pagination, numeric sort/range, open menus, scroll) when toggling Abstract <-> Expanded
    useEffect(() => {
        setPage(1);
        setNumSortConfig(null);
        setNumRangeFilter({});
        setFilterAnchor(null);
        setNumFilterAnchor(null);
        setSettingsAnchor(null);
        setActiveHeader(null);
        if (tableContainerRef.current) {
            tableContainerRef.current.scrollTop = 0;
            tableContainerRef.current.scrollLeft = 0;
        }
    }, [toggleMode, setNumSortConfig, setNumRangeFilter, setNumFilterAnchor]);

    /* ================= TOTALS ================= */

    const getTotal = (key: string) => {
        const values = filteredRows
            .map((row) => Number(row[key]))
            .filter((v) => !isNaN(v));

        const total = values.reduce((sum, v) => sum + v, 0);

        return total.toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    };

    /* ================= PAGINATION & GROUPING ================= */

    const buildGroupedData = React.useCallback(
        (data: any[], level: number, parentKey = ""): any[] => {
            const groupKey = appliedGroupBy[level];
            if (!groupKey) return data;

            const map = new Map<string, any[]>();

            for (const row of data) {
                const rawVal = row[groupKey];
                const val =
                    groupKey === "Created_on"
                        ? rawVal
                            ? formatCreatedOn(rawVal)
                            : "-"
                        : String(rawVal ?? "Others");
                if (!map.has(val)) map.set(val, []);
                map.get(val)!.push(row);
            }

            return Array.from(map.entries()).map(([value, rows]) => ({
                __group: true,
                __key: `${parentKey}${groupKey}:${value}`,
                __value: value,
                __level: level,
                __rows: rows,
            }));
        },
        [appliedGroupBy]
    );

    const groupedRows = useMemo(() => {
        if (!appliedGroupBy.length) return numFilteredAndSortedRows;
        return buildGroupedData(numFilteredAndSortedRows, 0);
    }, [numFilteredAndSortedRows, appliedGroupBy, buildGroupedData]);

    const flattenRows = (rows: any[]): any[] => {
        const result: any[] = [];

        const walk = (list: any[]) => {
            for (const r of list) {
                result.push(r);
                if (r.__group && expandedKeys.includes(r.__key)) {
                    walk(
                        buildGroupedData(
                            r.__rows,
                            r.__level + 1,
                            `${r.__key} > `
                        )
                    );
                }
            }
        };

        walk(rows);
        return result;
    };

    const totalRowsForPagination = useMemo(() => {
        return appliedGroupBy.length
            ? flattenRows(groupedRows).length
            : numFilteredAndSortedRows.length;
    }, [groupedRows, numFilteredAndSortedRows, appliedGroupBy, expandedKeys]);

    const finalRows = useMemo(() => {
        const rows = appliedGroupBy.length
            ? flattenRows(groupedRows)
            : numFilteredAndSortedRows;

        return rows.slice((page - 1) * rowsPerPage, page * rowsPerPage);
    }, [groupedRows, numFilteredAndSortedRows, page, rowsPerPage, appliedGroupBy, expandedKeys]);

    const enabledColumns = useMemo(
        () =>
            [...columns]
                .filter((c) => {
                    if (!c.enabled) return false;
                    if (
                        (c.key.startsWith("param_") ||
                            c.key.startsWith("staff_")) &&
                        filteredRows.length > 0
                    ) {
                        return filteredRows.some((r) => {
                            const val = r[c.key];
                            return (
                                val !== undefined &&
                                val !== null &&
                                String(val).trim() !== ""
                            );
                        });
                    }
                    return true;
                })
                .sort((a, b) => a.order - b.order),
        [columns, filteredRows]
    );

    /* ================= EXPORTS ================= */

    const exportRows = useMemo(() => {
        return appliedGroupBy.length
            ? flattenRows(groupedRows)
            : numFilteredAndSortedRows;
    }, [groupedRows, numFilteredAndSortedRows, appliedGroupBy, expandedKeys]);

    const handleExportExcel = () => {
        const rows = exportRows.map((row) => {
            const obj: any = {};

            enabledColumns.forEach((c) => {
                if (row.__group) {
                    if (c.key === appliedGroupBy[row.__level]) {
                        obj[c.label] = row.__value;
                    } else if (c.isNumeric) {
                        obj[c.label] = getGroupTotal(row.__rows, c.key);
                    } else {
                        obj[c.label] = "";
                    }
                } else {
                    if (c.key === "Created_on" && row[c.key]) {
                        obj[c.label] = formatCreatedOn(row[c.key]);
                    } else if (c.key === "Ledger_Date" && row[c.key]) {
                        obj[c.label] = dayjs(row[c.key]).format("DD/MM/YYYY");
                    } else {
                        obj[c.label] = row[c.key] ?? "";
                    }
                }
            });

            return obj;
        });

        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();

        XLSX.utils.book_append_sheet(wb, ws, `${toggleMode} Report`);

        XLSX.writeFile(
            wb,
            `${reportTitleName} Report_${toggleMode}_${dayjs().format("DDMMYYYY")}.xlsx`
        );
    };

    const handleExportPDF = () => {
        const doc = new jsPDF("l", "mm", "a4");

        const rows = exportRows.map((row) =>
            enabledColumns.map((c) => {
                if (row.__group) {
                    if (c.key === appliedGroupBy[row.__level]) {
                        return row.__value;
                    } else if (c.isNumeric) {
                        return getGroupTotal(row.__rows, c.key);
                    } else {
                        return "";
                    }
                }

                if (c.key === "Created_on" && row[c.key]) {
                    return formatCreatedOn(row[c.key]);
                }
                if (c.key === "Ledger_Date" && row[c.key]) {
                    return dayjs(row[c.key]).format("DD/MM/YYYY");
                }
                return row[c.key] ?? "";
            })
        );

        doc.text(`${reportTitleName} Report (${toggleMode})`, 14, 10);

        autoTable(doc, {
            startY: 15,
            head: [enabledColumns.map((c) => c.label)],
            body: rows,
            styles: { fontSize: 7 },
        });

        doc.save(
            `${reportTitleName} Report_${toggleMode}_${dayjs().format("DDMMYYYY")}.pdf`
        );
    };

    /* ================= TEMPLATE ================= */

    const applyTemplateToColumns = (
        liveColumns: ColumnConfig[],
        templateColumns: any[]
    ): ColumnConfig[] => {
        const mapped = templateColumns.map((t: any, index: number) => {
            const existing = liveColumns.find((c) => c.key === t.key);

            return {
                key: t.key,
                label: t.label || existing?.label || t.key,
                enabled: Boolean(t.enabled),
                isNumeric: Boolean(
                    existing?.isNumeric || NUMERIC_KEYS.includes(t.key)
                ),
                order: t.order ?? index,
            };
        });

        const maxMappedOrder = mapped.reduce(
            (max, m) => Math.max(max, Number(m.order ?? 0)),
            -1
        );

        const missing = liveColumns
            .filter((col) => !mapped.some((m: any) => m.key === col.key))
            .map((col, idx) => ({
                ...col,
                enabled: false,
                order: maxMappedOrder + 1 + idx,
            }));

        return [...mapped, ...missing];
    };

    const loadTemplate = async (reportId: number) => {
        try {
            setLoading(true);

            setSelectedTemplateId(reportId);
            setIsEditTemplate(true);

            const [absRes, expRes] = await Promise.all([
                SettingsService.getReportEditData({
                    reportId,
                    typeId: 1,
                }),
                SettingsService.getReportEditData({
                    reportId,
                    typeId: 2,
                }),
            ]);

            if (
                absRes?.data?.success === false ||
                expRes?.data?.success === false
            ) {
                throw new Error("Failed to Load Template");
            }

            const abstractCols = absRes.data?.data?.columns || [];
            const expandedCols = expRes.data?.data?.columns || [];

            setTemplateConfig({
                abstract: abstractCols,
                expanded: expandedCols,
            });

            const loadedReportName =
                absRes.data?.data?.reportInfo?.Report_Name ||
                expRes.data?.data?.reportInfo?.Report_Name;
            if (loadedReportName) {
                setReportName(loadedReportName);
            }
            const reportInfo = absRes.data?.data?.reportInfo || expRes.data?.data?.reportInfo;
            if (reportInfo) {
                setIsMobileTemplate(
                    reportInfo.Mobile === 1 ||
                    reportInfo.Mobile === true ||
                    reportInfo.mobile === 1 ||
                    reportInfo.mobile === true
                );
            }

            const loadedParentReport =
                absRes.data?.data?.reportInfo?.Parent_Report ||
                expRes.data?.data?.reportInfo?.Parent_Report;
            if (loadedParentReport) {
                setParentReportName(loadedParentReport);
            }

            const absGrouping = abstractCols
                .filter((x: any) => x.groupBy > 0)
                .sort((a: any, b: any) => a.groupBy - b.groupBy)
                .map((x: any) => x.key);

            const expGrouping = expandedCols
                .filter((x: any) => x.groupBy > 0)
                .sort((a: any, b: any) => a.groupBy - b.groupBy)
                .map((x: any) => x.key);

            setAbstractGrouping(absGrouping);
            setExpandedGrouping(expGrouping);

            setAbstractPendingGrouping(absGrouping);
            setExpandedPendingGrouping(expGrouping);

            setAbstractExpandedKeys([]);
            setExpandedExpandedKeys([]);

            setAbstractLoaded(false);
            setExpandedLoaded(false);

            setAbstractRows([]);
            setExpandedRows([]);

            setAbstractColumns([]);
            setExpandedColumns([]);

            toast.success("Template Loaded");
        } catch (error) {
            console.error(error);
            toast.error("Failed to Load Template");
        } finally {
            setLoading(false);
        }
    };

    const buildTemplatePayload = (
        cols: ColumnConfig[],
        fallbackTemplateCols: any[] | undefined,
        grouping: string[]
    ) => {
        const sourceCols: ColumnConfig[] = cols.length
            ? cols
            : (fallbackTemplateCols || []).map((t: any, idx: number) => ({
                  key: t.key,
                  label: t.label || t.key,
                  enabled: Boolean(t.enabled),
                  isNumeric: NUMERIC_KEYS.includes(t.key),
                  order: t.order ?? idx,
              }));

        return sourceCols.map((col) => ({
            key: col.key,
            label: col.label,
            enabled: Boolean(col.enabled),
            order: col.order,
            groupBy: grouping.includes(col.key)
                ? grouping.indexOf(col.key) + 1
                : 0,
            dataType: "nvarchar",
        }));
    };

    const handleQuickSave = async () => {
        try {
            const trimmedReportName = reportName.trim();
            if (!trimmedReportName) {
                toast.error("Enter Report Name");
                return;
            }

            const abstractPayload = buildTemplatePayload(
                abstractColumns,
                templateConfig?.abstract,
                abstractGrouping
            );
            const expandedPayload = buildTemplatePayload(
                expandedColumns,
                templateConfig?.expanded,
                expandedGrouping
            );

            if (!abstractPayload.length && !expandedPayload.length) {
                toast.error("No columns available to save");
                return;
            }

            const userData = JSON.parse(localStorage.getItem("user") || "{}");
            const createdBy = userData?.id || 0;

            if (selectedTemplateId) {
                const absUpdateRes = await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 1,
                    reportName: trimmedReportName,
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: abstractPayload,
                });
                if (absUpdateRes?.data && absUpdateRes.data.success === false) {
                    throw new Error(
                        absUpdateRes.data.message || "Update Failed"
                    );
                }

                const expUpdateRes = await SettingsService.updateReport({
                    reportId: selectedTemplateId,
                    typeId: 2,
                    reportName: trimmedReportName,
                    mobile: isMobileTemplate ? 1 : 0,
                    columns: expandedPayload,
                });
                if (expUpdateRes?.data && expUpdateRes.data.success === false) {
                    throw new Error(
                        expUpdateRes.data.message || "Update Failed"
                    );
                }

                toast.success("Template Updated Successfully");
            } else {
                const saveRes = await SettingsService.saveReportSettings({
                    reportName: trimmedReportName,
                    parentReport: parentReportName || "PENDING PURCHASE ORDER",
                    abstractSP: spConfig.abstractSP,
                    expandedSP: spConfig.expandedSP,
                    abstractColumns: abstractPayload,
                    expandedColumns: expandedPayload,
                    createdBy,
                    mobile: isMobileTemplate ? 1 : 0,
                });
                if (saveRes?.data && saveRes.data.success === false) {
                    throw new Error(saveRes.data.message || "Save Failed");
                }

                toast.success("Template Saved Successfully");
            }

            setSaveDialogOpen(false);

            setTimeout(() => {
                window.location.reload();
            }, 400);
        } catch (err: any) {
            toast.error(err?.message || "Save Failed");
        }
    };

    /* ================= FILTER MENU ================= */

    const filterOptions = useMemo(() => {
        if (!activeHeader) return [];

        const rowsForOptions = numFilteredAndSortedRows.filter((row) => {
            for (const [key, values] of Object.entries(activeColumnFilters)) {
                if (key === activeHeader) continue;
                if (values === undefined) continue;

                const rowValue = String(row[key] ?? "");
                if (!values.includes(rowValue)) return false;
            }

            return true;
        });

        return Array.from(
            new Set(
                rowsForOptions
                    .map((r) => r[activeHeader!])
                    .filter(Boolean)
                    .map((v) => String(v))
            )
        );
    }, [activeHeader, numFilteredAndSortedRows, activeColumnFilters]);

    const groupableColumns = useMemo(() => {
        return enabledColumns.map((c) => ({
            key: c.key,
            label: c.label,
        }));
    }, [enabledColumns]);

    const serialRef = React.useRef(0);

    const getGroupTotal = (rows: any[], key: string) => {
        const values = rows
            .map((r) => Number(r[key]))
            .filter((v) => !isNaN(v));

        const total = values.reduce((sum, v) => sum + v, 0);

        return total.toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    };

    const renderRows = (rows: any[]) =>
        rows.map((row: any, rowIndex: number) => {
            if (row.__group) {
                const expanded = expandedKeys.includes(row.__key);

                return (
                    <React.Fragment key={row.__key}>
                        <TableRow sx={{ background: "#E2E8F0" }}>
                            <TableCell>
                                <IconButton
                                    size="small"
                                    onClick={() =>
                                        setExpandedKeys((p) =>
                                            p.includes(row.__key)
                                                ? p.filter((x) => x !== row.__key)
                                                : [...p, row.__key]
                                        )
                                    }
                                >
                                    {expanded ? (
                                        <ExpandMoreIcon fontSize="small" />
                                    ) : (
                                        <ChevronRightIcon fontSize="small" />
                                    )}
                                </IconButton>
                            </TableCell>

                            {enabledColumns.map((c) => {
                                const currentGroupKey = appliedGroupBy[row.__level];

                                if (c.key === currentGroupKey) {
                                    const displayVal =
                                        c.key === "Created_on"
                                            ? row.__value &&
                                              row.__value !== "-" &&
                                              !row.__value.includes("m.")
                                                ? formatCreatedOn(row.__value)
                                                : row.__value
                                            : row.__value;

                                    return (
                                        <TableCell
                                            key={c.key}
                                            align={c.isNumeric ? "right" : "left"}
                                            sx={{ fontWeight: 700 }}
                                        >
                                            {displayVal}
                                        </TableCell>
                                    );
                                }

                                if (c.isNumeric) {
                                    return (
                                        <TableCell
                                            key={c.key}
                                            align="right"
                                            sx={{ fontWeight: 600 }}
                                        >
                                            {getGroupTotal(row.__rows, c.key)}
                                        </TableCell>
                                    );
                                }

                                return (
                                    <TableCell
                                        key={c.key}
                                        align={c.isNumeric ? "right" : "left"}
                                    />
                                );
                            })}
                        </TableRow>
                    </React.Fragment>
                );
            }

            return (
                <TableRow
                    key={
                        row.Trans_Id ??
                        row.Id ??
                        `${row.invoice_no ?? "row"}-${rowIndex}`
                    }
                >
                    <TableCell>{++serialRef.current}</TableCell>

                    {enabledColumns.map((c) => {
                        const align = c.isNumeric ? "right" : "left";
                        if (c.key === "Ledger_Date") {
                            return (
                                <TableCell key={c.key} align={align}>
                                    {row[c.key]
                                        ? dayjs(row[c.key]).format("DD/MM/YYYY")
                                        : "-"}
                                </TableCell>
                            );
                        }

                        if (c.key === "Created_on") {
                            return (
                                <TableCell key={c.key} align={align}>
                                    {formatCreatedOn(row[c.key])}
                                </TableCell>
                            );
                        }

                        return (
                            <TableCell key={c.key} align={align}>
                                {row[c.key]}
                            </TableCell>
                        );
                    })}
                </TableRow>
            );
        });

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

    /* ================= RENDER ================= */

    return (
        <>
            <PageHeader
                toggleMode={toggleMode}
                onToggleChange={setToggleMode}
                onExportExcel={handleExportExcel}
                onExportPDF={handleExportPDF}
                parentReportName="PENDING PURCHASE ORDER"
                onReportChange={(template) => {
                    if (!template) {
                        if (selectedTemplateId === null && !isEditTemplate) {
                            return;
                        }
                        const todayDate = dayjs().format("YYYY-MM-DD");
                        const monthStartDate = dayjs().startOf("month").format("YYYY-MM-DD");

                        setIsEditTemplate(false);
                        setSelectedTemplateId(null);
                        setReportName("");
                        setIsMobileTemplate(false);
                        setParentReportName("PENDING PURCHASE ORDER");
                        setTemplateConfig(null);

                        setToggleMode("Abstract");

                        setFilters({
                            Date: { from: monthStartDate, to: todayDate },
                            abstractColumnFilters: {},
                            expandedColumnFilters: {},
                        });

                        setTempDateFilter({
                            from: monthStartDate,
                            to: todayDate,
                        });

                        setAbstractGrouping([]);
                        setExpandedGrouping([]);
                        setAbstractPendingGrouping([]);
                        setExpandedPendingGrouping([]);
                        setAbstractExpandedKeys([]);
                        setExpandedExpandedKeys([]);

                        setAbstractColumns([]);
                        setExpandedColumns([]);

                        setAbstractRows([]);
                        setExpandedRows([]);

                        setAbstractLoaded(false);
                        setExpandedLoaded(false);

                        setPage(1);

                        return;
                    }

                    setIsEditTemplate(true);
                    setSelectedTemplateId(template.Report_Id);
                    setReportName(template.Report_Name);
                    setIsMobileTemplate(
                        template.Mobile === 1 ||
                        template.Mobile === true ||
                        template.mobile === 1 ||
                        template.mobile === true
                    );

                    loadTemplate(template.Report_Id);
                }}
                onQuickSave={(parentName) => {
                    setParentReportName(parentName || "PENDING PURCHASE ORDER");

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
                                    setPendingGroupBy(appliedGroupBy);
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
                onToggle={() => {
                    setDrawerOpen((p) => {
                        if (!p) {
                            setTempDateFilter({
                                from: filters.Date.from || filters.Date.to,
                                to: filters.Date.to,
                            });
                        }
                        return !p;
                    });
                }}
                onClose={() => setDrawerOpen(false)}
                fromDate={tempDateFilter.from}
                onFromDateChange={(v) =>
                    setTempDateFilter((p) => ({ ...p, from: v }))
                }
                toDate={tempDateFilter.to}
                onToDateChange={(v) =>
                    setTempDateFilter((p) => ({ ...p, to: v }))
                }
                onApply={() => {
                    setFilters((p) => ({
                        ...p,
                        Date: {
                            from: tempDateFilter.from || tempDateFilter.to,
                            to: tempDateFilter.to,
                        },
                    }));
                    setDrawerOpen(false);
                }}
                showSaleOrderStatusFilter={true}
                orderStatusLabel="Purchase Order Status"
                pendingOrderLabel="Pending Purchase Order"
                saleOrderStatusValue={showCancelledOnly ? "cancelled" : "pending"}
                onSaleOrderStatusChange={(value) => {
                    setShowCancelledOnly(value === "cancelled");
                    setPage(1);
                }}
            />

            <AppLayout fullWidth>
                <Box sx={{ overflow: "auto", mt: 1 }}>
                    <TableContainer
                        ref={tableContainerRef}
                        component={Paper}
                        sx={{
                            maxHeight: "calc(100vh - 105px)",
                            "& th, & td": { fontSize: "0.75rem" },
                        }}
                    >
                        <Table key={toggleMode} size="small">
                            <TableHead
                                sx={{
                                    background: "#1E3A8A",
                                    position: "sticky",
                                    top: 0,
                                    zIndex: 3,
                                    height: HEADER_HEIGHT,
                                }}
                            >
                                <TableRow>
                                    <TableCell
                                        sx={{
                                            color: "#fff",
                                            fontWeight: 500,
                                            width: 70,
                                        }}
                                    >
                                        S.No
                                    </TableCell>

                                    {enabledColumns.map((c) => (
                                        <TableCell
                                            key={c.key}
                                            align={c.isNumeric ? "right" : "left"}
                                            sx={{
                                                color: "#fff",
                                                cursor: "pointer",
                                                backgroundColor: appliedGroupBy.includes(c.key)
                                                    ? "#1E40AF"
                                                    : "inherit",
                                                fontWeight: appliedGroupBy.includes(c.key)
                                                    ? 700
                                                    : 500,
                                            }}
                                            onClick={(e) => {
                                                if (c.isNumeric) {
                                                    openNumFilter(e, c.key);
                                                } else {
                                                    setActiveHeader(c.key);
                                                    if (c.key === "Ledger_Date") {
                                                        setTempDateFilter({
                                                            from: filters.Date.from || "",
                                                            to: filters.Date.to || today,
                                                        });
                                                    }
                                                    setFilterAnchor(e.currentTarget);
                                                }
                                            }}
                                        >
                                            {c.isNumeric ? (
                                                <SortableHeaderLabel
                                                    label={c.label}
                                                    columnKey={c.key}
                                                    sortConfig={numSortConfig}
                                                    onSort={handleNumSort}
                                                    isFiltered={Boolean(activeColumnFilters[c.key] !== undefined || numRangeFilter?.[c.key])}
                                                    onOpenFilter={(e) => openNumFilter(e, c.key)}
                                                />
                                            ) : (
                                                <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.4 }}>
                                                    <span>{c.label}</span>
                                                    {activeColumnFilters[c.key] !== undefined && (
                                                        <FilterAltIcon sx={{ fontSize: "0.9rem", color: "#fff" }} />
                                                    )}
                                                </Box>
                                            )}
                                        </TableCell>
                                    ))}
                                </TableRow>

                                <TableRow sx={{ background: "#f3f4f6" }}>
                                    <TableCell>Total</TableCell>
                                    {enabledColumns.map((c) => (
                                        <TableCell
                                            key={c.key}
                                            align={c.isNumeric ? "right" : "left"}
                                        >
                                            {c.isNumeric ? getTotal(c.key) : ""}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>

                            <TableBody>
                                {loading ||
                                (toggleMode === "Abstract" && !abstractLoaded) ||
                                (toggleMode === "Expanded" && !expandedLoaded) ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={enabledColumns.length + 1}
                                            align="center"
                                            sx={{ py: 6 }}
                                        >
                                            <CircularProgress size={30} />
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    (() => {
                                        serialRef.current = appliedGroupBy.length
                                            ? 0
                                            : (page - 1) * rowsPerPage;
                                        return renderRows(finalRows);
                                    })()
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    <CommonPagination
                        totalRows={totalRowsForPagination}
                        page={page}
                        rowsPerPage={rowsPerPage}
                        onPageChange={setPage}
                        onRowsPerPageChange={(rows) => {
                            setRowsPerPage(rows);
                            setPage(1);
                        }}
                    />
                </Box>
            </AppLayout>

            <HeaderFilterMenu
                anchorEl={filterAnchor}
                open={Boolean(filterAnchor)}
                onClose={() => setFilterAnchor(null)}
                columnLabel={
                    columns.find((c) => c.key === activeHeader)?.label ||
                    activeHeader ||
                    undefined
                }
                options={filterOptions}
                selectedValues={
                    activeHeader ? activeColumnFilters[activeHeader] : undefined
                }
                onFilterChange={(newSelected) => {
                    if (!activeHeader) return;
                    const targetKey =
                        toggleMode === "Expanded"
                            ? "expandedColumnFilters"
                            : "abstractColumnFilters";
                    setFilters((p) => {
                        const copy = { ...p[targetKey] };
                        if (newSelected === undefined) {
                            delete copy[activeHeader];
                        } else {
                            copy[activeHeader] = newSelected;
                        }
                        return { ...p, [targetKey]: copy };
                    });
                    setPage(1);
                }}
                isDateColumn={activeHeader === "Ledger_Date"}
                dateFrom={tempDateFilter.from}
                dateTo={tempDateFilter.to}
                onDateChange={(dates) => setTempDateFilter(dates)}
                onApplyDate={() => {
                    setFilters((prev) => ({
                        ...prev,
                        Date: {
                            to: tempDateFilter.to,
                        },
                    }));
                    setFilterAnchor(null);
                }}
            />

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

                            const oldIndex = enabledCols.findIndex(
                                (c) => c.key === active.id
                            );
                            const newIndex = enabledCols.findIndex(
                                (c) => c.key === over.id
                            );

                            const reordered = arrayMove(
                                enabledCols,
                                oldIndex,
                                newIndex
                            );

                            return prev.map((col) => {
                                const idx = reordered.findIndex(
                                    (r) => r.key === col.key
                                );
                                return idx !== -1 ? { ...col, order: idx } : col;
                            });
                        });
                    }}
                >
                    <SortableContext
                        items={columns
                            .filter((c) => c.enabled)
                            .sort((a, b) => a.order - b.order)
                            .map((c) => c.key)}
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
                                        activeColumnFilters[col.key] !== undefined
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
                                <Typography fontSize="0.75rem">
                                    {col.label}
                                </Typography>
                            </Box>

                            <Switch
                                size="medium"
                                checked={false}
                                onChange={() =>
                                    setColumns((prev) => {
                                        const maxOrder = prev.length
                                            ? Math.max(...prev.map((c) => c.order))
                                            : 0;

                                        return prev.map((c) =>
                                            c.key === col.key
                                                ? {
                                                      ...c,
                                                      enabled: true,
                                                      order: maxOrder + 1,
                                                  }
                                                : c
                                        );
                                    })
                                }
                                sx={{
                                    "& .MuiSwitch-switchBase.Mui-checked": {
                                        color: "#1E3A8A",
                                    },
                                    "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track":
                                        {
                                            backgroundColor: "#b5b9c4",
                                        },
                                    "& .MuiSwitch-track": {
                                        backgroundColor: "#CBD5E1",
                                    },
                                }}
                            />
                        </Box>
                    ))}
            </Menu>

            {/* ===== GROUPING ===== */}
            <Dialog
                open={groupDialogOpen}
                onClose={() => setGroupDialogOpen(false)}
                fullWidth
                maxWidth="sm"
            >
                <DialogTitle>Group By Columns</DialogTitle>

                <DialogContent>
                    {[0, 1, 2].map((level) => (
                        <TextField
                            key={level}
                            select
                            fullWidth
                            margin="dense"
                            label={`Level ${level + 1}`}
                            value={pendingGroupBy[level] || ""}
                            onChange={(e) => {
                                const copy = [...pendingGroupBy];
                                copy[level] = e.target.value;
                                setPendingGroupBy(copy);
                            }}
                        >
                            <MenuItem value="">
                                No Grouping (Level {level + 1})
                            </MenuItem>

                            {groupableColumns.map((col) => (
                                <MenuItem
                                    key={col.key}
                                    value={col.key}
                                    disabled={pendingGroupBy.includes(col.key)}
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
                        color="info"
                        onClick={() => {
                            setAppliedGroupBy(pendingGroupBy.filter(Boolean));
                            setExpandedKeys([]);
                            setGroupDialogOpen(false);
                        }}
                    >
                        Apply
                    </Button>
                </DialogActions>
            </Dialog>

            {/* ************************** SAVE TEMPLATE ************************* */}
            <Dialog
                open={saveDialogOpen}
                onClose={() => setSaveDialogOpen(false)}
            >
                <DialogTitle>
                    {isEditTemplate ? "Edit Template" : "Create Template"}
                </DialogTitle>

                <DialogContent sx={{ minWidth: 350 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.5 }}>
                        <TextField
                            fullWidth
                            autoFocus
                            label="Report Name"
                            size="small"
                            margin="dense"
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
                    <Button onClick={() => setSaveDialogOpen(false)}>
                        Cancel
                    </Button>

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

export default PendingPurchaseOrder;
