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
    Trip_type?: string;
    Bill_type?: string;
    Stock_Journal_Voucher_type?: string;
    BillType?: string;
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
    FROM_Godown?: string;
    To_Godown?: string;
    Pack?: number | string;
    No_of_Stops?: number | string | null;
    GST?: number | string;
    CGST_P?: number | string;
    CGST?: number | string;
    SGST_P?: number | string;
    SGST?: number | string;
    IGST_P?: number | string;
    IGST?: number | string;
    ISGT_P?: number | string;
    ISGT?: number | string;
    GST_Amt?: number | string;
    Amount?: number | string;
    Bill_Qty?: number | string;
    Party_Name?: string;
    Party?: string;
    Address?: string;
    Transporter?: string;
    Do_Date?: string;
    Reason?: string;
    Created_on?: number | string;
    Created_By?: string;
    [key: string]: any;
}

export interface TripStaffApiItem {
    Id?: string | number;
    Do_Id?: string | number;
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

export interface TripOverviewMetrics {
    totalTrips: number;
    totalTonnage: number;
    totalItems: number;
    totalAmount: number;
    totalDistanceKm: number;
    totalStaffInvolved: number;
    totalStaffAssignments: number;
    totalDuration: string;
    totalTripCost: number | string;
    averageCostPerTonnage: number | string;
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
    inventoryOverview: TripOverviewMetrics;
    salesOverview: TripOverviewMetrics;
    overallOverview: TripOverviewMetrics;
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
    tripType: string;
    billType: string;
    voucherType: string;
    driverName: string;
    tripNo: string;
    staffInvolved: number;
    staffDetails: MappedStaffMember[];
    staffNames: string[];
    staffNamesDisplay: string;
    staffSummary: string;
    noOfStops: number | string;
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
    fromGodown: string;
    toGodown: string;
    narration: string;
    createdBy: string;
    rawItems: TripDetailApiItem[];
    [key: string]: any;
}

export interface DeliveryChallanItem {
    sNo: number;
    date: string;
    invNo: string;
    reason: string;
    party: string;
    address: string;
    transporter: string;
    item: string;
    batchNo: string;
    hsn: string;
    qty: number;
    actQty: number;
    billQty: number;
    kgs: number;
    rate: number;
    amount: number;
    gst: number;
    cgst: number;
    sgst: number;
    igst: number;
    gstAmt: number;
    pack: number;
    unit: string;
    fromGodown: string;
    transferTo: string;
}

export interface DeliveryChallanHsnRow {
    hsn: string;
    taxableValue: number;
    igst: number;
    cgst: number;
    sgst: number;
    totalTax: number;
}

export interface DeliveryChallanPackRow {
    packLabel: string;
    bags: number;
}

export interface DeliveryChallanData {
    isSales: boolean;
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
    hsnSummary: DeliveryChallanHsnRow[];
    packDetails: DeliveryChallanPackRow[];
    taxableValue: number;
    igst: number;
    cgst: number;
    sgst: number;
    totalTax: number;
    otherExpenses: number;
    roundOff: number;
    grandTotal: number;
    totalInWords: string;
    taxAmountInWords: string;
    preparedBy: string;
    executedBy: string;
    verifiedBy: string;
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
        noOfStops: number | string;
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
    staffCategories: string[];
}

export const TRIPWISE_STAFF_CAT_PREFIX = "cc__";

export const getTripwiseStaffCategoryColumnKey = (categoryName: string): string =>
    `${TRIPWISE_STAFF_CAT_PREFIX}${String(categoryName ?? "")
        .trim()
        .replace(/[^a-zA-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")}`;

export const isTripwiseStaffCategoryColumnKey = (key: string): boolean =>
    String(key ?? "").startsWith(TRIPWISE_STAFF_CAT_PREFIX);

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
    const tripType = toCleanString(row.Trip_type ?? row.Bill_type).toUpperCase();
    if (tripType === "SALES") return false;
    const categoryBillType = toCleanString(row.BillType);
    if (/MATERIAL\s*INWARD/i.test(categoryBillType)) return true;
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
    return ["All Godown", ...Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))];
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

    const staffCategorySet = new Set<string>();
    (datasets.StaffInfo || []).forEach((item) => {
        const name = toCleanString(item.Cost_Center_Name);
        if (!name) return;
        const cat = toCleanString(item.Cost_Category) || toCleanString(item.Cost_Category_Allias);
        if (cat) staffCategorySet.add(cat);
    });
    const staffCategories = Array.from(staffCategorySet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));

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
        const tripTypeRaw = toCleanString(first.Trip_type ?? first.Bill_type).toUpperCase();
        const billTypeCategory = toCleanString(first.BillType).toUpperCase();
        const isSales = tripTypeRaw === "SALES" || /SALES/i.test(toCleanString(first.Stock_Journal_Voucher_type));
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
        const loadManNames = Array.from(
            new Set(
                mappedStaff
                    .filter((s) => /load\s*man/i.test(s.category))
                    .map((s) => s.staffName)
                    .filter(Boolean)
            )
        );
        const driverName =
            loadManNames.length > 0
                ? loadManNames.join(", ")
                : driverFromCategory || driverFromVehicle || "-";

        const durationInfo = computeDuration(first.StartTime, first.EndTime);
        totalDurationMinutes += durationInfo.minutes;

        const startKmVal = parseKmDisplay(first.Trip_ST_KM);
        const endKmVal = parseKmDisplay(first.Trip_EN_KM);
        const rawTotKm = toSafeNumber(first.Trip_Tot_Kms);
        let numericDistance = 0;
        let distanceDisplay: number | string = "-";

        if (
            typeof startKmVal === "number" &&
            typeof endKmVal === "number" &&
            startKmVal > 0 &&
            endKmVal >= startKmVal
        ) {
            numericDistance = round2(endKmVal - startKmVal);
            distanceDisplay = numericDistance;
        } else if (rawTotKm > 0) {
            numericDistance = round2(rawTotKm);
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

        const loadManSet = new Set(loadManNames.map((n) => n.toLowerCase()));
        const uniqueRowStaffNames: string[] = [];
        const seenRowStaff = new Set<string>();
        mappedStaff.forEach((s) => {
            if (/load\s*man/i.test(s.category)) return;
            const norm = s.staffName.toLowerCase();
            if (loadManSet.has(norm) || norm === driverName.toLowerCase()) return;
            if (!seenRowStaff.has(norm)) {
                seenRowStaff.add(norm);
                uniqueRowStaffNames.push(s.staffName);
            }
        });

        const staffCategoryFields: Record<string, string> = {};
        staffCategories.forEach((cat) => {
            const matched = Array.from(
                new Set(
                    mappedStaff
                        .filter(
                            (s) =>
                                s.category.toLowerCase() === cat.toLowerCase() ||
                                s.alias.toLowerCase() === cat.toLowerCase()
                        )
                        .map((s) => s.staffName)
                        .filter(Boolean)
                )
            );
            staffCategoryFields[getTripwiseStaffCategoryColumnKey(cat)] =
                matched.length > 0 ? matched.join(", ") : "-";
        });

        const joinUniqueField = (fieldName: keyof TripDetailApiItem): string => {
            const vals = Array.from(
                new Set(items.map((it) => toCleanString(it[fieldName])).filter(Boolean))
            );
            return vals.length > 0 ? vals.join(", ") : "-";
        };

        const rawNoOfStops = items.find(
            (it) =>
                it.No_of_Stops !== null &&
                it.No_of_Stops !== undefined &&
                toCleanString(it.No_of_Stops) !== ""
        )?.No_of_Stops;
        const noOfStops: number | string =
            rawNoOfStops !== null &&
            rawNoOfStops !== undefined &&
            toCleanString(rawNoOfStops) !== ""
                ? Number.isFinite(Number(rawNoOfStops))
                    ? Number(rawNoOfStops)
                    : toCleanString(rawNoOfStops)
                : "-";

        const createdByVals = Array.from(
            new Set(
                items
                    .map((it) => toCleanString(it.Created_By ?? it.Created_by))
                    .filter(Boolean)
            )
        );

        return {
            ...first,
            ...staffCategoryFields,
            id: tripId,
            transId: transKey,
            sNo: idx + 1,
            date: formatApiDate(first.Stock_Journal_date),
            invNo,
            type: isSales ? "Sales" : tripTypeRaw === "ARRIVAL" ? "Arrival" : tripTypeRaw || "Journal",
            tripType: tripTypeRaw || "-",
            billType: billTypeCategory || "-",
            voucherType: voucherType || "-",
            driverName,
            tripNo,
            staffInvolved: mappedStaff.length,
            staffDetails: mappedStaff,
            staffNames: uniqueRowStaffNames,
            staffNamesDisplay: uniqueRowStaffNames.length > 0 ? uniqueRowStaffNames.join(", ") : "-",
            staffSummary: mappedStaff.map((s) => s.label).join(", "),
            noOfStops,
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
            fromGodown:
                joinUniqueField("FROM_Godown") !== "-"
                    ? joinUniqueField("FROM_Godown")
                    : joinUniqueField("From_Godown"),
            toGodown:
                joinUniqueField("To_Godown") !== "-"
                    ? joinUniqueField("To_Godown")
                    : joinUniqueField("TO_Godown"),
            narration: toCleanString(first.Narration) || "-",
            createdBy: createdByVals.length > 0 ? createdByVals.join(", ") : "-",
            Product_Name: joinUniqueField("Product_Name"),
            Product_Id: joinUniqueField("Product_Id"),
            HSN_Code: joinUniqueField("HSN_Code"),
            Batch_No: joinUniqueField("Batch_No"),
            Godown_Id: joinUniqueField("Godown_Id"),
            Unit: joinUniqueField("Unit"),
            Qty: tripQty,
            Act_Qty: tripActQty,
            Amt: tripAmt,
            rawItems: items,
        };
    });

    materialInwardsTonnage = round2(materialInwardsTonnage);
    otherGodownTonnage = round2(otherGodownTonnage);
    const inventoryTripSheetTonnage = round2(materialInwardsTonnage + otherGodownTonnage);
    salesTripSheetTonnage = round2(salesTripSheetTonnage);
    const totalTonnage = round2(inventoryTripSheetTonnage + salesTripSheetTonnage);

    const computeOverviewFromRows = (rows: TripSheetExpandedRow[]): TripOverviewMetrics => {
        const staffNames = new Set<string>();
        let staffAssignments = 0;
        let tonnage = 0;
        let itemsCount = 0;
        let amount = 0;
        let distance = 0;
        let durationMins = 0;

        rows.forEach((r) => {
            tonnage += toSafeNumber(r.totalKgs);
            itemsCount += toSafeNumber(r.itemCount);
            amount += toSafeNumber(r.totalAmount);
            distance += toSafeNumber(r.numericDistance);
            durationMins += toSafeNumber(r.durationMinutes);
            staffAssignments += toSafeNumber(r.staffInvolved);
            (r.staffNames || []).forEach((n) => staffNames.add(n.toUpperCase()));
        });

        return {
            totalTrips: rows.length,
            totalTonnage: round2(tonnage),
            totalItems: itemsCount,
            totalAmount: round2(amount),
            totalDistanceKm: round2(distance),
            totalStaffInvolved: staffNames.size,
            totalStaffAssignments: staffAssignments,
            totalDuration: durationMins > 0 ? formatDurationMinutes(durationMins) : "0:00",
            totalTripCost: "-",
            averageCostPerTonnage: "-",
        };
    };

    const overallOverview = computeOverviewFromRows(expandedRows);
    const inventoryOverview = computeOverviewFromRows(
        expandedRows.filter((r) => r.type !== "Sales")
    );
    const salesOverview = computeOverviewFromRows(
        expandedRows.filter((r) => r.type === "Sales")
    );

    return {
        godownOptions,
        expandedRows,
        staffCategories,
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
            inventoryOverview,
            salesOverview,
            overallOverview,
        },
    };
};

