import React, { useEffect, useMemo, useState } from "react";
import {
    Box,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
    TextField,
    CircularProgress,
    Autocomplete,
    Radio,
    RadioGroup,
    FormControlLabel,
    FormControl,
    FormLabel,
    Typography,
    Button,
    Breadcrumbs,
    Link,
} from "@mui/material";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import dayjs from "dayjs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx-js-style";
import { toast } from "react-toastify";

import AppLayout from "../../Layout/appLayout";
import PageHeader from "../../Layout/PageHeader";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import CommonPagination from "../../Components/CommonPagination";
import { SortableHeaderLabel } from "../../Components/SortableHeaderLabel";
import { NumericalFilterMenu } from "../../Components/NumericalFilterMenu";
import HeaderFilterMenu from "../../Components/HeaderFilterMenu";
import AccountingGroupAccordion from "../../Components/AccountingGroupAccordion";
import { useNumericalFilter } from "../../hooks/useNumericalFilter";
import { RecievablePayableReportService, RecievablePayableItem } from "../../services/recievablePayableReport.service";
import { AccountingOutstandingService, AccountingGroupItem } from "../../services/accountingOutstanding.service";

/* ================= HELPERS ================= */

const formatINR = (value: number) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
    }).format(value || 0);

/* ================= COMPONENT ================= */

