import axios from "axios";
import dayjs from "dayjs";
import { getBaseURL } from "../config/portalBaseURL";

export interface TripDetailApiItem {
    ST_Inv_Id: string | number;
    Branch_Id?: number;
    Inv_no?: string;
    Trip_No?: string | number | null;
    Stock_Journal_date?: string;
    Month_No?: number;
    Invoice_Month?: string;
    Invoice_Year?: number;
    Month_Year?: string;
    Bill_type?: string;
    Stock_Journal_Voucher_type?: string;
    Invoice_no?: string;
    Narration?: string;
    Vehicle_No?: string;
    StartTime?: string | null;
    EndTime?: string | null;
    Trip_ST_KM?: string | number | null;
    Trip_EN_KM?: string | number | null;
    Trip_Tot_Kms?: string | number | null;
    Product_Id?: number | string;
    Product_Name?: string;
    Godown_Id?: string | number;
    Batch_No?: string;
    HSN_Code?: string | number | null;
    Qty?: number | string;
    Act_Qty?: number | string;
    Rate?: number | string;
    Amt?: number | string;
    Unit?: string;
    Trans_Id?: string | number;
    Godown_Name?: string;
    Created_on?: number | string;
    Created_By?: string;
    [key: string]: any;
}

export interface TripStaffApiItem {
    Trans_Id: string | number;
    Cost_Center_Name?: string | null;
    Cost_Category?: string | null;
    Cost_Category_Allias?: string | null;
    [key: string]: any;
}

export interface TripDetailedDatasets {
    TripDetails: TripDetailApiItem[];
    StaffInfo: TripStaffApiItem[];
}

export interface TripAbstractMetrics {
    inventoryTripSheetTonnage: number;
    materialInwardsTonnage: number;
    otherGodownTonnage: number;
    salesTripSheetTonnage: number;
    totalTonnage: number;
    totalTrips: number;
    inventoryTrips: number;
    materialInwardsTrips: number;
    otherGodownTrips: number;
    salesTrips: number;
    totalItems: number;
    totalAmount: number;
    noOfStops: number | string;
    totalDistanceKm: number;
    totalStaffInvolved: number;
    totalStaffAssignments: number;
    totalDuration: string;
    totalTripCost: number | string;
    averageCostPerTonnage: number | string;
}

export interface MappedStaffMember {
    transId: string;
    staffName: string;
    category: string;
    alias: string;
    label: string;
}

export interface TripSheetExpandedRow {
    id: string;
    transId: string;
    sNo: number;
    date: string;
    invNo: string;
    type: "Sales" | "Arrival" | string;
    billType: string;
    voucherType: string;
    driverName: string;
    tripNo: string;
    staffInvolved: number;
    staffDetails: MappedStaffMember[];
    staffNames: string[];
    staffNamesDisplay: string;
    staffSummary: string;
    noOfStops: number;
    vehicleNo: string;
    totalKgs: number;
    totalActKgs: number;
    totalAmount: number;
    itemCount: number;
    startTime: string;
    endTime: string;
    duration: string;
    durationMinutes: number;
    startKms: number | string;
    endKms: number | string;
    distance: number | string;
    numericDistance: number;
    cost: number | string;
    godownName: string;
    narration: string;
    createdBy: string;
    rawItems: TripDetailApiItem[];
}

export interface DeliveryChallanItem {
    sNo: number;
    reason: string;
    party: string;
    address: string;
    item: string;
    batchNo: string;
    hsn: string;
    qty: number;
    kgs: number;
    rate: number;
    amount: number;
    unit: string;
    transferTo: string;
}

export interface DeliveryChallanData {
    challanNo: string;
    stInvId: string;
    date: string;
    billType: string;
    voucherType: string;
    reasonForTransfer: string;
    narration: string;
    vehicleNo: string;
    driverName: string;
    loadMan: string;
    tripNo: string;
    startTime: string;
    endTime: string;
    startKm: number | string;
    endKm: number | string;
    items: DeliveryChallanItem[];
    taxableValue: number;
    igst: number;
    cgst: number;
    sgst: number;
    totalTax: number;
    otherExpenses: number;
    roundOff: number;
    grandTotal: number;
    preparedBy: string;
    staffSummary: string;
}

export interface StaffLogItem {
    staffName: string;
    category: string;
    alias: string;
    startTime: string;
    endTime: string;
    duration: string;
}