const ONES_WORDS = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
];
const TENS_WORDS = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
];

const twoDigitsToWords = (n: number): string => {
    if (n <= 0) return "";
    if (n < 20) return ONES_WORDS[n];
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    return ones > 0 ? `${TENS_WORDS[tens]} ${ONES_WORDS[ones]}` : TENS_WORDS[tens];
};

const threeDigitsToWords = (n: number): string => {
    if (n <= 0) return "";
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;
    if (hundreds > 0 && rem > 0) return `${ONES_WORDS[hundreds]} Hundred ${twoDigitsToWords(rem)}`;
    if (hundreds > 0) return `${ONES_WORDS[hundreds]} Hundred`;
    return twoDigitsToWords(rem);
};

export const numberToIndianWords = (amount: number): string => {
    const safe = Math.max(0, Math.round(Number(amount) || 0));
    if (safe === 0) return "Zero";
    const crore = Math.floor(safe / 10000000);
    const lakh = Math.floor((safe % 10000000) / 100000);
    const thousand = Math.floor((safe % 100000) / 1000);
    const rest = safe % 1000;
    const parts: string[] = [];
    if (crore > 0) parts.push(`${twoDigitsToWords(crore)} Crore`);
    if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
    if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
    if (rest > 0) parts.push(threeDigitsToWords(rest));
    return parts.join(", ");
};

