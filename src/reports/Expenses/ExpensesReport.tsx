import { useEffect, useMemo, useState } from "react";
import {
    Box, Table, TableBody, TableCell, TableContainer,
    TableHead, TableRow, Paper, IconButton, Typography,
    Tooltip, Menu, Switch, CircularProgress, Button,
    Dialog, DialogTitle, DialogContent, DialogActions,
    RadioGroup, FormControlLabel, Radio, Breadcrumbs, Link
} from "@mui/material";

import SettingsIcon from "@mui/icons-material/Settings";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import TableChartIcon from "@mui/icons-material/TableChart";
import { arrayMove } from "@dnd-kit/sortable";

import {
    DndContext, closestCenter, PointerSensor,
    useSensor, useSensors
} from "@dnd-kit/core";

import {
    SortableContext, useSortable,
    verticalListSortingStrategy
} from "@dnd-kit/sortable";

import { CSS } from "@dnd-kit/utilities";

import AppLayout, { useToggleMode } from "../../Layout/appLayout";
import PageHeader from "../../Layout/PageHeader";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";

import dayjs from "dayjs";
import { toast } from "react-toastify";
import * as XLSX from "xlsx-js-style";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

import { onlinePaymentReportService } from "../../services/expenseReport.service";
import AccountingGroupAccordion from "../../Components/AccountingGroupAccordion";
import {
    AccountingGroupItem,
    AccountingOutstandingService,
} from "../../services/accountingOutstanding.service";

const formatINR = (v: number) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
    }).format(v);

const renderFormattedAmount = (v: number, textStyles?: any) => {
    const formatted = formatINR(v);
    const lastDotIndex = formatted.lastIndexOf(".");
    if (lastDotIndex === -1) {
        return <span style={textStyles}>{formatted}</span>;
    }
    const whole = formatted.substring(0, lastDotIndex);
    const fraction = formatted.substring(lastDotIndex);
    return (
        <span style={textStyles}>
            {whole}
            <span style={{ fontSize: "0.82em", opacity: 0.85 }}>{fraction}</span>
        </span>
    );
};

/* ================= MAPPING ================= */

export const mapExpenseData = (
    summary: any[],
    direct: any[],
    indirect: any[]
) => {

    const normalize = (val: any) =>
        String(val ?? "").trim();

    const mapper = (expenseList: any[]) => {

        const groupMap: any = {};

        /* Create fast lookup */
        const expenseMap = new Map(
            expenseList.map((x: any) => [
                normalize(x.Acc_Id),
                x
            ])
        );

        summary.forEach((row: any) => {

            const debitId = normalize(row.debit_ledger);
            const creditId = normalize(row.credit_ledger);

            const matchedExpense =
                expenseMap.get(debitId) ||
                expenseMap.get(creditId);

            /* ❌ Skip unmatched summary rows */
            if (!matchedExpense) return;

            const groupName =
                matchedExpense.Group_Name || "Others";

            const subKey =
                matchedExpense.Account_name || "Others";

            if (!groupMap[groupName]) {
                groupMap[groupName] = {
                    groupId: normalize(matchedExpense.Group_Id),
                    name: groupName,
                    dr: 0,
                    cr: 0,
                    balance: 0,
                    subGroups: {}
                };
            }

            if (!groupMap[groupName].subGroups[subKey]) {
                groupMap[groupName].subGroups[subKey] = {
                    name: subKey,
                    dr: 0,
                    cr: 0,
                    balance: 0,
                    ledgers: []
                };
            }

            const sub =
                groupMap[groupName].subGroups[subKey];

            /* DR MATCH */
            if (expenseMap.has(debitId)) {

                const amount = Number(
                    row.debit_amount || 0
                );

                groupMap[groupName].dr += amount;
                sub.dr += amount;

                sub.ledgers.push({
                    ...row,
                    entryType: "DR",
                    amount
                });
            }

            /* CR MATCH */
            if (expenseMap.has(creditId)) {

                const amount = Number(
                    row.credit_amount || 0
                );

                groupMap[groupName].cr += amount;
                sub.cr += amount;

                sub.ledgers.push({
                    ...row,
                    entryType: "CR",
                    amount
                });
            }

            sub.balance = sub.dr - sub.cr;
            groupMap[groupName].balance =
                groupMap[groupName].dr -
                groupMap[groupName].cr;
        });

        return {
            total: Object.values(groupMap).reduce(
                (sum: number, g: any) =>
                    sum + g.balance,
                0
            ),

            groups: Object.values(groupMap).map(
                (g: any) => ({
                    ...g,
                    subGroups: Object.values(
                        g.subGroups
                    )
                })
            )
        };
    };

    return {
        Direct: mapper(direct),
        Indirect: mapper(indirect)
    };
};

/* ================= SORT ================= */

const SortRow = ({ col, toggle }: any) => {
    const { attributes, listeners, setNodeRef, transform, transition } =
        useSortable({ id: col.key });

    return (
        <Box ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition }}
            display="flex" alignItems="center" gap={1} mb={1}
        >
            <IconButton {...listeners} {...attributes} size="small">
                <DragIndicatorIcon fontSize="small" />
            </IconButton>

            <Typography sx={{ flex: 1 }}>{col.label}</Typography>

            <Switch
                checked={col.enabled}
                onChange={() => toggle(col.key)}
            />
        </Box>
    );
};

/* ================= MAIN ================= */

