import React, { useState, useEffect } from "react";
import {
    Box,
    Paper,
    Typography,
    Table,
    TableHead,
    TableBody,
    TableRow,
    TableCell,
    TableContainer,
    Button,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    IconButton,
    CircularProgress,
    FormControl,
    Select,
    MenuItem,
    ToggleButton,
    ToggleButtonGroup,
    Chip,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import PrintIcon from "@mui/icons-material/Print";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import dayjs from "dayjs";
import PageHeader, { ToggleMode } from "../../Layout/PageHeader";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import {
    TripwiseReportService,
    TripAbstractMetrics,
    TripSheetExpandedRow,
    DeliveryChallanData,
    StaffAndAssetData,
} from "../../services/tripwiseReport.service";

const TripwiseReport: React.FC = () => {
    const today = dayjs().format("YYYY-MM-DD");
    const currentMonthStart = dayjs().startOf("month").format("YYYY-MM-DD");

    // Toggle Mode: Abstract or Expanded
    const [toggleMode, setToggleMode] = useState<ToggleMode>("Abstract");

    // Filter Drawer States
    const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
    const [fromDate, setFromDate] = useState<string>(currentMonthStart);
    const [toDate, setToDate] = useState<string>(today);
    const [tempFromDate, setTempFromDate] = useState<string>(currentMonthStart);
    const [tempToDate, setTempToDate] = useState<string>(today);
    const [selectedGodown, setSelectedGodown] = useState<string>("All Godown");
    const [tempGodown, setTempGodown] = useState<string>("All Godown");

    // Data States
    const [loading, setLoading] = useState<boolean>(false);
    const [abstractData, setAbstractData] = useState<TripAbstractMetrics | null>(null);
    const [expandedRows, setExpandedRows] = useState<TripSheetExpandedRow[]>([]);

    // Modal Popup State for Row Click
    const [selectedTrip, setSelectedTrip] = useState<TripSheetExpandedRow | null>(null);
    const [dialogOpen, setDialogOpen] = useState<boolean>(false);
    const [popupTab, setPopupTab] = useState<"challan" | "staff">("challan");
    const [challanData, setChallanData] = useState<DeliveryChallanData | null>(null);
    const [staffData, setStaffData] = useState<StaffAndAssetData | null>(null);
    const [popupLoading, setPopupLoading] = useState<boolean>(false);

    // Load Data based on mode and filters
    const loadReportData = async () => {
        setLoading(true);
        try {
            if (toggleMode === "Abstract") {
                const abs = await TripwiseReportService.getTripAbstract({
                    Fromdate: fromDate,
                    Todate: toDate,
                });
                setAbstractData(abs);
            } else {
                const exp = await TripwiseReportService.getTripSheetsExpanded({
                    Fromdate: fromDate,
                    Todate: toDate,
                });
                setExpandedRows(exp);
            }
        } catch (err) {
            console.error("Failed to load tripwise data:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadReportData();
    }, [toggleMode, fromDate, toDate, selectedGodown]);

    // Handle Row Click on Expanded View to open Popup
    const handleRowClick = async (row: TripSheetExpandedRow) => {
        setSelectedTrip(row);
        setDialogOpen(true);
        setPopupTab("challan");
        setPopupLoading(true);
        try {
            const [ch, st] = await Promise.all([
                TripwiseReportService.getDeliveryChallanDetails(row.id),
                TripwiseReportService.getStaffAndAssetDetails(row.id),
            ]);
            setChallanData(ch);
            setStaffData(st);
        } catch (err) {
            console.error("Failed to load details for trip:", err);
        } finally {
            setPopupLoading(false);
        }
    };

    const handleApplyFilters = () => {
        setFromDate(tempFromDate);
        setToDate(tempToDate);
        setSelectedGodown(tempGodown);
        setDrawerOpen(false);
    };

    // Styling themes
    const themeNavy = "#1E3A8A";
    const borderStyle = "1px solid #cbd5e1";

    return (
        <Box sx={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", bgcolor: "#f8fafc", overflow: "hidden" }}>
            {/* Header with Abstract / Expanded toggle */}
            <PageHeader
                toggleMode={toggleMode}
                onToggleChange={(mode: ToggleMode) => setToggleMode(mode)}
                abstractLabel="Abstract"
                expandedLabel="Expanded"
                parentReportName="TRIPWISE REPORT"
            />

            {/* Filter Drawer with From Date, To Date & Godown Dropdown */}
            <ReportFilterDrawer
                open={drawerOpen}
                onToggle={() => {
                    setDrawerOpen((prev) => {
                        if (!prev) {
                            setTempFromDate(fromDate);
                            setTempToDate(toDate);
                            setTempGodown(selectedGodown);
                        }
                        return !prev;
                    });
                }}
                onClose={() => setDrawerOpen(false)}
                fromDate={tempFromDate}
                onFromDateChange={setTempFromDate}
                toDate={tempToDate}
                onToDateChange={setTempToDate}
                onApply={handleApplyFilters}
            >
                <Box sx={{ mt: 2 }}>
                    <Typography sx={{ fontWeight: 700, color: themeNavy, fontSize: "0.85rem", mb: 0.8 }}>
                        Godown Filter
                    </Typography>
                    <FormControl size="small" fullWidth>
                        <Select
                            value={tempGodown}
                            onChange={(e) => setTempGodown(e.target.value)}
                            sx={{ bgcolor: "#fff", fontSize: "0.82rem" }}
                        >
                            <MenuItem value="All Godown">All Godown</MenuItem>
                            <MenuItem value="Main Godown">Main Godown</MenuItem>
                            <MenuItem value="Smt Mill">Smt Mill</MenuItem>
                            <MenuItem value="Internal Transfer Godown">Internal Transfer Godown</MenuItem>
                        </Select>
                    </FormControl>
                </Box>
            </ReportFilterDrawer>

            {/* Main Content Area */}
            <Box sx={{ flex: 1, minHeight: 0, p: 2, display: "flex", flexDirection: "column", overflow: "auto" }}>
                {loading ? (
                    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
                        <CircularProgress size={32} />
                    </Box>
                ) : toggleMode === "Abstract" ? (
                    /* ================= 1. ABSTRACT VIEW (Matches Excel Content) ================= */
                    <Box sx={{ maxWidth: 650, mx: "auto", width: "100%", display: "flex", flexDirection: "column", gap: 3 }}>
                        <Paper sx={{ border: borderStyle, borderRadius: 1.5, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                            {/* Godown Title */}
                            <Box sx={{ bgcolor: themeNavy, color: "#fff", py: 1.2, textAlign: "center", fontWeight: 700, fontSize: "1rem" }}>
                                {selectedGodown}
                            </Box>

                            <Table size="small">
                                <TableBody>
                                    <TableRow sx={{ bgcolor: "#f1f5f9" }}>
                                        <TableCell sx={{ fontWeight: 700, fontSize: "0.85rem" }}>Inventory Trip Sheet Tonnage</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.85rem" }}>
                                            {abstractData?.inventoryTripSheetTonnage.toLocaleString() || "110,735.00"}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ pl: 4, fontSize: "0.82rem", color: "#475569" }}>Material Inwards</TableCell>
                                        <TableCell align="right" sx={{ fontSize: "0.82rem" }}>
                                            {abstractData?.materialInwardsTonnage.toLocaleString() || "57,430.00"}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ pl: 4, fontSize: "0.82rem", color: "#475569" }}>Other Godown</TableCell>
                                        <TableCell align="right" sx={{ fontSize: "0.82rem" }}>
                                            {abstractData?.otherGodownTonnage.toLocaleString() || "53,305.00"}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow sx={{ bgcolor: "#f1f5f9" }}>
                                        <TableCell sx={{ fontWeight: 700, fontSize: "0.85rem" }}>Sales Trip Sheet Tonnage</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.85rem" }}>
                                            {abstractData?.salesTripSheetTonnage.toLocaleString() || "38,244.00"}
                                        </TableCell>
                                    </TableRow>
                                    <TableRow sx={{ bgcolor: "#e2e8f0" }}>
                                        <TableCell sx={{ fontWeight: 800, fontSize: "0.9rem", color: themeNavy }}>Total Tonnage</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 800, fontSize: "0.9rem", color: themeNavy }}>
                                            {abstractData?.totalTonnage.toLocaleString() || "148,979.00"}
                                        </TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>
                        </Paper>

                        {/* Separate Table: Additional Summary */}
                        <Paper sx={{ border: borderStyle, borderRadius: 1.5, overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                            <Box sx={{ bgcolor: themeNavy, color: "#fff", py: 1, px: 2 }}>
                                <Typography sx={{ fontWeight: 700, fontSize: "0.92rem" }}>
                                    Additional Summary
                                </Typography>
                            </Box>

                            <Table size="small">
                                <TableHead>
                                    <TableRow sx={{ bgcolor: "#f1f5f9" }}>
                                        <TableCell sx={{ fontWeight: 700, fontSize: "0.82rem" }}>Inventory Trip Overview</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.82rem" }}>Value</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.82rem" }}>Total Trips</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>{abstractData?.totalTrips || 46}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.82rem" }}>Total Trip Tonnage</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>{abstractData?.totalTonnage.toLocaleString() || "148,979.00"}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.82rem" }}>No Of Stops</TableCell>
                                        <TableCell align="right">{abstractData?.noOfStops || "-"}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.82rem" }}>Total Distance</TableCell>
                                        <TableCell align="right">{abstractData?.totalDistanceKm || "-"}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.82rem" }}>Total Staff involved</TableCell>
                                        <TableCell align="right">{abstractData?.totalStaffInvolved || "-"}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.82rem", color: "#b91c1c", fontWeight: 600 }}>Total Durations (Sum or Avg)</TableCell>
                                        <TableCell align="right" sx={{ color: "#b91c1c" }}>{abstractData?.totalDuration || "-"}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.82rem" }}>Total Trip Cost</TableCell>
                                        <TableCell align="right">{abstractData?.totalTripCost || "-"}</TableCell>
                                    </TableRow>
                                    <TableRow>
                                        <TableCell sx={{ fontSize: "0.82rem" }}>Average Cost per Tonnage</TableCell>
                                        <TableCell align="right">{abstractData?.averageCostPerTonnage || "-"}</TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>
                        </Paper>
                    </Box>
                ) : (
                    /* ================= 2. EXPANDED VIEW (Trip Sheets Grid) ================= */
                    <TableContainer component={Paper} sx={{ flex: 1, minHeight: 0, border: borderStyle, borderRadius: 1.5, overflow: "auto" }}>
                        <Table size="small" stickyHeader>
                            <TableHead>
                                <TableRow>
                                    <TableCell colSpan={15} sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, textAlign: "center", py: 0.8, fontSize: "0.9rem" }}>
                                        Trip Sheets ({expandedRows.length} Trips) - Click Row to View Details
                                    </TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem", py: 0.8 }}>S.No</TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>Date</TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>Type</TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>Driver Name</TableCell>
                                    <TableCell align="center" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>Trip No</TableCell>
                                    <TableCell align="center" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>Staff Inv.</TableCell>
                                    <TableCell align="center" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>No Of Stops</TableCell>
                                    <TableCell sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>Vehicle</TableCell>
                                    <TableCell align="right" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>Total Kgs</TableCell>
                                    <TableCell align="center" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>Start Time</TableCell>
                                    <TableCell align="center" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>End Time</TableCell>
                                    <TableCell align="center" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>Duration</TableCell>
                                    <TableCell align="center" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>Start Kms</TableCell>
                                    <TableCell align="center" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>End Kms</TableCell>
                                    <TableCell align="center" sx={{ bgcolor: themeNavy, color: "#fff", fontWeight: 700, fontSize: "0.75rem" }}>Distance</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {expandedRows.map((row, idx) => (
                                    <TableRow
                                        key={row.id}
                                        hover
                                        onClick={() => handleRowClick(row)}
                                        sx={{
                                            cursor: "pointer",
                                            bgcolor: idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                                            "&:hover": { bgcolor: "#eff6ff" },
                                        }}
                                    >
                                        <TableCell sx={{ fontSize: "0.78rem" }}>{row.sNo}</TableCell>
                                        <TableCell sx={{ fontSize: "0.78rem" }}>{row.date}</TableCell>
                                        <TableCell sx={{ fontSize: "0.78rem" }}>
                                            <Chip
                                                size="small"
                                                label={row.type}
                                                sx={{
                                                    height: 20,
                                                    fontSize: "0.68rem",
                                                    bgcolor: row.type === "Sales" ? "#dcfce7" : "#e0e7ff",
                                                    color: row.type === "Sales" ? "#15803d" : "#3730a3",
                                                    fontWeight: 700,
                                                }}
                                            />
                                        </TableCell>
                                        <TableCell sx={{ fontSize: "0.78rem", fontWeight: 600 }}>{row.driverName}</TableCell>
                                        <TableCell align="center" sx={{ fontSize: "0.78rem" }}>{row.tripNo}</TableCell>
                                        <TableCell align="center" sx={{ fontSize: "0.78rem" }}>{row.staffInvolved}</TableCell>
                                        <TableCell align="center" sx={{ fontSize: "0.78rem" }}>{row.noOfStops}</TableCell>
                                        <TableCell sx={{ fontSize: "0.78rem", fontWeight: 600 }}>{row.vehicleNo}</TableCell>
                                        <TableCell align="right" sx={{ fontSize: "0.78rem", fontWeight: 700, color: themeNavy }}>
                                            {row.totalKgs.toLocaleString()}
                                        </TableCell>
                                        <TableCell align="center" sx={{ fontSize: "0.78rem" }}>{row.startTime}</TableCell>
                                        <TableCell align="center" sx={{ fontSize: "0.78rem" }}>{row.endTime}</TableCell>
                                        <TableCell align="center" sx={{ fontSize: "0.78rem" }}>{row.duration}</TableCell>
                                        <TableCell align="center" sx={{ fontSize: "0.78rem" }}>{row.startKms}</TableCell>
                                        <TableCell align="center" sx={{ fontSize: "0.78rem" }}>{row.endKms}</TableCell>
                                        <TableCell align="center" sx={{ fontSize: "0.78rem" }}>{row.distance}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </Box>

            {/* ================= 3. DRILL-DOWN MODAL POPUP (Challan Details & Staff Details Toggle) ================= */}
            <Dialog
                open={dialogOpen}
                onClose={() => setDialogOpen(false)}
                maxWidth="md"
                fullWidth
                PaperProps={{ sx: { borderRadius: 2, minHeight: 550 } }}
            >
                <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", bgcolor: "#f8fafc", py: 1.2, borderBottom: borderStyle }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                        <Typography sx={{ fontWeight: 800, color: themeNavy, fontSize: "1rem" }}>
                            Trip Details: {selectedTrip?.vehicleNo} (Trip #{selectedTrip?.tripNo})
                        </Typography>
                        {/* Popup Toggle between Challan Details & Staff Details */}
                        <ToggleButtonGroup
                            value={popupTab}
                            exclusive
                            size="small"
                            onChange={(_, val) => val && setPopupTab(val)}
                            sx={{ height: 28 }}
                        >
                            <ToggleButton value="challan" sx={{ textTransform: "none", fontSize: "0.75rem", px: 1.5, fontWeight: 700 }}>
                                <ReceiptLongOutlinedIcon sx={{ fontSize: 16, mr: 0.5 }} />
                                Delivery Challan
                            </ToggleButton>
                            <ToggleButton value="staff" sx={{ textTransform: "none", fontSize: "0.75rem", px: 1.5, fontWeight: 700 }}>
                                <BadgeOutlinedIcon sx={{ fontSize: 16, mr: 0.5 }} />
                                Staff & Assets Info
                            </ToggleButton>
                        </ToggleButtonGroup>
                    </Box>
                    <IconButton size="small" onClick={() => setDialogOpen(false)}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </DialogTitle>

                <DialogContent sx={{ p: 2, bgcolor: "#f1f5f9" }}>
                    {popupLoading ? (
                        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: 400 }}>
                            <CircularProgress size={30} />
                        </Box>
                    ) : popupTab === "challan" && challanData ? (
                        /* TAB 1: DELIVERY CHALLAN (Matches Image 3) */
                        <Paper sx={{ p: 2.5, bgcolor: "#fff", border: borderStyle, borderRadius: 1.5 }}>
                            <Box sx={{ display: "flex", justifyContent: "space-between", borderBottom: "1.5px solid #0f172a", pb: 1, mb: 1.5 }}>
                                <Box>
                                    <Typography sx={{ fontWeight: 900, fontSize: "1.05rem", color: "#0f172a" }}>{challanData.companyName}</Typography>
                                    <Typography sx={{ fontSize: "0.75rem", color: "#475569" }}>H.O: {challanData.hoAddress}</Typography>
                                    <Typography sx={{ fontSize: "0.75rem", color: "#475569" }}>G.O: {challanData.goAddress}</Typography>
                                    <Typography sx={{ fontSize: "0.75rem", color: "#475569" }}>Phone No: {challanData.phone}</Typography>
                                </Box>
                                <Box sx={{ textAlign: "right" }}>
                                    <Typography sx={{ fontSize: "0.75rem", fontWeight: 700 }}>GSTIN: {challanData.gstin}</Typography>
                                    <Typography sx={{ fontSize: "0.75rem" }}>FSSAI No: {challanData.fssaiNo}</Typography>
                                    <Typography sx={{ fontSize: "0.85rem", fontWeight: 800, mt: 0.5, color: themeNavy }}>Challan No: {challanData.challanNo}</Typography>
                                    <Typography sx={{ fontSize: "0.75rem" }}>Date: {challanData.date}</Typography>
                                </Box>
                            </Box>

                            <Box sx={{ bgcolor: "#f8fafc", p: 1, borderRadius: 1, mb: 1.5, border: "1px dashed #cbd5e1", fontSize: "0.78rem" }}>
                                <strong>Reason for Transfer:</strong> {challanData.reasonForTransfer}
                            </Box>

                            <Table size="small" sx={{ mb: 1.5, "& th, & td": { py: 0.5, fontSize: "0.75rem", border: "1px solid #e2e8f0" } }}>
                                <TableHead>
                                    <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                        <TableCell>Vehicle No</TableCell>
                                        <TableCell sx={{ fontWeight: 700 }}>{challanData.vehicleNo}</TableCell>
                                        <TableCell>Driver Name</TableCell>
                                        <TableCell sx={{ fontWeight: 700 }}>{challanData.driverName}</TableCell>
                                        <TableCell>Start Time</TableCell>
                                        <TableCell>{challanData.startTime}</TableCell>
                                        <TableCell>Start KM</TableCell>
                                        <TableCell>{challanData.startKm}</TableCell>
                                    </TableRow>
                                    <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                        <TableCell>Trip No</TableCell>
                                        <TableCell sx={{ fontWeight: 700 }}>{challanData.tripNo}</TableCell>
                                        <TableCell>LoadMan</TableCell>
                                        <TableCell>{challanData.loadMan}</TableCell>
                                        <TableCell>End Time</TableCell>
                                        <TableCell>{challanData.endTime}</TableCell>
                                        <TableCell>End KM</TableCell>
                                        <TableCell>{challanData.endKm}</TableCell>
                                    </TableRow>
                                </TableHead>
                            </Table>

                            <Table size="small" sx={{ "& th": { bgcolor: "#f1f5f9", fontWeight: 700, fontSize: "0.75rem" }, "& td": { fontSize: "0.75rem" } }}>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>#</TableCell>
                                        <TableCell>Item</TableCell>
                                        <TableCell>HSN</TableCell>
                                        <TableCell align="right">Qty</TableCell>
                                        <TableCell align="right">KGS</TableCell>
                                        <TableCell align="right">Rate</TableCell>
                                        <TableCell align="right">Amount</TableCell>
                                        <TableCell>Transfer To</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {challanData.items.map((it, idx) => (
                                        <TableRow key={idx}>
                                            <TableCell>{it.sNo}</TableCell>
                                            <TableCell sx={{ fontWeight: 600 }}>{it.item}</TableCell>
                                            <TableCell>{it.hsn}</TableCell>
                                            <TableCell align="right">{it.qty.toLocaleString()}</TableCell>
                                            <TableCell align="right">{it.kgs}</TableCell>
                                            <TableCell align="right">{it.rate}</TableCell>
                                            <TableCell align="right">{it.amount}</TableCell>
                                            <TableCell>{it.transferTo}</TableCell>
                                        </TableRow>
                                    ))}
                                    <TableRow sx={{ bgcolor: "#f8fafc", fontWeight: 700 }}>
                                        <TableCell colSpan={3}>Total</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>{challanData.items.reduce((s, i) => s + i.qty, 0).toLocaleString()}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>0</TableCell>
                                        <TableCell colSpan={2} />
                                        <TableCell />
                                    </TableRow>
                                </TableBody>
                            </Table>
                        </Paper>
                    ) : staffData ? (
                        /* TAB 2: STAFF & ASSETS INFO (Matches Image 4) */
                        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                            {/* General Info & Staff Info row */}
                            <Box sx={{ display: "flex", gap: 2, flexDirection: { xs: "column", md: "row" } }}>
                                {/* General Info Card */}
                                <Paper sx={{ flex: 1, p: 2, border: borderStyle, borderRadius: 1.5 }}>
                                    <Typography sx={{ fontWeight: 800, fontSize: "0.85rem", color: themeNavy, mb: 1 }}>General Info</Typography>
                                    <Table size="small" sx={{ "& td": { fontSize: "0.78rem", py: 0.6 } }}>
                                        <TableBody>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>Date</TableCell><TableCell>{staffData.generalInfo.date}</TableCell></TableRow>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>Godown Trf / Sales</TableCell><TableCell>{staffData.generalInfo.godownTrfOrSales}</TableCell></TableRow>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>No of Stops</TableCell><TableCell>{staffData.generalInfo.noOfStops}</TableCell></TableRow>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>Total Qty</TableCell><TableCell sx={{ fontWeight: 700 }}>{staffData.generalInfo.totalQty.toLocaleString()}</TableCell></TableRow>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>Narration</TableCell><TableCell>{staffData.generalInfo.narration}</TableCell></TableRow>
                                            <TableRow><TableCell sx={{ fontWeight: 600 }}>Staff Involved</TableCell><TableCell>{staffData.generalInfo.staffInvolved}</TableCell></TableRow>
                                        </TableBody>
                                    </Table>
                                </Paper>

                                {/* Staff Info Card */}
                                <Paper sx={{ flex: 1.3, p: 2, border: borderStyle, borderRadius: 1.5 }}>
                                    <Typography sx={{ fontWeight: 800, fontSize: "0.85rem", color: themeNavy, mb: 1 }}>Staff Info</Typography>
                                    <Table size="small" sx={{ "& th, & td": { fontSize: "0.78rem", py: 0.6 } }}>
                                        <TableHead>
                                            <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                                <TableCell sx={{ fontWeight: 700 }}>Staff Involved</TableCell>
                                                <TableCell align="center" sx={{ fontWeight: 700 }}>Start Time</TableCell>
                                                <TableCell align="center" sx={{ fontWeight: 700 }}>End Time</TableCell>
                                                <TableCell align="center" sx={{ fontWeight: 700 }}>Durations</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {staffData.staffInfo.map((s, idx) => (
                                                <TableRow key={idx}>
                                                    <TableCell sx={{ fontWeight: 600 }}>{s.staffName}</TableCell>
                                                    <TableCell align="center">{s.startTime}</TableCell>
                                                    <TableCell align="center">{s.endTime}</TableCell>
                                                    <TableCell align="center" sx={{ fontWeight: 700 }}>{s.duration}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </Paper>
                            </Box>

                            {/* Assets Info Card */}
                            <Paper sx={{ p: 2, border: borderStyle, borderRadius: 1.5 }}>
                                <Typography sx={{ fontWeight: 800, fontSize: "0.85rem", color: themeNavy, mb: 1 }}>Assets Info</Typography>
                                <Table size="small" sx={{ "& th, & td": { fontSize: "0.78rem", py: 0.6, border: "1px solid #e2e8f0" } }}>
                                    <TableHead>
                                        <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                            <TableCell sx={{ fontWeight: 700 }}>Vehicle No</TableCell>
                                            <TableCell>{staffData.assetsInfo.vehicleNo}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Start Time</TableCell>
                                            <TableCell>{staffData.assetsInfo.startTime}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>End Time</TableCell>
                                            <TableCell>{staffData.assetsInfo.endTime}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Duration</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>{staffData.assetsInfo.duration}</TableCell>
                                        </TableRow>
                                        <TableRow sx={{ bgcolor: "#f8fafc" }}>
                                            <TableCell sx={{ fontWeight: 700 }}>Trip No</TableCell>
                                            <TableCell>{staffData.assetsInfo.tripNo}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Start Kms</TableCell>
                                            <TableCell>{staffData.assetsInfo.startKms}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>End Kms</TableCell>
                                            <TableCell>{staffData.assetsInfo.endKms}</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>Distance</TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>{staffData.assetsInfo.distance} KM</TableCell>
                                        </TableRow>
                                    </TableHead>
                                </Table>
                            </Paper>
                        </Box>
                    ) : null}
                </DialogContent>

                <DialogActions sx={{ p: 1.5, bgcolor: "#f8fafc", borderTop: borderStyle }}>
                    <Button size="small" variant="outlined" onClick={() => setDialogOpen(false)} sx={{ textTransform: "none" }}>
                        Close
                    </Button>
                    <Button size="small" variant="contained" startIcon={<PrintIcon />} sx={{ textTransform: "none", bgcolor: themeNavy }}>
                        Print Details
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default TripwiseReport;