const extractPackLabel = (productName: string, unit: string): string => {
    const match = String(productName || "").match(/(\d+(?:\.\d+)?)\s*(KG|KGS|GM|GMS|LTR|L|PCS|BAG|BAGS)\b/i);
    if (match) {
        return `${match[1]} ${match[2].toUpperCase()}`;
    }
    return (unit || "KG").toUpperCase();
};

export const buildDeliveryChallanFromTrip = (
    row: TripSheetExpandedRow,
    challanDataset?: TripDetailedDatasets
): DeliveryChallanData => {
    const sourceItems =
        challanDataset?.TripDetails && challanDataset.TripDetails.length > 0
            ? challanDataset.TripDetails
            : row.rawItems;

    const first = sourceItems[0] || {};
    const tripTypeRaw = toCleanString(first.Trip_type ?? first.Bill_type).toUpperCase();
    const isSales =
        row.type === "Sales" ||
        tripTypeRaw === "SALES" ||
        /SALES/i.test(toCleanString(first.Stock_Journal_Voucher_type));

    const staffList: MappedStaffMember[] =
        challanDataset?.StaffInfo && challanDataset.StaffInfo.length > 0
            ? challanDataset.StaffInfo.map((s) => ({
                  transId: toCleanString(s.Trans_Id),
                  staffName: toCleanString(s.Cost_Center_Name),
                  category: toCleanString(s.Cost_Category) || "Staff",
                  alias: toCleanString(s.Cost_Category_Allias),
                  label: toCleanString(s.Cost_Center_Name),
              })).filter((s) => Boolean(s.staffName))
            : row.staffDetails;

    const loadManList: string[] = [];
    const seenLoadMan = new Set<string>();
    staffList
        .filter((s) => /load\s*man/i.test(s.category))
        .forEach((s) => {
            const name = toCleanString(s.staffName);
            const norm = name.toLowerCase();
            if (!name || seenLoadMan.has(norm)) return;
            seenLoadMan.add(norm);
            loadManList.push(name);
        });

    const driverFromStaff = staffList.find((s) => /driver|delivery/i.test(s.category))?.staffName;
    const deliveryPerson =
        toCleanString(first.Delivery_Person) ||
        toCleanString(first.Driver_Name) ||
        driverFromStaff ||
        row.driverName;

    const transportByDoId = new Map<string, string[]>();
    (challanDataset?.StaffInfo || []).forEach((s) => {
        const cat = toCleanString(s.Cost_Category || s.Cost_Category_Allias);
        if (!/^transport$/i.test(cat)) return;
        const doId = toCleanString(s.Do_Id ?? s.DO_Id ?? s.DoId);
        const name = toCleanString(s.Cost_Center_Name);
        if (!doId || !name) return;
        const list = transportByDoId.get(doId) || [];
        if (!list.includes(name)) list.push(name);
        transportByDoId.set(doId, list);
    });

    const items: DeliveryChallanItem[] = sourceItems.map((it, idx) => {
        const qty = toSafeNumber(it.Qty);
        const pack = toSafeNumber(it.Pack);
        const actQty = toSafeNumber(it.Act_Qty ?? it.Qty);
        const billQty = toSafeNumber(it.Bill_Qty ?? it.Qty);
        const kgs = actQty;
        const rate = toSafeNumber(it.Rate);
        const amount = round2(toSafeNumber(it.Amt ?? it.Amount ?? qty * rate));
        const igst = round2(toSafeNumber(it.IGST ?? it.ISGT));
        const cgst = round2(toSafeNumber(it.CGST));
        const sgst = round2(toSafeNumber(it.SGST));
        const gst = round2(toSafeNumber(it.GST));
        const gstAmt = round2(toSafeNumber(it.GST_Amt ?? igst + cgst + sgst));
        const fromGodown =
            toCleanString(it.FROM_Godown) ||
            toCleanString(it.From_Godown) ||
            toCleanString(it.Godown_Name) ||
            "-";
        const transferTo =
            toCleanString(it.To_Godown) ||
            toCleanString(it.TO_Godown) ||
            toCleanString(it.Transfer_To) ||
            toCleanString(it.Godown_Name) ||
            "-";

        return {
            sNo: idx + 1,
            date: it.Do_Date
                ? formatApiDate(it.Do_Date)
                : it.Stock_Journal_date
                ? formatApiDate(it.Stock_Journal_date)
                : row.date,
            invNo: toCleanString(it.Invoice_no) || toCleanString(it.Inv_no) || row.invNo,
            reason: toCleanString(it.Reason) || "",
            party:
                toCleanString(it.Party_Name) ||
                toCleanString(it.Party) ||
                toCleanString(it.Retailer_Name) ||
                "",
            address: toCleanString(it.Address) || toCleanString(it.Party_Address) || "",
            transporter:
                (toCleanString(it.Do_Id ?? it.DO_Id ?? it.DoId)
                    ? (transportByDoId.get(toCleanString(it.Do_Id ?? it.DO_Id ?? it.DoId)) || []).join(", ")
                    : "") ||
                toCleanString(it.Transporter) ||
                toCleanString(it.Transporter_Name) ||
                "",
            item: toCleanString(it.Product_Name) || "-",
            batchNo: toCleanString(it.Batch_No) || "-",
            hsn: toCleanString(it.HSN_Code) || "-",
            qty,
            actQty,
            billQty,
            kgs,
            rate,
            amount,
            gst,
            cgst,
            sgst,
            igst,
            gstAmt,
            pack,
            unit: toCleanString(it.Unit) || "kg",
            fromGodown,
            transferTo,
        };
    });

    const hsnMap = new Map<string, DeliveryChallanHsnRow>();
    const packMap = new Map<string, number>();

    items.forEach((it) => {
        const hsnKey = it.hsn || "-";
        const existing = hsnMap.get(hsnKey) || {
            hsn: hsnKey,
            taxableValue: 0,
            igst: 0,
            cgst: 0,
            sgst: 0,
            totalTax: 0,
        };
        existing.taxableValue = round2(existing.taxableValue + it.amount);
        existing.igst = round2(existing.igst + it.igst);
        existing.cgst = round2(existing.cgst + it.cgst);
        existing.sgst = round2(existing.sgst + it.sgst);
        existing.totalTax = round2(existing.totalTax + (it.gstAmt || it.igst + it.cgst + it.sgst));
        hsnMap.set(hsnKey, existing);

        const packLabel =
            it.pack > 0
                ? `${it.pack} ${(it.unit || "KG").toUpperCase()}`
                : extractPackLabel(it.item, it.unit);
        const bags = it.pack > 0 ? round2(it.qty / it.pack) : it.actQty;
        packMap.set(packLabel, round2((packMap.get(packLabel) || 0) + bags));
    });

    const hsnSummary = Array.from(hsnMap.values());
    const packDetails: DeliveryChallanPackRow[] = Array.from(packMap.entries()).map(
        ([packLabel, bags]) => ({ packLabel, bags })
    );

    const taxableValue = round2(items.reduce((sum, i) => sum + i.amount, 0));
    const igst = round2(hsnSummary.reduce((sum, h) => sum + h.igst, 0));
    const cgst = round2(hsnSummary.reduce((sum, h) => sum + h.cgst, 0));
    const sgst = round2(hsnSummary.reduce((sum, h) => sum + h.sgst, 0));
    const totalTax = round2(hsnSummary.reduce((sum, h) => sum + h.totalTax, 0));
    const otherExpenses = round2(toSafeNumber(first.Other_Expenses));
    const roundOff = round2(toSafeNumber(first.Round_Off));
    const grandTotal = round2(taxableValue + totalTax + otherExpenses + roundOff);

    const vehicleNo = toCleanString(first.Vehicle_No) || row.vehicleNo;
    const tripNo = toCleanString(first.Trip_No) || row.tripNo;
    const startTime = first.StartTime ? formatApiTime(first.StartTime) : row.startTime;
    const endTime = first.EndTime ? formatApiTime(first.EndTime) : row.endTime;
    const startKm = first.Trip_ST_KM !== undefined ? toSafeNumber(first.Trip_ST_KM) : row.startKms;
    const endKm = first.Trip_EN_KM !== undefined ? toSafeNumber(first.Trip_EN_KM) : row.endKms;

    return {
        isSales,
        challanNo: toCleanString(first.Inv_no) || row.invNo,
        stInvId: toCleanString(first.ST_Inv_Id) || row.transId,
        date: first.Stock_Journal_date ? formatApiDate(first.Stock_Journal_date) : row.date,
        billType: toCleanString(first.BillType) || row.billType,
        voucherType: toCleanString(first.Stock_Journal_Voucher_type) || row.voucherType,
        reasonForTransfer: isSales
            ? "Branch Transfer / Line Sales / Purchase Return / Job Work"
            : `${row.tripType} / ${row.billType} / ${row.voucherType}`,
        narration: toCleanString(first.Narration) || row.narration,
        vehicleNo: vehicleNo === "-" ? "" : vehicleNo,
        driverName: deliveryPerson === "-" ? "" : deliveryPerson,
        loadMan: loadManList.length > 0 ? loadManList.join(", ") : toCleanString(first.LoadMan) || "",
        tripNo,
        startTime,
        endTime,
        startKm,
        endKm,
        items,
        hsnSummary,
        packDetails,
        taxableValue,
        igst,
        cgst,
        sgst,
        totalTax,
        otherExpenses,
        roundOff,
        grandTotal,
        totalInWords: `${numberToIndianWords(grandTotal)} Only.`,
        taxAmountInWords: numberToIndianWords(totalTax),
        preparedBy:
            Array.from(
                new Set(
                    sourceItems
                        .map((it) => toCleanString(it.Created_By ?? it.Created_by))
                        .filter(Boolean)
                )
            ).join(", ") || (row.createdBy === "-" ? "" : row.createdBy),
        executedBy: toCleanString(first.Executed_By) || "",
        verifiedBy: toCleanString(first.Verified_By) || "",
        staffSummary: row.staffSummary || "-",
    };
};