export interface StaffAndAssetData {
    generalInfo: {
        date: string;
        invNo: string;
        stInvId: string;
        godownTrfOrSales: string;
        voucherType: string;
        noOfStops: number;
        totalQty: number;
        totalAmount: number;
        narration: string;
        staffInvolved: number;
        createdBy: string;
    };
    staffInfo: StaffLogItem[];
    assetsInfo: {
        vehicleNo: string;
        startTime: string;
        endTime: string;
        duration: string;
        tripNo: string;
        startKms: number | string;
        endKms: number | string;
        distance: number | string;
        tripCost: number | string;
    };
}

export interface TripwiseBuildResult {
    abstractMetrics: TripAbstractMetrics;
    expandedRows: TripSheetExpandedRow[];
    godownOptions: string[];
}

const toCleanString = (val: unknown): string => String(val ?? "").trim();

const toSafeNumber = (val: unknown): number => {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
};

const round2 = (val: number): number => Number(val.toFixed(2));

const formatApiDate = (val?: string | null): string => {
    const raw = toCleanString(val);
    if (!raw || raw.startsWith("1900-01-01")) return "-";
    const isoPart = raw.length >= 10 ? raw.slice(0, 10) : raw;
    const parsed = dayjs(isoPart);
    return parsed.isValid() ? parsed.format("DD-MM-YYYY") : raw;
};

const isValidApiTime = (val?: string | null): boolean => {
    const raw = toCleanString(val);
    if (!raw || raw.startsWith("1900-01-01")) return false;
    return dayjs(raw).isValid();
};

const formatApiTime = (val?: string | null): string => {
    if (!isValidApiTime(val)) return "-";
    return dayjs(String(val)).format("hh:mm A");
};

