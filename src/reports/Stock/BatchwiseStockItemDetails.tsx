import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
    Box,
    Button,
    Chip,
    CircularProgress,
    Paper,
    Popover,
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
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import dayjs from "dayjs";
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

const BatchwiseStockItemDetails: React.FC = () => {
    const [searchParams] = useSearchParams();

    const productId = searchParams.get("productId") || "";
    const productName = searchParams.get("productName") || "Item Details";
    const batchNo = searchParams.get("batchNo") || "Unassigned";
    const apiBatch = searchParams.get("apiBatch") || "";
    const godownId = searchParams.get("godownId") || "";
    const godownName = searchParams.get("godownName") || "";
    const isGodownWise = searchParams.get("isGodownWise") === "1";
    const qtyMode = searchParams.get("qtyMode") === "actQty" ? "actQty" : "qty";

    const initialFromDate = searchParams.get("fromDate") || dayjs().format("YYYY-MM-DD");
    const initialToDate = searchParams.get("toDate") || dayjs().format("YYYY-MM-DD");

    const [fromDate, setFromDate] = useState(initialFromDate);
    const [toDate, setToDate] = useState(initialToDate);
    const [tempFromDate, setTempFromDate] = useState(initialFromDate);
    const [tempToDate, setTempToDate] = useState(initialToDate);
    const [isCustomDate, setIsCustomDate] = useState(false);
    const [dateAnchorEl, setDateAnchorEl] = useState<HTMLElement | null>(null);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [transactions, setTransactions] = useState<TransactionBatchStockItem[]>([]);

    const loadBatchTransactions = useCallback(
        async (targetFrom: string, targetTo: string) => {
            if (!productId) {
                setError("Product ID is missing.");
                setTransactions([]);
                return;
            }

            setLoading(true);
            setError(null);

            try {
                const res =
                    isGodownWise && godownId
                        ? await transactionBatchStockService.getTransactionBatchStockByGodown({
                              fromDate: targetFrom,
                              toDate: targetTo,
                              Product_Id: productId,
                              Godown_Id: godownId,
                              Batch: apiBatch,
                          })
                        : await transactionBatchStockService.getTransactionBatchStock({
                              fromDate: targetFrom,
                              toDate: targetTo,
                              Product_Id: productId,
                              Batch: apiBatch,
                          });

                const rawData = res.data?.data || [];
                setTransactions(Array.isArray(rawData) ? rawData : []);
            } catch (err: any) {
                console.error("Error fetching batch transactions:", err);
                setError(
                    err?.response?.data?.message || "Failed to load batch transaction data."
                );
                setTransactions([]);
            } finally {
                setLoading(false);
            }
        },
        [productId, isGodownWise, godownId, apiBatch]
    );

    useEffect(() => {
        loadBatchTransactions(fromDate, toDate);
    }, [fromDate, toDate, loadBatchTransactions]);

    const processedRows = useMemo(() => {
        const isAct = qtyMode === "actQty";

        const sorted = [...transactions].sort((a, b) => {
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
                ? Number(
                      row.In_Act_Qty !== undefined && row.In_Act_Qty !== null
                          ? row.In_Act_Qty
                          : row.In_Qty || 0
                  )
                : Number(row.In_Qty || 0);
            const outQtyVal = isAct
                ? Number(
                      row.Out_Act_Qty !== undefined && row.Out_Act_Qty !== null
                          ? row.Out_Act_Qty
                          : row.Out_Qty || 0
                  )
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
    }, [transactions, qtyMode]);

    const totals = useMemo(() => {
        let totalIn = 0;
        let totalOut = 0;

        processedRows.forEach((r) => {
            totalIn += r.inQtyVal;
            totalOut += r.outQtyVal;
        });

        const finalCls =
            processedRows.length > 0
                ? processedRows[processedRows.length - 1].clsQtyVal
                : 0;

        return { totalIn, totalOut, finalCls };
    }, [processedRows]);

    return (
        <Box sx={{ display: "flex", flexDirection: "column", height: "100%", p: 1.5, gap: 1.5 }}>
            {/* Header Summary & Date Filter Bar */}
            <Paper
                elevation={0}
                sx={{
                    p: 1.5,
                    bgcolor: "#1E3A8A",
                    color: "#FFFFFF",
                    borderRadius: 1.5,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 1.5,
                }}
            >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.2, flexWrap: "wrap" }}>
                    <Typography
                        variant="h6"
                        sx={{
                            fontWeight: 700,
                            fontSize: "1.05rem",
                            color: "#FFFFFF",
                        }}
                    >
                        {productName}
                    </Typography>

                    <Chip
                        label={`Batch: ${batchNo}`}
                        size="small"
                        sx={{
                            bgcolor: "rgba(255, 255, 255, 0.2)",
                            color: "#FFFFFF",
                            fontWeight: 700,
                            fontSize: "0.76rem",
                            border: "1px solid rgba(255, 255, 255, 0.35)",
                        }}
                    />

                    {godownName && (
                        <Chip
                            label={`Godown: ${godownName}`}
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

                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
                    <Tooltip title="Click to change From & To Date for this Batch" arrow>
                        <Box
                            component="button"
                            type="button"
                            onClick={(e) => {
                                setTempFromDate(fromDate);
                                setTempToDate(toDate);
                                setDateAnchorEl(e.currentTarget);
                            }}
                            sx={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 0.8,
                                px: 1.2,
                                py: 0.45,
                                borderRadius: "6px",
                                bgcolor: isCustomDate
                                    ? "rgba(245, 158, 11, 0.28)"
                                    : "rgba(255, 255, 255, 0.16)",
                                border: isCustomDate
                                    ? "1.5px solid #F59E0B"
                                    : "1px solid rgba(255, 255, 255, 0.35)",
                                color: "#FFFFFF",
                                cursor: "pointer",
                                outline: "none",
                                "&:hover": {
                                    bgcolor: isCustomDate
                                        ? "rgba(245, 158, 11, 0.4)"
                                        : "rgba(255, 255, 255, 0.28)",
                                    borderColor: "#FFFFFF",
                                },
                            }}
                        >
                            <CalendarMonthIcon
                                sx={{ fontSize: 16, color: isCustomDate ? "#FDE047" : "#93C5FD" }}
                            />
                            <Typography
                                variant="caption"
                                sx={{ color: "#FFFFFF", fontSize: "0.76rem", fontWeight: 500 }}
                            >
                                From: <strong>{dayjs(fromDate).format("DD/MM/YYYY")}</strong> | To:{" "}
                                <strong>{dayjs(toDate).format("DD/MM/YYYY")}</strong>
                            </Typography>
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

                    <Typography
                        variant="caption"
                        sx={{ color: "rgba(255, 255, 255, 0.9)", fontSize: "0.78rem" }}
                    >
                        Total Entries: <strong>{processedRows.length}</strong>
                    </Typography>
                </Box>
            </Paper>

            {/* Date Filter Popover */}
            <Popover
                open={Boolean(dateAnchorEl)}
                anchorEl={dateAnchorEl}
                onClose={() => setDateAnchorEl(null)}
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
            >
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1.8 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <CalendarMonthIcon sx={{ color: "#1E3A8A", fontSize: 20 }} />
                        <Typography sx={{ fontSize: "0.95rem", fontWeight: 700, color: "#1E293B" }}>
                            Batch Date Filter
                        </Typography>
                    </Box>

                    <Box sx={{ display: "flex", gap: 1.5 }}>
                        <TextField
                            label="From Date"
                            type="date"
                            size="small"
                            fullWidth
                            value={tempFromDate}
                            onChange={(e) => setTempFromDate(e.target.value)}
                            InputLabelProps={{ shrink: true }}
                            inputProps={{ max: tempToDate || undefined }}
                        />
                        <TextField
                            label="To Date"
                            type="date"
                            size="small"
                            fullWidth
                            value={tempToDate}
                            onChange={(e) => setTempToDate(e.target.value)}
                            InputLabelProps={{ shrink: true }}
                            inputProps={{ min: tempFromDate || undefined }}
                        />
                    </Box>

                    <Box
                        sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            pt: 1,
                            borderTop: "1px solid #E2E8F0",
                        }}
                    >
                        <Button
                            size="small"
                            color="inherit"
                            onClick={() => {
                                setFromDate(initialFromDate);
                                setToDate(initialToDate);
                                setTempFromDate(initialFromDate);
                                setTempToDate(initialToDate);
                                setIsCustomDate(false);
                                setDateAnchorEl(null);
                            }}
                            sx={{ textTransform: "none", fontSize: "0.75rem", color: "#64748B" }}
                        >
                            Reset
                        </Button>

                        <Box sx={{ display: "flex", gap: 1 }}>
                            <Button
                                size="small"
                                variant="outlined"
                                onClick={() => setDateAnchorEl(null)}
                                sx={{ textTransform: "none", fontSize: "0.75rem" }}
                            >
                                Cancel
                            </Button>
                            <Button
                                size="small"
                                variant="contained"
                                disabled={
                                    !tempFromDate ||
                                    !tempToDate ||
                                    dayjs(tempFromDate).isAfter(dayjs(tempToDate))
                                }
                                onClick={() => {
                                    setFromDate(tempFromDate);
                                    setToDate(tempToDate);
                                    setIsCustomDate(
                                        tempFromDate !== initialFromDate ||
                                            tempToDate !== initialToDate
                                    );
                                    setDateAnchorEl(null);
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

            {/* Main Table */}
            <Paper
                elevation={0}
                sx={{
                    flex: 1,
                    minHeight: 0,
                    border: "1px solid #cbd5e1",
                    borderRadius: 1,
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                }}
            >
                {loading ? (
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
                ) : error ? (
                    <Box sx={{ textAlign: "center", py: 5, px: 2 }}>
                        <Typography sx={{ color: "#DC2626", fontWeight: 600, mb: 1 }}>
                            {error}
                        </Typography>
                        <Button
                            variant="outlined"
                            size="small"
                            onClick={() => loadBatchTransactions(fromDate, toDate)}
                        >
                            Retry
                        </Button>
                    </Box>
                ) : processedRows.length === 0 ? (
                    <Box sx={{ textAlign: "center", py: 8 }}>
                        <Typography sx={{ color: "#64748B", fontSize: "0.9rem", fontWeight: 500 }}>
                            No transaction records found for Batch &ldquo;{batchNo}&rdquo; within the
                            selected date range.
                        </Typography>
                    </Box>
                ) : (
                    <TableContainer sx={{ flex: 1, overflowY: "auto", overflowX: "auto" }}>
                        <Table size="small" stickyHeader sx={{ width: "100%", tableLayout: "auto" }}>
                            <TableHead>
                                <TableRow sx={{ height: 34 }}>
                                    <TableCell
                                        align="center"
                                        sx={{
                                            bgcolor: "#1E3A8A !important",
                                            color: "#FFFFFF !important",
                                            fontWeight: 700,
                                            fontSize: "0.76rem",
                                            width: 52,
                                            py: 0.5,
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
                                            width: 100,
                                            py: 0.5,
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
                                            width: 140,
                                            py: 0.5,
                                            whiteSpace: "nowrap",
                                            borderRight: "1px solid rgba(255, 255, 255, 0.1)",
                                            zIndex: 3,
                                        }}
                                    >
                                        Voucher No
                                    </TableCell>
                                    <TableCell
                                        sx={{
                                            bgcolor: "#1E3A8A !important",
                                            color: "#FFFFFF !important",
                                            fontWeight: 700,
                                            fontSize: "0.76rem",
                                            py: 0.5,
                                            whiteSpace: "nowrap",
                                            borderRight: "1px solid rgba(255, 255, 255, 0.1)",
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
                                            width: 140,
                                            py: 0.5,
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
                                            minWidth: 180,
                                            py: 0.5,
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
                                            width: 100,
                                            py: 0.5,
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
                                            width: 100,
                                            py: 0.5,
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
                                            width: 105,
                                            py: 0.5,
                                            whiteSpace: "nowrap",
                                            zIndex: 3,
                                        }}
                                    >
                                        CLS
                                    </TableCell>
                                </TableRow>

                                {/* Sticky TOTAL Row */}
                                <TableRow
                                    sx={{
                                        height: 32,
                                        "& .MuiTableCell-root": {
                                            bgcolor: "#F1F5F9 !important",
                                            position: "sticky",
                                            top: "34px !important",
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
                                    <TableCell sx={{ fontWeight: 700, color: "#0F172A", fontSize: "0.76rem" }}>
                                        TOTAL
                                    </TableCell>
                                    <TableCell />
                                    <TableCell />
                                    <TableCell align="right" sx={{ fontWeight: 700, color: "#16A34A", fontSize: "0.76rem" }}>
                                        {formatNumber(totals.totalIn)}
                                    </TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 700, color: "#DC2626", fontSize: "0.76rem" }}>
                                        {formatNumber(totals.totalOut)}
                                    </TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 700, color: "#1D4ED8", fontSize: "0.78rem" }}>
                                        {formatNumber(totals.finalCls)}
                                    </TableCell>
                                </TableRow>
                            </TableHead>

                            <TableBody>
                                {processedRows.map((row) => {
                                    const isOB =
                                        row.invoice_no === "OB" ||
                                        String(row.Particulars || "").toLowerCase().includes("opening balance");

                                    return (
                                        <TableRow
                                            key={`${row.Trans_Id || row.sNo}-${row.sNo}`}
                                            hover
                                            sx={{
                                                height: 32,
                                                bgcolor: isOB
                                                    ? "#F8FAFC"
                                                    : row.sNo % 2 === 0
                                                        ? "#FAFAFA"
                                                        : "#FFFFFF",
                                                "&:hover": { bgcolor: "#EFF6FF" },
                                                borderBottom: "1px solid #F1F5F9",
                                            }}
                                        >
                                            <TableCell
                                                align="center"
                                                sx={{ py: 0.35, fontSize: "0.75rem", color: "#64748B", fontWeight: 500, whiteSpace: "nowrap" }}
                                            >
                                                {row.sNo}
                                            </TableCell>
                                            <TableCell
                                                sx={{ py: 0.35, fontSize: "0.75rem", color: "#475569", whiteSpace: "nowrap" }}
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
                                            >
                                                {row.invoice_no || "—"}
                                            </TableCell>
                                            <TableCell sx={{ py: 0.35, whiteSpace: "nowrap" }}>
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
                                            <TableCell sx={{ py: 0.35, fontSize: "0.75rem", color: "#334155", whiteSpace: "nowrap" }}>
                                                {row.voucher_name || "—"}
                                            </TableCell>
                                            <TableCell sx={{ py: 0.35, fontSize: "0.75rem", color: "#334155", whiteSpace: "nowrap" }}>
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
            </Paper>
        </Box>
    );
};

export default BatchwiseStockItemDetails;