const ExpensesReport = () => {

    const { toggleMode, setToggleMode } = useToggleMode();

    const today = dayjs().format("YYYY-MM-DD");

    const [data, setData] = useState<any>(null);
    const [accountingGroups, setAccountingGroups] = useState<AccountingGroupItem[]>([]);
    const [groupPath, setGroupPath] = useState<AccountingGroupItem[]>([]);
    const [expandedLedgers, setExpandedLedgers] = useState<string[]>([]);
    const [columns, setColumns] = useState<any[]>([]);

    const [loading, setLoading] = useState(false);
    const [settingsAnchor, setSettingsAnchor] =
        useState<null | HTMLElement>(null);

    const [drawerOpen, setDrawerOpen] = useState(false);
    const [fromDate, setFromDate] = useState(today);
    const [toDate, setToDate] = useState(today);

    const [filters, setFilters] = useState({
        Date: { from: today, to: today },
    });

    /* ================= EXPORT DIALOG STATE ================= */
    const [exportFormat, setExportFormat] = useState<"excel" | "pdf" | null>(null);
    const [exportTemplate, setExportTemplate] = useState<"normal" | "management">("management");

    const sensors = useSensors(useSensor(PointerSensor));

    /* ================= FETCH ================= */

    useEffect(() => {
        fetchData();
    }, [filters.Date.from, filters.Date.to]);

    useEffect(() => {
        AccountingOutstandingService.getAccountingGroups()
            .then((res) => {
                setAccountingGroups(Array.isArray(res.data?.data) ? res.data.data : []);
            })
            .catch(() => {
                setAccountingGroups([]);
            });
    }, []);

    const DEFAULT_ENABLED = [
        "payment_date",
        "payment_invoice_no",
        "voucher_name",
        "debit_amount",
        "credit_amount",
        "remarks",
        "Created_By",
    ];

    const buildColumns = (summary: any[]) => {
        if (!summary?.length) return [];

        // Fixed order columns
        const fixedOrder = [
            "payment_date",
            "payment_invoice_no",
            "voucher_name",
            "debit_amount",
            "credit_amount",
        ];

        // Remaining dynamic columns
        const remainingCols = Object.keys(summary[0])
            .filter(
                (key) =>
                    !fixedOrder.includes(key)
            )
            .map((key) => ({
                key,
                label: key.replace(/_/g, " ").toUpperCase(),
                enabled: DEFAULT_ENABLED.includes(key),
            }));

        // Final ordered columns
        const orderedCols = [
            {
                key: "payment_date",
                label: "PAYMENT DATE",
                enabled: true,
            },
            {
                key: "payment_invoice_no",
                label: "PAYMENT INVOICE NO",
                enabled: true,
            },
            {
                key: "voucher_name",
                label: "VOUCHER NAME",
                enabled: true,
            },
            {
                key: "debit_amount",
                label: "DEBIT AMOUNT",
                enabled: true,
            },
            {
                key: "credit_amount",
                label: "CREDIT AMOUNT",
                enabled: true,
            },
            ...remainingCols
        ];

        return orderedCols.map((col, index) => ({
            ...col,
            order: index
        }));
    };

    const sortedColumns = useMemo(() => {
        return [...columns].sort((a, b) => {
            if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
            return a.order - b.order;
        });
    }, [columns]);

    const enabledCols = sortedColumns.filter(c => c.enabled);

    const fetchData = async () => {
        try {
            setLoading(true);

            const res = await onlinePaymentReportService.getOnlinePaymentReport({
                Fromdate: filters.Date.from,
                Todate: filters.Date.to,
            });

            const mapped = mapExpenseData(
                res.Summary,
                res.DirectExpense,
                res.IndirectExpense
            );

            // ✅ Dynamic Columns
            const dynamicCols = buildColumns(res.Summary);

            setColumns(dynamicCols);
            setData(mapped);

            setExpandedLedgers([]);

        } catch {
            toast.error("Load failed ❌");
        } finally {
            setLoading(false);
        }
    };

    const handleDragEnd = (event: any) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        setColumns(cols => {
            const enabled = cols.filter(c => c.enabled);
            const disabled = cols.filter(c => !c.enabled);

            const activeList = enabled.some(c => c.key === active.id)
                ? enabled
                : disabled;

            const oldIndex = activeList.findIndex(c => c.key === active.id);
            const newIndex = activeList.findIndex(c => c.key === over.id);

            const reordered = arrayMove(activeList, oldIndex, newIndex);

            reordered.forEach((c, i) => (c.order = i));

            return [
                ...reordered,
                ...(activeList[0].enabled ? disabled : enabled),
            ];
        });
    };

    /* ================= EXPORT NORMAL EXCEL ================= */

    const exportNormalExcel = () => {
        try {
            if (!section) {
                toast.error("No data available");
                return;
            }

            const excelData: any[][] = [];

            excelData.push([
                `${activeType.toUpperCase()} EXPENSE REPORT`
            ]);

            excelData.push([
                `From : ${filters.Date.from}   To : ${filters.Date.to}`
            ]);

            excelData.push([]);

            section.groups.forEach((group: any) => {

                excelData.push([
                    `${group.name}`,
                    "",
                    "",
                    `DR : ${formatINR(group.dr)}`,
                    `CR : ${formatINR(group.cr)}`,
                    `BAL : ${formatINR(group.balance)}`
                ]);

                group.subGroups.forEach((sub: any) => {

                    excelData.push([
                        `   ${sub.name}`,
                        "",
                        "",
                        `DR : ${formatINR(sub.dr)}`,
                        `CR : ${formatINR(sub.cr)}`,
                        `BAL : ${formatINR(sub.balance)}`
                    ]);

                    excelData.push([
                        "S.NO",
                        ...enabledCols.map(
                            (col: any) => col.label
                        )
                    ]);

                    sub.ledgers.forEach(
                        (row: any, index: number) => {

                            excelData.push([
                                index + 1,

                                ...enabledCols.map(
                                    (col: any) => {

                                        if (
                                            col.key ===
                                            "payment_date"
                                        ) {
                                            return dayjs(
                                                row[col.key]
                                            ).format(
                                                "DD-MM-YYYY"
                                            );
                                        }

                                        if (
                                            col.key ===
                                            "debit_amount"
                                        ) {
                                            return row.entryType ===
                                                "DR"
                                                ? row.amount
                                                : "";
                                        }

                                        if (
                                            col.key ===
                                            "credit_amount"
                                        ) {
                                            return row.entryType ===
                                                "CR"
                                                ? row.amount
                                                : "";
                                        }

                                        return (
                                            row[col.key] ?? ""
                                        );
                                    }
                                )
                            ]);
                        }
                    );

                    excelData.push([]);
                });

                excelData.push([]);
            });

            const ws =
                XLSX.utils.aoa_to_sheet(excelData);

            ws["!cols"] = [
                { wch: 10 },
                ...enabledCols.map(() => ({
                    wch: 25,
                })),
            ];

            const wb = XLSX.utils.book_new();

            XLSX.utils.book_append_sheet(
                wb,
                ws,
                `${activeType} Expenses`
            );

            XLSX.writeFile(
                wb,
                `${activeType}_Expenses_Report_Normal.xlsx`
            );

            toast.success("Excel Exported ✅");

        } catch (err) {
            console.error(err);
            toast.error("Excel Export Failed ❌");
        }
    };

    /* ================= EXPORT MANAGEMENT EXCEL ================= */

    const exportManagementExcel = () => {
        try {
            if (!section) {
                toast.error("No data available");
                return;
            }

            const formatDisplayDate = (dStr: string) => {
                if (!dStr) return "";
                const d = dayjs(dStr);
                return d.isValid() ? d.format("DD.MM.YYYY") : dStr;
            };

            const dateHeader = filters.Date.from === filters.Date.to
                ? formatDisplayDate(filters.Date.to)
                : `${formatDisplayDate(filters.Date.from)} - ${formatDisplayDate(filters.Date.to)}`;

            const borderAll = {
                top: { style: "thin", color: { rgb: "000000" } },
                bottom: { style: "thin", color: { rgb: "000000" } },
                left: { style: "thin", color: { rgb: "000000" } },
                right: { style: "thin", color: { rgb: "000000" } },
            };

            const headerStyle = {
                font: { bold: true, sz: 11, name: "Calibri", color: { rgb: "000000" } },
                fill: { fgColor: { rgb: "FFFF00" } }, // Bright Yellow
                alignment: { horizontal: "center", vertical: "center" },
                border: borderAll,
            };

            const colHeaderStyle = {
                font: { bold: true, sz: 10, name: "Calibri", color: { rgb: "000000" } },
                fill: { fgColor: { rgb: "FFFFFF" } },
                alignment: { horizontal: "center", vertical: "center" },
                border: borderAll,
            };

            const groupStyle = {
                font: { bold: true, sz: 10, name: "Calibri", color: { rgb: "000000" } },
                alignment: { horizontal: "left", vertical: "center" },
                border: borderAll,
            };

            const subGroupStyle = {
                font: { sz: 9.5, name: "Calibri", color: { rgb: "000000" } },
                alignment: { horizontal: "left", vertical: "center" },
                border: borderAll,
            };

            const amountStyle = {
                font: { sz: 9.5, name: "Calibri", color: { rgb: "000000" } },
                alignment: { horizontal: "right", vertical: "center" },
                border: borderAll,
                numFmt: "#,##0.00",
            };

            const blankBorderedCell = {
                border: borderAll,
            };

            const footerTitleStyle = {
                font: { bold: true, sz: 11, name: "Calibri", color: { rgb: "000000" } },
                fill: { fgColor: { rgb: "FFFF00" } },
                alignment: { horizontal: "center", vertical: "center" },
                border: borderAll,
            };

            const footerAmountStyle = {
                font: { bold: true, sz: 11, name: "Calibri", color: { rgb: "000000" } },
                fill: { fgColor: { rgb: "FFFF00" } },
                alignment: { horizontal: "right", vertical: "center" },
                border: borderAll,
                numFmt: "#,##0.00",
            };

            const titleText = `${activeType === "Direct" ? "Direct" : "Indirect"} Expenses`;

            const rows: any[][] = [];

            // Row 0: Title Header
            rows.push([
                { v: titleText, s: headerStyle },
                { v: "", s: headerStyle }
            ]);

            // Row 1: Date Header
            rows.push([
                { v: dateHeader, s: headerStyle },
                { v: "", s: headerStyle }
            ]);

            // Row 2: Table Columns Header
            rows.push([
                { v: "Particulars", s: colHeaderStyle },
                { v: "Amount", s: colHeaderStyle }
            ]);

            let grandTotal = 0;

            section.groups.forEach((group: any) => {
                // Primary Group Header (Level 1)
                rows.push([
                    { v: group.name.toUpperCase(), s: groupStyle },
                    { v: "", s: blankBorderedCell }
                ]);

                group.subGroups.forEach((sub: any) => {
                    // Sub Group Row (Level 2: Account Name & Balance)
                    const amt = Number(sub.balance || 0);
                    grandTotal += amt;
                    rows.push([
                        { v: `    ${sub.name}`, s: subGroupStyle },
                        { v: amt, t: "n", s: amountStyle }
                    ]);
                });
            });

            // Grand Total Footer Row
            rows.push([
                { v: "Grand Total", s: footerTitleStyle },
                { v: grandTotal, t: "n", s: footerAmountStyle }
            ]);

            const ws = XLSX.utils.aoa_to_sheet(rows);

            // Merges for top headers
            ws["!merges"] = [
                { s: { r: 0, c: 0 }, e: { r: 0, c: 1 } },
                { s: { r: 1, c: 0 }, e: { r: 1, c: 1 } }
            ];

            // Column Widths
            ws["!cols"] = [
                { wch: 45 },
                { wch: 20 }
            ];

            // Row heights
            ws["!rows"] = [
                { hpt: 24 },
                { hpt: 20 },
                { hpt: 20 }
            ];

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Management Expenses");
            XLSX.writeFile(wb, `${activeType}_Expenses_Management_Report.xlsx`);

            toast.success("Management Excel Exported ✅");
        } catch (err) {
            console.error(err);
            toast.error("Management Excel Export Failed ❌");
        }
    };

    /* ================= EXPORT NORMAL PDF ================= */

    const exportNormalPDF = () => {

        try {

            if (!section) {
                toast.error("No data available");
                return;
            }

            const doc = new jsPDF(
                "landscape",
                "mm",
                "a4"
            );

            doc.setFontSize(15);

            doc.text(
                `${activeType} Expenses Report`,
                14,
                12
            );

            doc.setFontSize(10);

            doc.text(
                `From : ${filters.Date.from}   To : ${filters.Date.to}`,
                14,
                18
            );

            let startY = 25;

            section.groups.forEach(
                (group: any) => {

                    doc.setFontSize(11);

                    doc.text(
                        `${group.name} | DR : ${formatINR(
                            group.dr
                        )} | CR : ${formatINR(
                            group.cr
                        )} | BAL : ${formatINR(
                            group.balance
                        )}`,
                        14,
                        startY
                    );

                    startY += 6;

                    group.subGroups.forEach(
                        (sub: any) => {

                            doc.setFontSize(10);

                            doc.text(
                                `${sub.name} | DR : ${formatINR(
                                    sub.dr
                                )} | CR : ${formatINR(
                                    sub.cr
                                )} | BAL : ${formatINR(
                                    sub.balance
                                )}`,
                                18,
                                startY
                            );

                            startY += 4;

                            autoTable(doc, {
                                startY,

                                head: [[
                                    "S.NO",
                                    ...enabledCols.map(
                                        (c: any) =>
                                            c.label
                                    )
                                ]],

                                body:
                                    sub.ledgers.map(
                                        (
                                            row: any,
                                            index: number
                                        ) => [

                                                index + 1,

                                                ...enabledCols.map(
                                                    (
                                                        col: any
                                                    ) => {

                                                        if (
                                                            col.key ===
                                                            "payment_date"
                                                        ) {
                                                            return dayjs(
                                                                row[
                                                                col
                                                                    .key
                                                                ]
                                                            ).format(
                                                                "DD-MM-YYYY"
                                                            );
                                                        }

                                                        if (
                                                            col.key ===
                                                            "debit_amount"
                                                        ) {
                                                            return row.entryType ===
                                                                "DR"
                                                                ? formatINR(
                                                                    row.amount
                                                                )
                                                                : "";
                                                        }

                                                        if (
                                                            col.key ===
                                                            "credit_amount"
                                                        ) {
                                                            return row.entryType ===
                                                                "CR"
                                                                ? formatINR(
                                                                    row.amount
                                                                )
                                                                : "";
                                                        }

                                                        return row[
                                                            col
                                                                .key
                                                        ] ?? "";
                                                    }
                                                )
                                            ]
                                    ),

                                styles: {
                                    fontSize: 7,
                                    cellPadding: 2,
                                    textColor: [0, 0, 0],
                                },

                                headStyles: {
                                    fontStyle: "bold",
                                    fillColor: [30, 58, 138],
                                    textColor: [255, 255, 255],
                                },

                                theme: "grid",

                                margin: {
                                    left: 18,
                                    right: 10,
                                },
                            });

                            startY =
                                (
                                    doc as any
                                ).lastAutoTable
                                    .finalY + 8;

                            if (
                                startY > 180
                            ) {
                                doc.addPage();
                                startY = 15;
                            }
                        }
                    );

                    startY += 5;
                }
            );

            doc.save(
                `${activeType}_Expenses_Report_Normal.pdf`
            );

            toast.success(
                "PDF Exported ✅"
            );

        } catch (err) {
            console.error(err);
            toast.error(
                "PDF Export Failed ❌"
            );
        }
    };

    /* ================= EXPORT MANAGEMENT PDF ================= */

    const exportManagementPDF = () => {
        try {
            if (!section) {
                toast.error("No data available");
                return;
            }

            const doc = new jsPDF("portrait", "mm", "a4");

            const formatDisplayDate = (dStr: string) => {
                if (!dStr) return "";
                const d = dayjs(dStr);
                return d.isValid() ? d.format("DD.MM.YYYY") : dStr;
            };

            const dateHeader = filters.Date.from === filters.Date.to
                ? formatDisplayDate(filters.Date.to)
                : `${formatDisplayDate(filters.Date.from)} - ${formatDisplayDate(filters.Date.to)}`;

            const titleText = `${activeType === "Direct" ? "Direct" : "Indirect"} Expenses`;

            const tableBody: any[] = [];
            let grandTotal = 0;

            section.groups.forEach((group: any) => {
                // Group row (Level 1)
                tableBody.push([
                    {
                        content: group.name.toUpperCase(),
                        styles: { fontStyle: "bold", fontSize: 9.5, textColor: [0, 0, 0] }
                    },
                    {
                        content: "",
                        styles: { halign: "right", textColor: [0, 0, 0] }
                    }
                ]);

                group.subGroups.forEach((sub: any) => {
                    // Sub Group Row (Level 2: Account Name & Balance)
                    const amt = Number(sub.balance || 0);
                    grandTotal += amt;
                    tableBody.push([
                        {
                            content: `    ${sub.name}`,
                            styles: { fontSize: 9, textColor: [0, 0, 0] }
                        },
                        {
                            content: amt.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                            styles: { halign: "right", fontSize: 9, textColor: [0, 0, 0] }
                        }
                    ]);
                });
            });

            // Management Yellow Table using autoTable
            autoTable(doc, {
                startY: 15,
                margin: { left: 20, right: 20 },
                theme: "grid",
                styles: {
                    lineColor: [0, 0, 0],
                    lineWidth: 0.2,
                    cellPadding: 2,
                    textColor: [0, 0, 0],
                },
                head: [
                    [
                        {
                            content: titleText,
                            colSpan: 2,
                            styles: {
                                halign: "center",
                                fontStyle: "bold",
                                fontSize: 12,
                                fillColor: [255, 255, 0], // Bright Yellow
                                textColor: [0, 0, 0],
                            }
                        }
                    ],
                    [
                        {
                            content: dateHeader,
                            colSpan: 2,
                            styles: {
                                halign: "center",
                                fontStyle: "bold",
                                fontSize: 10,
                                fillColor: [255, 255, 0], // Bright Yellow
                                textColor: [0, 0, 0],
                            }
                        }
                    ],
                    [
                        {
                            content: "Particulars",
                            styles: {
                                halign: "center",
                                fontStyle: "bold",
                                fontSize: 9.5,
                                fillColor: [255, 255, 255],
                                textColor: [0, 0, 0],
                            }
                        },
                        {
                            content: "Amount",
                            styles: {
                                halign: "center",
                                fontStyle: "bold",
                                fontSize: 9.5,
                                fillColor: [255, 255, 255],
                                textColor: [0, 0, 0],
                            }
                        }
                    ]
                ],
                body: tableBody,
                foot: [
                    [
                        {
                            content: "Grand Total",
                            styles: {
                                halign: "center",
                                fontStyle: "bold",
                                fontSize: 11,
                                fillColor: [255, 255, 0],
                                textColor: [0, 0, 0],
                            }
                        },
                        {
                            content: grandTotal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                            styles: {
                                halign: "right",
                                fontStyle: "bold",
                                fontSize: 11,
                                fillColor: [255, 255, 0],
                                textColor: [0, 0, 0],
                            }
                        }
                    ]
                ],
                columnStyles: {
                    0: { cellWidth: 120 },
                    1: { cellWidth: 50 },
                }
            });

            doc.save(`${activeType}_Expenses_Management_Report.pdf`);
            toast.success("Management PDF Exported ✅");
        } catch (err) {
            console.error(err);
            toast.error("Management PDF Export Failed ❌");
        }
    };

    /* ================= CONFIRM EXPORT HANDLER ================= */

    const handleConfirmExport = () => {
        if (!exportFormat) return;

        if (exportFormat === "excel") {
            if (exportTemplate === "management") {
                exportManagementExcel();
            } else {
                exportNormalExcel();
            }
        } else if (exportFormat === "pdf") {
            if (exportTemplate === "management") {
                exportManagementPDF();
            } else {
                exportNormalPDF();
            }
        }

        setExportFormat(null);
    };

    const activeType = toggleMode === "Abstract" ? "Direct" : "Indirect";
    const section = data?.[activeType];

    const currentSelectedGroup =
        groupPath.length > 0 ? groupPath[groupPath.length - 1] : null;

    const getDescendantGroupKeys = useMemo(() => {
        const childrenMap = new Map<string, AccountingGroupItem[]>();
        accountingGroups.forEach((g) => {
            const pid = String(g.Parent_AC_id ?? g.Parent_Acc_Id ?? "").trim();
            const gid = String(g.Group_Id ?? "").trim();
            if (!pid || pid === gid) return;
            if (!childrenMap.has(pid)) childrenMap.set(pid, []);
            childrenMap.get(pid)!.push(g);
        });

        return (rootGroup: AccountingGroupItem) => {
            const ids = new Set<string>();
            const names = new Set<string>();
            const queue: AccountingGroupItem[] = [rootGroup];
            while (queue.length > 0) {
                const cur = queue.shift()!;
                const gid = String(cur.Group_Id ?? "").trim();
                const gname = String(cur.Group_Name ?? "").trim().toLowerCase();
                if (gid && !ids.has(gid)) {
                    ids.add(gid);
                    if (gname) names.add(gname);
                    (childrenMap.get(gid) || []).forEach((child) => queue.push(child));
                }
            }
            return { ids, names };
        };
    }, [accountingGroups]);

    const filteredSection = useMemo(() => {
        if (!section) return null;
        if (!currentSelectedGroup) return section;
        const { ids, names } = getDescendantGroupKeys(currentSelectedGroup);
        const matchingGroups = (section.groups || []).filter((g: any) => {
            const gid = String(g.groupId ?? "").trim();
            const gname = String(g.name ?? "").trim().toLowerCase();
            return (gid && ids.has(gid)) || (gname && names.has(gname));
        });
        return {
            ...section,
            groups: matchingGroups,
        };
    }, [section, currentSelectedGroup, getDescendantGroupKeys]);

    const getGroupExpenseTotals = (group: AccountingGroupItem) => {
        if (!section) return { dr: 0, cr: 0, balance: 0 };
        const { ids, names } = getDescendantGroupKeys(group);
        let dr = 0;
        let cr = 0;
        (section.groups || []).forEach((g: any) => {
            const gid = String(g.groupId ?? "").trim();
            const gname = String(g.name ?? "").trim().toLowerCase();
            if ((gid && ids.has(gid)) || (gname && names.has(gname))) {
                dr += g.dr || 0;
                cr += g.cr || 0;
            }
        });
        return { dr, cr, balance: dr - cr };
    };

    const getSectionSummary = (sec: any) => {
        const dr = sec.groups.reduce((s: number, g: any) => s + (g.dr || 0), 0);
        const cr = sec.groups.reduce((s: number, g: any) => s + (g.cr || 0), 0);
        const balance = dr - cr;

        return { dr, cr, balance };
    };

    const summary = filteredSection ? getSectionSummary(filteredSection) : null;

    const { accountingGroupsWithData, rootGroupsWithDataCount } = useMemo(() => {
        if (!section) {
            return { accountingGroupsWithData: [] as AccountingGroupItem[], rootGroupsWithDataCount: 0 };
        }
        const isPrimaryGroup = (grp: AccountingGroupItem) => {
            const gname = String(grp.Group_Name ?? "")
                .replace(/[^a-zA-Z0-9\s]/g, "")
                .trim()
                .toLowerCase();
            return gname === "primary";
        };
        const primaryIds = new Set(
            accountingGroups
                .filter(isPrimaryGroup)
                .map((g) => String(g.Group_Id ?? "").trim())
                .filter(Boolean)
        );
        const nonPrimaryGroups = accountingGroups.filter((g) => !isPrimaryGroup(g));
        const allIds = new Set(
            nonPrimaryGroups.map((g) => String(g.Group_Id ?? "").trim()).filter(Boolean)
        );
        const hasGroupData = (grp: AccountingGroupItem) => {
            const { ids, names } = getDescendantGroupKeys(grp);
            return (section.groups || []).some((g: any) => {
                const gid = String(g.groupId ?? "").trim();
                const gname = String(g.name ?? "").trim().toLowerCase();
                const matched = (gid && ids.has(gid)) || (gname && names.has(gname));
                return matched && ((g.dr || 0) !== 0 || (g.cr || 0) !== 0);
            });
        };
        const isRootGroup = (grp: AccountingGroupItem) => {
            const pid = String(grp.Parent_AC_id ?? grp.Parent_Acc_Id ?? "").trim();
            const gid = String(grp.Group_Id ?? "").trim();
            return !pid || pid === gid || primaryIds.has(pid) || !allIds.has(pid);
        };

        const rootRaw = nonPrimaryGroups.filter((g) => isRootGroup(g) && hasGroupData(g));
        const childRaw = nonPrimaryGroups.filter((g) => !isRootGroup(g) && hasGroupData(g));

        if (rootRaw.length === 0 && (section.groups || []).length > 0) {
            const fallbackRoots: AccountingGroupItem[] = (section.groups || [])
                .filter((g: any) => (g.dr || 0) !== 0 || (g.cr || 0) !== 0)
                .map((g: any) => ({
                    Group_Id: String(g.groupId || g.name),
                    Group_Name: String(g.name || "Others"),
                    Parent_AC_id: "0",
                }));
            return {
                accountingGroupsWithData: fallbackRoots,
                rootGroupsWithDataCount: fallbackRoots.length,
            };
        }

        return {
            accountingGroupsWithData: [...rootRaw, ...childRaw],
            rootGroupsWithDataCount: rootRaw.length,
        };
    }, [accountingGroups, section, getDescendantGroupKeys]);

    useEffect(() => {
        setGroupPath([]);
    }, [toggleMode]);

    const childAccountingGroupsCount = useMemo(() => {
        if (!currentSelectedGroup) return rootGroupsWithDataCount;
        const pid = String(currentSelectedGroup.Group_Id ?? "").trim();
        return accountingGroupsWithData.filter(
            (g) => String(g.Parent_AC_id ?? g.Parent_Acc_Id ?? "").trim() === pid &&
                String(g.Group_Id ?? "").trim() !== pid
        ).length;
    }, [accountingGroupsWithData, currentSelectedGroup, rootGroupsWithDataCount]);


    /* ================= RENDER ================= */

    return (
        <>
            <PageHeader
                toggleMode={toggleMode}
                onToggleChange={setToggleMode}
                onExportExcel={() => setExportFormat("excel")}
                onExportPDF={() => setExportFormat("pdf")}
                settingsSlot={
                    <Tooltip title="Table Settings">
                        <IconButton size="small"
                            onClick={(e) => setSettingsAnchor(e.currentTarget)}
                            sx={{
                                height: 24, width: 24,
                                backgroundColor: "#fff",
                                borderRadius: 0.5,
                            }} >
                            <SettingsIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                }
            />

            <ReportFilterDrawer
                open={drawerOpen}
                onClose={() => setDrawerOpen(false)}
                onToggle={() => setDrawerOpen(p => !p)}
                fromDate={fromDate}
                toDate={toDate}
                onFromDateChange={setFromDate}
                onToDateChange={setToDate}
                onApply={() =>
                    setFilters({ Date: { from: fromDate, to: toDate } })
                }
            />

            <AppLayout fullWidth>
                <Box p={1} sx={{
                    flex: 1,
                    minHeight: 0,
                    overflowY: "auto",
                    overflowX: "hidden",
                }}>

                    {/* 🔷 TOP PATH-WISE BREADCRUMB BAR */}
                    <Paper
                        elevation={0}
                        sx={{
                            border: "1px solid #cbd5e1",
                            borderRadius: 1.5,
                            px: 1.5,
                            py: 1,
                            mb: 1.5,
                            bgcolor: "#ffffff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            flexWrap: "wrap",
                            gap: 1,
                        }}
                    >
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                            <Breadcrumbs separator="›" sx={{ fontSize: "0.82rem" }}>
                                <Link
                                    component="button"
                                    underline={groupPath.length > 0 ? "hover" : "none"}
                                    onClick={() => setGroupPath([])}
                                    sx={{
                                        fontWeight: groupPath.length === 0 ? 700 : 600,
                                        color: groupPath.length === 0 ? "#1E3A8A" : "#475569",
                                        cursor: "pointer",
                                        fontSize: "0.82rem",
                                    }}
                                >
                                    All Groups
                                </Link>
                                {groupPath.map((grp, idx) => {
                                    const isLast = idx === groupPath.length - 1;
                                    return isLast ? (
                                        <Typography
                                            key={grp.Group_Id}
                                            sx={{
                                                fontWeight: 700,
                                                color: "#1E3A8A",
                                                fontSize: "0.82rem",
                                            }}
                                        >
                                            {grp.Group_Name}
                                        </Typography>
                                    ) : (
                                        <Link
                                            key={grp.Group_Id}
                                            component="button"
                                            underline="hover"
                                            onClick={() =>
                                                setGroupPath((prev) => prev.slice(0, idx + 1))
                                            }
                                            sx={{
                                                fontWeight: 600,
                                                color: "#475569",
                                                cursor: "pointer",
                                                fontSize: "0.82rem",
                                            }}
                                        >
                                            {grp.Group_Name}
                                        </Link>
                                    );
                                })}
                            </Breadcrumbs>
                        </Box>
                        {currentSelectedGroup && (
                            <Button
                                size="small"
                                onClick={() => setGroupPath([])}
                                sx={{ textTransform: "none", fontSize: "0.75rem", fontWeight: 600 }}
                            >
                                Clear Selection
                            </Button>
                        )}
                    </Paper>

                    {/* 🔷 UNIFIED STICKY HEADER & SUMMARY */}
                    <Box mb={2}>
                        <Box
                            display="flex"
                            justifyContent="space-between"
                            alignItems="center"
                            sx={{
                                position: "sticky",
                                top: 0,
                                zIndex: 10,
                                bgcolor: "primary.main",
                                color: "primary.contrastText",
                                p: 1.5,
                                mb: 1.5,
                                borderRadius: 1,
                                boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
                            }}
                        >
                            <Typography fontWeight={700} sx={{ ml: 4 }}>
                                Particulars
                            </Typography>

                            <Box
                                display="grid"
                                gridTemplateColumns="160px 160px 220px"
                                alignItems="center"
                            >
                                <Typography fontWeight={700} sx={{ textAlign: "right", pr: 3 }}>Debit</Typography>
                                <Typography fontWeight={700} sx={{ textAlign: "right", pr: 3 }}>Credit</Typography>
                                <Typography fontWeight={700} sx={{ textAlign: "right", pr: 3 }}>Balance</Typography>
                            </Box>
                        </Box>

                        {data && filteredSection && (
                            <Box
                                display="flex"
                                justifyContent="space-between"
                                alignItems="center"
                                border="1px solid #cbd5e1"
                                borderRadius={1}
                                p={1.5}
                                mb={1.5}
                                flexWrap="wrap"
                                gap={2}
                                sx={{
                                    background:
                                        (summary?.balance ?? 0) >= 0
                                            ? "#f0fdf4"
                                            : "#fef2f2",
                                }}
                            >
                                <Typography fontWeight={700} fontSize="15px">
                                    {currentSelectedGroup
                                        ? `${currentSelectedGroup.Group_Name} (${activeType === "Direct" ? "DIRECT" : "INDIRECT"} EXPENSES)`
                                        : activeType === "Direct"
                                            ? "DIRECT EXPENSES"
                                            : "INDIRECT EXPENSES"}
                                </Typography>

                                <Box
                                    display="grid"
                                    gridTemplateColumns="160px 160px 220px"
                                    alignItems="center"
                                >
                                    <Typography fontWeight={700} sx={{ textAlign: "right", pr: 3 }}>
                                        {renderFormattedAmount(summary?.dr ?? 0)}
                                    </Typography>

                                    <Typography fontWeight={700} sx={{ textAlign: "right", pr: 3 }}>
                                        {renderFormattedAmount(summary?.cr ?? 0)}
                                    </Typography>

                                    <Typography
                                        fontWeight={800}
                                        fontSize="16px"
                                        color={
                                            (summary?.balance ?? 0) >= 0
                                                ? "success.main"
                                                : "error.main"
                                        }
                                        sx={{ textAlign: "right", pr: 3 }}
                                    >
                                        {renderFormattedAmount(Math.abs(summary?.balance ?? 0))}{" "}
                                        {(summary?.balance ?? 0) >= 0 ? "DR" : "CR"}
                                    </Typography>
                                </Box>
                            </Box>
                        )}

                        {/* 🔷 ACCOUNTING GROUPWISE ACCORDION (WITH MAPPED EXPENSE DATA INSIDE) */}
                        <Box mb={1.5}>
                            <AccountingGroupAccordion
                                groups={accountingGroupsWithData}
                                initialRootLimit={rootGroupsWithDataCount}
                                rootParentId={currentSelectedGroup ? currentSelectedGroup.Group_Id : null}
                                currentGroup={currentSelectedGroup}
                                disableInlineExpand
                                selectedGroupId={currentSelectedGroup?.Group_Id ?? null}
                                onSelectGroup={(grp) => {
                                    setGroupPath((prev) => {
                                        const last = prev[prev.length - 1];
                                        if (last && String(last.Group_Id) === String(grp.Group_Id)) {
                                            return prev;
                                        }
                                        return [...prev, grp];
                                    });
                                }}
                                emptyMessage="No accounting groups found."
                                renderGroupSummary={(grp) => {
                                    const totals = getGroupExpenseTotals(grp);
                                    return (
                                        <Box
                                            display="grid"
                                            gridTemplateColumns="160px 160px 220px"
                                            alignItems="center"
                                        >
                                            <Typography
                                                fontWeight={600}
                                                sx={{
                                                    textAlign: "right",
                                                    pr: 2,
                                                    fontSize: "0.84rem",
                                                    color: totals.dr === 0 ? "#94a3b8" : "#0f172a",
                                                }}
                                            >
                                                {renderFormattedAmount(totals.dr)}
                                            </Typography>

                                            <Typography
                                                fontWeight={600}
                                                sx={{
                                                    textAlign: "right",
                                                    pr: 2,
                                                    fontSize: "0.84rem",
                                                    color: totals.cr === 0 ? "#94a3b8" : "#0f172a",
                                                }}
                                            >
                                                {renderFormattedAmount(totals.cr)}
                                            </Typography>

                                            <Typography
                                                fontWeight={700}
                                                sx={{
                                                    textAlign: "right",
                                                    pr: 2,
                                                    fontSize: "0.84rem",
                                                    color:
                                                        totals.dr === 0 && totals.cr === 0
                                                            ? "#94a3b8"
                                                            : totals.balance >= 0
                                                                ? "success.main"
                                                                : "error.main",
                                                }}
                                            >
                                                {renderFormattedAmount(Math.abs(totals.balance))}{" "}
                                                {totals.balance >= 0 ? "DR" : "CR"}
                                            </Typography>
                                        </Box>
                                    );
                                }}
                                renderGroupDetails={(grp) => {
                                    if (!data || !section) return null;
                                    const targetId = String(grp.Group_Id ?? "").trim();
                                    const targetName = String(grp.Group_Name ?? "").trim().toLowerCase();
                                    const directGroups = (section.groups || []).filter((g: any) => {
                                        const gid = String(g.groupId ?? "").trim();
                                        const gname = String(g.name ?? "").trim().toLowerCase();
                                        return (gid && gid === targetId) || (gname && gname === targetName);
                                    });

                                    if (directGroups.length === 0) {
                                        if (childAccountingGroupsCount === 0) {
                                            return (
                                                <Paper
                                                    elevation={0}
                                                    sx={{
                                                        border: "1px solid #e2e8f0",
                                                        borderRadius: 1,
                                                        p: 3,
                                                        textAlign: "center",
                                                    }}
                                                >
                                                    <Typography sx={{ fontSize: "0.85rem", color: "#64748b" }}>
                                                        No expense entries mapped under "{grp.Group_Name}".
                                                    </Typography>
                                                </Paper>
                                            );
                                        }
                                        return null;
                                    }

                                    return (
                                        <Box mt={childAccountingGroupsCount > 0 ? 1 : 0}>
                                            {directGroups.map((group: any) => {
                                                const gKey = activeType + group.name;
                                                return (
                                                    <Box key={gKey} mb={1}>
                                                        {group.subGroups.map((sub: any) => {
                                                            const sKey = gKey + sub.name;
                                                            const openSub = expandedLedgers.includes(sKey);

                                                            return (
                                                                <Box key={sKey} mb={0.5}>
                                                                    <Box
                                                                        display="flex"
                                                                        justifyContent="space-between"
                                                                        sx={{
                                                                            background: "#e2e8f0",
                                                                            p: 1,
                                                                            pl: 2,
                                                                            borderRadius: 1,
                                                                            cursor: "pointer",
                                                                            "&:hover": { bgcolor: "#cbd5e1" },
                                                                        }}
                                                                        onClick={() =>
                                                                            setExpandedLedgers((p) =>
                                                                                p.includes(sKey)
                                                                                    ? p.filter((x) => x !== sKey)
                                                                                    : [...p, sKey]
                                                                            )
                                                                        }
                                                                    >
                                                                        <Box display="flex" alignItems="center">
                                                                            {openSub ? <ExpandMoreIcon /> : <ChevronRightIcon />}
                                                                            <Typography ml={1} fontWeight={600} fontSize="0.84rem">
                                                                                {sub.name}
                                                                            </Typography>
                                                                        </Box>

                                                                        <Box
                                                                            display="grid"
                                                                            gridTemplateColumns="160px 160px 220px"
                                                                            alignItems="center"
                                                                        >
                                                                            <Typography sx={{ textAlign: "right", pr: 3, fontSize: "0.84rem" }}>
                                                                                {renderFormattedAmount(sub.dr)}
                                                                            </Typography>

                                                                            <Typography sx={{ textAlign: "right", pr: 3, fontSize: "0.84rem" }}>
                                                                                {renderFormattedAmount(sub.cr)}
                                                                            </Typography>

                                                                            <Typography
                                                                                fontWeight={600}
                                                                                color={sub.balance >= 0 ? "green" : "red"}
                                                                                sx={{ textAlign: "right", pr: 3, fontSize: "0.84rem" }}
                                                                            >
                                                                                {renderFormattedAmount(Math.abs(sub.balance))}{" "}
                                                                                {sub.balance >= 0 ? "DR" : "CR"}
                                                                            </Typography>
                                                                        </Box>
                                                                    </Box>

                                                                    {openSub && (
                                                                        <TableContainer
                                                                            component={Paper}
                                                                            elevation={0}
                                                                            sx={{
                                                                                mt: 0.75,
                                                                                mb: 1.25,
                                                                                width: "100%",
                                                                                maxHeight: 340,
                                                                                overflow: "auto",
                                                                                border: "1px solid #cbd5e1",
                                                                                borderRadius: 1,
                                                                                boxShadow: "0 1px 2px rgba(15, 23, 42, 0.05)",
                                                                            }}
                                                                        >
                                                                            <Table
                                                                                size="small"
                                                                                stickyHeader
                                                                                sx={{
                                                                                    width: "100%",
                                                                                    minWidth: "max-content",
                                                                                    tableLayout: "auto",
                                                                                    borderCollapse: "separate",
                                                                                    borderSpacing: 0,
                                                                                    "& th, & td": {
                                                                                        px: 1.5,
                                                                                        py: 0.8,
                                                                                        boxSizing: "border-box",
                                                                                    },
                                                                                    "& thead th": {
                                                                                        bgcolor: "#f1f5f9",
                                                                                        color: "#1E3A8A",
                                                                                        fontWeight: 700,
                                                                                        fontSize: "0.73rem",
                                                                                        textTransform: "uppercase",
                                                                                        borderRight: "1px solid #cbd5e1",
                                                                                        borderBottom: "2px solid #cbd5e1",
                                                                                        whiteSpace: "nowrap",
                                                                                    },
                                                                                    "& thead th:last-of-type": {
                                                                                        borderRight: "none",
                                                                                    },
                                                                                    "& tbody td": {
                                                                                        fontSize: "0.78rem",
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
                                                                                            sx={{
                                                                                                textAlign: "center",
                                                                                                width: 60,
                                                                                            }}
                                                                                        >
                                                                                            S.NO
                                                                                        </TableCell>

                                                                                        {enabledCols.map((col) => (
                                                                                            <TableCell
                                                                                                key={col.key}
                                                                                                sx={{
                                                                                                    textAlign:
                                                                                                        ["debit_amount", "credit_amount"].includes(col.key)
                                                                                                            ? "right"
                                                                                                            : "left",
                                                                                                }}
                                                                                            >
                                                                                                {col.label}
                                                                                            </TableCell>
                                                                                        ))}
                                                                                    </TableRow>
                                                                                </TableHead>

                                                                                <TableBody>
                                                                                    {sub.ledgers.map((row: any, index: number) => (
                                                                                        <TableRow
                                                                                            key={`${row.pay_id}-${index}`}
                                                                                            hover
                                                                                            sx={{
                                                                                                bgcolor: index % 2 === 0 ? "#ffffff" : "#f8fafc",
                                                                                                "&:hover": { bgcolor: "#eff6ff" },
                                                                                            }}
                                                                                        >
                                                                                            <TableCell sx={{ textAlign: "center", width: 60, fontWeight: 600, color: "#64748b" }}>
                                                                                                {index + 1}
                                                                                            </TableCell>

                                                                                            {enabledCols.map((col) => (
                                                                                                <TableCell
                                                                                                    key={col.key}
                                                                                                    sx={{
                                                                                                        textAlign:
                                                                                                            ["debit_amount", "credit_amount"].includes(col.key)
                                                                                                                ? "right"
                                                                                                                : "left",
                                                                                                        fontWeight:
                                                                                                            ["debit_amount", "credit_amount"].includes(col.key)
                                                                                                                ? 700
                                                                                                                : 400,
                                                                                                        color:
                                                                                                            col.key === "debit_amount"
                                                                                                                ? "green"
                                                                                                                : col.key === "credit_amount"
                                                                                                                    ? "red"
                                                                                                                    : "inherit",
                                                                                                        whiteSpace: col.key === "remarks" ? "normal" : "nowrap",
                                                                                                        minWidth: col.key === "remarks" ? 240 : undefined,
                                                                                                    }}
                                                                                                >
                                                                                                    {col.key === "debit_amount"
                                                                                                        ? row.entryType === "DR"
                                                                                                            ? <>{renderFormattedAmount(row.amount)} DR</>
                                                                                                            : ""
                                                                                                        : col.key === "credit_amount"
                                                                                                            ? row.entryType === "CR"
                                                                                                                ? <>{renderFormattedAmount(row.amount)} CR</>
                                                                                                                : ""
                                                                                                            : col.key === "payment_date"
                                                                                                                ? dayjs(row[col.key]).format("DD-MM-YYYY")
                                                                                                                : row[col.key]}
                                                                                                </TableCell>
                                                                                            ))}
                                                                                        </TableRow>
                                                                                    ))}
                                                                                </TableBody>
                                                                            </Table>
                                                                        </TableContainer>
                                                                    )}
                                                                </Box>
                                                            );
                                                        })}
                                                    </Box>
                                                );
                                            })}
                                        </Box>
                                    );
                                }}
                            />
                        </Box>

                        {/* LOADING */}
                        {loading && (
                            <Box textAlign="center" mt={2}>
                                <CircularProgress size={25} />
                            </Box>
                        )}
                    </Box>

                </Box>
            </AppLayout>

            {/* COLUMN SETTINGS */}
            <Menu
                anchorEl={settingsAnchor}
                open={Boolean(settingsAnchor)}
                onClose={() => setSettingsAnchor(null)}
            >
                <Box p={2} minWidth={300}>

                    {/* HEADER */}
                    <Box display="flex" justifyContent="space-between" mb={1}>
                        <Typography fontWeight={600}>Column Settings</Typography>

                        <Button
                            size="small"
                            onClick={() => {
                                setColumns(cols =>
                                    cols.map((c, i) => ({
                                        ...c,
                                        enabled: DEFAULT_ENABLED.includes(c.key),
                                        order: i
                                    }))
                                );
                            }}
                        >
                            Reset
                        </Button>
                    </Box>

                    <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={handleDragEnd}
                    >

                        {/* ENABLED */}
                        <Typography fontSize="0.7rem" fontWeight={600} mb={0.5}>
                            Enabled Columns
                        </Typography>

                        <SortableContext
                            items={sortedColumns.filter(c => c.enabled).map(c => c.key)}
                            strategy={verticalListSortingStrategy}
                        >
                            {sortedColumns
                                .filter(c => c.enabled)
                                .map(c => (
                                    <SortRow
                                        key={c.key}
                                        col={c}
                                        toggle={(key: string) =>
                                            setColumns(cols =>
                                                cols.map(x =>
                                                    x.key === key
                                                        ? { ...x, enabled: false }
                                                        : x
                                                )
                                            )
                                        }
                                    />
                                ))}
                        </SortableContext>

                        {/* DISABLED */}
                        <Typography fontSize="0.7rem" fontWeight={600} mt={1} mb={0.5}>
                            Disabled Columns
                        </Typography>

                        <SortableContext
                            items={sortedColumns.filter(c => !c.enabled).map(c => c.key)}
                            strategy={verticalListSortingStrategy}
                        >
                            {sortedColumns
                                .filter(c => !c.enabled)
                                .map(c => (
                                    <SortRow
                                        key={c.key}
                                        col={c}
                                        toggle={(key: string) =>
                                            setColumns(cols =>
                                                cols.map(x =>
                                                    x.key === key
                                                        ? { ...x, enabled: true }
                                                        : x
                                                )
                                            )
                                        }
                                    />
                                ))}
                        </SortableContext>

                    </DndContext>
                </Box>
            </Menu>

            {/* ===== EXPORT CONFIRMATION MODAL ===== */}
            <Dialog
                open={Boolean(exportFormat)}
                onClose={() => setExportFormat(null)}
                maxWidth="xs"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: 2,
                        p: 1
                    }
                }}
            >
                <DialogTitle sx={{ pb: 1, display: "flex", alignItems: "center", gap: 1 }}>
                    {exportFormat === "pdf" ? (
                        <PictureAsPdfIcon color="error" />
                    ) : (
                        <TableChartIcon color="success" />
                    )}
                    <Typography variant="h6" fontWeight={700}>
                        Export {exportFormat === "pdf" ? "PDF" : "Excel"}
                    </Typography>
                </DialogTitle>

                <DialogContent sx={{ py: 1.5 }}>
                    <Typography variant="body2" color="text.secondary" mb={2}>
                        Please choose which export template format you would like to download:
                    </Typography>

                    <RadioGroup
                        value={exportTemplate}
                        onChange={(e) => setExportTemplate(e.target.value as "management" | "normal")}
                    >
                        <Box
                            onClick={() => setExportTemplate("management")}
                            sx={{
                                border: "1px solid",
                                borderColor: exportTemplate === "management" ? "#1E3A8A" : "#e2e8f0",
                                backgroundColor: exportTemplate === "management" ? "#f0f4ff" : "#fff",
                                borderRadius: 1.5,
                                p: 1.5,
                                mb: 1.5,
                                cursor: "pointer",
                                transition: "all 0.2s ease"
                            }}
                        >
                            <FormControlLabel
                                value="management"
                                control={<Radio size="small" />}
                                label={
                                    <Box>
                                        <Typography fontWeight={700} fontSize="0.9rem">
                                            Management Export
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            Yellow branded summary format with nested hierarchy (Particulars & Amount)
                                        </Typography>
                                    </Box>
                                }
                                sx={{ m: 0, width: "100%", alignItems: "flex-start" }}
                            />
                        </Box>

                        <Box
                            onClick={() => setExportTemplate("normal")}
                            sx={{
                                border: "1px solid",
                                borderColor: exportTemplate === "normal" ? "#1E3A8A" : "#e2e8f0",
                                backgroundColor: exportTemplate === "normal" ? "#f0f4ff" : "#fff",
                                borderRadius: 1.5,
                                p: 1.5,
                                cursor: "pointer",
                                transition: "all 0.2s ease"
                            }}
                        >
                            <FormControlLabel
                                value="normal"
                                control={<Radio size="small" />}
                                label={
                                    <Box>
                                        <Typography fontWeight={700} fontSize="0.9rem">
                                            Normal Export
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            Standard detailed voucher list with DR, CR, and all enabled columns
                                        </Typography>
                                    </Box>
                                }
                                sx={{ m: 0, width: "100%", alignItems: "flex-start" }}
                            />
                        </Box>
                    </RadioGroup>
                </DialogContent>

                <DialogActions sx={{ px: 3, pb: 2, pt: 1, gap: 1 }}>
                    <Button
                        onClick={() => setExportFormat(null)}
                        variant="outlined"
                        color="inherit"
                        size="small"
                        sx={{ textTransform: "none", fontWeight: 600 }}
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handleConfirmExport}
                        variant="contained"
                        size="small"
                        sx={{
                            backgroundColor: "#1E3A8A",
                            "&:hover": { backgroundColor: "#1e40af" },
                            textTransform: "none",
                            fontWeight: 600,
                            px: 2.5
                        }}
                    >
                        Download {exportFormat?.toUpperCase()}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
};

export default ExpensesReport;