const formatDurationMinutes = (minutes: number): string => {
    if (!Number.isFinite(minutes) || minutes <= 0) return "-";
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hrs}:${String(mins).padStart(2, "0")}`;
};

const computeDuration = (startIso?: string | null, endIso?: string | null): { minutes: number; formatted: string } => {
    if (!isValidApiTime(startIso) || !isValidApiTime(endIso)) {
        return { minutes: 0, formatted: "-" };
    }
    const start = dayjs(String(startIso));
    const end = dayjs(String(endIso));
    const diffMins = end.diff(start, "minute");
    if (!Number.isFinite(diffMins) || diffMins <= 0) {
        return { minutes: 0, formatted: "-" };
    }
    return {
        minutes: diffMins,
        formatted: formatDurationMinutes(diffMins),
    };
};

const parseKmDisplay = (val: unknown): number | string => {
    const raw = toCleanString(val);
    if (!raw) return "-";
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return "-";
    return n;
};

const isMaterialInwardRow = (row: TripDetailApiItem): boolean => {
    const billType = toCleanString(row.Bill_type).toUpperCase();
    if (billType === "SALES") return false;
    const voucher = toCleanString(row.Stock_Journal_Voucher_type);
    const invNo = toCleanString(row.Inv_no);
    return /INW/i.test(voucher) || /^(MIA|GIA|OIA)\//i.test(invNo);
};

const extractDriverFromVehicleNo = (vehicleNo: string): string => {
    const clean = toCleanString(vehicleNo);
    if (!clean) return "";
    const parenMatch = clean.match(/\(([^)]+)\)\s*$/);
    if (parenMatch?.[1]) {
        return parenMatch[1].trim();
    }
    const slashMatch = clean.match(/\/\s*([A-Za-z.\s]+)\s*$/);
    if (slashMatch?.[1]) {
        return slashMatch[1].trim();
    }
    return "";
};

export const extractTripDetailedDatasets = (payload: any): TripDetailedDatasets => {
    const root = payload?.data && !Array.isArray(payload.data) ? payload.data : payload;
    const tripDetails = Array.isArray(root?.TripDetails) ? root.TripDetails : [];
    const staffInfo = Array.isArray(root?.StaffInfo) ? root.StaffInfo : [];
    return {
        TripDetails: tripDetails,
        StaffInfo: staffInfo,
    };
};

export const getGodownOptionsFromTripDetails = (tripDetails: TripDetailApiItem[]): string[] => {
    const set = new Set<string>();
    tripDetails.forEach((row) => {
        const g = toCleanString(row.Godown_Name);
        if (g) set.add(g);
    });
    return ["All Godown", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
};

export const buildStaffMapByTransId = (
    staffInfo: TripStaffApiItem[]
): Record<string, MappedStaffMember[]> => {
    const map: Record<string, MappedStaffMember[]> = {};
    const seenPerTrans: Record<string, Set<string>> = {};

    staffInfo.forEach((item) => {
        const transId = toCleanString(item.Trans_Id);
        const staffName = toCleanString(item.Cost_Center_Name);
        if (!transId || !staffName) return;

        const category = toCleanString(item.Cost_Category) || "Staff";
        const alias = toCleanString(item.Cost_Category_Allias);
        const dedupeKey = `${staffName.toLowerCase()}__${category.toLowerCase()}`;

        if (!seenPerTrans[transId]) {
            seenPerTrans[transId] = new Set();
        }
        if (seenPerTrans[transId].has(dedupeKey)) return;
        seenPerTrans[transId].add(dedupeKey);

        if (!map[transId]) map[transId] = [];
        map[transId].push({
            transId,
            staffName,
            category,
            alias,
            label: `${category}: ${staffName}`,
        });
    });

    return map;
};

export const buildTripwiseReportData = (
    datasets: TripDetailedDatasets,
    selectedGodown = "All Godown"
): TripwiseBuildResult => {
    const allDetails = datasets.TripDetails || [];
    const godownOptions = getGodownOptionsFromTripDetails(allDetails);

    const normalizedSelectedGodown = toCleanString(selectedGodown);
    const filteredDetails =
        !normalizedSelectedGodown || normalizedSelectedGodown === "All Godown"
            ? allDetails
            : allDetails.filter((row) => toCleanString(row.Godown_Name) === normalizedSelectedGodown);

    const staffByTransId = buildStaffMapByTransId(datasets.StaffInfo || []);

    // Group rows by trip ID (ST_Inv_Id fallback to Trans_Id)
    const tripOrder: string[] = [];
    const groupedTrips = new Map<string, TripDetailApiItem[]>();

    filteredDetails.forEach((row, idx) => {
        const tripId = toCleanString(row.ST_Inv_Id) || toCleanString(row.Trans_Id) || `row-${idx + 1}`;
        if (!groupedTrips.has(tripId)) {
            groupedTrips.set(tripId, []);
            tripOrder.push(tripId);
        }
        groupedTrips.get(tripId)!.push(row);
    });

    let materialInwardsTonnage = 0;
    let otherGodownTonnage = 0;
    let salesTripSheetTonnage = 0;

    let materialInwardsTrips = 0;
    let otherGodownTrips = 0;
    let salesTrips = 0;
    let totalAmount = 0;
    let totalDistanceKm = 0;
    let totalDurationMinutes = 0;
    let totalStaffAssignments = 0;
    const uniqueStaffNames = new Set<string>();

    const expandedRows: TripSheetExpandedRow[] = tripOrder.map((tripId, idx) => {
        const items = groupedTrips.get(tripId)!;
        const first = items[0];
        const transKey = toCleanString(first.ST_Inv_Id) || toCleanString(first.Trans_Id) || tripId;
        const billTypeRaw = toCleanString(first.Bill_type).toUpperCase();
        const isSales = billTypeRaw === "SALES" || /SALES/i.test(toCleanString(first.Stock_Journal_Voucher_type));
        const isInward = !isSales && isMaterialInwardRow(first);

        const tripQty = round2(items.reduce((sum, it) => sum + toSafeNumber(it.Qty), 0));
        const tripActQty = round2(items.reduce((sum, it) => sum + toSafeNumber(it.Act_Qty ?? it.Qty), 0));
        const tripAmt = round2(items.reduce((sum, it) => sum + toSafeNumber(it.Amt), 0));

        totalAmount += tripAmt;

        if (isSales) {
            salesTripSheetTonnage += tripQty;
            salesTrips += 1;
        } else if (isInward) {
            materialInwardsTonnage += tripQty;
            materialInwardsTrips += 1;
        } else {
            otherGodownTonnage += tripQty;
            otherGodownTrips += 1;
        }

        // Map StaffInfo via Trans_Id === ST_Inv_Id (or fallback Trans_Id)
        const mappedStaff =
            staffByTransId[toCleanString(first.ST_Inv_Id)] ||
            staffByTransId[toCleanString(first.Trans_Id)] ||
            [];

        totalStaffAssignments += mappedStaff.length;
        mappedStaff.forEach((s) => uniqueStaffNames.add(s.staffName.toUpperCase()));

        const driverFromCategory = mappedStaff.find((s) => /driver/i.test(s.category))?.staffName;
        const driverFromVehicle = extractDriverFromVehicleNo(toCleanString(first.Vehicle_No));
        const loadManNames = mappedStaff
            .filter((s) => /load\s*man/i.test(s.category))
            .map((s) => s.staffName);
        const driverName = driverFromCategory || driverFromVehicle || loadManNames[0] || "-";

        const durationInfo = computeDuration(first.StartTime, first.EndTime);
        totalDurationMinutes += durationInfo.minutes;

        const startKmVal = parseKmDisplay(first.Trip_ST_KM);
        const endKmVal = parseKmDisplay(first.Trip_EN_KM);
        const rawTotKm = toSafeNumber(first.Trip_Tot_Kms);
        let numericDistance = 0;
        let distanceDisplay: number | string = "-";

        if (rawTotKm > 0) {
            numericDistance = round2(rawTotKm);
            distanceDisplay = numericDistance;
        } else if (typeof startKmVal === "number" && typeof endKmVal === "number" && endKmVal > startKmVal) {
            numericDistance = round2(endKmVal - startKmVal);
            distanceDisplay = numericDistance;
        }
        totalDistanceKm += numericDistance;

        const godownNames = Array.from(
            new Set(items.map((it) => toCleanString(it.Godown_Name)).filter(Boolean))
        ).join(", ");

        const invNo = toCleanString(first.Inv_no) || toCleanString(first.Invoice_no) || transKey;
        const tripNo = toCleanString(first.Trip_No) || "-";
        const voucherType = toCleanString(first.Stock_Journal_Voucher_type);
        const vehicleNo = toCleanString(first.Vehicle_No) || "-";

        const uniqueRowStaffNames: string[] = [];
        const seenRowStaff = new Set<string>();
        mappedStaff.forEach((s) => {
            const norm = s.staffName.toLowerCase();
            if (!seenRowStaff.has(norm)) {
                seenRowStaff.add(norm);
                uniqueRowStaffNames.push(s.staffName);
            }
        });

        return {
            id: tripId,
            transId: transKey,
            sNo: idx + 1,
            date: formatApiDate(first.Stock_Journal_date),
            invNo,
            type: isSales ? "Sales" : billTypeRaw === "ARRIVAL" ? "Arrival" : billTypeRaw || "Journal",
            billType: billTypeRaw || "-",
            voucherType: voucherType || "-",
            driverName,
            tripNo,
            staffInvolved: mappedStaff.length,
            staffDetails: mappedStaff,
            staffNames: uniqueRowStaffNames,
            staffNamesDisplay: uniqueRowStaffNames.length > 0 ? uniqueRowStaffNames.join(", ") : "-",
            staffSummary: mappedStaff.map((s) => s.label).join(", "),
            noOfStops: items.length,
            vehicleNo,
            totalKgs: tripQty,
            totalActKgs: tripActQty,
            totalAmount: tripAmt,
            itemCount: items.length,
            startTime: formatApiTime(first.StartTime),
            endTime: formatApiTime(first.EndTime),
            duration: durationInfo.formatted,
            durationMinutes: durationInfo.minutes,
            startKms: startKmVal,
            endKms: endKmVal,
            distance: distanceDisplay,
            numericDistance,
            cost: "-",
            godownName: godownNames || "-",
            narration: toCleanString(first.Narration) || "-",
            createdBy: toCleanString(first.Created_By) || "-",
            rawItems: items,
        };
    });

    materialInwardsTonnage = round2(materialInwardsTonnage);
    otherGodownTonnage = round2(otherGodownTonnage);
    const inventoryTripSheetTonnage = round2(materialInwardsTonnage + otherGodownTonnage);
    salesTripSheetTonnage = round2(salesTripSheetTonnage);
    const totalTonnage = round2(inventoryTripSheetTonnage + salesTripSheetTonnage);

    return {
        godownOptions,
        expandedRows,
        abstractMetrics: {
            inventoryTripSheetTonnage,
            materialInwardsTonnage,
            otherGodownTonnage,
            salesTripSheetTonnage,
            totalTonnage,
            totalTrips: expandedRows.length,
            inventoryTrips: materialInwardsTrips + otherGodownTrips,
            materialInwardsTrips,
            otherGodownTrips,
            salesTrips,
            totalItems: filteredDetails.length,
            totalAmount: round2(totalAmount),
            noOfStops: filteredDetails.length,
            totalDistanceKm: round2(totalDistanceKm),
            totalStaffInvolved: uniqueStaffNames.size,
            totalStaffAssignments,
            totalDuration: totalDurationMinutes > 0 ? formatDurationMinutes(totalDurationMinutes) : "0:00",
            totalTripCost: "-",
            averageCostPerTonnage: "-",
        },
    };
};

export const buildDeliveryChallanFromTrip = (row: TripSheetExpandedRow): DeliveryChallanData => {
    const loadManList = row.staffDetails
        .filter((s) => /load\s*man/i.test(s.category))
        .map((s) => s.staffName);

    const items: DeliveryChallanItem[] = row.rawItems.map((it, idx) => {
        const qty = toSafeNumber(it.Qty);
        const kgs = toSafeNumber(it.Act_Qty ?? it.Qty);
        const rate = toSafeNumber(it.Rate);
        const amount = toSafeNumber(it.Amt);
        return {
            sNo: idx + 1,
            reason: toCleanString(it.Stock_Journal_Voucher_type) || row.voucherType,
            party: "-",
            address: "-",
            item: toCleanString(it.Product_Name) || "-",
            batchNo: toCleanString(it.Batch_No) || "-",
            hsn: toCleanString(it.HSN_Code) || "-",
            qty,
            kgs,
            rate,
            amount,
            unit: toCleanString(it.Unit) || "kg",
            transferTo: toCleanString(it.Godown_Name) || "-",
        };
    });

    const grandTotal = round2(items.reduce((sum, i) => sum + i.amount, 0));

    return {
        challanNo: row.invNo,
        stInvId: row.transId,
        date: row.date,
        billType: row.billType,
        voucherType: row.voucherType,
        reasonForTransfer: `${row.billType} / ${row.voucherType}`,
        narration: row.narration,
        vehicleNo: row.vehicleNo,
        driverName: row.driverName,
        loadMan: loadManList.length > 0 ? loadManList.join(", ") : "-",
        tripNo: row.tripNo,
        startTime: row.startTime,
        endTime: row.endTime,
        startKm: row.startKms,
        endKm: row.endKms,
        items,
        taxableValue: grandTotal,
        igst: 0,
        cgst: 0,
        sgst: 0,
        totalTax: 0,
        otherExpenses: 0,
        roundOff: 0,
        grandTotal,
        preparedBy: row.createdBy || "-",
        staffSummary: row.staffSummary || "-",
    };
};

export const buildStaffAndAssetFromTrip = (row: TripSheetExpandedRow): StaffAndAssetData => {
    return {
        generalInfo: {
            date: row.date,
            invNo: row.invNo,
            stInvId: row.transId,
            godownTrfOrSales: `${row.billType} (${row.voucherType})`,
            voucherType: row.voucherType,
            noOfStops: row.noOfStops,
            totalQty: row.totalKgs,
            totalAmount: row.totalAmount,
            narration: row.narration,
            staffInvolved: row.staffInvolved,
            createdBy: row.createdBy,
        },
        staffInfo: row.staffDetails.map((s) => ({
            staffName: s.staffName,
            category: s.category,
            alias: s.alias || "-",
            startTime: row.startTime,
            endTime: row.endTime,
            duration: row.duration,
        })),
        assetsInfo: {
            vehicleNo: row.vehicleNo,
            startTime: row.startTime,
            endTime: row.endTime,
            duration: row.duration,
            tripNo: row.tripNo,
            startKms: row.startKms,
            endKms: row.endKms,
            distance: row.distance,
            tripCost: row.cost,
        },
    };
};

export interface GodownMasterItem {
    Godown_Id: string | number;
    Godown_Name?: string | null;
    [key: string]: any;
}

export const extractGodownMasterNames = (payload: any): string[] => {
    const list = Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload)
        ? payload
        : [];
    const seen = new Set<string>();
    const names: string[] = [];

    list.forEach((item: GodownMasterItem) => {
        const name = toCleanString(item?.Godown_Name);
        if (!name) return;
        const key = name.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        names.push(name);
    });

    return names.sort((a, b) => a.localeCompare(b));
};

export const TripwiseReportService = {
    getTripDetailedReport: async (params?: {
        Fromdate?: string;
        Todate?: string;
    }): Promise<TripDetailedDatasets> => {
        const response = await axios.get<
            TripDetailedDatasets | { success?: boolean; data?: TripDetailedDatasets }
        >(`${getBaseURL()}api/reports/externalAPI/tripDetailedReport`, { params });
        return extractTripDetailedDatasets(response.data);
    },
    getGodownMaster: async (): Promise<string[]> => {
        const response = await axios.get<
            GodownMasterItem[] | { success?: boolean; data?: GodownMasterItem[] }
        >(`${getBaseURL()}api/masters/godown`);
        return extractGodownMasterNames(response.data);
    },
};