export const buildStaffAndAssetFromTrip = (row: TripSheetExpandedRow): StaffAndAssetData => {
    return {
        generalInfo: {
            date: row.date,
            invNo: row.invNo,
            stInvId: row.transId,
            godownTrfOrSales: `${row.tripType} / ${row.billType} (${row.voucherType})`,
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

    return names.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
};

export const extractTripDetailedChallan = (payload: any): TripDetailedDatasets => {
    if (Array.isArray(payload)) {
        return { TripDetails: payload, StaffInfo: [] };
    }
    if (Array.isArray(payload?.data)) {
        return {
            TripDetails: payload.data,
            StaffInfo: Array.isArray(payload?.StaffInfo) ? payload.StaffInfo : [],
        };
    }
    return extractTripDetailedDatasets(payload);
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
    getTripDetailedChallan: async (tripId: string | number): Promise<TripDetailedDatasets> => {
        const response = await axios.get<
            | TripDetailedDatasets
            | TripDetailApiItem[]
            | { success?: boolean; data?: TripDetailedDatasets | TripDetailApiItem[] }
        >(`${getBaseURL()}api/reports/externalAPI/tripDetailedChallan`, {
            params: { TripId: tripId },
        });
        return extractTripDetailedChallan(response.data);
    },
    getGodownMaster: async (): Promise<string[]> => {
        const response = await axios.get<
            GodownMasterItem[] | { success?: boolean; data?: GodownMasterItem[] }
        >(`${getBaseURL()}api/masters/godown`);
        return extractGodownMasterNames(response.data);
    },
};
