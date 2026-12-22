import React, { useState, useEffect, useMemo } from "react";
import {
    Dialog,
    DialogTitle,
    DialogContent,
    Box,
    Typography,
    IconButton,
    Button,
    Table,
    TableHead,
    TableBody,
    TableRow,
    TableCell,
    TableContainer,
    Paper,
    Chip,
    Grid,
    CircularProgress,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import DownloadIcon from "@mui/icons-material/Download";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import PaymentOutlinedIcon from "@mui/icons-material/PaymentOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import PersonIcon from "@mui/icons-material/Person";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import dayjs from "dayjs";
import { PurchaseDeliveryItem } from "../../services/purchaseDelivery.service";
import { OnlinePurchaseReportItemByOrderIdService } from "../../services/OnlinePurchaseReport.service";
import {
    TripArrivalService,
    TripArrivalDetail,
    TripArrivalStaffDetail,
} from "../../services/tripArrival.service";
import {
    PurchaseInvoiceOnlineService,
    PurchaseInvoiceResponseData,
} from "../../services/purchaseInvoiceOnline.service";
import {
    PurchasePaymentOnlineService,
    PurchasePaymentListItem,
    PaymentDetailsResponseData,
    JournalDetailsResponseData,
} from "../../services/purchasePaymentOnline.service";
import { SalesDeliveryReportService } from "../../services/salesDeliveryReport.service";
import {
    formatKgQuantity,
    extractTonsAndKg,
    deriveStockGroup,
} from "../../services/purchaseDataIntegration.service";

interface PurchaseTransactionDetailsDialogProps {
    open: boolean;
    onClose: () => void;
    item: PurchaseDeliveryItem | null;
    allDeliveryItems?: PurchaseDeliveryItem[];
    initialTab?: number;
}

const formatCurrency = (val: number | string | undefined): string => {
    if (val === undefined || val === null || val === "" || val === "-") return "₹ 0.00";
    const num = typeof val === "number" ? val : parseFloat(String(val).replace(/,/g, "")) || 0;
    return "₹ " + num.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
};

/**
 * Format any date value strictly to DD/MM/YYYY (e.g. 01/10/2026),
 * completely stripping any time component such as 00:00:00, 00.00.00, or T00:00:00.
 */
export const formatDisplayDate = (val?: any, fallbackToToday = true): string => {
    if (val === undefined || val === null || val === "" || val === "-" || val === "Invalid Date") {
        return fallbackToToday ? dayjs().format("DD/MM/YYYY") : "-";
    }

    const str = String(val).trim();
    if (!str || str === "-" || str.toLowerCase() === "invalid date" || str.toLowerCase() === "null" || str.toLowerCase() === "undefined") {
        return fallbackToToday ? dayjs().format("DD/MM/YYYY") : "-";
    }

    // 1. Match YYYY[-/.]MM[-/.]DD (e.g. 2026-10-01 00:00:00, 2026-10-01 00.00.00, 2026-10-01T00:00:00.000Z)
    const ymdMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (ymdMatch) {
        const year = ymdMatch[1];
        const month = ymdMatch[2].padStart(2, "0");
        const day = ymdMatch[3].padStart(2, "0");
        return `${day}/${month}/${year}`;
    }

    // 2. Match DD[-/.]MM[-/.]YYYY or MM[-/.]DD[-/.]YYYY (e.g. 01/10/2026 00:00:00, 01/10/2026 00.00.00, 01/10/2026)
    const dmyMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
    if (dmyMatch) {
        const first = parseInt(dmyMatch[1], 10);
        const second = parseInt(dmyMatch[2], 10);
        const year = dmyMatch[3];
        let day = first;
        let month = second;
        // If MM/DD/YYYY format (where second > 12 and first <= 12)
        if (first <= 12 && second > 12) {
            day = second;
            month = first;
        }
        return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
    }

    // 3. Fallback to dayjs parsing
    const parsed = dayjs(val);
    if (parsed.isValid()) {
        return parsed.format("DD/MM/YYYY");
    }

    return fallbackToToday ? dayjs().format("DD/MM/YYYY") : "-";
};

export const PurchaseTransactionDetailsDialog: React.FC<PurchaseTransactionDetailsDialogProps> = ({
    open,
    onClose,
    item,
    allDeliveryItems = [],
    initialTab = 0,
}) => {
    const [activeTab, setActiveTab] = useState<number>(initialTab);
    const [extraOrderDetails, setExtraOrderDetails] = useState<any[] | null>(null);
    const [loadingExtra, setLoadingExtra] = useState<boolean>(false);

    // Normalize PO number by removing all symbols, underscores, and spaces
    const normalizePo = (po?: string | number): string =>
        String(po || "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");

    // Find all sibling rows from the delivery report sharing the same Purchase Order Number
    const siblingRows = useMemo(() => {
        if (!item) return [];
        const targetPoNorm = normalizePo(item.purOrderNo);
        const pool = allDeliveryItems && allDeliveryItems.length > 0 ? allDeliveryItems : [];
        if (!pool.length) return [];

        const hasValidPo = targetPoNorm && targetPoNorm !== "pounknown" && targetPoNorm !== "pogeneral";
        if (!hasValidPo) return [item];

        return pool.filter((d) => {
            const dPoNorm = normalizePo(d.purOrderNo);
            return Boolean(dPoNorm && dPoNorm === targetPoNorm);
        });
    }, [item, allDeliveryItems]);

    // Selected record states for Inward & Purchase Invoice detailed popups
    const [selectedInwardRow, setSelectedInwardRow] = useState<any | null>(null);
    const [selectedInvoiceRow, setSelectedInvoiceRow] = useState<any | null>(null);
    const [selectedPaymentRow, setSelectedPaymentRow] = useState<any | null>(null);

    // Trip Arrival Details & Staff Details Map (keyed by tripId) from Reporting_Online_Trip_Arrival_List
    const [tripArrivalMap, setTripArrivalMap] = useState<Record<string, { details: TripArrivalDetail[]; staffDetails: TripArrivalStaffDetail[] }>>({});
    const [loadingTripArrival, setLoadingTripArrival] = useState<boolean>(false);

    // Purchase Invoice Online Details Map (keyed by transId / PIN_Id) from Reporting_Online_Purchase_List
    const [purchaseInvoiceMap, setPurchaseInvoiceMap] = useState<Record<string, PurchaseInvoiceResponseData>>({});
    const [loadingPurchaseInvoice, setLoadingPurchaseInvoice] = useState<boolean>(false);

    // Purchase Payment List Map (keyed by purchase Trans_Id / PIN_Id) from Reporting_Online_Purchase_Payment_List
    const [purchasePaymentMap, setPurchasePaymentMap] = useState<Record<string, PurchasePaymentListItem[]>>({});
    const [loadingPurchasePayment, setLoadingPurchasePayment] = useState<boolean>(false);

    // Payment Detailed View Map (keyed by payment Trans_Id) from Reporting_Online_Payment_List
    const [paymentDetailsMap, setPaymentDetailsMap] = useState<Record<string, PaymentDetailsResponseData>>({});

    // Journal Detailed View Map (keyed by journal Trans_Id) from Reporting_Online_Journal_List
    const [journalDetailsMap, setJournalDetailsMap] = useState<Record<string, JournalDetailsResponseData>>({});
    const [loadingPaymentOrJournal, setLoadingPaymentOrJournal] = useState<boolean>(false);

    // Godown Master list map (Godown_Id -> Godown_Name) from api/masters/godown
    const [godownNameMap, setGodownNameMap] = useState<Record<string, string>>({});

    useEffect(() => {
        let isMounted = true;
        SalesDeliveryReportService.getGodowns()
            .then((res) => {
                if (!isMounted || !res.data?.data) return;
                const map: Record<string, string> = {};
                res.data.data.forEach((g) => {
                    if (g.Godown_Id && g.Godown_Name) {
                        map[String(g.Godown_Id).trim()] = g.Godown_Name.trim();
                    }
                });
                setGodownNameMap(map);
            })
            .catch((err) => {
                console.warn("Could not fetch godowns master:", err);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    // Helper to resolve Trip_Id from any inward row or current item
    const resolveInwardTripId = (inw?: any): string | number | null => {
        if (!inw && !item) return null;
        const candidates = [
            inw?.tripId,
            inw?.Trip_Id,
            inw?.TripId,
            inw?.trip_id,
            (item as any)?.tripId,
            (item as any)?.Trip_Id,
            inw?.vouNo,
            inw?.billNo,
            (item as any)?.inwardJouNo,
        ];
        for (const c of candidates) {
            if (c === undefined || c === null || c === "" || c === "-") continue;
            const strVal = String(c).trim();
            if (/^\d+$/.test(strVal) && Number(strVal) > 0) {
                return strVal;
            }
            const match = strVal.match(/\d+$/);
            if (match && match[0] && Number(match[0]) > 0) {
                return match[0];
            }
        }
        return null;
    };

    // Helper to resolve Purchase Invoice PIN_Id from any invoice row or current item
    // Never fall back to item.transId/Trans_Id directly because those can hold PO_Id or Trip_Id when no invoice exists
    const resolveInvoiceTransId = (inv?: any): string | null => {
        if (!inv && !item) return null;
        const candidates = [
            inv?.PIN_Id,
            inv?.pinId,
            inv?.POI_St_Id,
            inv && inv !== item ? inv?.Trans_Id : undefined,
            inv && inv !== item ? inv?.transId : undefined,
            (item as any)?.PIN_Id,
            item?.invoiceDetails?.[0]?.PIN_Id,
            item?.invoiceDetails?.[0]?.transId,
        ];
        for (const c of candidates) {
            if (c === undefined || c === null || c === "" || c === "-") continue;
            const strVal = String(c).trim();
            if (/^\d+$/.test(strVal) && Number(strVal) > 0) {
                return strVal;
            }
        }
        return null;
    };

    // Reset tab and active selected rows when dialog opens or item changes or initialTab changes
    useEffect(() => {
        if (open) {
            setActiveTab(initialTab ?? 0);
            setSelectedInwardRow(null);
            setSelectedInvoiceRow(null);
            setSelectedPaymentRow(null);
        }
    }, [open, item, initialTab]);

    // Fetch live backend line items for this specific PO if available
    useEffect(() => {
        let isMounted = true;
        if (open && item) {
            const idsToFetch = new Set<number>();
            const addIdCandidate = (val: any) => {
                if (val === undefined || val === null || val === "" || val === "-") return;
                const strVal = String(val).trim();
                if (/^\d+$/.test(strVal)) {
                    const directNum = Number(strVal);
                    if (!isNaN(directNum) && directNum > 0) {
                        idsToFetch.add(directNum);
                    }
                }
            };

            const collectPoIds = (rowItem: any) => {
                if (!rowItem) return;
                const explicitPo =
                    rowItem.PO_Id ??
                    rowItem.poId ??
                    rowItem.OrderId ??
                    rowItem.Order_Id;
                if (explicitPo !== undefined && explicitPo !== null && explicitPo !== "" && explicitPo !== "-") {
                    addIdCandidate(explicitPo);
                } else if (
                    rowItem.transId &&
                    String(rowItem.transId).trim() !== String(rowItem.PIN_Id || "").trim()
                ) {
                    addIdCandidate(rowItem.transId);
                }
            };

            collectPoIds(item);
            (siblingRows || []).forEach(collectPoIds);

            if (idsToFetch.size > 0) {
                setLoadingExtra(true);
                Promise.allSettled(
                    Array.from(idsToFetch).map((id) =>
                        OnlinePurchaseReportItemByOrderIdService.getReportsitemByOrderId({
                            Po_Id: id,
                            company_id: 1,
                        })
                    )
                )
                    .then((results) => {
                        if (!isMounted) return;
                        const allExtra: any[] = [];
                        results.forEach((res) => {
                            if (res.status === "fulfilled" && res.value?.data?.data && Array.isArray(res.value.data.data)) {
                                allExtra.push(...res.value.data.data);
                            }
                        });
                        setExtraOrderDetails(allExtra.length > 0 ? allExtra : null);
                    })
                    .catch((err) => {
                        console.warn("Could not fetch extra order details by PO ID:", err);
                        if (isMounted) setExtraOrderDetails(null);
                    })
                    .finally(() => {
                        if (isMounted) setLoadingExtra(false);
                    });
            } else {
                setExtraOrderDetails(null);
            }
        } else {
            setExtraOrderDetails(null);
        }

        return () => {
            isMounted = false;
        };
    }, [open, item, siblingRows]);

    // Fetch live Trip Arrival List (details & staffDetails) from Reporting_Online_Trip_Arrival_List
    useEffect(() => {
        let isMounted = true;
        if (!open || !item) return;

        const tripIdsToFetch = new Set<string>();

        const inspectCandidate = (val: any) => {
            if (val === undefined || val === null || val === "" || val === "-") return;
            const strVal = String(val).trim();
            if (/^\d+$/.test(strVal) && Number(strVal) > 0) {
                tripIdsToFetch.add(strVal);
                return;
            }
            const match = strVal.match(/\d+$/);
            if (match && match[0] && Number(match[0]) > 0) {
                tripIdsToFetch.add(match[0]);
            }
        };

        inspectCandidate(item.tripId);
        inspectCandidate((item as any).Trip_Id);
        inspectCandidate(item.inwardJouNo);
        (item.allTripIds || []).forEach(inspectCandidate);
        (item.allInwardJous || []).forEach(inspectCandidate);
        (item.inwardDetails || []).forEach((inw: any) => {
            inspectCandidate(inw.tripId);
            inspectCandidate(inw.Trip_Id);
            inspectCandidate(inw.billNo);
            inspectCandidate(inw.vouNo);
        });
        (siblingRows || []).forEach((sib: any) => {
            inspectCandidate(sib.tripId);
            inspectCandidate(sib.Trip_Id);
            inspectCandidate(sib.inwardJouNo);
            (sib.allTripIds || []).forEach(inspectCandidate);
            (sib.allInwardJous || []).forEach(inspectCandidate);
        });

        const unCachedIds = Array.from(tripIdsToFetch).filter((tId) => !tripArrivalMap[tId]);
        if (unCachedIds.length === 0) return;

        setLoadingTripArrival(true);
        Promise.allSettled(
            unCachedIds.map((tId) =>
                TripArrivalService.getTripArrivalList(tId).then((res) => ({
                    tripId: tId,
                    data: res.data?.data,
                }))
            )
        )
            .then((results) => {
                if (!isMounted) return;
                const newArrivalMap: Record<string, { details: TripArrivalDetail[]; staffDetails: TripArrivalStaffDetail[] }> = {};
                results.forEach((r) => {
                    if (r.status === "fulfilled" && r.value.data) {
                        const fetched = r.value.data;
                        newArrivalMap[r.value.tripId] = {
                            details: Array.isArray(fetched.details) ? fetched.details : [],
                            staffDetails: Array.isArray(fetched.staffDetails) ? fetched.staffDetails : [],
                        };
                    }
                });
                if (Object.keys(newArrivalMap).length > 0) {
                    setTripArrivalMap((prev) => ({ ...prev, ...newArrivalMap }));
                }
            })
            .catch((err) => {
                console.warn("Could not fetch Trip Arrival List:", err);
            })
            .finally(() => {
                if (isMounted) setLoadingTripArrival(false);
            });

        return () => {
            isMounted = false;
        };
    }, [open, item, siblingRows, tripArrivalMap]);

    // Fetch live Purchase Invoice Data (Dataset 1-4) from Reporting_Online_Purchase_List
    useEffect(() => {
        let isMounted = true;
        if (!open || !item) return;

        const transIdsToFetch = new Set<string>();

        const inspectCandidate = (val: any) => {
            if (val === undefined || val === null || val === "" || val === "-") return;
            const strVal = String(val).trim();
            if (/^\d+$/.test(strVal) && Number(strVal) > 0) {
                transIdsToFetch.add(strVal);
            }
        };

        inspectCandidate((item as any).PIN_Id);
        (item.invoiceDetails || []).forEach((inv: any) => {
            inspectCandidate(inv.PIN_Id);
            inspectCandidate(inv.Trans_Id);
            inspectCandidate(inv.transId);
        });
        (siblingRows || []).forEach((sib: any) => {
            inspectCandidate(sib.PIN_Id);
            (sib.invoiceDetails || []).forEach((inv: any) => {
                inspectCandidate(inv.PIN_Id);
                inspectCandidate(inv.Trans_Id);
                inspectCandidate(inv.transId);
            });
        });

        const unCachedIds = Array.from(transIdsToFetch).filter((tId) => !purchaseInvoiceMap[tId]);
        if (unCachedIds.length === 0) return;

        setLoadingPurchaseInvoice(true);
        Promise.allSettled(
            unCachedIds.map((tId) =>
                PurchaseInvoiceOnlineService.getPurchaseInvoiceList(tId).then((res) => ({
                    transId: tId,
                    data: res.data?.data,
                }))
            )
        )
            .then((results) => {
                if (!isMounted) return;
                const newInvoiceMap: Record<string, PurchaseInvoiceResponseData> = {};
                results.forEach((r) => {
                    if (r.status === "fulfilled" && r.value.data) {
                        const fetched = r.value.data;
                        newInvoiceMap[r.value.transId] = {
                            invoiceData: Array.isArray(fetched.invoiceData) ? fetched.invoiceData : [],
                            losData: Array.isArray(fetched.losData) ? fetched.losData : [],
                            amountData: Array.isArray(fetched.amountData) ? fetched.amountData : [],
                            staffDetails: Array.isArray(fetched.staffDetails) ? fetched.staffDetails : [],
                        };
                    }
                });
                if (Object.keys(newInvoiceMap).length > 0) {
                    setPurchaseInvoiceMap((prev) => ({ ...prev, ...newInvoiceMap }));
                }
            })
            .catch((err) => {
                console.warn("Could not fetch Purchase Invoice List:", err);
            })
            .finally(() => {
                if (isMounted) setLoadingPurchaseInvoice(false);
            });

        return () => {
            isMounted = false;
        };
    }, [open, item, siblingRows, purchaseInvoiceMap]);

    // Fetch live Purchase Payment List (from Reporting_Online_Purchase_Payment_List)
    useEffect(() => {
        let isMounted = true;
        if (!open || !item) return;

        const pinIdsToFetch = new Set<string>();

        const inspectCandidate = (val: any) => {
            if (val === undefined || val === null || val === "" || val === "-") return;
            const strVal = String(val).trim();
            if (/^\d+$/.test(strVal) && Number(strVal) > 0) {
                pinIdsToFetch.add(strVal);
            }
        };

        inspectCandidate((item as any).PIN_Id);
        (item.invoiceDetails || []).forEach((inv: any) => {
            inspectCandidate(inv.PIN_Id);
            inspectCandidate(inv.Trans_Id);
            inspectCandidate(inv.transId);
        });
        (siblingRows || []).forEach((sib: any) => {
            inspectCandidate(sib.PIN_Id);
            (sib.invoiceDetails || []).forEach((inv: any) => {
                inspectCandidate(inv.PIN_Id);
                inspectCandidate(inv.Trans_Id);
                inspectCandidate(inv.transId);
            });
        });

        const unCachedIds = Array.from(pinIdsToFetch).filter((id) => !purchasePaymentMap[id]);
        if (unCachedIds.length === 0) return;

        setLoadingPurchasePayment(true);
        Promise.allSettled(
            unCachedIds.map((pinId) =>
                PurchasePaymentOnlineService.getPurchasePaymentList(pinId).then((res) => ({
                    pinId,
                    data: res.data?.data,
                }))
            )
        )
            .then((results) => {
                if (!isMounted) return;
                const newMap: Record<string, PurchasePaymentListItem[]> = {};
                results.forEach((r) => {
                    if (r.status === "fulfilled" && r.value.data) {
                        newMap[r.value.pinId] = Array.isArray(r.value.data) ? r.value.data : [];
                    }
                });
                if (Object.keys(newMap).length > 0) {
                    setPurchasePaymentMap((prev) => ({ ...prev, ...newMap }));
                }
            })
            .catch((err) => {
                console.warn("Could not fetch Purchase Payment List:", err);
            })
            .finally(() => {
                if (isMounted) setLoadingPurchasePayment(false);
            });

        return () => {
            isMounted = false;
        };
    }, [open, item, siblingRows, purchasePaymentMap]);

    // Prefetch ReportingOnlinePaymentList / ReportingOnlineJournalList for all payment rows so Pur Party name & Created_By populate in the Payment Details preview
    useEffect(() => {
        let isMounted = true;
        if (!open || !item) return;

        const rowTransId = resolveInvoiceTransId(item);
        const livePaymentList = rowTransId ? purchasePaymentMap[rowTransId] : undefined;
        if (!livePaymentList || livePaymentList.length === 0) return;

        const paymentIdsToFetch: string[] = [];
        const journalIdsToFetch: string[] = [];

        livePaymentList.forEach((p) => {
            const pTransId = p?.Trans_Id !== undefined && p?.Trans_Id !== null ? String(p.Trans_Id).trim() : "";
            if (!pTransId || !/^\d+$/.test(pTransId) || Number(pTransId) <= 0) return;
            const isJournal = String(p.Particulars || "").toUpperCase().includes("JOURNAL");
            if (isJournal) {
                if (!journalDetailsMap[pTransId] && !journalIdsToFetch.includes(pTransId)) {
                    journalIdsToFetch.push(pTransId);
                }
            } else {
                if (!paymentDetailsMap[pTransId] && !paymentIdsToFetch.includes(pTransId)) {
                    paymentIdsToFetch.push(pTransId);
                }
            }
        });

        if (paymentIdsToFetch.length === 0 && journalIdsToFetch.length === 0) return;

        Promise.allSettled([
            ...paymentIdsToFetch.map((tId) =>
                PurchasePaymentOnlineService.getPaymentDetails(tId).then((res) => ({
                    kind: "payment" as const,
                    transId: tId,
                    data: res.data?.data,
                }))
            ),
            ...journalIdsToFetch.map((tId) =>
                PurchasePaymentOnlineService.getJournalDetails(tId).then((res) => ({
                    kind: "journal" as const,
                    transId: tId,
                    data: res.data?.data,
                }))
            ),
        ]).then((results) => {
            if (!isMounted) return;
            const nextPayMap: Record<string, PaymentDetailsResponseData> = {};
            const nextJourMap: Record<string, JournalDetailsResponseData> = {};
            results.forEach((r) => {
                if (r.status === "fulfilled" && r.value.data) {
                    if (r.value.kind === "payment") {
                        nextPayMap[r.value.transId] = {
                            headerData: Array.isArray(r.value.data.headerData) ? r.value.data.headerData : [],
                            referenceData: Array.isArray(r.value.data.referenceData) ? r.value.data.referenceData : [],
                            staffDetails: Array.isArray(r.value.data.staffDetails) ? r.value.data.staffDetails : [],
                        };
                    } else {
                        nextJourMap[r.value.transId] = {
                            headerData: Array.isArray(r.value.data.headerData) ? r.value.data.headerData : [],
                            lineData: Array.isArray(r.value.data.lineData) ? r.value.data.lineData : [],
                            referenceData: Array.isArray(r.value.data.referenceData) ? r.value.data.referenceData : [],
                            staffDetails: Array.isArray(r.value.data.staffDetails) ? r.value.data.staffDetails : [],
                        };
                    }
                }
            });
            if (Object.keys(nextPayMap).length > 0) {
                setPaymentDetailsMap((prev) => ({ ...prev, ...nextPayMap }));
            }
            if (Object.keys(nextJourMap).length > 0) {
                setJournalDetailsMap((prev) => ({ ...prev, ...nextJourMap }));
            }
        });

        return () => {
            isMounted = false;
        };
    }, [open, item, purchasePaymentMap, paymentDetailsMap, journalDetailsMap]);

    // Fetch live Payment Details or Journal Details when a Payment row is selected
    useEffect(() => {
        let isMounted = true;
        if (!selectedPaymentRow) return;

        const payTransId = selectedPaymentRow.Trans_Id || selectedPaymentRow.transId || selectedPaymentRow.pay_id || selectedPaymentRow.id;
        if (!payTransId) return;

        const strTransId = String(payTransId).trim();
        const isJournal = String(selectedPaymentRow.Particulars || selectedPaymentRow.vouType || "").toUpperCase().includes("JOURNAL");

        if (isJournal) {
            if (journalDetailsMap[strTransId]) return;
            setLoadingPaymentOrJournal(true);
            PurchasePaymentOnlineService.getJournalDetails(strTransId)
                .then((res) => {
                    if (!isMounted || !res.data?.data) return;
                    setJournalDetailsMap((prev) => ({
                        ...prev,
                        [strTransId]: {
                            headerData: Array.isArray(res.data.data.headerData) ? res.data.data.headerData : [],
                            lineData: Array.isArray(res.data.data.lineData) ? res.data.data.lineData : [],
                            referenceData: Array.isArray(res.data.data.referenceData) ? res.data.data.referenceData : [],
                            staffDetails: Array.isArray(res.data.data.staffDetails) ? res.data.data.staffDetails : [],
                        },
                    }));
                })
                .catch((err) => console.warn("Failed to fetch journal details:", err))
                .finally(() => {
                    if (isMounted) setLoadingPaymentOrJournal(false);
                });
        } else {
            if (paymentDetailsMap[strTransId]) return;
            setLoadingPaymentOrJournal(true);
            PurchasePaymentOnlineService.getPaymentDetails(strTransId)
                .then((res) => {
                    if (!isMounted || !res.data?.data) return;
                    setPaymentDetailsMap((prev) => ({
                        ...prev,
                        [strTransId]: {
                            headerData: Array.isArray(res.data.data.headerData) ? res.data.data.headerData : [],
                            referenceData: Array.isArray(res.data.data.referenceData) ? res.data.data.referenceData : [],
                            staffDetails: Array.isArray(res.data.data.staffDetails) ? res.data.data.staffDetails : [],
                        },
                    }));
                })
                .catch((err) => console.warn("Failed to fetch payment details:", err))
                .finally(() => {
                    if (isMounted) setLoadingPaymentOrJournal(false);
                });
        }

        return () => {
            isMounted = false;
        };
    }, [selectedPaymentRow, paymentDetailsMap, journalDetailsMap]);

    if (!item) return null;

    // Validate that extraOrderDetails actually belongs to this item/order (prevents ID collisions on onlinePurchaseReportItemByOrderId)
    const validExtraOrderDetails = (() => {
        if (!extraOrderDetails || extraOrderDetails.length === 0) return [];
        const normProd = (s: any) =>
            String(s || "")
                .replace(/\([^)]*\)/g, "")
                .replace(/\[Batch:[^\]]*\]/gi, "")
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "");
        const targetNames = new Set<string>();
        if (item.inwardItem) {
            const n = normProd(item.inwardItem);
            if (n) targetNames.add(n);
        }
        (item.poItems || []).forEach((p: any) => {
            const n = normProd(p.itemName || p.item_name);
            if (n) targetNames.add(n);
        });
        const targetPoNorm = normalizePo(item.purOrderNo);

        const matchesItemOrPo = extraOrderDetails.some((extra: any) => {
            const ePoNorm = normalizePo(extra.invoice_no || extra.Po_Inv_No || extra.PO_No);
            if (targetPoNorm && ePoNorm && ePoNorm === targetPoNorm) return true;
            const eName = normProd(extra.Product_Name || extra.Stock_Item || extra.POS_Item_Name);
            if (eName && Array.from(targetNames).some((t) => eName === t || eName.includes(t) || t.includes(eName))) {
                return true;
            }
            return false;
        });

        return matchesItemOrPo ? extraOrderDetails : [];
    })();

    const hasPurchaseOrder = Boolean(
        (item.purOrderNo && item.purOrderNo !== "-") ||
        validExtraOrderDetails.length > 0
    );

    // Derived fields from item & validExtraOrderDetails
    const extraFirst = validExtraOrderDetails.length > 0 ? validExtraOrderDetails[0] : null;

    const retailerName = hasPurchaseOrder
        ? (
            extraFirst?.Retailer_Name ||
            (item.retailerName && item.retailerName !== "Party As Recorded" ? item.retailerName : "") ||
            (item as any).supplierName ||
            "-"
        )
        : "-";

    const partyAddress = hasPurchaseOrder
        ? (
            extraFirst?.Reatailer_Address ||
            extraFirst?.Party_Address ||
            item.partyAddress ||
            (extraFirst?.Reatailer_City ? `${extraFirst.Reatailer_City}, Tamil Nadu` : "-")
        )
        : "-";

    const loadingDate = hasPurchaseOrder
        ? formatDisplayDate(
            item.loadingDate ||
            extraFirst?.Loading_Date ||
            extraFirst?.Ledger_Date ||
            item.orderDate
        )
        : "-";
    const tradeConfirmDate = hasPurchaseOrder
        ? formatDisplayDate(
            item.tradeConfirmDate ||
            extraFirst?.TradeConfirmDate ||
            extraFirst?.Ledger_Date ||
            item.orderDate
        )
        : "-";
    const ownerName = hasPurchaseOrder ? (item.ownerName || extraFirst?.Created_By || "-") : "-";
    const brokerName = hasPurchaseOrder ? (item.brokerName || extraFirst?.Brokerage || "-") : "-";
    const paymentCondition = hasPurchaseOrder ? (item.paymentCondition || "-") : "-";
    const remarks = hasPurchaseOrder ? (item.remarks || extraFirst?.Narration || "-") : "-";

    // All PO items to display in Tab 0 (Order Preview)
    // Uses authoritative live PO items from validExtraOrderDetails when available, deduplicated by Product_Id / normalized name
    const displayPoItems = (() => {
        if (!hasPurchaseOrder) {
            return [];
        }

        const itemMap = new Map<string, any>();

        const getNormKey = (name: string, productId?: any): string => {
            if (productId !== undefined && productId !== null && String(productId).trim() !== "") {
                return `pid_${String(productId).trim()}`;
            }
            return String(name || "")
                .replace(/\([^)]*\)/g, "")
                .replace(/\[Batch:[^\]]*\]/gi, "")
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "");
        };

        // 1. Authoritative backend live line items from validExtraOrderDetails (OnlinePurchaseReportItemByOrderId)
        if (validExtraOrderDetails.length > 0) {
            validExtraOrderDetails.forEach((extra: any) => {
                const rawName = extra.Product_Name || extra.Stock_Item || extra.POS_Item_Name || "Item";
                const k = getNormKey(rawName, extra.Product_Id ?? extra.Item_Id);
                if (!k) return;

                const extraQty = Number(extra.Bill_Qty ?? extra.Total_Qty ?? 0);
                const rawExtraRate = Number(extra.Rate ?? extra.Item_Rate ?? extra.Taxable_Rate ?? 0);
                const extraRate = rawExtraRate > 0 ? rawExtraRate : "-";
                const rawExtraAmt = Number(extra.Amount ?? extra.Final_Amo ?? extra.Taxable_Amount ?? 0);
                const extraAmt = rawExtraAmt > 0 ? rawExtraAmt : (extraQty > 0 && rawExtraRate > 0 ? extraQty * rawExtraRate : "-");
                const extraUnit = extra.Bag || "kg";
                const extraDiscount = extra.Discount || "-";
                const extraQuality = extra.Grade_Item_Group || "Standard";

                if (!itemMap.has(k)) {
                    itemMap.set(k, {
                        itemName: rawName,
                        orderedQty: extraQty,
                        tonnage: extraQty > 0 ? formatKgQuantity(extraQty) : "-",
                        rate: extraRate,
                        amount: extraAmt,
                        unit: extraUnit,
                        discount: extraDiscount,
                        qualityCondition: extraQuality,
                    });
                } else {
                    const ex = itemMap.get(k);
                    if (extraQty > 0 && ex.orderedQty === 0) {
                        ex.orderedQty = extraQty;
                        ex.tonnage = formatKgQuantity(extraQty);
                    }
                    if (extraRate !== "-" && ex.rate === "-") ex.rate = extraRate;
                    if (extraAmt !== "-" && ex.amount === "-") ex.amount = extraAmt;
                }
            });

            if (itemMap.size > 0) {
                return Array.from(itemMap.values()).map((row, idx) => ({
                    ...row,
                    sNo: idx + 1,
                }));
            }
        }

        // 2. Fallback: pre-formatted poItems from item or sibling rows
        const candidatePoItems: any[] = [];
        if (item.poItems && item.poItems.length > 0) candidatePoItems.push(...item.poItems);
        siblingRows.forEach((sib) => {
            if (sib.poItems && sib.poItems.length > 0) candidatePoItems.push(...sib.poItems);
        });

        candidatePoItems.forEach((it) => {
            const rawName = it.itemName || it.item_name || "Item";
            const k = getNormKey(rawName, it.productId ?? it.Product_Id);
            if (!k) return;
            const cleanRate = it.rate && it.rate !== "As recorded" ? it.rate : "-";
            const cleanAmount = it.amount && it.amount !== "As recorded" ? it.amount : "-";
            if (!itemMap.has(k)) {
                itemMap.set(k, {
                    itemName: rawName,
                    orderedQty: it.orderedQty || it.orderedTons || 0,
                    tonnage: it.tonnage || (it.orderedQty ? formatKgQuantity(it.orderedQty) : "-"),
                    rate: cleanRate,
                    amount: cleanAmount,
                    unit: it.unit || "kg",
                    discount: it.discount || "-",
                    qualityCondition: it.qualityCondition || "Standard",
                });
            } else {
                const ex = itemMap.get(k);
                if (cleanRate !== "-" && (ex.rate === "-" || ex.rate === "As recorded")) ex.rate = cleanRate;
                if (cleanAmount !== "-" && (ex.amount === "-" || ex.amount === "As recorded" || !ex.amount)) ex.amount = cleanAmount;
                if (it.qualityCondition && it.qualityCondition !== "Standard") ex.qualityCondition = it.qualityCondition;
            }
        });

        // 3. Fallback: siblingRows when neither extraOrderDetails nor poItems existed
        if (itemMap.size === 0) {
            siblingRows.forEach((sib) => {
                const rawName = sib.inwardItem || sib.inwardBatchWithItemName || "Item";
                const k = getNormKey(rawName);
                if (!k) return;
                if (!itemMap.has(k)) {
                    itemMap.set(k, {
                        itemName: rawName,
                        orderedQty: sib.tonnageKg || 0,
                        tonnage: sib.tonnage || (sib.tonnageKg ? formatKgQuantity(sib.tonnageKg) : "-"),
                        rate: (sib as any).rate && (sib as any).rate !== "As recorded" ? (sib as any).rate : "-",
                        amount: sib.paymentAmt && sib.paymentAmt !== "As recorded" ? sib.paymentAmt : "-",
                        unit: (sib as any).unit || "kg",
                        discount: (sib as any).discount || "-",
                        qualityCondition: "Standard",
                    });
                }
            });
        }

        if (itemMap.size > 0) {
            return Array.from(itemMap.values()).map((row, idx) => ({
                ...row,
                sNo: idx + 1,
            }));
        }

        return [
            {
                sNo: 1,
                itemName: item.inwardItem,
                orderedQty: item.tonnageKg || 0,
                tonnage: item.tonnage || "-",
                rate: "-",
                amount: "-",
                unit: "Bags",
                discount: "-",
                qualityCondition: "Standard",
            },
        ];
    })();

    // Inward Delivery records to display in Tab 1 (Inward - 20 columns matching photo)
    const displayInwards = (() => {
        let baseRows: any[] = [];
        if (item.inwardDetails && item.inwardDetails.length > 0) {
            baseRows = item.inwardDetails;
        } else if (siblingRows.length > 1) {
            baseRows = siblingRows.filter((s) => s.inwardJouNo && s.inwardJouNo !== "-");
        } else if (item.allInwardJous && item.allInwardJous.length > 0) {
            const batches = item.allBatches && item.allBatches.length > 0 ? item.allBatches : [item.batch || "-"];
            baseRows = item.allInwardJous
                .filter((jou) => jou && jou !== "-")
                .map((jou, idx) => ({
                    billNo: jou,
                    batch: batches[idx] || batches[0] || "-",
                }));
        } else if (item.inwardJouNo && item.inwardJouNo !== "-") {
            baseRows = [{
                billNo: String(item.inwardJouNo),
                batch: item.batch || "-",
            }];
        }

        return baseRows
            .map((inw: any, idx: number) => {
                const rowTonnageKg = inw.tonnageKg || (inw.quantity && typeof inw.quantity === "number" ? inw.quantity : (item.tonnageKg || 0));
                const stockItem = inw.itemName || inw.stockItem || item.inwardItem || "-";
                const stockGroup = inw.stockGroup || inw.stock_group || inw.group || (inw as any).Stock_Group || item.stockGroup || (stockItem !== "-" ? deriveStockGroup(stockItem) : "-") || "-";

                // Resolve Trip_Id and check if Reporting_Online_Trip_Arrival_List returned arrival details
                const rowTripId = resolveInwardTripId(inw);
                const liveArrival = rowTripId ? tripArrivalMap[rowTripId] : null;
                const liveFirstDetail = liveArrival?.details && liveArrival.details.length > 0 ? liveArrival.details[0] : null;

                // Use live details if available from dataset 1
                const effectiveDate = liveFirstDetail?.Stock_Journal_date
                    ? formatDisplayDate(liveFirstDetail.Stock_Journal_date)
                    : formatDisplayDate(inw.arrivalDate || inw.entryDate || inw.date || inw.orderDate || item.orderDate || loadingDate);
                const effectiveVouNo = liveFirstDetail?.Journal_no
                    ? String(liveFirstDetail.Journal_no)
                    : ((inw.billNo && inw.billNo !== "-") ? String(inw.billNo) : ((inw.inwardJouNo && inw.inwardJouNo !== "-") ? String(inw.inwardJouNo) : (item.inwardJouNo && item.inwardJouNo !== "-" ? item.inwardJouNo : "-")));
                const effectiveVouType = liveFirstDetail?.Stock_Journal_Voucher_type || liveFirstDetail?.Bill_type || inw.voucherType || inw.billType || "-";
                const effectiveNarr = liveFirstDetail?.Narration || inw.narration || inw.narr || inw.remarks || item.remarks || extraFirst?.Narration || "-";

                const hasData = Boolean(liveFirstDetail || (effectiveVouNo && effectiveVouNo !== "-") || rowTripId);
                if (!hasData) return null;

                return {
                    sNo: idx + 1,
                    tripId: rowTripId || inw.tripId || inw.Trip_Id,
                    Trip_Id: rowTripId || inw.tripId || inw.Trip_Id,
                    entryDate: effectiveDate,
                    vehicleNo: inw.vehicleNo || inw.inwardVehicle || inw.transportDetails?.vehicleNo || item.transportDetails?.vehicleNo || (item as any).vehicleNo || "-",
                    vouType: effectiveVouType,
                    vouNo: effectiveVouNo,
                    retailerName: inw.retailerName || (retailerName !== "-" ? retailerName : (item as any).retailerName) || "-",
                    narr: effectiveNarr,
                    stockItem,
                    stockGroup,
                    qty: (() => {
                        const liveQty = Number(
                            liveFirstDetail?.Act_Qty ??
                            liveFirstDetail?.Bill_Qty ??
                            liveFirstDetail?.Qty ??
                            liveFirstDetail?.QTY ??
                            liveFirstDetail?.KGS ??
                            0
                        );
                        if (liveQty > 0) {
                            const liveUnit = liveFirstDetail?.Units || liveFirstDetail?.Unit || "kg";
                            return `${liveQty.toLocaleString("en-IN")} ${liveUnit}`;
                        }
                        if (rowTonnageKg > 0) {
                            return formatKgQuantity(rowTonnageKg);
                        }
                        if (inw.quantity && inw.unit && inw.unit !== "Bags") {
                            return `${Number(inw.quantity).toLocaleString("en-IN")} ${inw.unit}`;
                        }
                        return "-";
                    })(),
                    batch: inw.batch || inw.batchNo || item.batch || "-",
                    rate: inw.rate !== undefined && inw.rate !== "As recorded" ? (typeof inw.rate === "number" ? formatCurrency(inw.rate) : inw.rate) : (inw.billedRate && inw.billedRate !== "As recorded" ? inw.billedRate : "-"),
                    amount: inw.amount !== undefined && inw.amount !== "As recorded" ? formatCurrency(inw.amount) : (inw.paymentAmt ? formatCurrency(inw.paymentAmt) : (item.paymentAmt ? formatCurrency(item.paymentAmt) : "-")),
                    fromGodown: liveFirstDetail?.FROM_Godown || liveFirstDetail?.From_Godown || liveFirstDetail?.FromLocation || inw.fromLocation || inw.fromGodown || inw.location || (extraFirst as any)?.Godown_Name || "-",
                    toGodown: liveFirstDetail?.TO_Godown || liveFirstDetail?.To_Godown || liveFirstDetail?.ToLocation || inw.toGodown || inw.toLocation || inw.batchLocation || (extraFirst as any)?.To_Godown || "-",
                    startTime: inw.startTime || "-",
                    endTime: inw.endTime || "-",
                    startKms: inw.startKms || "-",
                    endKms: inw.endKms || "-",
                    staffInvolved: inw.staffInvolved || inw.staff || inw.driver || ownerName || "-",
                    balPurOrderTonnage: inw.balPurOrderTonnage || inw.balTonnage || "-",
                    rowTonnageKg,
                };
            })
            .filter(Boolean) as any[];
    })();

    // Purchase Invoice records to display in Tab 2 (Pur invoice - 25 columns matching photo)
    const displayInvoices = (() => {
        const hasItemPurInv =
            (item.purInvNo && item.purInvNo !== "-") ||
            Boolean(item.allPurInvNos && item.allPurInvNos.some((n) => n && n !== "-")) ||
            Boolean(item.invoiceDetails && item.invoiceDetails.some((inv: any) =>
                (inv.vouNo && inv.vouNo !== "-") ||
                (inv.refNumber && inv.refNumber !== "-") ||
                (inv.purInvNo && inv.purInvNo !== "-")
            ));

        if (!hasItemPurInv) {
            return [];
        }

        let baseRows: any[] = [];
        if (item.invoiceDetails && item.invoiceDetails.length > 0) {
            baseRows = item.invoiceDetails.filter((inv: any) =>
                (inv.vouNo && inv.vouNo !== "-") ||
                (inv.refNumber && inv.refNumber !== "-") ||
                (inv.purInvNo && inv.purInvNo !== "-") ||
                Boolean(inv.PIN_Id)
            );
        } else if (siblingRows.length > 1) {
            baseRows = siblingRows.filter((s) => (s.purInvNo && s.purInvNo !== "-") || (s as any).PIN_Id);
        } else if (item.allPurInvNos && item.allPurInvNos.length > 0) {
            const batches = item.allBatches && item.allBatches.length > 0 ? item.allBatches : [item.batch || "-"];
            baseRows = item.allPurInvNos
                .filter((invNo) => invNo && invNo !== "-")
                .map((invNo, idx) => ({
                    refNumber: invNo,
                    batch: batches[idx] || batches[0] || "-",
                }));
        } else if (item.purInvNo && item.purInvNo !== "-") {
            baseRows = [{
                refNumber: item.purInvNo,
                batch: item.batch || "-",
            }];
        }

        if (baseRows.length === 0) {
            return [];
        }

        return baseRows
            .map((inv: any, idx: number) => {
                const rowTransId = resolveInvoiceTransId(inv);
                const liveInv = rowTransId ? purchaseInvoiceMap[rowTransId] : null;
            const liveHeader = liveInv?.invoiceData && liveInv.invoiceData.length > 0 ? liveInv.invoiceData[0] : null;
            const liveLos = liveInv?.losData && liveInv.losData.length > 0 ? liveInv.losData : [];
            const liveFirstLos = liveLos.length > 0 ? liveLos[0] : null;
            const liveAmounts = liveInv?.amountData && liveInv.amountData.length > 0 ? liveInv.amountData : [];

            // Sum up taxes and line item amounts from live data if present
            let liveTotalLosAmt = 0;
            let liveTotalBillQty = 0;
            let liveTotalActQty = 0;
            liveLos.forEach((l) => {
                const bQ = Number(l.Bill_Qty);
                if (!isNaN(bQ)) liveTotalBillQty += bQ;
                const aQ = Number(l.Act_Qty);
                if (!isNaN(aQ)) liveTotalActQty += aQ;
                const amt = Number(l.Amount);
                if (!isNaN(amt)) liveTotalLosAmt += amt;
            });

            let liveCgst = 0;
            let liveSgst = 0;
            let liveIgst = 0;
            let liveRoundOff = 0;
            let liveExpenses = 0;

            liveAmounts.forEach((a) => {
                const acc = String(a.Account_name || "").toUpperCase();
                const dr = Number(a.Amount_value_DR) || 0;
                const cr = Number(a.Amount_value_CR) || 0;
                const val = dr > 0 ? dr : (cr > 0 ? -cr : 0);

                if (acc.includes("CGST")) {
                    liveCgst += dr > 0 ? dr : cr;
                } else if (acc.includes("SGST")) {
                    liveSgst += dr > 0 ? dr : cr;
                } else if (acc.includes("IGST")) {
                    liveIgst += dr > 0 ? dr : cr;
                } else if (acc.includes("ROUND")) {
                    liveRoundOff += val;
                } else {
                    liveExpenses += val;
                }
            });

            const liveGrossTotal = liveTotalLosAmt > 0
                ? (liveTotalLosAmt + liveCgst + liveSgst + liveIgst + liveExpenses + liveRoundOff)
                : 0;

            const rowTonnageKg = liveTotalActQty > 0
                ? liveTotalActQty
                : (inv.tonnageKg || inv.billQty || inv.aclQty || item.tonnageKg || 0);

            const stockItemName = liveFirstLos?.Product_Name || liveFirstLos?.Stock_Item || inv.itemName || inv.stockItemName || item.inwardItem || "-";
            const stockGroup = inv.stockGroup || inv.stock_group || inv.group || (inv as any).Stock_Group || item.stockGroup || (stockItemName !== "-" ? deriveStockGroup(stockItemName) : "-") || "-";

            const effectiveEntryDate = liveHeader?.Ledger_Date
                ? formatDisplayDate(liveHeader.Ledger_Date)
                : formatDisplayDate(inv.entryDate || inv.date || inv.billDate || inv.orderDate || item.orderDate || loadingDate);

            const effectiveBillDate = liveFirstLos?.Po_Inv_Date
                ? formatDisplayDate(liveFirstLos.Po_Inv_Date)
                : (liveHeader?.Ledger_Date ? formatDisplayDate(liveHeader.Ledger_Date) : formatDisplayDate(inv.billDate || inv.date || inv.entryDate || inv.orderDate || item.orderDate || loadingDate));

            const effectiveVouNo = liveHeader?.invoice_no
                ? String(liveHeader.invoice_no)
                : ((inv.vouNo && inv.vouNo !== "-") ? String(inv.vouNo) : (inv.refNumber && inv.refNumber !== "-" ? inv.refNumber : (inv.purInvNo && inv.purInvNo !== "-" ? inv.purInvNo : (item.purInvNo && item.purInvNo !== "-" ? item.purInvNo : "-"))));

            const effectiveRefNo = liveHeader?.Ref_Po_Inv_No
                ? String(liveHeader.Ref_Po_Inv_No)
                : (inv.refNumber && inv.refNumber !== "-" ? inv.refNumber : (inv.refNo && inv.refNo !== "-" ? inv.refNo : (inv.purInvNo && inv.purInvNo !== "-" ? inv.purInvNo : (item.purInvNo && item.purInvNo !== "-" ? item.purInvNo : "-"))));

            const effectivePartyName = liveHeader?.Retailer_Name || inv.vendor || inv.partyName || retailerName || (item as any).retailerName || "-";
            const effectiveVouType = liveHeader?.voucher_name || inv.voucherType || inv.vouType || "Purchase Invoice";

            const losGodownId = liveFirstLos?.Godown_Id ? String(liveFirstLos.Godown_Id).trim() : "";
            const resolvedGodownName = (liveFirstLos as any)?.Godown_Name ||
                (losGodownId ? godownNameMap[losGodownId] : "") ||
                (extraFirst as any)?.Godown_Name ||
                inv.godown ||
                inv.godownName ||
                inv.Godown_Name ||
                inv.batchLocation ||
                (losGodownId ? `Godown ${losGodownId}` : "-");

            return {
                sNo: idx + 1,
                transId: rowTransId,
                Trans_Id: rowTransId,
                entryDate: effectiveEntryDate,
                billDate: effectiveBillDate,
                vouType: effectiveVouType,
                vouNo: effectiveVouNo,
                refNo: effectiveRefNo,
                partyName: effectivePartyName,
                narr: inv.narration || inv.narr || inv.remarks || item.remarks || extraFirst?.Narration || "-",
                stockItemName,
                stockGroup,
                actQty: liveTotalActQty > 0
                    ? `${liveTotalActQty} ${liveFirstLos?.Unit || "kg"}`
                    : (inv.aclQty ? (typeof inv.aclQty === "number" ? formatKgQuantity(inv.aclQty) : inv.aclQty) : (rowTonnageKg ? formatKgQuantity(rowTonnageKg) : "-")),
                billQty: liveTotalBillQty > 0
                    ? `${liveTotalBillQty} ${liveFirstLos?.Unit || "kg"}`
                    : (inv.billQty ? (typeof inv.billQty === "number" ? formatKgQuantity(inv.billQty) : inv.billQty) : (rowTonnageKg ? formatKgQuantity(rowTonnageKg) : "-")),
                rate: liveFirstLos?.Rate !== undefined && liveFirstLos.Rate !== null
                    ? (typeof liveFirstLos.Rate === "number" ? formatCurrency(liveFirstLos.Rate) : `₹ ${liveFirstLos.Rate}`)
                    : (inv.rate !== undefined && inv.rate !== "As recorded" ? (typeof inv.rate === "number" ? formatCurrency(inv.rate) : inv.rate) : "-"),
                amount: liveTotalLosAmt > 0
                    ? formatCurrency(liveTotalLosAmt)
                    : (inv.amount !== undefined && inv.amount !== "As recorded" ? formatCurrency(inv.amount) : (inv.paymentAmt ? formatCurrency(inv.paymentAmt) : (item.paymentAmt ? formatCurrency(item.paymentAmt) : "-"))),
                godown: resolvedGodownName,
                batch: inv.batch || inv.batchNo || item.batch || "-",
                expenses: liveExpenses !== 0 ? formatCurrency(liveExpenses) : (inv.expenses !== undefined && inv.expenses !== "-" ? formatCurrency(inv.expenses) : "-"),
                cgst: liveCgst > 0 ? formatCurrency(liveCgst) : (inv.cgst !== undefined && inv.cgst !== "-" ? formatCurrency(inv.cgst) : "-"),
                sgst: liveSgst > 0 ? formatCurrency(liveSgst) : (inv.sgst !== undefined && inv.sgst !== "-" ? formatCurrency(inv.sgst) : "-"),
                igst: liveIgst > 0 ? formatCurrency(liveIgst) : (inv.igst !== undefined && inv.igst !== "-" ? formatCurrency(inv.igst) : "-"),
                roundOff: liveRoundOff !== 0 ? formatCurrency(liveRoundOff) : (inv.roundOff !== undefined && inv.roundOff !== "-" ? formatCurrency(inv.roundOff) : "-"),
                totalAmount: liveGrossTotal > 0
                    ? formatCurrency(liveGrossTotal)
                    : (inv.totalAmount !== undefined && inv.totalAmount !== "-" ? formatCurrency(inv.totalAmount) : (inv.amount && inv.amount !== "As recorded" ? formatCurrency(inv.amount) : (item.paymentAmt ? formatCurrency(item.paymentAmt) : "-"))),
                staffInvolved: inv.staffInvolved || inv.staff || ownerName || "-",
                discount: inv.discount !== undefined ? String(inv.discount) : "0",
                paymentDays: String(inv.days || inv.Days || inv.paymentDays || inv.payment_days || inv.dueDays || inv.due_days || inv.creditDays || inv.credit_days || (item.paymentCondition ? String(item.paymentCondition).replace(/[^0-9]/g, "") : "") || "").replace(/days?/i, "").trim(),
                balInwardTonnage: inv.balInwardTonnage || inv.balTonnage || "-",
                rowTonnageKg,
                liveLos,
                liveAmounts,
                liveHeader,
            };
        }).filter((invRow: any) => {
            const hasValidHeaderOrNo = Boolean(
                invRow.liveHeader ||
                (invRow.vouNo && invRow.vouNo !== "-") ||
                (invRow.refNo && invRow.refNo !== "-")
            );
            if (!hasValidHeaderOrNo) return false;

            // If live line items exist from ReportingOnlinePurchaseList, verify they actually match this product
            if (Array.isArray(invRow.liveLos) && invRow.liveLos.length > 0 && item.inwardItem) {
                const normTarget = String(item.inwardItem)
                    .replace(/\([^)]*\)/g, "")
                    .replace(/\[Batch:[^\]]*\]/gi, "")
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, "");
                if (normTarget) {
                    const matchesProduct = invRow.liveLos.some((l: any) => {
                        const pName = String(l.Product_Name || l.Stock_Item || "")
                            .toLowerCase()
                            .replace(/[^a-z0-9]/g, "");
                        return pName && (pName === normTarget || pName.includes(normTarget) || normTarget.includes(pName));
                    });
                    if (!matchesProduct) return false;
                }
            }

            return true;
        });
    })();

    // Payment records to display in Tab 3 (Payment - 9 columns matching photo)
    const displayPayments = (() => {
        const hasAnyInvoiceOrPayment =
            displayInvoices.length > 0 ||
            (item.paymentNo && item.paymentNo !== "-") ||
            Boolean(item.allPaymentNos && item.allPaymentNos.some((p) => p && p !== "-")) ||
            Boolean(item.paymentDetails && item.paymentDetails.length > 0);

        if (!hasAnyInvoiceOrPayment) {
            return [];
        }

        const rowTransId = displayInvoices.length > 0 ? resolveInvoiceTransId(item) : null;
        const livePaymentList = rowTransId ? purchasePaymentMap[rowTransId] : undefined;

        if (livePaymentList && livePaymentList.length > 0) {
            return livePaymentList.map((p, idx) => {
                const isJournal = String(p.Particulars || "").toUpperCase().includes("JOURNAL");
                const dr = Number(p.Dr_Amount) || 0;
                const cr = Number(p.Cr_Amount) || 0;
                const effectiveAmt = dr > 0 ? dr : (cr > 0 ? cr : 0);

                const pTransId = p.Trans_Id !== undefined && p.Trans_Id !== null ? String(p.Trans_Id).trim() : "";
                const payDetail = !isJournal && pTransId ? paymentDetailsMap[pTransId] : undefined;
                const payHeader = payDetail?.headerData?.[0];
                const payRef = payDetail?.referenceData?.[0];

                const jourDetail = isJournal && pTransId ? journalDetailsMap[pTransId] : undefined;
                const jourHeader = jourDetail?.headerData?.[0];
                const jourPartyLine = jourDetail?.lineData?.find((l) => l.isSundryParty === 1) || jourDetail?.lineData?.[0];
                const jourRef = jourDetail?.referenceData?.[0];

                const resolvedPartyName = isJournal
                    ? (jourPartyLine?.AccountGet || jourRef?.Account_name || (retailerName !== "-" ? retailerName : (item as any).retailerName) || "-")
                    : (payHeader?.debit_ledger_name || payRef?.Account_name || payHeader?.credit_ledger_name || (retailerName !== "-" ? retailerName : (item as any).retailerName) || "-");

                const resolvedCreatedBy = isJournal
                    ? (jourHeader?.Created_By || "-")
                    : (payHeader?.Created_By || "-");

                const resolvedVouType = isJournal
                    ? (jourHeader?.voucher_name || "ON_Journal SM")
                    : (payHeader?.voucher_name || "ON_Payment SM");

                const resolvedNarration = isJournal
                    ? (jourHeader?.Narration || `${p.Particulars || "JOURNAL"} against invoice ${p.Invoice_no}`)
                    : (payHeader?.remarks || `${p.Particulars || "PAYMENT"} against invoice ${p.Invoice_no}`);

                return {
                    sNo: idx + 1,
                    Trans_Id: p.Trans_Id,
                    PIN_Id: p.PIN_Id,
                    entryDate: formatDisplayDate(p.Trans_Date || item.orderDate || loadingDate),
                    vouType: resolvedVouType,
                    vouNo: p.Invoice_no,
                    purPartyName: resolvedPartyName,
                    totalInvoiceAmount: formatCurrency(effectiveAmt),
                    paidAmt: formatCurrency(effectiveAmt),
                    balanceInvAmt: "₹ 0.00",
                    staffInvolved: resolvedCreatedBy,
                    debitAmt: dr,
                    creditAmt: cr,
                    narration: resolvedNarration,
                    Particulars: p.Particulars || (isJournal ? "JOURNAL" : "PAYMENT"),
                };
            });
        }

        let baseRows: any[] = [];
        if (item.paymentDetails && item.paymentDetails.length > 0) {
            baseRows = item.paymentDetails.filter((p: any) =>
                (p.vouNo && p.vouNo !== "-") ||
                (p.voucher && p.voucher !== "-") ||
                (p.paymentNo && p.paymentNo !== "-") ||
                Number(p.debitAmt) > 0 ||
                Number(p.creditAmt) > 0
            );
        } else {
            const validPayments = (item.allPaymentNos && item.allPaymentNos.length > 0
                ? item.allPaymentNos
                : [item.paymentNo]
            ).filter((pNo) => pNo && pNo !== "-");
            baseRows = validPayments.map((pNo) => ({
                voucher: pNo,
            }));
        }

        if (baseRows.length === 0) {
            return [];
        }

        return baseRows.map((p: any, idx: number) => ({
            sNo: idx + 1,
            Trans_Id: p.Trans_Id || p.transId || rowTransId,
            PIN_Id: p.PIN_Id || p.pinId,
            entryDate: formatDisplayDate(p.date || p.entryDate || p.paymentDate || p.orderDate || item.orderDate || loadingDate),
            vouType: p.voucherType || p.vouType || p.billType || "-",
            vouNo: p.vouNo || p.voucher || p.paymentNo || item.paymentNo || "-",
            purPartyName: p.debitAccount || p.purPartyName || (retailerName !== "-" ? retailerName : (item as any).retailerName) || "-",
            totalInvoiceAmount: p.creditAmt ? formatCurrency(p.creditAmt) : (item.paymentAmt ? formatCurrency(item.paymentAmt) : "-"),
            paidAmt: p.debitAmt ? formatCurrency(p.debitAmt) : (item.paymentAmt ? formatCurrency(item.paymentAmt) : "-"),
            balanceInvAmt: p.balAmt !== undefined ? formatCurrency(p.balAmt) : "-",
            staffInvolved: p.staffInvolved || p.staff || p.approvedBy || ownerName || "-",
            debitAmt: p.debitAmt,
            creditAmt: p.creditAmt,
            narration: p.narration || p.narr || p.remarks || remarks || "-",
            Particulars: p.Particulars || "PAYMENT",
        }));
    })();

    // Staff Involved generator functions for each stage - strictly from API datasets
    const getInwardStaffList = (inw: any) => {
        const rowTripId = resolveInwardTripId(inw);
        const liveArrival = rowTripId ? tripArrivalMap[rowTripId] : null;

        if (liveArrival?.staffDetails && liveArrival.staffDetails.length > 0) {
            return liveArrival.staffDetails.map((s) => ({
                category: String(s.Cost_Category || "STAFF").toUpperCase(),
                role: String(s.Alias_Name || s.Cost_Category || "Staff"),
                name: String(s.Cost_Center_Name || "-"),
            }));
        }

        // Return empty if not present in API datasets
        return [];
    };

    const getInvoiceStaffList = (inv: any) => {
        const rowTransId = resolveInvoiceTransId(inv);
        const liveInv = rowTransId ? purchaseInvoiceMap[rowTransId] : null;

        if (liveInv?.staffDetails && liveInv.staffDetails.length > 0) {
            return liveInv.staffDetails.map((s) => ({
                category: String(s.Cost_Category || "STAFF").toUpperCase(),
                role: String(s.Alias_Name || s.Cost_Category || "Staff"),
                name: String(s.Cost_Center_Name || "-"),
            }));
        }

        // Return empty if not present in API datasets
        return [];
    };

    const getPaymentStaffList = (p: any) => {
        const payTransId = String(p?.Trans_Id || p?.transId || p?.pay_id || "").trim();
        const isJournal = String(p?.Particulars || p?.vouType || "").toUpperCase().includes("JOURNAL");

        if (isJournal) {
            const jLive = payTransId ? journalDetailsMap[payTransId] : null;
            if (jLive?.staffDetails && jLive.staffDetails.length > 0) {
                return jLive.staffDetails.map((s) => ({
                    category: String(s.Cost_Category || "STAFF").toUpperCase(),
                    role: String(s.Alias_Name || s.Cost_Category || "Staff"),
                    name: String(s.Cost_Center_Name || "-"),
                }));
            }
        } else {
            const pLive = payTransId ? paymentDetailsMap[payTransId] : null;
            if (pLive?.staffDetails && pLive.staffDetails.length > 0) {
                return pLive.staffDetails.map((s) => ({
                    category: String(s.Cost_Category || "STAFF").toUpperCase(),
                    role: String(s.Alias_Name || s.Cost_Category || "Staff"),
                    name: String(s.Cost_Center_Name || "-"),
                }));
            }
        }

        // Return empty if not present in API datasets
        return [];
    };

    // Top Summary Banner Calculations: Ordered, Received, Wants to Receive & Stage Statuses
    const totalOrderedKg = (() => {
        const fromItems = displayPoItems.reduce((acc: number, it: any) => acc + (it.orderedQty || 0), 0);
        if (fromItems > 0) return fromItems;
        return item.tonnageKg || 0;
    })();

    const totalReceivedKg = (() => {
        const fromInwards = displayInwards.reduce((acc: number, inw: any) => acc + (inw.rowTonnageKg || 0), 0);
        if (fromInwards > 0) return fromInwards;
        return 0;
    })();

    const totalPendingKg = Math.max(0, totalOrderedKg - totalReceivedKg);

    // Verification: Order is only completed if Received matches or exceeds Ordered Qty (within 1kg tolerance)
    const isOrderFulfilled = totalOrderedKg > 0 && totalReceivedKg >= (totalOrderedKg - 1);
    const isPartiallyReceived = totalReceivedKg > 0 && !isOrderFulfilled;

    const orderedDisplay = totalOrderedKg > 0 ? formatKgQuantity(totalOrderedKg) : (item.tonnage || "-");
    const receivedDisplay = totalReceivedKg > 0 ? formatKgQuantity(totalReceivedKg) : "0 KG";
    const pendingDisplay = totalPendingKg > 0
        ? formatKgQuantity(totalPendingKg)
        : (isOrderFulfilled ? "0 KG (Fulfilled)" : "-");

    // Dynamic Overall Status: Only completed when Ordered & Received quantities actually match!
    const overallStatus = (() => {
        if (isOrderFulfilled) {
            return {
                label: "Order Completed",
                color: "#15803d",
                bgcolor: "#dcfce7",
                borderColor: "#86efac",
                icon: <CheckCircleOutlineIcon sx={{ fontSize: 14 }} />,
            };
        }
        if (isPartiallyReceived) {
            return {
                label: "Partially Received",
                color: "#c2410c",
                bgcolor: "#ffedd5",
                borderColor: "#fed7aa",
                icon: <AccessTimeIcon sx={{ fontSize: 14 }} />,
            };
        }
        return {
            label: "Pending Inward",
            color: "#0369a1",
            bgcolor: "#e0f2fe",
            borderColor: "#bae6fd",
            icon: <AccessTimeIcon sx={{ fontSize: 14 }} />,
        };
    })();

    // Stage statuses up to Payment
    const parseCurrencyNum = (val: any): number => {
        if (typeof val === "number") return isNaN(val) ? 0 : val;
        if (typeof val === "string") {
            const n = parseFloat(val.replace(/[^0-9.-]+/g, ""));
            return isNaN(n) ? 0 : n;
        }
        return 0;
    };

    const totalInvoiceAmtForStatus =
        displayInvoices.reduce((acc: number, inv: any) => {
            const amt = parseCurrencyNum(inv.totalAmount) || parseCurrencyNum(inv.amount);
            return acc + amt;
        }, 0) ||
        (item.invoiceDetails || []).reduce((acc: number, inv: any) => acc + parseCurrencyNum(inv.amount), 0) ||
        parseCurrencyNum((item as any).Purchase_Inv_Amount);

    const totalPaidAmtForStatus = displayPayments.reduce((acc: number, p: any) => {
        const isPlaceholder = !p.vouNo || p.vouNo === "-" || p.vouNo === "ON_Payment SM - Exp";
        const amt = Number(p.debitAmt) || Number(p.creditAmt) || parseCurrencyNum(p.paidAmt);
        if (isPlaceholder && amt <= 0) return acc;
        return acc + (amt > 0 ? amt : 0);
    }, 0);

    const hasValidInvoices = displayInvoices.length > 0 && displayInvoices[0].vouNo !== "-";
    const isPaymentCompleted =
        totalInvoiceAmtForStatus > 0
            ? totalPaidAmtForStatus >= totalInvoiceAmtForStatus - 1
            : (item.status === "COMPLETED" && totalPaidAmtForStatus > 0);
    const isPartialPayment = !isPaymentCompleted && totalPaidAmtForStatus > 0;

    const stageStatuses = {
        po: { label: "PO Placed", status: "COMPLETED", color: "#1e3a8a", bg: "#eff6ff", border: "#bfdbfe" },
        inward: {
            label: isOrderFulfilled
                ? "Fully Received"
                : (isPartiallyReceived ? "Partially Received" : "Pending Inward"),
            status: isOrderFulfilled ? "COMPLETED" : "IN_PROGRESS",
            color: isOrderFulfilled ? "#15803d" : (isPartiallyReceived ? "#c2410c" : "#0284c7"),
            bg: isOrderFulfilled ? "#dcfce7" : (isPartiallyReceived ? "#ffedd5" : "#e0f2fe"),
            border: isOrderFulfilled ? "#86efac" : (isPartiallyReceived ? "#fed7aa" : "#bae6fd"),
        },
        invoice: {
            label: hasValidInvoices
                ? `${displayInvoices.length} ${displayInvoices.length === 1 ? "Invoice" : "Invoices"} Linked`
                : "Pending Invoice",
            status: hasValidInvoices ? "COMPLETED" : "IN_PROGRESS",
            color: hasValidInvoices ? "#6d28d9" : "#c2410c",
            bg: hasValidInvoices ? "#f5f3ff" : "#ffedd5",
            border: hasValidInvoices ? "#ddd6fe" : "#fed7aa",
        },
        payment: {
            label: isPaymentCompleted
                ? "Payment Completed"
                : (isPartialPayment ? "Partial Payment" : "Payment Pending"),
            status: isPaymentCompleted ? "COMPLETED" : "PENDING",
            color: isPaymentCompleted ? "#15803d" : (isPartialPayment ? "#c2410c" : "#b91c1c"),
            bg: isPaymentCompleted ? "#dcfce7" : (isPartialPayment ? "#ffedd5" : "#fee2e2"),
            border: isPaymentCompleted ? "#86efac" : (isPartialPayment ? "#fed7aa" : "#fca5a5"),
        },
    };

    const activeTabStatusMeta = (() => {
        if (activeTab === 0) return { title: "PO Status:", ...stageStatuses.po };
        if (activeTab === 1) return { title: "Inward Status:", ...stageStatuses.inward };
        if (activeTab === 2) return { title: "Invoice Status:", ...stageStatuses.invoice };
        return { title: "Payment Status:", ...stageStatuses.payment };
    })();

    // Helper: Render "Staff Involved" Companion Table (Clean 2-Column Read-Only)
    const renderStaffInvolvedCard = (
        title: string,
        staffList: { category: string; role: string; name: string }[]
    ) => (
        <Paper
            elevation={0}
            sx={{
                border: "1px solid #e2e8f0",
                borderRadius: 1.5,
                overflow: "hidden",
                bgcolor: "#ffffff",
                width: "100%",
            }}
        >
            <Box
                sx={{
                    px: 1.5,
                    py: 0.8,
                    bgcolor: "#f1f5f9",
                    borderBottom: "1px solid #cbd5e1",
                    display: "flex",
                    alignItems: "center",
                    gap: 0.8,
                }}
            >
                <PersonIcon sx={{ fontSize: 16, color: "#1e3a8a" }} />
                <Typography sx={{ fontSize: "0.78rem", fontWeight: 800, color: "#1e3a8a" }}>
                    {title || "Staff Involved"}
                </Typography>
            </Box>

            <Table size="small" sx={{ width: "100%", tableLayout: "fixed" }}>
                <TableHead>
                    <TableRow sx={{ bgcolor: "#f8fafc" }}>
                        <TableCell sx={{ fontSize: "0.72rem", fontWeight: 800, color: "#1e3a8a", width: "40%", py: 0.7, px: 1, borderBottom: "1px solid #e2e8f0" }}>
                            Category
                        </TableCell>
                        <TableCell sx={{ fontSize: "0.72rem", fontWeight: 800, color: "#1e3a8a", width: "60%", py: 0.7, px: 1, borderBottom: "1px solid #e2e8f0" }}>
                            Staff Name
                        </TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {staffList.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={2} sx={{ py: 3, textAlign: "center", borderBottom: "none" }}>
                                <Typography sx={{ fontSize: "0.75rem", color: "#94a3b8", fontStyle: "italic" }}>
                                    No staff data available
                                </Typography>
                            </TableCell>
                        </TableRow>
                    ) : (
                        staffList.map((st, sIdx) => (
                            <TableRow
                                key={sIdx}
                                sx={{
                                    bgcolor: "#ffffff",
                                    "&:hover": { bgcolor: "#f8fafc" },
                                }}
                            >
                                {/* Category badge */}
                                <TableCell sx={{ py: 0.6, px: 1, borderBottom: "1px solid #f1f5f9", verticalAlign: "middle" }}>
                                    <Typography
                                        component="span"
                                        sx={{
                                            fontSize: "0.68rem",
                                            fontWeight: 800,
                                            color: "#1e3a8a",
                                            bgcolor: "#eff6ff",
                                            px: 0.8,
                                            py: 0.25,
                                            borderRadius: 1,
                                            border: "1px solid #bfdbfe",
                                            display: "inline-block",
                                            whiteSpace: "nowrap",
                                        }}
                                    >
                                        {st.category}
                                    </Typography>
                                </TableCell>

                                {/* Staff Name & Role */}
                                <TableCell sx={{ py: 0.6, px: 1, borderBottom: "1px solid #f1f5f9", verticalAlign: "middle" }}>
                                    <Typography sx={{ fontSize: "0.73rem", fontWeight: 700, color: "#0f172a", lineHeight: 1.25 }}>
                                        {st.role}
                                    </Typography>
                                    <Typography
                                        sx={{
                                            fontSize: "0.68rem",
                                            color: "#475569",
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                        }}
                                        title={st.name}
                                    >
                                        {st.name}
                                    </Typography>
                                </TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
        </Paper>
    );

    // Handle PDF download of Order Preview matching Picture 2
    const handleDownloadOrderPreview = () => {
        try {
            const doc = new jsPDF("portrait", "mm", "a4");

            // Header Banner
            doc.setFillColor(30, 58, 138);
            doc.rect(0, 0, 210, 18, "F");
            doc.setFontSize(13);
            doc.setTextColor(255, 255, 255);
            doc.setFont("helvetica", "bold");
            doc.text("PUKAL REPORTS | ORDER PREVIEW", 14, 12);

            doc.setFontSize(8);
            doc.setFont("helvetica", "normal");
            doc.text(`Generated on: ${dayjs().format("DD/MM/YYYY HH:mm")}`, 155, 12);

            // Subtitle & Order Number
            doc.setFontSize(11);
            doc.setTextColor(30, 58, 138);
            doc.setFont("helvetica", "bold");
            doc.text(`Purchase Order: ${item.purOrderNo}`, 14, 26);

            // Order Details & Party Details Box
            autoTable(doc, {
                startY: 30,
                head: [["ORDER DETAILS", "PARTY DETAILS"]],
                body: [
                    [
                        `Loading Date: ${loadingDate}\nTrade Confirm Date: ${tradeConfirmDate}\nOwner Name: ${ownerName}\nBroker Name: ${brokerName}`,
                        `Party Name: ${retailerName}\nParty Address: ${partyAddress}\nPayment Condition: ${paymentCondition}\nRemarks: ${remarks}`,
                    ],
                ],
                theme: "grid",
                styles: { fontSize: 8.5, cellPadding: 3, textColor: [15, 23, 42] },
                headStyles: { fillColor: [241, 245, 249], textColor: [30, 58, 138], fontStyle: "bold" },
            });

            const finalY1 = (doc as any).lastAutoTable.finalY + 6;

            // ORDER ITEMS Table
            doc.setFontSize(9.5);
            doc.setTextColor(30, 58, 138);
            doc.setFont("helvetica", "bold");
            doc.text("ORDER ITEMS", 14, finalY1);

            const itemsBody = displayPoItems.map((it: any, idx: number) => {
                const { tons, kg } = extractTonsAndKg(it.tonnage, it.orderedQty);
                return [
                    idx + 1,
                    it.itemName || it.item_name || "-",
                    tons,
                    kg,
                    it.rate && it.rate !== "As recorded" && it.rate !== "-" ? formatCurrency(it.rate) : "-",
                    it.discount || "-",
                    it.qualityCondition || "Standard",
                ];
            });

            autoTable(doc, {
                startY: finalY1 + 2,
                head: [["SNo", "Item Name", "Tonnage", "Qty (KG)", "Rate (Deliver/Spot)", "Discount", "Quality Condition"]],
                body: itemsBody,
                theme: "grid",
                styles: { fontSize: 8, cellPadding: 2.5 },
                headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontStyle: "bold" },
            });

            doc.save(`OrderPreview_${item.purOrderNo}_${dayjs().format("YYYYMMDD")}.pdf`);
        } catch (err) {
            console.error("Failed to download Order Preview PDF:", err);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="xl"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: 2.5,
                    bgcolor: "#ffffff",
                    boxShadow: "0 20px 45px rgba(15, 23, 42, 0.16)",
                    maxWidth: "97vw",
                    width: "97vw",
                    maxHeight: "94vh",
                    display: "flex",
                    flexDirection: "column",
                },
            }}
        >
            {/* 1. TOP DIALOG HEADER MATCHING PICTURE 1 */}
            <DialogTitle
                sx={{
                    px: 3,
                    py: 1.8,
                    borderBottom: "1px solid #e2e8f0",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    bgcolor: "#ffffff",
                }}
            >
                <Box>
                    <Typography
                        variant="h6"
                        sx={{
                            fontWeight: 800,
                            color: "#1e3a8a",
                            fontSize: "1.15rem",
                            letterSpacing: "-0.01em",
                        }}
                    >
                        Transaction Details
                    </Typography>
                    <Typography
                        sx={{
                            fontSize: "0.85rem",
                            color: "#334155",
                            fontWeight: 700,
                            mt: 0.3,
                        }}
                    >
                        Purchase Order: <span style={{ color: "#1e3a8a", fontWeight: 800 }}>{item.purOrderNo}</span>
                        {item.inwardItem && (
                            <Typography component="span" sx={{ color: "#64748b", fontWeight: 600, ml: 1, fontSize: "0.80rem" }}>
                                (Product: {item.inwardItem})
                            </Typography>
                        )}
                    </Typography>
                </Box>

                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    {loadingExtra && (
                        <CircularProgress size={18} sx={{ color: "#1e3a8a" }} />
                    )}
                    <IconButton
                        size="small"
                        onClick={onClose}
                        sx={{
                            color: "#64748b",
                            "&:hover": { bgcolor: "#fee2e2", color: "#b91c1c" },
                        }}
                    >
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </Box>
            </DialogTitle>

            {/* TOP SUMMARY BANNER: ORDERED, RECEIVED, WANTS TO RECEIVE & STAGE STATUS UP TO PAYMENT */}
            <Box
                sx={{
                    px: 3,
                    py: 1.2,
                    bgcolor: "#f8fafc",
                    borderBottom: "1px solid #e2e8f0",
                    display: "flex",
                    flexDirection: "column",
                    gap: 1,
                }}
            >
                {/* Top Row: Ordered, Received, Wants to Receive & Overall Status Badge */}
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 1.5,
                    }}
                >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.2, flexWrap: "wrap" }}>
                        {/* 1. Ordered */}
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 0.8,
                                bgcolor: "#ffffff",
                                px: 1.2,
                                py: 0.5,
                                borderRadius: 1.5,
                                border: "1px solid #e2e8f0",
                                boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                            }}
                        >
                            <ShoppingCartOutlinedIcon sx={{ fontSize: 16, color: "#1e3a8a" }} />
                            <Box>
                                <Typography sx={{ fontSize: "0.64rem", fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.03em", lineHeight: 1 }}>
                                    Ordered
                                </Typography>
                                <Typography sx={{ fontSize: "0.82rem", fontWeight: 800, color: "#1e3a8a", lineHeight: 1.2, mt: 0.2 }}>
                                    {orderedDisplay}
                                </Typography>
                            </Box>
                        </Box>

                        {/* 2. Received */}
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 0.8,
                                bgcolor: "#ffffff",
                                px: 1.2,
                                py: 0.5,
                                borderRadius: 1.5,
                                border: "1px solid #bbf7d0",
                                boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                            }}
                        >
                            <LocalShippingOutlinedIcon sx={{ fontSize: 16, color: "#15803d" }} />
                            <Box>
                                <Typography sx={{ fontSize: "0.64rem", fontWeight: 700, color: "#15803d", textTransform: "uppercase", letterSpacing: "0.03em", lineHeight: 1 }}>
                                    Received
                                </Typography>
                                <Typography sx={{ fontSize: "0.82rem", fontWeight: 800, color: "#15803d", lineHeight: 1.2, mt: 0.2 }}>
                                    {receivedDisplay}
                                </Typography>
                            </Box>
                        </Box>

                        {/* 3. Wants to Receive */}
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 0.8,
                                bgcolor: "#ffffff",
                                px: 1.2,
                                py: 0.5,
                                borderRadius: 1.5,
                                border: "1px solid",
                                borderColor: totalPendingKg > 0 ? "#fed7aa" : "#e2e8f0",
                                boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                            }}
                        >
                            <AccessTimeIcon sx={{ fontSize: 16, color: totalPendingKg > 0 ? "#c2410c" : "#64748b" }} />
                            <Box>
                                <Typography sx={{ fontSize: "0.64rem", fontWeight: 700, color: totalPendingKg > 0 ? "#c2410c" : "#64748b", textTransform: "uppercase", letterSpacing: "0.03em", lineHeight: 1 }}>
                                    Wants to Receive
                                </Typography>
                                <Typography sx={{ fontSize: "0.82rem", fontWeight: 800, color: totalPendingKg > 0 ? "#c2410c" : "#475569", lineHeight: 1.2, mt: 0.2 }}>
                                    {pendingDisplay}
                                </Typography>
                            </Box>
                        </Box>
                    </Box>

                    {/* Order-wise Status & Active Tab Status Badges */}
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                            <Typography sx={{ fontSize: "0.72rem", fontWeight: 700, color: "#64748b" }}>
                                Order Status:
                            </Typography>
                            <Chip
                                size="small"
                                icon={overallStatus.icon}
                                label={overallStatus.label}
                                sx={{
                                    fontWeight: 800,
                                    fontSize: "0.74rem",
                                    bgcolor: overallStatus.bgcolor,
                                    color: overallStatus.color,
                                    border: "1px solid",
                                    borderColor: overallStatus.borderColor,
                                }}
                            />
                        </Box>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                            <Typography sx={{ fontSize: "0.72rem", fontWeight: 700, color: "#64748b" }}>
                                {activeTabStatusMeta.title}
                            </Typography>
                            <Chip
                                size="small"
                                icon={
                                    activeTabStatusMeta.status === "COMPLETED" ? (
                                        <CheckCircleOutlineIcon sx={{ fontSize: 14, color: `${activeTabStatusMeta.color} !important` }} />
                                    ) : (
                                        <AccessTimeIcon sx={{ fontSize: 14, color: `${activeTabStatusMeta.color} !important` }} />
                                    )
                                }
                                label={activeTabStatusMeta.label}
                                sx={{
                                    fontWeight: 800,
                                    fontSize: "0.74rem",
                                    bgcolor: activeTabStatusMeta.bg,
                                    color: activeTabStatusMeta.color,
                                    border: "1px solid",
                                    borderColor: activeTabStatusMeta.border,
                                }}
                            />
                        </Box>
                    </Box>
                </Box>

            </Box>

            {/* 2. 4 TABS NAVIGATION MATCHING PICTURE 1 */}
            <Box
                sx={{
                    px: 3,
                    pt: 1.5,
                    pb: 1.2,
                    bgcolor: "#f8fafc",
                    borderBottom: "1px solid #e2e8f0",
                    display: "flex",
                    alignItems: "center",
                    gap: 1.2,
                    flexWrap: "wrap",
                }}
            >
                {[
                    { id: 0, label: "Purchase Order", icon: <ShoppingCartOutlinedIcon sx={{ fontSize: 16 }} />, count: displayPoItems.length },
                    { id: 1, label: "Inward Details", icon: <LocalShippingOutlinedIcon sx={{ fontSize: 16 }} />, count: displayInwards.length },
                    { id: 2, label: "Purchase Invoice", icon: <ReceiptLongOutlinedIcon sx={{ fontSize: 16 }} />, count: displayInvoices.length },
                    { id: 3, label: "Payment Details", icon: <PaymentOutlinedIcon sx={{ fontSize: 16 }} />, count: displayPayments.length },
                ].map((t) => {
                    const isActive = activeTab === t.id;
                    return (
                        <Button
                            key={t.id}
                            id={`dialog-tab-${t.id}`}
                            data-testid={`dialog-tab-${t.id}`}
                            onClick={() => setActiveTab(t.id)}
                            startIcon={t.icon}
                            sx={{
                                textTransform: "none",
                                fontSize: "0.82rem",
                                fontWeight: 700,
                                px: 2,
                                py: 0.7,
                                borderRadius: 1.8,
                                bgcolor: isActive ? "#1e3a8a" : "#ffffff",
                                color: isActive ? "#ffffff" : "#475569",
                                border: "1px solid",
                                borderColor: isActive ? "#1e3a8a" : "#cbd5e1",
                                boxShadow: isActive ? "0 2px 6px rgba(30, 58, 138, 0.25)" : "none",
                                "&:hover": {
                                    bgcolor: isActive ? "#162e6e" : "#f1f5f9",
                                    borderColor: isActive ? "#162e6e" : "#94a3b8",
                                },
                            }}
                        >
                            {t.label}
                            {t.count !== undefined && t.count > 0 && (
                                <Chip
                                    size="small"
                                    label={t.count}
                                    sx={{
                                        ml: 0.8,
                                        height: 18,
                                        fontSize: "0.66rem",
                                        fontWeight: 800,
                                        bgcolor: isActive ? "rgba(255, 255, 255, 0.22)" : "#e2e8f0",
                                        color: isActive ? "#ffffff" : "#334155",
                                    }}
                                />
                            )}
                        </Button>
                    );
                })}
            </Box>

            {/* 3. TAB CONTENTS */}
            <DialogContent
                sx={{
                    p: { xs: 1.5, md: 2 },
                    bgcolor: "#ffffff",
                    overflowY: "auto",
                    overflowX: "hidden",
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                }}
            >
                {/* ============================================================== */}
                {/* TAB 0: PURCHASE ORDER DETAILS / ORDER PREVIEW */}
                {/* ============================================================== */}
                {activeTab === 0 && (
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                        {/* Top bar with Order Preview Title & Download Button */}
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <Box>
                                <Typography sx={{ fontSize: "1rem", fontWeight: 800, color: "#1e3a8a", lineHeight: 1.2 }}>
                                    Order Preview
                                </Typography>
                                <Typography sx={{ fontSize: "0.74rem", color: "#64748b" }}>
                                    Purchase Order Items — one PO can contain multiple item rows ({displayPoItems.length} {displayPoItems.length === 1 ? "Item" : "Items"})
                                </Typography>
                            </Box>
                            <Button
                                variant="outlined"
                                size="small"
                                startIcon={<DownloadIcon sx={{ fontSize: 15 }} />}
                                onClick={handleDownloadOrderPreview}
                                sx={{
                                    textTransform: "none",
                                    fontWeight: 700,
                                    fontSize: "0.75rem",
                                    py: 0.3,
                                    px: 1.5,
                                    color: "#0284c7",
                                    borderColor: "#38bdf8",
                                    bgcolor: "#f0f9ff",
                                    "&:hover": { bgcolor: "#e0f2fe", borderColor: "#0284c7" },
                                }}
                            >
                                DOWNLOAD
                            </Button>
                        </Box>

                        {/* Top 2-Column Section: ORDER DETAILS & PARTY DETAILS */}
                        <Paper
                            elevation={0}
                            sx={{
                                border: "1px solid #e2e8f0",
                                borderRadius: 1.5,
                                overflow: "hidden",
                            }}
                        >
                            <Grid container>
                                {/* Left Column: ORDER DETAILS */}
                                <Grid
                                    item
                                    xs={12}
                                    md={6}
                                    sx={{
                                        p: 1.2,
                                        borderRight: { xs: "none", md: "1px solid #e2e8f0" },
                                        borderBottom: { xs: "1px solid #e2e8f0", md: "none" },
                                    }}
                                >
                                    <Typography
                                        sx={{
                                            fontSize: "0.72rem",
                                            fontWeight: 800,
                                            color: "#2563eb",
                                            textTransform: "uppercase",
                                            letterSpacing: "0.04em",
                                            mb: 0.8,
                                        }}
                                    >
                                        ORDER DETAILS
                                    </Typography>
                                    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
                                        <Box sx={{ display: "flex", justifyContent: "space-between", py: 0.2, borderBottom: "1px dashed #f1f5f9" }}>
                                            <Typography sx={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 600 }}>Loading Date</Typography>
                                            <Typography sx={{ fontSize: "0.76rem", color: "#0f172a", fontWeight: 700 }}>{formatDisplayDate(loadingDate)}</Typography>
                                        </Box>
                                        <Box sx={{ display: "flex", justifyContent: "space-between", py: 0.2, borderBottom: "1px dashed #f1f5f9" }}>
                                            <Typography sx={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 600 }}>Trade Confirm Date</Typography>
                                            <Typography sx={{ fontSize: "0.76rem", color: "#0f172a", fontWeight: 700 }}>{formatDisplayDate(tradeConfirmDate)}</Typography>
                                        </Box>
                                        <Box sx={{ display: "flex", justifyContent: "space-between", py: 0.2, borderBottom: "1px dashed #f1f5f9" }}>
                                            <Typography sx={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 600 }}>Owner Name</Typography>
                                            <Typography sx={{ fontSize: "0.76rem", color: "#0f172a", fontWeight: 700 }}>{ownerName}</Typography>
                                        </Box>
                                        <Box sx={{ display: "flex", justifyContent: "space-between", py: 0.2 }}>
                                            <Typography sx={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 600 }}>Broker Name</Typography>
                                            <Typography sx={{ fontSize: "0.76rem", color: "#0f172a", fontWeight: 700 }}>{brokerName}</Typography>
                                        </Box>
                                    </Box>
                                </Grid>

                                {/* Right Column: PARTY DETAILS */}
                                <Grid item xs={12} md={6} sx={{ p: 1.2 }}>
                                    <Typography
                                        sx={{
                                            fontSize: "0.72rem",
                                            fontWeight: 800,
                                            color: "#2563eb",
                                            textTransform: "uppercase",
                                            letterSpacing: "0.04em",
                                            mb: 0.8,
                                        }}
                                    >
                                        PARTY DETAILS
                                    </Typography>
                                    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
                                        <Box sx={{ display: "flex", justifyContent: "space-between", py: 0.2, borderBottom: "1px dashed #f1f5f9" }}>
                                            <Typography sx={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 600 }}>Party Name:</Typography>
                                            <Typography sx={{ fontSize: "0.78rem", color: "#1e3a8a", fontWeight: 800, textAlign: "right" }}>{retailerName}</Typography>
                                        </Box>
                                        <Box sx={{ display: "flex", justifyContent: "space-between", py: 0.2, borderBottom: "1px dashed #f1f5f9" }}>
                                            <Typography sx={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 600 }}>Party Address:</Typography>
                                            <Typography sx={{ fontSize: "0.75rem", color: "#334155", fontWeight: 600, textAlign: "right", maxWidth: "60%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{partyAddress}</Typography>
                                        </Box>
                                        <Box sx={{ display: "flex", justifyContent: "space-between", py: 0.2, borderBottom: "1px dashed #f1f5f9" }}>
                                            <Typography sx={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 600 }}>Payment Condition:</Typography>
                                            <Typography sx={{ fontSize: "0.76rem", color: "#0f172a", fontWeight: 700 }}>{paymentCondition}</Typography>
                                        </Box>
                                        <Box sx={{ display: "flex", justifyContent: "space-between", py: 0.2 }}>
                                            <Typography sx={{ fontSize: "0.75rem", color: "#64748b", fontWeight: 600 }}>Remarks:</Typography>
                                            <Typography sx={{ fontSize: "0.75rem", color: "#475569", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{remarks}</Typography>
                                        </Box>
                                    </Box>
                                </Grid>
                            </Grid>
                        </Paper>

                        {/* ORDER ITEMS Table */}
                        <Box sx={{ display: "flex", flexDirection: "column" }}>
                            <Typography
                                sx={{
                                    fontSize: "0.74rem",
                                    fontWeight: 800,
                                    color: "#2563eb",
                                    textTransform: "uppercase",
                                    letterSpacing: "0.04em",
                                    mb: 0.6,
                                }}
                            >
                                ORDER ITEMS
                            </Typography>
                            <TableContainer
                                component={Paper}
                                elevation={0}
                                sx={{
                                    border: "1px solid #e2e8f0",
                                    borderRadius: 1.5,
                                    overflowX: "hidden",
                                    overflowY: "hidden",
                                    width: "100%",
                                }}
                            >
                                <Table size="small" sx={{ width: "100%", tableLayout: "fixed" }}>
                                    <TableHead>
                                        <TableRow sx={{ bgcolor: "#f1f5f9" }}>
                                            <TableCell sx={{ fontWeight: 800, fontSize: "0.74rem", color: "#1e3a8a", width: "5%", py: 0.6 }}>SNo</TableCell>
                                            <TableCell sx={{ fontWeight: 800, fontSize: "0.74rem", color: "#1e3a8a", width: "31%", py: 0.6 }}>Item Name</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 800, fontSize: "0.74rem", color: "#1e3a8a", width: "9%", py: 0.6 }}>Tonnage</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 800, fontSize: "0.74rem", color: "#1e3a8a", width: "11%", py: 0.6 }}>Qty (KG)</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 800, fontSize: "0.74rem", color: "#1e3a8a", width: "13%", py: 0.6 }}>Rate Deliver/Spot</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 800, fontSize: "0.74rem", color: "#1e3a8a", width: "13%", py: 0.6 }}>Amount</TableCell>
                                            <TableCell align="center" sx={{ fontWeight: 800, fontSize: "0.74rem", color: "#1e3a8a", width: "6%", py: 0.6 }}>Discount</TableCell>
                                            <TableCell sx={{ fontWeight: 800, fontSize: "0.74rem", color: "#1e3a8a", width: "12%", py: 0.6 }}>Quality Condition</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {displayPoItems.length > 0 ? displayPoItems.map((poIt: any, idx: number) => {
                                            const isSelected = Boolean(
                                                item.inwardItem &&
                                                poIt.itemName &&
                                                (poIt.itemName.toLowerCase().includes(item.inwardItem.toLowerCase()) ||
                                                    item.inwardItem.toLowerCase().includes(poIt.itemName.toLowerCase()))
                                            );
                                            const { tons: poTons, kg: poKg } = extractTonsAndKg(poIt.tonnage, poIt.orderedQty);

                                            return (
                                                <TableRow
                                                    key={idx}
                                                    sx={{
                                                        bgcolor: isSelected ? "#eff6ff" : (idx % 2 === 1 ? "#fafbfc" : "#ffffff"),
                                                        "&:hover": { bgcolor: "#f1f5f9" },
                                                    }}
                                                >
                                                    <TableCell sx={{ fontSize: "0.74rem", fontWeight: 700, color: "#475569", py: 0.4, whiteSpace: "nowrap" }}>
                                                        {idx + 1}
                                                    </TableCell>
                                                    <TableCell sx={{ py: 0.4 }}>
                                                        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.5 }}>
                                                            <Typography
                                                                sx={{
                                                                    fontSize: "0.76rem",
                                                                    fontWeight: isSelected ? 800 : 700,
                                                                    color: isSelected ? "#1e3a8a" : "#0f172a",
                                                                    display: "-webkit-box",
                                                                    WebkitLineClamp: 2,
                                                                    WebkitBoxOrient: "vertical",
                                                                    overflow: "hidden",
                                                                    textOverflow: "ellipsis",
                                                                    lineHeight: 1.25,
                                                                    wordBreak: "break-word",
                                                                    whiteSpace: "normal",
                                                                    flex: 1,
                                                                }}
                                                                title={poIt.itemName || "-"}
                                                            >
                                                                {poIt.itemName || "-"}
                                                            </Typography>
                                                            {isSelected && (
                                                                <Chip
                                                                    size="small"
                                                                    label="Selected"
                                                                    sx={{
                                                                        flexShrink: 0,
                                                                        height: 18,
                                                                        fontSize: "0.62rem",
                                                                        bgcolor: "#dbeafe",
                                                                        color: "#1e40af",
                                                                        fontWeight: 800,
                                                                    }}
                                                                />
                                                            )}
                                                        </Box>
                                                    </TableCell>
                                                    <TableCell align="right" sx={{ fontSize: "0.76rem", fontWeight: 700, color: "#0f172a", py: 0.4, whiteSpace: "nowrap" }}>
                                                        {poTons}
                                                    </TableCell>
                                                    <TableCell align="right" sx={{ fontSize: "0.76rem", fontWeight: 700, color: "#15803d", py: 0.4, whiteSpace: "nowrap" }}>
                                                        {poKg}
                                                    </TableCell>
                                                    <TableCell align="right" sx={{ fontSize: "0.76rem", fontWeight: 600, color: "#334155", py: 0.4, whiteSpace: "nowrap" }}>
                                                        {poIt.rate !== undefined && poIt.rate !== null && poIt.rate !== "" && poIt.rate !== "-" && poIt.rate !== "As recorded" ? formatCurrency(poIt.rate) : "-"}
                                                    </TableCell>
                                                    <TableCell align="right" sx={{ fontSize: "0.76rem", fontWeight: 700, color: "#15803d", py: 0.4, whiteSpace: "nowrap" }}>
                                                        {poIt.amount !== undefined && poIt.amount !== null && poIt.amount !== "" && poIt.amount !== "-" && poIt.amount !== "As recorded" ? formatCurrency(poIt.amount) : "-"}
                                                    </TableCell>
                                                    <TableCell align="center" sx={{ fontSize: "0.74rem", color: "#64748b", py: 0.4, whiteSpace: "nowrap" }}>
                                                        {poIt.discount || "-"}
                                                    </TableCell>
                                                    <TableCell sx={{ fontSize: "0.74rem", color: "#475569", py: 0.4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                        {poIt.qualityCondition || "Standard"}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        }) : (
                                            <TableRow>
                                                <TableCell colSpan={8} align="center" sx={{ py: 2, color: "#64748b", fontWeight: 700 }}>
                                                    -
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    </Box>
                )}

                {/* ============================================================== */}
                {/* TAB 1: INWARD DETAILS (INITIAL TABLE OF ALL ROWS)            */}
                {/* ============================================================== */}
                {activeTab === 1 && (
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                            <Box>
                                <Typography sx={{ fontSize: "1rem", fontWeight: 800, color: "#1e3a8a", lineHeight: 1.2 }}>
                                    Inward Details
                                </Typography>
                                <Typography sx={{ fontSize: "0.74rem", color: "#64748b" }}>
                                    PO: <strong>{item.purOrderNo}</strong> • Retailer: <strong>{retailerName}</strong> • Click any row to view full details with staff involved
                                </Typography>
                            </Box>

                            <Box sx={{ display: "flex", alignItems: "center", gap: 1.2, flexWrap: "wrap" }}>
                                <Chip
                                    size="small"
                                    label={`${displayInwards.length} ${displayInwards.length === 1 ? "Inward Record" : "Inward Records"}`}
                                    sx={{ bgcolor: "#e0f2fe", color: "#0369a1", fontWeight: 800, fontSize: "0.72rem" }}
                                />

                                <Chip
                                    size="small"
                                    icon={isOrderFulfilled ? <CheckCircleOutlineIcon sx={{ fontSize: 13 }} /> : <AccessTimeIcon sx={{ fontSize: 13 }} />}
                                    label={isOrderFulfilled ? "Status: Fully Received" : (isPartiallyReceived ? "Status: Partially Received" : "Status: Pending Inward")}
                                    sx={{
                                        bgcolor: isOrderFulfilled ? "#dcfce7" : (isPartiallyReceived ? "#ffedd5" : "#e0f2fe"),
                                        color: isOrderFulfilled ? "#15803d" : (isPartiallyReceived ? "#c2410c" : "#0369a1"),
                                        border: "1px solid",
                                        borderColor: isOrderFulfilled ? "#86efac" : (isPartiallyReceived ? "#fed7aa" : "#bae6fd"),
                                        fontWeight: 800,
                                        fontSize: "0.72rem",
                                    }}
                                />
                            </Box>
                        </Box>

                        {/* Initial Inward Table: S.NO, Date, Retailer Name, Stock Item with Stock Group, Qty, Rate, Amt and From and To godown */}
                        <TableContainer
                            component={Paper}
                            elevation={0}
                            sx={{
                                border: "1px solid #e2e8f0",
                                borderRadius: 1.5,
                                overflow: "hidden",
                                width: "100%",
                            }}
                        >
                            <Table
                                size="small"
                                sx={{
                                    width: "100%",
                                    tableLayout: "fixed",
                                    "& .MuiTableCell-root": {
                                        py: 0.8,
                                        px: 1.2,
                                        fontSize: "0.75rem",
                                        borderBottom: "1px solid #f1f5f9",
                                        verticalAlign: "middle",
                                    },
                                    "& .MuiTableCell-head": {
                                        py: 0.9,
                                        px: 1.2,
                                        fontSize: "0.74rem",
                                        fontWeight: 800,
                                        color: "#1e3a8a",
                                        bgcolor: "#f1f5f9",
                                        borderBottom: "1px solid #cbd5e1",
                                    },
                                }}
                            >
                                <TableHead>
                                    <TableRow>
                                        <TableCell align="center" sx={{ width: "5%" }}>S.NO</TableCell>
                                        <TableCell align="left" sx={{ width: "10%" }}>Date</TableCell>
                                        <TableCell align="left" sx={{ width: "18%" }}>Retailer Name</TableCell>
                                        <TableCell align="left" sx={{ width: "23%" }}>Stock Item with Stock Group</TableCell>
                                        <TableCell align="right" sx={{ width: "10%" }}>Qty</TableCell>
                                        <TableCell align="right" sx={{ width: "10%" }}>Rate</TableCell>
                                        <TableCell align="right" sx={{ width: "10%" }}>Amt</TableCell>
                                        <TableCell align="left" sx={{ width: "14%" }}>From and To godown</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {displayInwards.length > 0 ? (
                                        displayInwards.map((inw: any, idx: number) => (
                                            <TableRow
                                                key={idx}
                                                onClick={() => setSelectedInwardRow(inw)}
                                                sx={{
                                                    bgcolor: idx % 2 === 1 ? "#fafbfc" : "#ffffff",
                                                    cursor: "pointer",
                                                    transition: "all 0.15s ease",
                                                    "&:hover": {
                                                        bgcolor: "#eff6ff",
                                                    },
                                                }}
                                                title="Click to view full inward details and staff involved"
                                            >
                                                {/* 1. S.NO */}
                                                <TableCell align="center" sx={{ fontWeight: 700, color: "#475569" }}>
                                                    {idx + 1}
                                                </TableCell>

                                                {/* 2. Date */}
                                                <TableCell align="left">
                                                    <Typography sx={{ fontSize: "0.75rem", fontWeight: 700, color: "#0284c7" }}>
                                                        {inw.entryDate}
                                                    </Typography>
                                                </TableCell>

                                                {/* 3. Retailer Name */}
                                                <TableCell align="left">
                                                    <Typography sx={{ fontSize: "0.76rem", fontWeight: 800, color: "#0f172a" }}>
                                                        {inw.retailerName}
                                                    </Typography>
                                                </TableCell>

                                                {/* 4. Stock Item with Stock Group */}
                                                <TableCell align="left">
                                                    <Typography sx={{ fontSize: "0.76rem", fontWeight: 700, color: "#0f172a", lineHeight: 1.25 }}>
                                                        {inw.stockItem}
                                                    </Typography>
                                                    <Box sx={{ mt: 0.3, display: "flex", alignItems: "center", gap: 0.5 }}>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Group:</Typography>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#1e3a8a", fontWeight: 700 }}>
                                                            {inw.stockGroup}
                                                        </Typography>
                                                    </Box>
                                                </TableCell>

                                                {/* 5. Qty */}
                                                <TableCell align="right">
                                                    <Typography sx={{ fontSize: "0.76rem", fontWeight: 800, color: "#15803d" }}>
                                                        {inw.qty}
                                                    </Typography>
                                                </TableCell>

                                                {/* 6. Rate */}
                                                <TableCell align="right">
                                                    <Typography sx={{ fontSize: "0.75rem", fontWeight: 600, color: "#334155" }}>
                                                        {inw.rate}
                                                    </Typography>
                                                </TableCell>

                                                {/* 7. Amt */}
                                                <TableCell align="right">
                                                    <Typography sx={{ fontSize: "0.76rem", fontWeight: 800, color: "#0f172a" }}>
                                                        {inw.amount}
                                                    </Typography>
                                                </TableCell>

                                                {/* 8. From and To godown */}
                                                <TableCell align="left">
                                                    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.2 }}>
                                                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.4 }}>
                                                            <Typography sx={{ fontSize: "0.64rem", color: "#64748b", width: 32, flexShrink: 0 }}>From:</Typography>
                                                            <Typography sx={{ fontSize: "0.72rem", fontWeight: 700, color: "#1e3a8a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={inw.fromGodown}>
                                                                {inw.fromGodown}
                                                            </Typography>
                                                        </Box>
                                                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.4 }}>
                                                            <Typography sx={{ fontSize: "0.64rem", color: "#059669", fontWeight: 800, width: 32, flexShrink: 0 }}>To ➔</Typography>
                                                            <Typography sx={{ fontSize: "0.72rem", fontWeight: 700, color: "#059669", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={inw.toGodown}>
                                                                {inw.toGodown}
                                                            </Typography>
                                                        </Box>
                                                    </Box>
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={8} align="center" sx={{ py: 2, color: "#64748b", fontWeight: 700 }}>
                                                -
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Box>
                )}

                {/* ============================================================== */}
                {/* TAB 2: PURCHASE INVOICE (INITIAL TABLE OF ALL ROWS)           */}
                {/* ============================================================== */}
                {activeTab === 2 && (
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                            <Box>
                                <Typography sx={{ fontSize: "1rem", fontWeight: 800, color: "#1e3a8a", lineHeight: 1.2 }}>
                                    Purchase Invoice
                                </Typography>
                                <Typography sx={{ fontSize: "0.74rem", color: "#64748b" }}>
                                    PO: <strong>{item.purOrderNo}</strong> • Vendor: <strong>{retailerName}</strong> • Click any row to view full details with staff involved
                                </Typography>
                            </Box>

                            <Box sx={{ display: "flex", alignItems: "center", gap: 1.2, flexWrap: "wrap" }}>
                                <Chip
                                    size="small"
                                    label={`${displayInvoices.length} ${displayInvoices.length === 1 ? "Invoice Linked" : "Invoices Linked"}`}
                                    sx={{ bgcolor: "#e0f2fe", color: "#0369a1", fontWeight: 800, fontSize: "0.72rem" }}
                                />
                            </Box>
                        </Box>

                        {/* Initial Purchase Invoice Table:
                            S.NO, Date (only Entry Date), Inv No, Party, Days, Stock item with Group, Bill Qty, Act Qty, Rate, Disc, Total Amt */}
                        <TableContainer
                            component={Paper}
                            elevation={0}
                            sx={{
                                border: "1px solid #e2e8f0",
                                borderRadius: 1.5,
                                overflow: "hidden",
                                width: "100%",
                            }}
                        >
                            <Table
                                size="small"
                                sx={{
                                    width: "100%",
                                    tableLayout: "fixed",
                                    "& .MuiTableCell-root": {
                                        py: 0.8,
                                        px: 1,
                                        fontSize: "0.75rem",
                                        borderBottom: "1px solid #f1f5f9",
                                        verticalAlign: "middle",
                                    },
                                    "& .MuiTableCell-head": {
                                        py: 0.9,
                                        px: 1,
                                        fontSize: "0.74rem",
                                        fontWeight: 800,
                                        color: "#1e3a8a",
                                        bgcolor: "#f1f5f9",
                                        borderBottom: "1px solid #cbd5e1",
                                    },
                                }}
                            >
                                <TableHead>
                                    <TableRow>
                                        <TableCell align="center" sx={{ width: "4%" }}>S.NO</TableCell>
                                        <TableCell align="left" sx={{ width: "10%" }}>Date</TableCell>
                                        <TableCell align="left" sx={{ width: "12%" }}>Inv No</TableCell>
                                        <TableCell align="left" sx={{ width: "17%" }}>Party</TableCell>
                                        <TableCell align="left" sx={{ width: "21%" }}>Stock item with Group</TableCell>
                                        <TableCell align="right" sx={{ width: "9%" }}>Bill Qty</TableCell>
                                        <TableCell align="right" sx={{ width: "9%" }}>Act Qty</TableCell>
                                        <TableCell align="right" sx={{ width: "8%" }}>Rate</TableCell>
                                        <TableCell align="center" sx={{ width: "4%" }}>Disc</TableCell>
                                        <TableCell align="right" sx={{ width: "9%" }}>Total Amt</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {displayInvoices.length > 0 ? (
                                        displayInvoices.map((inv: any, idx: number) => (
                                            <TableRow
                                                key={idx}
                                                onClick={() => setSelectedInvoiceRow(inv)}
                                                sx={{
                                                    bgcolor: idx % 2 === 1 ? "#fafbfc" : "#ffffff",
                                                    cursor: "pointer",
                                                    transition: "all 0.15s ease",
                                                    "&:hover": {
                                                        bgcolor: "#eff6ff",
                                                    },
                                                }}
                                                title="Click to view full invoice details and staff involved"
                                            >
                                                {/* 1. S.NO */}
                                                <TableCell align="center" sx={{ fontWeight: 700, color: "#475569" }}>
                                                    {idx + 1}
                                                </TableCell>

                                                {/* 2. Date (only Entry Date) */}
                                                <TableCell align="left">
                                                    <Typography sx={{ fontSize: "0.75rem", fontWeight: 700, color: "#0284c7" }}>
                                                        {inv.entryDate}
                                                    </Typography>
                                                </TableCell>

                                                {/* 3. Inv No */}
                                                <TableCell align="left">
                                                    <Typography sx={{ fontSize: "0.74rem", fontWeight: 700, color: "#1e3a8a" }} title={String(inv.vouNo)}>
                                                        {inv.vouNo}
                                                    </Typography>
                                                </TableCell>

                                                {/* 4. Party */}
                                                <TableCell align="left">
                                                    <Typography sx={{ fontSize: "0.75rem", fontWeight: 800, color: "#0f172a" }} title={inv.partyName}>
                                                        {inv.partyName}
                                                    </Typography>
                                                </TableCell>

                                                {/* 5. Stock item with Group */}
                                                <TableCell align="left">
                                                    <Typography sx={{ fontSize: "0.76rem", fontWeight: 700, color: "#0f172a", lineHeight: 1.25 }}>
                                                        {inv.stockItemName}
                                                    </Typography>
                                                    <Box sx={{ mt: 0.3, display: "flex", alignItems: "center", gap: 0.5 }}>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Group:</Typography>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#1e3a8a", fontWeight: 700 }}>
                                                            {inv.stockGroup}
                                                        </Typography>
                                                    </Box>
                                                </TableCell>

                                                {/* 7. Bill Qty */}
                                                <TableCell align="right">
                                                    <Typography sx={{ fontSize: "0.76rem", fontWeight: 800, color: "#0f172a" }}>
                                                        {inv.billQty}
                                                    </Typography>
                                                </TableCell>

                                                {/* 8. Act Qty */}
                                                <TableCell align="right">
                                                    <Typography sx={{ fontSize: "0.75rem", fontWeight: 700, color: "#15803d" }}>
                                                        {inv.actQty}
                                                    </Typography>
                                                </TableCell>

                                                {/* 9. Rate */}
                                                <TableCell align="right">
                                                    <Typography sx={{ fontSize: "0.74rem", fontWeight: 600, color: "#334155" }}>
                                                        {inv.rate}
                                                    </Typography>
                                                </TableCell>

                                                {/* 10. Disc */}
                                                <TableCell align="center">
                                                    <Typography sx={{ fontSize: "0.74rem", color: "#64748b" }}>
                                                        {inv.discount || "0"}
                                                    </Typography>
                                                </TableCell>

                                                {/* 11. Total Amt */}
                                                <TableCell align="right">
                                                    <Typography sx={{ fontSize: "0.78rem", fontWeight: 900, color: "#15803d" }}>
                                                        {inv.totalAmount}
                                                    </Typography>
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={11} align="center" sx={{ py: 2, color: "#64748b", fontWeight: 700 }}>
                                                -
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Box>
                )}

                {/* ============================================================== */}
                {/* TAB 3: PAYMENT (SINGLE RECORD VIEW WITH < > STEPPER & STAFF)   */}
                {/* ============================================================== */}
                {activeTab === 3 && (
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                            <Box>
                                <Typography sx={{ fontSize: "1rem", fontWeight: 800, color: "#1e3a8a", lineHeight: 1.2 }}>
                                    Payment Details
                                </Typography>
                                <Typography sx={{ fontSize: "0.74rem", color: "#64748b" }}>
                                    PO: <strong>{item.purOrderNo}</strong> • Party: <strong>{retailerName}</strong>
                                </Typography>
                            </Box>

                            <Box sx={{ display: "flex", alignItems: "center", gap: 1.2, flexWrap: "wrap" }}>
                                <Chip
                                    size="small"
                                    label={`${displayPayments.length} ${displayPayments.length === 1 ? "Payment Record" : "Payment Records"}${loadingPurchasePayment ? " (Loading...)" : ""}`}
                                    sx={{ bgcolor: "#e0f2fe", color: "#0369a1", fontWeight: 800, fontSize: "0.72rem" }}
                                />

                                <Chip
                                    size="small"
                                    icon={stageStatuses.payment.status === "COMPLETED" ? <CheckCircleOutlineIcon sx={{ fontSize: 13 }} /> : <AccessTimeIcon sx={{ fontSize: 13 }} />}
                                    label={stageStatuses.payment.label}
                                    sx={{
                                        bgcolor: stageStatuses.payment.bg,
                                        color: stageStatuses.payment.color,
                                        border: "1px solid",
                                        borderColor: stageStatuses.payment.status === "COMPLETED" ? "#86efac" : "#fca5a5",
                                        fontWeight: 800,
                                        fontSize: "0.72rem",
                                    }}
                                />
                            </Box>
                        </Box>

                        {/* Payment Details Table (All Records as Rows) */}
                        <TableContainer
                            component={Paper}
                            elevation={0}
                            sx={{
                                border: "1px solid #e2e8f0",
                                borderRadius: 1.5,
                                overflow: "hidden",
                                width: "100%",
                            }}
                        >
                            <Table
                                size="small"
                                sx={{
                                    width: "100%",
                                    tableLayout: "fixed",
                                    "& .MuiTableCell-root": {
                                        py: 0.6,
                                        px: 1,
                                        fontSize: "0.73rem",
                                        borderBottom: "1px solid #f1f5f9",
                                        verticalAlign: "top",
                                    },
                                    "& .MuiTableCell-head": {
                                        py: 0.8,
                                        px: 1,
                                        fontSize: "0.73rem",
                                        fontWeight: 800,
                                        color: "#1e3a8a",
                                        bgcolor: "#f1f5f9",
                                        borderBottom: "1px solid #cbd5e1",
                                    },
                                }}
                            >
                                <TableHead>
                                    <TableRow>
                                        <TableCell align="center" sx={{ width: "4%" }}>S.no</TableCell>
                                        <TableCell align="left" sx={{ width: "12%" }}>Entry Date</TableCell>
                                        <TableCell align="left" sx={{ width: "18%" }}>Voucher No & Type</TableCell>
                                        <TableCell align="left" sx={{ width: "22%" }}>Pur Party name</TableCell>
                                        <TableCell align="right" sx={{ width: "15%" }}>Total Invoice Amount</TableCell>
                                        <TableCell align="right" sx={{ width: "15%" }}>Paid Amt</TableCell>
                                        <TableCell align="right" sx={{ width: "14%" }}>Balance & Staff</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {/* TOTAL ROW BELOW TABLE HEADER */}
                                    <TableRow sx={{ bgcolor: "#f8fafc", borderBottom: "2px solid #cbd5e1" }}>
                                        <TableCell align="center" sx={{ fontWeight: 800, color: "#0f172a" }} />
                                        <TableCell align="left" sx={{ fontWeight: 800, color: "#1e3a8a" }}>
                                            TOTAL
                                        </TableCell>
                                        <TableCell align="left" />
                                        <TableCell align="left" />
                                        <TableCell align="right" sx={{ fontWeight: 800, color: "#0f172a" }}>
                                            {(() => {
                                                const totalInv = displayPayments.reduce(
                                                    (acc, p) => acc + parseCurrencyNum(p.totalInvoiceAmount),
                                                    0
                                                );
                                                return displayPayments.length > 0 && totalInv > 0
                                                    ? formatCurrency(totalInv)
                                                    : "-";
                                            })()}
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 900, color: "#15803d" }}>
                                            {(() => {
                                                const totalPaid = displayPayments.reduce(
                                                    (acc, p) => acc + parseCurrencyNum(p.paidAmt),
                                                    0
                                                );
                                                return displayPayments.length > 0 && totalPaid > 0
                                                    ? formatCurrency(totalPaid)
                                                    : "-";
                                            })()}
                                        </TableCell>
                                        <TableCell align="right" />
                                    </TableRow>
                                    {displayPayments.length > 0 ? (
                                        displayPayments.map((p, pIdx) => (
                                            <React.Fragment key={pIdx}>
                                                <TableRow
                                                    sx={{
                                                        bgcolor: "#ffffff",
                                                        cursor: "pointer",
                                                        "&:hover": { bgcolor: "#f5f3ff" },
                                                    }}
                                                    onClick={() => setSelectedPaymentRow(p)}
                                                    title="Click to view detailed payment / journal transaction"
                                                >
                                                    {/* 1. S.no */}
                                                    <TableCell align="center" sx={{ fontWeight: 700, color: "#475569" }}>
                                                        {pIdx + 1}
                                                    </TableCell>

                                                    {/* 2. Entry Date */}
                                                    <TableCell align="left">
                                                        <Typography sx={{ fontSize: "0.74rem", fontWeight: 700, color: "#0284c7" }}>
                                                            {p.entryDate}
                                                        </Typography>
                                                    </TableCell>

                                                    {/* 3. Vou No & Vou Type */}
                                                    <TableCell align="left">
                                                        <Typography sx={{ fontSize: "0.74rem", fontWeight: 700, color: "#1e3a8a", lineHeight: 1.2 }} title={String(p.vouNo)}>
                                                            {p.vouNo}
                                                        </Typography>
                                                        <Typography sx={{ fontSize: "0.66rem", color: "#64748b", mt: 0.2 }}>
                                                            {p.vouType}
                                                        </Typography>
                                                    </TableCell>

                                                    {/* 4. Pur Party name */}
                                                    <TableCell align="left">
                                                        <Typography sx={{ fontSize: "0.76rem", fontWeight: 800, color: "#0f172a" }}>
                                                            {p.purPartyName}
                                                        </Typography>
                                                    </TableCell>

                                                    {/* 5. Total Invoice Amount */}
                                                    <TableCell align="right">
                                                        <Typography sx={{ fontSize: "0.76rem", fontWeight: 700, color: "#0f172a" }}>
                                                            {p.totalInvoiceAmount}
                                                        </Typography>
                                                    </TableCell>

                                                    {/* 6. Paid Amt */}
                                                    <TableCell align="right">
                                                        <Typography sx={{ fontSize: "0.78rem", fontWeight: 900, color: "#15803d" }}>
                                                            {p.paidAmt}
                                                        </Typography>
                                                    </TableCell>

                                                    {/* 7. Balance inv Amt & Staff Involved */}
                                                    <TableCell align="right">
                                                        <Typography sx={{ fontSize: "0.76rem", fontWeight: 800, color: p.balanceInvAmt === "₹ 0.00" ? "#15803d" : "#b91c1c" }}>
                                                            {p.balanceInvAmt}
                                                        </Typography>
                                                        <Typography sx={{ fontSize: "0.66rem", color: "#64748b", mt: 0.2 }}>
                                                            Staff: <strong style={{ color: "#0f172a" }}>{p.staffInvolved}</strong>
                                                        </Typography>
                                                    </TableCell>
                                                </TableRow>

                                                {/* NARRATION SUB-ROW (* below the row) */}
                                                <TableRow sx={{ bgcolor: "#ffffff", borderBottom: "1px solid #e2e8f0" }}>
                                                    <TableCell colSpan={7} sx={{ py: 0.35, px: 2, borderTop: "none" }}>
                                                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.8 }}>
                                                            <Typography sx={{ color: "#2563eb", fontWeight: 900, fontSize: "0.85rem", lineHeight: 1 }}>*</Typography>
                                                            <Typography sx={{ fontSize: "0.72rem", color: "#475569", fontStyle: "italic" }}>
                                                                <strong style={{ fontStyle: "normal", color: "#1e3a8a" }}>Narration:</strong> {p.narration || remarks}
                                                            </Typography>
                                                        </Box>
                                                    </TableCell>
                                                </TableRow>
                                            </React.Fragment>
                                        ))
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={7} align="center" sx={{ py: 2, color: "#64748b", fontWeight: 700 }}>
                                                -
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Box>
                )}
            </DialogContent>

            {/* ============================================================== */}
            {/* POPUP MODAL: INWARD DETAILED VIEW WITH STAFF INVOLVED         */}
            {/* ============================================================== */}
            <Dialog
                open={Boolean(selectedInwardRow)}
                onClose={() => setSelectedInwardRow(null)}
                maxWidth="lg"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: 2.5,
                        boxShadow: "0 25px 50px -12px rgba(15, 23, 42, 0.25)",
                        bgcolor: "#ffffff",
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                    },
                }}
            >
                {selectedInwardRow && (
                    <React.Fragment>
                        <DialogTitle
                            sx={{
                                px: 3,
                                py: 1.8,
                                bgcolor: "#f8fafc",
                                borderBottom: "1px solid #e2e8f0",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                            }}
                        >
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                                <Box
                                    sx={{
                                        width: 38,
                                        height: 38,
                                        borderRadius: 2,
                                        bgcolor: "#eff6ff",
                                        border: "1px solid #bfdbfe",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        color: "#1e3a8a",
                                    }}
                                >
                                    <LocalShippingOutlinedIcon sx={{ fontSize: 20 }} />
                                </Box>
                                <Box>
                                    <Typography sx={{ fontSize: "0.96rem", fontWeight: 800, color: "#1e3a8a", lineHeight: 1.2 }}>
                                        Inward Delivery Details
                                    </Typography>
                                    <Typography sx={{ fontSize: "0.74rem", color: "#64748b", mt: 0.5 }}>
                                        Voucher No: <strong style={{ color: "#1e3a8a" }}>{selectedInwardRow.vouNo}</strong> • Date: <strong>{selectedInwardRow.entryDate}</strong> • Retailer: <strong>{selectedInwardRow.retailerName}</strong>
                                    </Typography>
                                </Box>
                            </Box>

                            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                {displayInwards.length > 1 && (
                                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, bgcolor: "#ffffff", p: 0.3, borderRadius: 1.5, border: "1px solid #cbd5e1" }}>
                                        <IconButton
                                            size="small"
                                            disabled={displayInwards.findIndex(r => r.sNo === selectedInwardRow.sNo) <= 0}
                                            onClick={() => {
                                                const curIdx = displayInwards.findIndex(r => r.sNo === selectedInwardRow.sNo);
                                                if (curIdx > 0) setSelectedInwardRow(displayInwards[curIdx - 1]);
                                            }}
                                            sx={{ p: 0.2 }}
                                            title="Previous Inward Record"
                                        >
                                            <ChevronLeftIcon fontSize="small" />
                                        </IconButton>
                                        <Typography sx={{ fontSize: "0.72rem", fontWeight: 800, color: "#1e3a8a", px: 0.6 }}>
                                            Inward {displayInwards.findIndex(r => r.sNo === selectedInwardRow.sNo) + 1} of {displayInwards.length}
                                        </Typography>
                                        <IconButton
                                            size="small"
                                            disabled={displayInwards.findIndex(r => r.sNo === selectedInwardRow.sNo) >= displayInwards.length - 1}
                                            onClick={() => {
                                                const curIdx = displayInwards.findIndex(r => r.sNo === selectedInwardRow.sNo);
                                                if (curIdx < displayInwards.length - 1) setSelectedInwardRow(displayInwards[curIdx + 1]);
                                            }}
                                            sx={{ p: 0.2 }}
                                            title="Next Inward Record"
                                        >
                                            <ChevronRightIcon fontSize="small" />
                                        </IconButton>
                                    </Box>
                                )}
                                <IconButton
                                    size="small"
                                    onClick={() => setSelectedInwardRow(null)}
                                    sx={{
                                        color: "#64748b",
                                        "&:hover": { bgcolor: "#fee2e2", color: "#b91c1c" },
                                    }}
                                >
                                    <CloseIcon fontSize="small" />
                                </IconButton>
                            </Box>
                        </DialogTitle>

                        <DialogContent sx={{ p: 2.5, pt: "24px !important", bgcolor: "#ffffff", overflow: "hidden", display: "flex", flexDirection: "column" }}>
                            {/* Side-by-side: Detailed Attributes Table (Left) + Staff Involved Companion Table (Right) */}
                            <Box sx={{ mt: 1, display: "flex", gap: 2.5, alignItems: "stretch", width: "100%", flexDirection: { xs: "column", md: "row" } }}>
                                {/* Left: Detailed Attributes Table */}
                                <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                                    <Paper elevation={0} sx={{ p: 2.5, border: "1px solid #e2e8f0", borderRadius: 2, bgcolor: "#f8fafc", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                                        <Box>
                                            <Typography sx={{ fontSize: "0.74rem", fontWeight: 800, color: "#1e3a8a", textTransform: "uppercase", letterSpacing: "0.04em", mb: 1.5 }}>
                                                Detailed Attributes
                                            </Typography>
                                            <Grid container spacing={1.5}>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Entry Date</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{selectedInwardRow.entryDate}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Voucher No & Type</Typography>
                                                    <Typography
                                                        sx={{
                                                            fontSize: "0.78rem",
                                                            color: "#1e3a8a",
                                                            fontWeight: 700,
                                                            display: "-webkit-box",
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: "vertical",
                                                            overflow: "hidden",
                                                            lineHeight: 1.25,
                                                            wordBreak: "break-word",
                                                        }}
                                                        title={`${selectedInwardRow.vouNo} (${selectedInwardRow.vouType})`}
                                                    >
                                                        {selectedInwardRow.vouNo} ({selectedInwardRow.vouType})
                                                    </Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Retailer Name</Typography>
                                                    <Typography
                                                        sx={{
                                                            fontSize: "0.78rem",
                                                            color: "#0f172a",
                                                            fontWeight: 700,
                                                            display: "-webkit-box",
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: "vertical",
                                                            overflow: "hidden",
                                                            lineHeight: 1.25,
                                                            wordBreak: "break-word",
                                                        }}
                                                        title={selectedInwardRow.retailerName}
                                                    >
                                                        {selectedInwardRow.retailerName}
                                                    </Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Vehicle Number</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{selectedInwardRow.vehicleNo}</Typography>
                                                </Grid>

                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Stock Item</Typography>
                                                    <Typography
                                                        sx={{
                                                            fontSize: "0.78rem",
                                                            color: "#0f172a",
                                                            fontWeight: 700,
                                                            display: "-webkit-box",
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: "vertical",
                                                            overflow: "hidden",
                                                            lineHeight: 1.25,
                                                            wordBreak: "break-word",
                                                        }}
                                                        title={selectedInwardRow.stockItem}
                                                    >
                                                        {selectedInwardRow.stockItem}
                                                    </Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Stock Group</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#1e3a8a", fontWeight: 700 }}>{selectedInwardRow.stockGroup}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Batch Number</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{selectedInwardRow.batch}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Arrived Quantity</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#15803d", fontWeight: 800 }}>{selectedInwardRow.qty}</Typography>
                                                </Grid>

                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Rate</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{selectedInwardRow.rate}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Total Amount</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#15803d", fontWeight: 800 }}>{selectedInwardRow.amount}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>From Location</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#1e3a8a", fontWeight: 700 }}>{selectedInwardRow.fromGodown}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>To Location (Godown)</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#059669", fontWeight: 700 }}>{selectedInwardRow.toGodown}</Typography>
                                                </Grid>

                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Trip Time (Start - End)</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>
                                                        {selectedInwardRow.startTime !== "-" || selectedInwardRow.endTime !== "-" ? `${selectedInwardRow.startTime} - ${selectedInwardRow.endTime}` : "-"}
                                                    </Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Trip Distance (Start - End)</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>
                                                        {selectedInwardRow.startKms !== "-" || selectedInwardRow.endKms !== "-" ? `${selectedInwardRow.startKms} - ${selectedInwardRow.endKms} km` : "-"}
                                                    </Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Bal PO Tonnage</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#c2410c", fontWeight: 700 }}>{selectedInwardRow.balPurOrderTonnage}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Staff Involved</Typography>
                                                    <Typography
                                                        sx={{
                                                            fontSize: "0.78rem",
                                                            color: "#0f172a",
                                                            fontWeight: 700,
                                                            display: "-webkit-box",
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: "vertical",
                                                            overflow: "hidden",
                                                            lineHeight: 1.25,
                                                            wordBreak: "break-word",
                                                        }}
                                                    >
                                                        {(() => {
                                                            const rowTripId = resolveInwardTripId(selectedInwardRow);
                                                            const liveArrival = rowTripId ? tripArrivalMap[rowTripId] : null;
                                                            if (liveArrival?.staffDetails && liveArrival.staffDetails.length > 0) {
                                                                return liveArrival.staffDetails.map(s => s.Cost_Center_Name).filter(Boolean).join(", ");
                                                            }
                                                            return selectedInwardRow.staffInvolved;
                                                        })()}
                                                    </Typography>
                                                </Grid>
                                            </Grid>
                                        </Box>

                                        {/* Narration footer below attributes */}
                                        <Box sx={{ mt: 1.5, pt: 1, borderTop: "1px dashed #cbd5e1", display: "flex", alignItems: "center", gap: 0.8 }}>
                                            <Typography sx={{ color: "#2563eb", fontWeight: 900, fontSize: "0.85rem", lineHeight: 1 }}>*</Typography>
                                            <Typography sx={{ fontSize: "0.73rem", color: "#475569", fontStyle: "italic", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={selectedInwardRow.narr || "-"}>
                                                <strong style={{ fontStyle: "normal", color: "#1e3a8a" }}>Narration:</strong> {selectedInwardRow.narr || "-"}
                                            </Typography>
                                        </Box>
                                    </Paper>
                                </Box>

                                {/* Right: Staff Involved Table Companion Card */}
                                <Box sx={{ width: { xs: "100%", md: 320 }, flexShrink: 0, display: "flex" }}>
                                    {renderStaffInvolvedCard(
                                        `Staff Involved${loadingTripArrival ? " (Loading...)" : ""}`,
                                        getInwardStaffList(selectedInwardRow)
                                    )}
                                </Box>
                            </Box>
                        </DialogContent>
                    </React.Fragment>
                )}
            </Dialog>

            {/* ============================================================== */}
            {/* POPUP MODAL: PURCHASE INVOICE DETAILED VIEW WITH STAFF         */}
            {/* ============================================================== */}
            <Dialog
                open={Boolean(selectedInvoiceRow)}
                onClose={() => setSelectedInvoiceRow(null)}
                maxWidth="lg"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: 2.5,
                        boxShadow: "0 25px 50px -12px rgba(15, 23, 42, 0.25)",
                        bgcolor: "#ffffff",
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                    },
                }}
            >
                {selectedInvoiceRow && (
                    <React.Fragment>
                        <DialogTitle
                            sx={{
                                px: 3,
                                py: 1.8,
                                bgcolor: "#f8fafc",
                                borderBottom: "1px solid #e2e8f0",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                            }}
                        >
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                                <Box
                                    sx={{
                                        width: 38,
                                        height: 38,
                                        borderRadius: 2,
                                        bgcolor: "#f5f3ff",
                                        border: "1px solid #ddd6fe",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        color: "#6d28d9",
                                    }}
                                >
                                    <ReceiptLongOutlinedIcon sx={{ fontSize: 20 }} />
                                </Box>
                                <Box>
                                    <Typography sx={{ fontSize: "0.96rem", fontWeight: 800, color: "#1e3a8a", lineHeight: 1.2 }}>
                                        Purchase Invoice Details
                                    </Typography>
                                    <Typography sx={{ fontSize: "0.74rem", color: "#64748b", mt: 0.5 }}>
                                        Invoice No: <strong style={{ color: "#1e3a8a" }}>{selectedInvoiceRow.vouNo}</strong> • Entry Date: <strong>{selectedInvoiceRow.entryDate}</strong> • Party: <strong>{selectedInvoiceRow.partyName}</strong>
                                    </Typography>
                                </Box>
                            </Box>

                            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                {displayInvoices.length > 1 && (
                                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, bgcolor: "#ffffff", p: 0.3, borderRadius: 1.5, border: "1px solid #cbd5e1" }}>
                                        <IconButton
                                            size="small"
                                            disabled={displayInvoices.findIndex(r => r.sNo === selectedInvoiceRow.sNo) <= 0}
                                            onClick={() => {
                                                const curIdx = displayInvoices.findIndex(r => r.sNo === selectedInvoiceRow.sNo);
                                                if (curIdx > 0) setSelectedInvoiceRow(displayInvoices[curIdx - 1]);
                                            }}
                                            sx={{ p: 0.2 }}
                                            title="Previous Invoice Record"
                                        >
                                            <ChevronLeftIcon fontSize="small" />
                                        </IconButton>
                                        <Typography sx={{ fontSize: "0.72rem", fontWeight: 800, color: "#1e3a8a", px: 0.6 }}>
                                            Invoice {displayInvoices.findIndex(r => r.sNo === selectedInvoiceRow.sNo) + 1} of {displayInvoices.length}
                                        </Typography>
                                        <IconButton
                                            size="small"
                                            disabled={displayInvoices.findIndex(r => r.sNo === selectedInvoiceRow.sNo) >= displayInvoices.length - 1}
                                            onClick={() => {
                                                const curIdx = displayInvoices.findIndex(r => r.sNo === selectedInvoiceRow.sNo);
                                                if (curIdx < displayInvoices.length - 1) setSelectedInvoiceRow(displayInvoices[curIdx + 1]);
                                            }}
                                            sx={{ p: 0.2 }}
                                            title="Next Invoice Record"
                                        >
                                            <ChevronRightIcon fontSize="small" />
                                        </IconButton>
                                    </Box>
                                )}
                                <IconButton
                                    size="small"
                                    onClick={() => setSelectedInvoiceRow(null)}
                                    sx={{
                                        color: "#64748b",
                                        "&:hover": { bgcolor: "#fee2e2", color: "#b91c1c" },
                                    }}
                                >
                                    <CloseIcon fontSize="small" />
                                </IconButton>
                            </Box>
                        </DialogTitle>

                        <DialogContent sx={{ p: 2.5, pt: "24px !important", bgcolor: "#ffffff", overflow: "hidden", display: "flex", flexDirection: "column" }}>
                            {/* Side-by-side: Detailed Attributes Table (Left) + Staff Involved Companion Table (Right) */}
                            <Box sx={{ mt: 1, display: "flex", gap: 2.5, alignItems: "stretch", width: "100%", flexDirection: { xs: "column", md: "row" } }}>
                                {/* Left: Detailed Attributes Table */}
                                <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                                    <Paper elevation={0} sx={{ p: 2.5, border: "1px solid #e2e8f0", borderRadius: 2, bgcolor: "#f8fafc", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                                        <Box>
                                            <Typography sx={{ fontSize: "0.74rem", fontWeight: 800, color: "#1e3a8a", textTransform: "uppercase", letterSpacing: "0.04em", mb: 1.5 }}>
                                                Detailed Attributes
                                            </Typography>
                                            <Grid container spacing={1.5}>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Entry Date</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{selectedInvoiceRow.entryDate}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Bill Date</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#0284c7", fontWeight: 700 }}>{selectedInvoiceRow.billDate}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Invoice (Voucher) No</Typography>
                                                    <Typography
                                                        sx={{
                                                            fontSize: "0.78rem",
                                                            color: "#1e3a8a",
                                                            fontWeight: 700,
                                                            display: "-webkit-box",
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: "vertical",
                                                            overflow: "hidden",
                                                            lineHeight: 1.25,
                                                            wordBreak: "break-word",
                                                        }}
                                                        title={selectedInvoiceRow.vouNo}
                                                    >
                                                        {selectedInvoiceRow.vouNo}
                                                    </Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Reference No</Typography>
                                                    <Typography
                                                        sx={{
                                                            fontSize: "0.78rem",
                                                            color: "#0f172a",
                                                            fontWeight: 700,
                                                            display: "-webkit-box",
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: "vertical",
                                                            overflow: "hidden",
                                                            lineHeight: 1.25,
                                                            wordBreak: "break-word",
                                                        }}
                                                        title={selectedInvoiceRow.refNo}
                                                    >
                                                        {selectedInvoiceRow.refNo}
                                                    </Typography>
                                                </Grid>

                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Party / Vendor</Typography>
                                                    <Typography
                                                        sx={{
                                                            fontSize: "0.78rem",
                                                            color: "#0f172a",
                                                            fontWeight: 700,
                                                            display: "-webkit-box",
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: "vertical",
                                                            overflow: "hidden",
                                                            lineHeight: 1.25,
                                                            wordBreak: "break-word",
                                                        }}
                                                        title={selectedInvoiceRow.partyName}
                                                    >
                                                        {selectedInvoiceRow.partyName}
                                                    </Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Stock Item</Typography>
                                                    <Typography
                                                        sx={{
                                                            fontSize: "0.78rem",
                                                            color: "#0f172a",
                                                            fontWeight: 700,
                                                            display: "-webkit-box",
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: "vertical",
                                                            overflow: "hidden",
                                                            lineHeight: 1.25,
                                                            wordBreak: "break-word",
                                                        }}
                                                        title={selectedInvoiceRow.stockItemName}
                                                    >
                                                        {selectedInvoiceRow.stockItemName}
                                                    </Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Stock Group</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#1e3a8a", fontWeight: 700 }}>{selectedInvoiceRow.stockGroup}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Godown & Batch</Typography>
                                                    <Typography
                                                        sx={{
                                                            fontSize: "0.78rem",
                                                            color: "#0f172a",
                                                            fontWeight: 700,
                                                            display: "-webkit-box",
                                                            WebkitLineClamp: 2,
                                                            WebkitBoxOrient: "vertical",
                                                            overflow: "hidden",
                                                            lineHeight: 1.25,
                                                            wordBreak: "break-word",
                                                        }}
                                                        title={`${selectedInvoiceRow.godown} (${selectedInvoiceRow.batch})`}
                                                    >
                                                        {selectedInvoiceRow.godown} ({selectedInvoiceRow.batch})
                                                    </Typography>
                                                </Grid>

                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Billed Quantity</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{selectedInvoiceRow.billQty}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Actual Quantity</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#15803d", fontWeight: 700 }}>{selectedInvoiceRow.actQty}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Rate</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{selectedInvoiceRow.rate}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Discount</Typography>
                                                    <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{selectedInvoiceRow.discount}</Typography>
                                                </Grid>

                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Total Invoice Amount</Typography>
                                                    <Typography sx={{ fontSize: "0.82rem", color: "#15803d", fontWeight: 900 }}>{selectedInvoiceRow.totalAmount}</Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Taxes (CGST / SGST / IGST)</Typography>
                                                    <Typography sx={{ fontSize: "0.74rem", color: "#0f172a", fontWeight: 700 }}>
                                                        {selectedInvoiceRow.cgst} / {selectedInvoiceRow.sgst} / {selectedInvoiceRow.igst}
                                                    </Typography>
                                                </Grid>
                                                <Grid item xs={6} sm={3}>
                                                    <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Expenses & Round Off</Typography>
                                                    <Typography sx={{ fontSize: "0.74rem", color: "#0f172a", fontWeight: 700 }}>
                                                        {selectedInvoiceRow.expenses} / {selectedInvoiceRow.roundOff}
                                                    </Typography>
                                                </Grid>
                                            </Grid>
                                        </Box>

                                        {/* Narration footer below attributes */}
                                        <Box sx={{ mt: 1.5, pt: 1, borderTop: "1px dashed #cbd5e1", display: "flex", alignItems: "center", gap: 0.8 }}>
                                            <Typography sx={{ color: "#2563eb", fontWeight: 900, fontSize: "0.85rem", lineHeight: 1 }}>*</Typography>
                                            <Typography sx={{ fontSize: "0.73rem", color: "#475569", fontStyle: "italic", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={selectedInvoiceRow.narr || "-"}>
                                                <strong style={{ fontStyle: "normal", color: "#1e3a8a" }}>Narration:</strong> {selectedInvoiceRow.narr || "-"}
                                            </Typography>
                                        </Box>
                                    </Paper>
                                </Box>

                                {/* Right: Staff Involved Table Companion Card */}
                                <Box sx={{ width: { xs: "100%", md: 320 }, flexShrink: 0, display: "flex" }}>
                                    {renderStaffInvolvedCard(
                                        `Staff Involved${loadingPurchaseInvoice ? " (Loading...)" : ""}`,
                                        getInvoiceStaffList(selectedInvoiceRow)
                                    )}
                                </Box>
                            </Box>
                        </DialogContent>
                    </React.Fragment>
                )}
            </Dialog>

            {/* ============================================================== */}
            {/* POPUP MODAL: PAYMENT / JOURNAL DETAILED VIEW WITH COMPANION   */}
            {/* ============================================================== */}
            <Dialog
                open={Boolean(selectedPaymentRow)}
                onClose={() => setSelectedPaymentRow(null)}
                maxWidth="lg"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: 2.5,
                        boxShadow: "0 25px 50px -12px rgba(15, 23, 42, 0.25)",
                        bgcolor: "#ffffff",
                        overflow: "hidden",
                        display: "flex",
                        flexDirection: "column",
                    },
                }}
            >
                {selectedPaymentRow && (() => {
                    const payTransId = String(selectedPaymentRow.Trans_Id || selectedPaymentRow.transId || selectedPaymentRow.pay_id || "").trim();
                    const isJournal = String(selectedPaymentRow.Particulars || selectedPaymentRow.vouType || "").toUpperCase().includes("JOURNAL");

                    const jLive = isJournal && payTransId ? journalDetailsMap[payTransId] : null;
                    const pLive = !isJournal && payTransId ? paymentDetailsMap[payTransId] : null;

                    const jHead = jLive?.headerData?.[0];
                    const pHead = pLive?.headerData?.[0];

                    const modalTitle = isJournal ? "Journal Voucher Details" : "Payment Voucher Details";
                    const voucherNo = jHead?.JournalVoucherNo || pHead?.payment_invoice_no || selectedPaymentRow.vouNo || "-";
                    const entryDate = jHead?.JournalDate ? formatDisplayDate(jHead.JournalDate) : (pHead?.payment_date ? formatDisplayDate(pHead.payment_date) : selectedPaymentRow.entryDate);
                    const party = pHead?.debit_ledger_name || selectedPaymentRow.purPartyName || retailerName || "-";
                    const voucherType = jHead?.voucher_name || pHead?.voucher_name || selectedPaymentRow.vouType || (isJournal ? "ON_Journal SM" : "ON_Payment SM");
                    const narration = jHead?.Narration || pHead?.remarks || selectedPaymentRow.narration || "-";

                    // Extract actual credit ledger / account name(s) from API
                    const journalCreditAccounts = jLive?.lineData
                        ? jLive.lineData
                            .filter((l: any) => String(l.DrCr || "").toUpperCase() === "CR")
                            .map((l: any) => l.AccountGet)
                            .filter(Boolean)
                        : [];
                    const creditLedgerDisplay = pHead?.credit_ledger_name ||
                        (journalCreditAccounts.length > 0 ? Array.from(new Set(journalCreditAccounts)).join(", ") : (jHead?.Credit_Ledger || "-"));

                    return (
                        <React.Fragment>
                            <DialogTitle
                                sx={{
                                    px: 3,
                                    py: 1.8,
                                    bgcolor: "#f8fafc",
                                    borderBottom: "1px solid #e2e8f0",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                }}
                            >
                                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                                    <Box
                                        sx={{
                                            width: 38,
                                            height: 38,
                                            borderRadius: 2,
                                            bgcolor: isJournal ? "#fdf2f8" : "#faf5ff",
                                            border: `1px solid ${isJournal ? "#fbcfe8" : "#e9d5ff"}`,
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                            color: isJournal ? "#db2777" : "#7e22ce",
                                        }}
                                    >
                                        <PaymentOutlinedIcon sx={{ fontSize: 20 }} />
                                    </Box>
                                    <Box>
                                        <Typography sx={{ fontSize: "0.96rem", fontWeight: 800, color: "#1e3a8a", lineHeight: 1.2 }}>
                                            {modalTitle}
                                        </Typography>
                                        <Typography sx={{ fontSize: "0.74rem", color: "#64748b", mt: 0.5 }}>
                                            Voucher No: <strong style={{ color: "#1e3a8a" }}>{voucherNo}</strong> • Date: <strong>{entryDate}</strong> • Party: <strong>{party}</strong>
                                        </Typography>
                                    </Box>
                                </Box>

                                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                    {displayPayments.length > 1 && (
                                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, bgcolor: "#ffffff", p: 0.3, borderRadius: 1.5, border: "1px solid #cbd5e1" }}>
                                            <IconButton
                                                size="small"
                                                disabled={displayPayments.findIndex(r => r.sNo === selectedPaymentRow.sNo) <= 0}
                                                onClick={() => {
                                                    const curIdx = displayPayments.findIndex(r => r.sNo === selectedPaymentRow.sNo);
                                                    if (curIdx > 0) setSelectedPaymentRow(displayPayments[curIdx - 1]);
                                                }}
                                                sx={{ p: 0.2 }}
                                                title="Previous Payment Record"
                                            >
                                                <ChevronLeftIcon fontSize="small" />
                                            </IconButton>
                                            <Typography sx={{ fontSize: "0.72rem", fontWeight: 800, color: "#1e3a8a", px: 0.6 }}>
                                                {displayPayments.findIndex(r => r.sNo === selectedPaymentRow.sNo) + 1} of {displayPayments.length}
                                            </Typography>
                                            <IconButton
                                                size="small"
                                                disabled={displayPayments.findIndex(r => r.sNo === selectedPaymentRow.sNo) >= displayPayments.length - 1}
                                                onClick={() => {
                                                    const curIdx = displayPayments.findIndex(r => r.sNo === selectedPaymentRow.sNo);
                                                    if (curIdx < displayPayments.length - 1) setSelectedPaymentRow(displayPayments[curIdx + 1]);
                                                }}
                                                sx={{ p: 0.2 }}
                                                title="Next Payment Record"
                                            >
                                                <ChevronRightIcon fontSize="small" />
                                            </IconButton>
                                        </Box>
                                    )}
                                    <IconButton
                                        size="small"
                                        onClick={() => setSelectedPaymentRow(null)}
                                        sx={{
                                            color: "#64748b",
                                            "&:hover": { bgcolor: "#fee2e2", color: "#b91c1c" },
                                        }}
                                    >
                                        <CloseIcon fontSize="small" />
                                    </IconButton>
                                </Box>
                            </DialogTitle>

                            <DialogContent sx={{ p: 2.5, pt: "24px !important", bgcolor: "#ffffff", overflow: "hidden", display: "flex", flexDirection: "column" }}>
                                <Box sx={{ mt: 1, display: "flex", gap: 2.5, alignItems: "stretch", width: "100%", flexDirection: { xs: "column", md: "row" } }}>
                                    {/* Left: Detailed Attributes Table */}
                                    <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                                        <Paper elevation={0} sx={{ p: 2.5, border: "1px solid #e2e8f0", borderRadius: 2, bgcolor: "#f8fafc", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                                            <Box>
                                                <Typography sx={{ fontSize: "0.74rem", fontWeight: 800, color: "#1e3a8a", textTransform: "uppercase", letterSpacing: "0.04em", mb: 1.5 }}>
                                                    {isJournal ? "Journal Attributes" : "Payment Attributes"}
                                                </Typography>
                                                <Grid container spacing={1.5}>
                                                    <Grid item xs={6} sm={3}>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Voucher No</Typography>
                                                        <Typography sx={{ fontSize: "0.78rem", color: "#1e3a8a", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={voucherNo}>
                                                            {voucherNo}
                                                        </Typography>
                                                    </Grid>
                                                    <Grid item xs={6} sm={3}>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Voucher Date</Typography>
                                                        <Typography sx={{ fontSize: "0.78rem", color: "#0284c7", fontWeight: 700 }}>{entryDate}</Typography>
                                                    </Grid>
                                                    <Grid item xs={6} sm={3}>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Voucher Type</Typography>
                                                        <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{voucherType}</Typography>
                                                    </Grid>
                                                    <Grid item xs={6} sm={3}>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Particulars</Typography>
                                                        <Typography sx={{ fontSize: "0.78rem", color: "#7e22ce", fontWeight: 700 }}>
                                                            {selectedPaymentRow.Particulars || (isJournal ? "JOURNAL" : "PAYMENT")}
                                                        </Typography>
                                                    </Grid>

                                                    <Grid item xs={6} sm={3}>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Debit Party / Account</Typography>
                                                        <Typography
                                                            sx={{
                                                                fontSize: "0.78rem",
                                                                color: "#0f172a",
                                                                fontWeight: 700,
                                                                display: "-webkit-box",
                                                                WebkitLineClamp: 2,
                                                                WebkitBoxOrient: "vertical",
                                                                overflow: "hidden",
                                                                lineHeight: 1.25,
                                                                wordBreak: "break-word",
                                                            }}
                                                            title={party}
                                                        >
                                                            {party}
                                                        </Typography>
                                                    </Grid>
                                                    <Grid item xs={6} sm={3}>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Credit Ledger / Account</Typography>
                                                        <Typography
                                                            sx={{
                                                                fontSize: "0.78rem",
                                                                color: "#0f172a",
                                                                fontWeight: 700,
                                                                display: "-webkit-box",
                                                                WebkitLineClamp: 2,
                                                                WebkitBoxOrient: "vertical",
                                                                overflow: "hidden",
                                                                lineHeight: 1.25,
                                                                wordBreak: "break-word",
                                                            }}
                                                            title={creditLedgerDisplay}
                                                        >
                                                            {creditLedgerDisplay}
                                                        </Typography>
                                                    </Grid>
                                                    <Grid item xs={6} sm={3}>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Transaction Amount</Typography>
                                                        <Typography sx={{ fontSize: "0.82rem", color: "#15803d", fontWeight: 900 }}>
                                                            {selectedPaymentRow.paidAmt}
                                                        </Typography>
                                                    </Grid>
                                                    <Grid item xs={6} sm={3}>
                                                        <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Created By</Typography>
                                                        <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>
                                                            {jHead?.Created_By || pHead?.Created_By || "ADMIN"}
                                                        </Typography>
                                                    </Grid>

                                                    {/* If Journal, show extra Reference dataset information */}
                                                    {isJournal && jLive?.referenceData && jLive.referenceData.length > 0 && (
                                                        <React.Fragment>
                                                            <Grid item xs={6} sm={3}>
                                                                <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Reference Purchase No</Typography>
                                                                <Typography sx={{ fontSize: "0.78rem", color: "#1e3a8a", fontWeight: 700 }}>{jLive.referenceData[0]?.RefNo || "-"}</Typography>
                                                            </Grid>
                                                            <Grid item xs={6} sm={3}>
                                                                <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Bill Reference No</Typography>
                                                                <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{jLive.referenceData[0]?.BillRefNo || "-"}</Typography>
                                                            </Grid>
                                                            <Grid item xs={6} sm={3}>
                                                                <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Reference Type</Typography>
                                                                <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{jLive.referenceData[0]?.RefType || "PURCHASE"}</Typography>
                                                            </Grid>
                                                            <Grid item xs={6} sm={3}>
                                                                <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Reference Amount</Typography>
                                                                <Typography sx={{ fontSize: "0.78rem", color: "#15803d", fontWeight: 800 }}>{formatCurrency(jLive.referenceData[0]?.Amount || 0)}</Typography>
                                                            </Grid>
                                                        </React.Fragment>
                                                    )}

                                                    {/* If Payment, show reference bill info */}
                                                    {!isJournal && pLive?.referenceData && pLive.referenceData.length > 0 && (
                                                        <React.Fragment>
                                                            <Grid item xs={6} sm={3}>
                                                                <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Against Bill Name</Typography>
                                                                <Typography sx={{ fontSize: "0.78rem", color: "#1e3a8a", fontWeight: 700 }}>{pLive.referenceData[0]?.bill_name || "-"}</Typography>
                                                            </Grid>
                                                            <Grid item xs={6} sm={3}>
                                                                <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Bill Ref No</Typography>
                                                                <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{pLive.referenceData[0]?.bill_ref_number || "-"}</Typography>
                                                            </Grid>
                                                            <Grid item xs={6} sm={3}>
                                                                <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Total Bill Amount</Typography>
                                                                <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{formatCurrency(pLive.referenceData[0]?.bill_amount || 0)}</Typography>
                                                            </Grid>
                                                            <Grid item xs={6} sm={3}>
                                                                <Typography sx={{ fontSize: "0.68rem", color: "#64748b", fontWeight: 600 }}>Payment Mode</Typography>
                                                                <Typography sx={{ fontSize: "0.78rem", color: "#0f172a", fontWeight: 700 }}>{pHead?.transaction_type || "e-Fund Transfer"}</Typography>
                                                            </Grid>
                                                        </React.Fragment>
                                                    )}
                                                </Grid>
                                            </Box>

                                            {/* Narration footer below attributes */}
                                            <Box sx={{ mt: 1.5, pt: 1, borderTop: "1px dashed #cbd5e1", display: "flex", alignItems: "center", gap: 0.8 }}>
                                                <Typography sx={{ color: "#2563eb", fontWeight: 900, fontSize: "0.85rem", lineHeight: 1 }}>*</Typography>
                                                <Typography sx={{ fontSize: "0.73rem", color: "#475569", fontStyle: "italic", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={narration}>
                                                    <strong style={{ fontStyle: "normal", color: "#1e3a8a" }}>Narration:</strong> {narration}
                                                </Typography>
                                            </Box>
                                        </Paper>
                                    </Box>

                                    {/* Right: Staff Involved Table Companion Card */}
                                    <Box sx={{ width: { xs: "100%", md: 320 }, flexShrink: 0, display: "flex" }}>
                                        {renderStaffInvolvedCard(
                                            `Staff Involved${loadingPaymentOrJournal ? " (Loading...)" : ""}`,
                                            getPaymentStaffList(selectedPaymentRow)
                                        )}
                                    </Box>
                                </Box>
                            </DialogContent>
                        </React.Fragment>
                    );
                })()}
            </Dialog>

        </Dialog>
    );
};

export default PurchaseTransactionDetailsDialog;