const AccountingGrpPendingInvoiceReport: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");

    const [rows, setRows] = useState<RecievablePayableItem[]>([]);
    const [loading, setLoading] = useState(false);

    const [page, setPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(100);
    const [drawerOpen, setDrawerOpen] = useState(false);

    const [toDate, setToDate] = useState(today);
    const [accountingGroups, setAccountingGroups] = useState<AccountingGroupItem[]>([]);
    const [groupPath, setGroupPath] = useState<AccountingGroupItem[]>([]);
    const [selectedGroupNames, setSelectedGroupNames] = useState<string[]>([]);
    const [tempGroupNames, setTempGroupNames] = useState<string[]>([]);
    const [groupMode, setGroupMode] = useState<"withGroup" | "withoutGroup">("withGroup");
    const [tempGroupMode, setTempGroupMode] = useState<"withGroup" | "withoutGroup">("withGroup");

    const [selectedAccountNames, setSelectedAccountNames] = useState<string[] | undefined>(undefined);
    const [accountFilterAnchor, setAccountFilterAnchor] = useState<null | HTMLElement>(null);

    const [filters, setFilters] = useState({
        Date: {
            to: today,
        },
        GroupNames: [] as string[],
        GroupMode: "withGroup" as "withGroup" | "withoutGroup",
    });

    /* ================= DATA LOADING ================= */

    useEffect(() => {
        AccountingOutstandingService.getAccountingGroups()
            .then((res) => {
                const list = Array.isArray(res.data?.data) ? res.data.data : [];
                setAccountingGroups(list);
            })
            .catch((err) => {
                console.error("Failed to fetch accounting groups:", err);
                setAccountingGroups([]);
            });
    }, []);

    useEffect(() => {
        loadReport();
    }, [filters.Date.to]);

    const loadReport = async () => {
        try {
            setLoading(true);
            const res = await RecievablePayableReportService.getRecievablePayable({
                Todate: filters.Date.to,
                Acc_Id: 0,
            });
            setRows(res.data.data || []);
            setSelectedAccountNames(undefined);
            setGroupPath([]);
            setPage(1);
        } catch (err: any) {
            console.error("Error loading report data:", err);
            toast.error(err?.response?.data?.message || "Failed to load report data ❌");
            setRows([]);
        } finally {
            setLoading(false);
        }
    };

    /* ================= FILTERS & SEARCH ================= */

    // Unique Group_Name values for the Group Names dropdown
    const uniqueDatasetGroupNames = useMemo(() => {
        const groups = new Set(rows.map((r) => r.Group_Name).filter(Boolean) as string[]);
        return Array.from(groups).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
    }, [rows]);

    // Unique account names list (filtered by selected Group_Name values when With Group is active)
    const uniqueAccountNames = useMemo(() => {
        let source = rows;
        if (filters.GroupMode === "withGroup" && filters.GroupNames.length > 0) {
            source = source.filter((r) => r.Group_Name && filters.GroupNames.includes(r.Group_Name));
        }
        const names = new Set(source.map((r) => r.Account_name).filter(Boolean));
        return Array.from(names).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
    }, [rows, filters.GroupMode, filters.GroupNames]);

    // Map debit/credit and apply Group_Name + Account Name header filters
    const filteredBySearch = useMemo(() => {
        let source = rows.map((r: any) => {
            const debit = r.CR_DR === "DR" ? Number(r.Bal_Amount) || 0 : 0;
            const credit = r.CR_DR === "CR" ? Number(r.Bal_Amount) || 0 : 0;
            return {
                ...r,
                Debit_Amount: debit,
                Credit_Amount: credit,
            };
        });

        if (filters.GroupMode === "withGroup" && filters.GroupNames.length > 0) {
            source = source.filter((r: any) => r.Group_Name && filters.GroupNames.includes(r.Group_Name));
        }

        if (selectedAccountNames !== undefined) {
            source = source.filter(
                (row) =>
                    row.Account_name && selectedAccountNames.includes(row.Account_name)
            );
        }
        return source;
    }, [rows, selectedAccountNames, filters.GroupMode, filters.GroupNames]);

    const {
        sortConfig,
        rangeFilter,
        setRangeFilter,
        filterAnchor,
        setFilterAnchor,
        activeHeader,
        clearRangeFilter,
        getMinMax,
        handleSort,
        openFilter,
        filteredAndSortedData,
    } = useNumericalFilter(filteredBySearch, ["Debit_Amount", "Credit_Amount"]);

    const finalData = useMemo(() => {
        let result = [...filteredAndSortedData];

        if (!sortConfig) {
            // Default order: invoice_date descending (from today's date to lowest)
            result.sort((a, b) => {
                const dateA = a.invoice_date ? dayjs(a.invoice_date).valueOf() : 0;
                const dateB = b.invoice_date ? dayjs(b.invoice_date).valueOf() : 0;
                return dateB - dateA;
            });
        }

        return result;
    }, [filteredAndSortedData, sortConfig]);

    /* ================= PAGINATION & GROUPING ================= */

    // Group ALL finalData by Group_Name first so each group always keeps all of its items together (not split by date)
    const groupedAllData = useMemo(() => {
        const groupsMap = new Map<string, any[]>();

        finalData.forEach((row) => {
            const groupName = row.Group_Name || "No Group";
            if (!groupsMap.has(groupName)) {
                groupsMap.set(groupName, []);
            }
            groupsMap.get(groupName)!.push(row);
        });

        const groups: {
            groupName: string;
            items: any[];
            subtotalDebit: number;
            subtotalCredit: number;
        }[] = [];

        groupsMap.forEach((items, groupName) => {
            const subtotalDebit = items.reduce((sum, r) => sum + (Number(r.Debit_Amount) || 0), 0);
            const subtotalCredit = items.reduce((sum, r) => sum + (Number(r.Credit_Amount) || 0), 0);
            groups.push({
                groupName,
                items,
                subtotalDebit,
                subtotalCredit,
            });
        });

        groups.sort((a, b) => a.groupName.localeCompare(b.groupName, undefined, { numeric: true, sensitivity: "base" }));
        return groups;
    }, [finalData]);

    useEffect(() => {
        setPage(1);
    }, [finalData.length]);

    /* ================= CALCULATIONS ================= */

    const totalDebitAmount = useMemo(() => {
        return finalData.reduce((sum, r: any) => sum + (Number(r.Debit_Amount) || 0), 0);
    }, [finalData]);

    const totalCreditAmount = useMemo(() => {
        return finalData.reduce((sum, r: any) => sum + (Number(r.Credit_Amount) || 0), 0);
    }, [finalData]);

    /* ================= ACCOUNTING GROUP TREE ================= */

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

    const getGroupInvoiceTotals = (group: AccountingGroupItem) => {
        const { ids, names } = getDescendantGroupKeys(group);
        let dr = 0;
        let cr = 0;
        finalData.forEach((r: any) => {
            const gid = String(r.Group_Id ?? "").trim();
            const gname = String(r.Group_Name ?? "").trim().toLowerCase();
            if ((gid && ids.has(gid)) || (gname && names.has(gname))) {
                dr += Number(r.Debit_Amount) || 0;
                cr += Number(r.Credit_Amount) || 0;
            }
        });
        return { dr, cr, balance: dr - cr };
    };

    const { accountingGroupsWithData, rootGroupsWithDataCount } = useMemo(() => {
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
            return finalData.some((r: any) => {
                const gid = String(r.Group_Id ?? "").trim();
                const gname = String(r.Group_Name ?? "").trim().toLowerCase();
                const matched = (gid && ids.has(gid)) || (gname && names.has(gname));
                return matched && ((Number(r.Debit_Amount) || 0) !== 0 || (Number(r.Credit_Amount) || 0) !== 0);
            });
        };
        const isRootGroup = (grp: AccountingGroupItem) => {
            const pid = String(grp.Parent_AC_id ?? grp.Parent_Acc_Id ?? "").trim();
            const gid = String(grp.Group_Id ?? "").trim();
            return !pid || pid === gid || primaryIds.has(pid) || !allIds.has(pid);
        };

        const rootRaw = nonPrimaryGroups.filter((g) => isRootGroup(g) && hasGroupData(g));
        const childRaw = nonPrimaryGroups.filter((g) => !isRootGroup(g) && hasGroupData(g));

        if (rootRaw.length === 0 && groupedAllData.length > 0) {
            const fallbackRoots: AccountingGroupItem[] = groupedAllData
                .filter((g) => g.subtotalDebit !== 0 || g.subtotalCredit !== 0)
                .map((g) => ({
                    Group_Id: g.groupName,
                    Group_Name: g.groupName,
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
    }, [accountingGroups, finalData, groupedAllData, getDescendantGroupKeys]);

    const childAccountingGroupsCount = useMemo(() => {
        if (!currentSelectedGroup) return rootGroupsWithDataCount;
        const pid = String(currentSelectedGroup.Group_Id ?? "").trim();
        return accountingGroupsWithData.filter(
            (g) =>
                String(g.Parent_AC_id ?? g.Parent_Acc_Id ?? "").trim() === pid &&
                String(g.Group_Id ?? "").trim() !== pid
        ).length;
    }, [accountingGroupsWithData, currentSelectedGroup, rootGroupsWithDataCount]);

    const scopedSummary = useMemo(() => {
        if (!currentSelectedGroup) {
            return {
                dr: totalDebitAmount,
                cr: totalCreditAmount,
                balance: totalDebitAmount - totalCreditAmount,
            };
        }
        return getGroupInvoiceTotals(currentSelectedGroup);
    }, [currentSelectedGroup, totalDebitAmount, totalCreditAmount, finalData, getDescendantGroupKeys]);

    useEffect(() => {
        setPage(1);
    }, [currentSelectedGroup?.Group_Id]);

    /* ================= EXPORT ================= */

    const reportTitle = "Pending Invoice Report";

    const getGroupedDataForExport = () => {
        const groupsMap = new Map<string, any[]>();
        finalData.forEach((row) => {
            const groupName = row.Group_Name || "No Group";
            if (!groupsMap.has(groupName)) {
                groupsMap.set(groupName, []);
            }
            groupsMap.get(groupName)!.push(row);
        });

        const groups: {
            groupName: string;
            items: any[];
            subtotalDebit: number;
            subtotalCredit: number;
        }[] = [];

        groupsMap.forEach((items, groupName) => {
            const subtotalDebit = items.reduce((sum, r) => sum + (Number(r.Debit_Amount) || 0), 0);
            const subtotalCredit = items.reduce((sum, r) => sum + (Number(r.Credit_Amount) || 0), 0);
            groups.push({ groupName, items, subtotalDebit, subtotalCredit });
        });

        groups.sort((a, b) => a.groupName.localeCompare(b.groupName, undefined, { numeric: true, sensitivity: "base" }));
        return groups;
    };

    const handleExportExcel = () => {
        if (!finalData.length) {
            toast.warning("No data to export");
            return;
        }

        const workbook = XLSX.utils.book_new();
        const exportRows: any[] = [];

        if (filters.GroupMode === "withGroup") {
            const groups = getGroupedDataForExport();
            let sNo = 1;
            const headerRowIndices = new Set<number>();

            groups.forEach((group) => {
                // Group Header & Totals Row
                headerRowIndices.add(exportRows.length + 2); // Excel 1-based index (including offset)
                exportRows.push({
                    "S.No": "",
                    "Account Name": group.groupName,
                    "Invoice Date": "",
                    "Invoice No": "",
                    "Recievable": group.subtotalDebit || "",
                    "Payable": group.subtotalCredit || "",
                });

                group.items.forEach((row) => {
                    exportRows.push({
                        "S.No": sNo++,
                        "Account Name": row.Account_name || "",
                        "Invoice Date": row.invoice_date ? dayjs(row.invoice_date).format("DD/MM/YYYY") : "",
                        "Invoice No": row.invoice_no || "",
                        "Recievable": row.Debit_Amount || 0,
                        "Payable": row.Credit_Amount || 0,
                    });
                });
            });

            // Grand Total Row
            const bal = totalDebitAmount - totalCreditAmount;
            exportRows.push({
                "S.No": "",
                "Account Name": `Grand Total (Bal: ${formatINR(bal)})`,
                "Invoice Date": "",
                "Invoice No": "",
                "Recievable": totalDebitAmount || 0,
                "Payable": totalCreditAmount || 0,
            });

            const worksheet = XLSX.utils.json_to_sheet(exportRows);
            XLSX.utils.book_append_sheet(workbook, worksheet, reportTitle);

            // Styling cells in excel
            const range = XLSX.utils.decode_range(worksheet["!ref"] || "");
            const borderStyle = {
                top: { style: "thin", color: { rgb: "CFCFCF" } },
                bottom: { style: "thin", color: { rgb: "CFCFCF" } },
                left: { style: "thin", color: { rgb: "CFCFCF" } },
                right: { style: "thin", color: { rgb: "CFCFCF" } }
            };

            for (let R = range.s.r; R <= range.e.r; ++R) {
                for (let C = range.s.c; C <= range.e.c; ++C) {
                    const cell = worksheet[XLSX.utils.encode_cell({ r: R, c: C })];
                    if (!cell) continue;

                    cell.s = {
                        font: { name: "Arial", sz: 9 },
                        border: borderStyle
                    };

                    const val = String(cell.v || "");
                    if (headerRowIndices.has(R + 1)) {
                        cell.s.font = { name: "Arial", sz: 9, bold: true, color: { rgb: "1E3A8A" } };
                        cell.s.fill = { fgColor: { rgb: "E2E8F0" } };
                    } else if (val.startsWith("Grand Total")) {
                        cell.s.font = { name: "Arial", sz: 9, bold: true };
                        cell.s.fill = { fgColor: { rgb: "F1F5F9" } };
                    }
                }
            }
        } else {
            // Flat list view
            finalData.forEach((row, index) => {
                exportRows.push({
                    "S.No": index + 1,
                    "Account Name": row.Account_name || "",
                    "Invoice Date": row.invoice_date ? dayjs(row.invoice_date).format("DD/MM/YYYY") : "",
                    "Invoice No": row.invoice_no || "",
                    "Recievable": row.Debit_Amount || 0,
                    "Payable": row.Credit_Amount || 0,
                });
            });

            // Grand Total Row
            const bal = totalDebitAmount - totalCreditAmount;
            exportRows.push({
                "S.No": "",
                "Account Name": `Grand Total (Bal: ${formatINR(bal)})`,
                "Invoice Date": "",
                "Invoice No": "",
                "Recievable": totalDebitAmount || 0,
                "Payable": totalCreditAmount || 0,
            });

            const worksheet = XLSX.utils.json_to_sheet(exportRows);
            XLSX.utils.book_append_sheet(workbook, worksheet, reportTitle);

            // Styling cells in excel
            const range = XLSX.utils.decode_range(worksheet["!ref"] || "");
            const borderStyle = {
                top: { style: "thin", color: { rgb: "CFCFCF" } },
                bottom: { style: "thin", color: { rgb: "CFCFCF" } },
                left: { style: "thin", color: { rgb: "CFCFCF" } },
                right: { style: "thin", color: { rgb: "CFCFCF" } }
            };

            for (let R = range.s.r; R <= range.e.r; ++R) {
                for (let C = range.s.c; C <= range.e.c; ++C) {
                    const cell = worksheet[XLSX.utils.encode_cell({ r: R, c: C })];
                    if (!cell) continue;

                    cell.s = {
                        font: { name: "Arial", sz: 9 },
                        border: borderStyle
                    };

                    const val = String(cell.v || "");
                    if (val.startsWith("Grand Total")) {
                        cell.s.font = { name: "Arial", sz: 9, bold: true };
                        cell.s.fill = { fgColor: { rgb: "F1F5F9" } };
                    }
                }
            }
        }

        XLSX.writeFile(
            workbook,
            `${reportTitle.replace(" ", "_")}_${dayjs().format("DDMMYYYY")}.xlsx`
        );
        toast.success("Excel exported successfully 📊");
    };

    const handleExportPDF = () => {
        if (!finalData.length) {
            toast.warning("No data to export");
            return;
        }

        const doc = new jsPDF("p", "mm", "a4");
        doc.setFontSize(14);
        doc.text(`${reportTitle} - As of ${dayjs(filters.Date.to).format("DD/MM/YYYY")}`, 14, 12);

        const tableHeaders = [["S.No", "Account Name", "Invoice Date", "Invoice No", "Recievable", "Payable"]];
        const tableBody: any[] = [];

        if (filters.GroupMode === "withGroup") {
            const groups = getGroupedDataForExport();
            let sNo = 1;
            const headerIndices = new Set<number>();

            groups.forEach((group) => {
                // Group Header & Totals Row in PDF table body
                headerIndices.add(tableBody.length);
                tableBody.push([
                    "",
                    group.groupName,
                    "",
                    "",
                    group.subtotalDebit !== 0 ? group.subtotalDebit.toFixed(2) : "0.00",
                    group.subtotalCredit !== 0 ? group.subtotalCredit.toFixed(2) : "0.00",
                ]);

                group.items.forEach((row) => {
                    tableBody.push([
                        sNo++,
                        row.Account_name || "",
                        row.invoice_date ? dayjs(row.invoice_date).format("DD/MM/YYYY") : "",
                        row.invoice_no || "",
                        row.Debit_Amount ? row.Debit_Amount.toFixed(2) : "0.00",
                        row.Credit_Amount ? row.Credit_Amount.toFixed(2) : "0.00",
                    ]);
                });
            });

            // Add Grand Total Row to PDF body
            const bal = totalDebitAmount - totalCreditAmount;
            tableBody.push([
                "",
                `Grand Total (Bal: ${formatINR(bal)})`,
                "",
                "",
                totalDebitAmount.toFixed(2),
                totalCreditAmount.toFixed(2),
            ]);

            autoTable(doc, {
                startY: 18,
                head: tableHeaders,
                body: tableBody,
                styles: { fontSize: 8 },
                headStyles: { fillColor: [30, 58, 138] },
                didParseCell: (cellData) => {
                    if (cellData.row.index === tableBody.length - 1) {
                        cellData.cell.styles.fontStyle = "bold";
                        cellData.cell.styles.fillColor = [241, 245, 249];
                        if (cellData.column.index === 4 || cellData.column.index === 5) {
                            cellData.cell.styles.halign = "right";
                        }
                    } else if (headerIndices.has(cellData.row.index)) {
                        cellData.cell.styles.fontStyle = "bold";
                        cellData.cell.styles.fillColor = [226, 232, 240]; // slate-200
                        cellData.cell.styles.textColor = [30, 58, 138]; // navy
                        if (cellData.column.index === 4 || cellData.column.index === 5) {
                            cellData.cell.styles.halign = "right";
                        }
                    } else {
                        if (cellData.column.index === 4 || cellData.column.index === 5) {
                            cellData.cell.styles.halign = "right";
                        }
                    }
                }
            });
        } else {
            // Flat list view
            finalData.forEach((row, index) => {
                tableBody.push([
                    index + 1,
                    row.Account_name || "",
                    row.invoice_date ? dayjs(row.invoice_date).format("DD/MM/YYYY") : "",
                    row.invoice_no || "",
                    row.Debit_Amount ? row.Debit_Amount.toFixed(2) : "0.00",
                    row.Credit_Amount ? row.Credit_Amount.toFixed(2) : "0.00",
                ]);
            });

            // Add Grand Total Row to PDF body
            const bal = totalDebitAmount - totalCreditAmount;
            tableBody.push([
                "",
                `Grand Total (Bal: ${formatINR(bal)})`,
                "",
                "",
                totalDebitAmount.toFixed(2),
                totalCreditAmount.toFixed(2),
            ]);

            autoTable(doc, {
                startY: 18,
                head: tableHeaders,
                body: tableBody,
                styles: { fontSize: 8 },
                headStyles: { fillColor: [30, 58, 138] },
                didParseCell: (cellData) => {
                    if (cellData.row.index === tableBody.length - 1) {
                        cellData.cell.styles.fontStyle = "bold";
                        cellData.cell.styles.fillColor = [241, 245, 249];
                        if (cellData.column.index === 4 || cellData.column.index === 5) {
                            cellData.cell.styles.halign = "right";
                        }
                    } else {
                        if (cellData.column.index === 4 || cellData.column.index === 5) {
                            cellData.cell.styles.halign = "right";
                        }
                    }
                }
            });
        }

        doc.save(`${reportTitle.replace(" ", "_")}_${dayjs().format("DDMMYYYY")}.pdf`);
        toast.success("PDF exported successfully 📄");
    };

    /* ================= INTERACTION HANDLERS ================= */

    /* ================= RENDER ================= */

    const headerStyle = {
        color: "#fff",
        fontWeight: 600,
        backgroundColor: "#1E3A8A",
    };

    return (
        <>
            <PageHeader
                onExportExcel={handleExportExcel}
                onExportPDF={handleExportPDF}
            />

            <ReportFilterDrawer
                open={drawerOpen}
                onToggle={() => {
                    setDrawerOpen((prev) => {
                        if (!prev) {
                            setTempGroupNames(selectedGroupNames);
                            setTempGroupMode(groupMode);
                        }
                        return !prev;
                    });
                }}
                onClose={() => setDrawerOpen(false)}
                hideFromDate={true}
                toDate={toDate}
                onToDateChange={setToDate}
                onApply={() => {
                    const activeGroupNames = tempGroupMode === "withGroup" ? tempGroupNames : [];
                    setFilters({
                        Date: { to: toDate },
                        GroupNames: activeGroupNames,
                        GroupMode: tempGroupMode,
                    });
                    setSelectedGroupNames(activeGroupNames);
                    setGroupMode(tempGroupMode);
                    setDrawerOpen(false);
                }}
            >

                <FormControl sx={{ mb: 2, display: "block" }}>
                    <FormLabel sx={{ fontWeight: 600, color: "#1E3A8A", fontSize: "0.875rem", display: "block", mb: 0.5 }}>
                        Grouping Mode
                    </FormLabel>
                    <RadioGroup
                        row
                        value={tempGroupMode}
                        onChange={(e) => setTempGroupMode(e.target.value as "withGroup" | "withoutGroup")}
                    >
                        <FormControlLabel
                            value="withGroup"
                            control={<Radio size="small" sx={{ color: "#1E3A8A", "&.Mui-checked": { color: "#1E3A8A" } }} />}
                            label={<Typography sx={{ fontSize: "0.825rem" }}>With Group</Typography>}
                        />
                        <FormControlLabel
                            value="withoutGroup"
                            control={<Radio size="small" sx={{ color: "#1E3A8A", "&.Mui-checked": { color: "#1E3A8A" } }} />}
                            label={<Typography sx={{ fontSize: "0.825rem" }}>Without Group</Typography>}
                        />
                    </RadioGroup>
                </FormControl>

                {tempGroupMode === "withGroup" && (
                    <Autocomplete
                        multiple
                        disableCloseOnSelect
                        options={uniqueDatasetGroupNames}
                        value={tempGroupNames}
                        onChange={(_, newValue) => setTempGroupNames(newValue)}
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                label="Group Names"
                                placeholder="Select Group Names..."
                                InputLabelProps={{ shrink: true }}
                            />
                        )}
                        sx={{ mb: 3 }}
                    />
                )}
            </ReportFilterDrawer>

            <AppLayout fullWidth>
                <Box
                    sx={{
                        flex: 1,
                        minHeight: 0,
                        overflowY: "auto",
                        overflowX: "hidden",
                        p: 1,
                    }}
                >
                    {loading ? (
                        <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
                            <CircularProgress size={40} />
                        </Box>
                    ) : (
                        <>
                            {/* 🔷 TOP-LEFT PATH ROUTING BREADCRUMB BAR */}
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

                            {/* 🔷 STICKY HEADER */}
                            <Box
                                display="flex"
                                justifyContent="space-between"
                                alignItems="center"
                                sx={{
                                    position: "sticky",
                                    top: 0,
                                    zIndex: 10,
                                    bgcolor: "#1E3A8A",
                                    color: "#fff",
                                    p: 1.5,
                                    mb: 1.5,
                                    borderRadius: 1,
                                    boxShadow: "0 2px 4px rgba(0,0,0,0.1)",
                                }}
                            >
                                <Typography fontWeight={700} sx={{ ml: 2 }}>
                                    Particulars
                                </Typography>

                                <Box
                                    display="grid"
                                    gridTemplateColumns="160px 160px"
                                    alignItems="center"
                                >
                                    <Typography fontWeight={700} sx={{ textAlign: "right", pr: 3 }}>
                                        Recievable
                                    </Typography>
                                    <Typography fontWeight={700} sx={{ textAlign: "right", pr: 3 }}>
                                        Payable
                                    </Typography>
                                </Box>
                            </Box>

                            {/* 🔷 SUMMARY BAR */}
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
                                    background: "#f8fafc",
                                }}
                            >
                                <Typography fontWeight={700} fontSize="15px">
                                    {currentSelectedGroup
                                        ? `${currentSelectedGroup.Group_Name} (PENDING INVOICES)`
                                        : "ALL PENDING INVOICES"}
                                </Typography>

                                <Box
                                    display="grid"
                                    gridTemplateColumns="160px 160px"
                                    alignItems="center"
                                >
                                    <Typography fontWeight={700} sx={{ textAlign: "right", pr: 3 }}>
                                        {formatINR(scopedSummary.dr)}
                                    </Typography>

                                    <Typography fontWeight={700} sx={{ textAlign: "right", pr: 3 }}>
                                        {formatINR(scopedSummary.cr)}
                                    </Typography>
                                </Box>
                            </Box>

                            {/* 🔷 ACCOUNTING GROUPWISE ACCORDION (WITH MAPPED INVOICES INSIDE) */}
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
                                        setPage(1);
                                    }}
                                    emptyMessage="No pending invoices found."
                                    renderGroupSummary={(grp) => {
                                        const totals = getGroupInvoiceTotals(grp);
                                        return (
                                            <Box
                                                display="grid"
                                                gridTemplateColumns="160px 160px"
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
                                                    {formatINR(totals.dr)}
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
                                                    {formatINR(totals.cr)}
                                                </Typography>
                                            </Box>
                                        );
                                    }}
                                    renderGroupDetails={(grp) => {
                                        const targetId = String(grp.Group_Id ?? "").trim();
                                        const targetName = String(grp.Group_Name ?? "").trim().toLowerCase();
                                        const directRows = finalData.filter((r: any) => {
                                            const gid = String(r.Group_Id ?? "").trim();
                                            const gname = String(r.Group_Name ?? "").trim().toLowerCase();
                                            return (gid && gid === targetId) || (gname && gname === targetName);
                                        });

                                        if (directRows.length === 0) {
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
                                                            No pending invoices mapped under "{grp.Group_Name}".
                                                        </Typography>
                                                    </Paper>
                                                );
                                            }
                                            return null;
                                        }

                                        const start = (page - 1) * rowsPerPage;
                                        const pagedDirectRows = directRows.slice(start, start + rowsPerPage);

                                        return (
                                            <Box mt={childAccountingGroupsCount > 0 ? 1.5 : 0}>
                                                <TableContainer
                                                    component={Paper}
                                                    elevation={0}
                                                    sx={{
                                                        maxHeight: childAccountingGroupsCount > 0 ? 420 : "calc(100vh - 340px)",
                                                        borderRadius: 1,
                                                        border: "1px solid #cbd5e1",
                                                        overflow: "auto",
                                                        width: "100%",
                                                    }}
                                                >
                                                    <Table
                                                        size="small"
                                                        stickyHeader
                                                        sx={{
                                                            tableLayout: "fixed",
                                                            width: "100%",
                                                            "& th, & td": {
                                                                fontSize: "0.75rem",
                                                                py: 0.85,
                                                                px: 1.25,
                                                                borderRight: "1px solid #e2e8f0",
                                                                borderBottom: "1px solid #cbd5e1",
                                                            },
                                                            "& th:last-of-type, & td:last-of-type": {
                                                                borderRight: "none",
                                                            },
                                                        }}
                                                    >
                                                        <TableHead>
                                                            <TableRow>
                                                                <TableCell sx={{ ...headerStyle, width: "60px" }}>S.No</TableCell>
                                                                <TableCell
                                                                    sx={{ ...headerStyle, cursor: "pointer" }}
                                                                    onClick={(e) => setAccountFilterAnchor(e.currentTarget)}
                                                                >
                                                                    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                                                                        <span>Account Name</span>
                                                                        {selectedAccountNames !== undefined && (
                                                                            <FilterAltIcon sx={{ fontSize: "0.9rem", color: "#fff" }} />
                                                                        )}
                                                                    </Box>
                                                                </TableCell>
                                                                <TableCell sx={{ ...headerStyle, width: "110px" }}>Invoice Date</TableCell>
                                                                <TableCell sx={{ ...headerStyle, width: "160px" }}>Invoice No</TableCell>
                                                                <TableCell sx={{ ...headerStyle, width: "160px" }} align="right">
                                                                    <SortableHeaderLabel
                                                                        label="Recievable"
                                                                        columnKey="Debit_Amount"
                                                                        sortConfig={sortConfig}
                                                                        onSort={handleSort}
                                                                        onOpenFilter={(e) => openFilter(e, "Debit_Amount")}
                                                                    />
                                                                </TableCell>
                                                                <TableCell sx={{ ...headerStyle, width: "160px" }} align="right">
                                                                    <SortableHeaderLabel
                                                                        label="Payable"
                                                                        columnKey="Credit_Amount"
                                                                        sortConfig={sortConfig}
                                                                        onSort={handleSort}
                                                                        onOpenFilter={(e) => openFilter(e, "Credit_Amount")}
                                                                    />
                                                                </TableCell>
                                                            </TableRow>
                                                        </TableHead>
                                                        <TableBody>
                                                            {pagedDirectRows.map((row: any, i: number) => {
                                                                const sNo = start + i + 1;
                                                                return (
                                                                    <TableRow
                                                                        key={`${row.Acc_Id}-${row.invoice_no}-${i}`}
                                                                        hover
                                                                        sx={{
                                                                            bgcolor: i % 2 === 0 ? "#ffffff" : "#f8fafc",
                                                                            "&:hover": { bgcolor: "#eff6ff" },
                                                                        }}
                                                                    >
                                                                        <TableCell>{sNo}</TableCell>
                                                                        <TableCell
                                                                            sx={{
                                                                                fontWeight: 500,
                                                                                color: "#1E293B",
                                                                                wordBreak: "break-word",
                                                                                whiteSpace: "normal",
                                                                            }}
                                                                        >
                                                                            {row.Account_name}
                                                                        </TableCell>
                                                                        <TableCell>
                                                                            {row.invoice_date
                                                                                ? dayjs(row.invoice_date).format("DD/MM/YYYY")
                                                                                : "-"}
                                                                        </TableCell>
                                                                        <TableCell sx={{ wordBreak: "break-all", whiteSpace: "normal" }}>
                                                                            {row.invoice_no || "-"}
                                                                        </TableCell>
                                                                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                                                                            {row.Debit_Amount !== 0 ? formatINR(row.Debit_Amount) : "-"}
                                                                        </TableCell>
                                                                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                                                                            {row.Credit_Amount !== 0 ? formatINR(row.Credit_Amount) : "-"}
                                                                        </TableCell>
                                                                    </TableRow>
                                                                );
                                                            })}
                                                        </TableBody>
                                                    </Table>
                                                </TableContainer>

                                                <CommonPagination
                                                    totalRows={directRows.length}
                                                    page={page}
                                                    rowsPerPage={rowsPerPage}
                                                    onPageChange={setPage}
                                                    onRowsPerPageChange={setRowsPerPage}
                                                />
                                            </Box>
                                        );
                                    }}
                                />
                            </Box>
                        </>
                    )}
                </Box>
            </AppLayout>

            {/* Account Name Header Filter Menu */}
            <HeaderFilterMenu
                anchorEl={accountFilterAnchor}
                open={Boolean(accountFilterAnchor)}
                onClose={() => setAccountFilterAnchor(null)}
                columnLabel="Account Name"
                options={uniqueAccountNames}
                selectedValues={selectedAccountNames}
                onFilterChange={(selected: string[] | undefined) => {
                    setSelectedAccountNames(selected);
                    setPage(1);
                }}
            />

            {/* Numerical Filter Menu */}
            <NumericalFilterMenu
                anchorEl={filterAnchor}
                open={Boolean(filterAnchor)}
                onClose={() => setFilterAnchor(null)}
                activeHeader={activeHeader}
                min={activeHeader ? getMinMax(activeHeader).min : 0}
                max={activeHeader ? getMinMax(activeHeader).max : 100}
                rangeFilter={rangeFilter}
                onRangeChange={(key, range) => setRangeFilter((p) => ({ ...p, [key]: range }))}
                onClear={clearRangeFilter}
            />
        </>
    );
};

export default AccountingGrpPendingInvoiceReport;