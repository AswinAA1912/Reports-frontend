import axios from "axios";
import dayjs from "dayjs";
import { getBaseURL } from "../config/portalBaseURL";

export interface ProductionGeneralInfoItem {
    invoice_no?: string;
    PR_Inv_Id?: string;
    Trans_Id: string | number;
    Ledger_Date?: string;
    Process_date?: string;
    Branch_Id?: number;
    P_No?: string;
    VoucherType?: number | string;
    Process_no?: string;
    BillType?: string;
    Machine_No?: string;
    Godownlocation?: number | string;
    StartDateTime?: string | null;
    EndDateTime?: string | null;
    Narration?: string | null;
    PR_Status?: string;
    sourceType?: string;
    Created_By?: string;
    [key: string]: any;
}

export interface ProductionSourceItem {
    Product_Id?: string | number;
    Product_Name?: string;
    Batch_Name?: string;
    Godown_Id?: string | number;
    Godown_Name?: string;
    Bill_Qty?: number | string;
    Rate?: number | string;
    Sour_Amt?: number | string;
    Trans_Id: string | number;
    Sour_Unit?: string;
    Stock_Item?: string;
    Stock_Group?: string;
    [key: string]: any;
}

export interface ProductionDestinationItem {
    Product_Id?: string | number;
    Product_Name?: string;
    Batch_Name?: string;
    Godown_Id?: string | number;
    Godown_Name?: string;
    Bill_Qty?: number | string;
    Rate?: number | string;
    Dest_Amt?: number | string;
    Trans_Id: string | number;
    Dest_Unit?: string;
    Stock_Item?: string;
    Stock_Group?: string;
    [key: string]: any;
}

export interface ProductionStaffInfoItem {
    Trans_Id: string | number;
    Cost_Center_Name?: string | null;
    Cost_Category?: string | null;
    Cost_Category_Allias?: string | null;
    [key: string]: any;
}

export interface ProductionDetailedDatasets {
    Generalinfo: ProductionGeneralInfoItem[];
    Sourceinfo: ProductionSourceItem[];
    Destinationinfo: ProductionDestinationItem[];
    StaffInfo: ProductionStaffInfoItem[];
}

export interface ConversionTonnageRow {
    category: string;
    input: number | string;
    output: number | string;
    wastage: number | string;
}

export interface ConversionOverviewMetrics {
    totalConversionEntries: number;
    totalInputQuantity: number;
    totalOutputQuantity: number;
    totalWastage: number;
    conversionYield: string;
    totalDurations: string;
    totalStaffInvolved: number | string;
    totalConversionCost: number | string;
    averageCostPerTonnage: number | string;
}

export interface ConversionAbstractData {
    tonnageSummary: ConversionTonnageRow[];
    overview: ConversionOverviewMetrics;
}

export interface ConversionLineItem {
    consumption?: string;
    from?: string;
    cTonnage?: number | string;
    productions?: string;
    to?: string;
    pTonnage?: number | string;
    staffInvolved?: string;
}

export interface ConversionExpandedRow {
    id: string;
    sno: number;
    date: string;
    vchNo: string;
    voucher: string;
    consumption: string;
    from: string;
    cTonnage: number;
    productions: string;
    to: string;
    pTonnage: number;
    conversionWastage: number | string;
    diff: number;
    diffPercent: number;
    narration: string;
    staffInvolved: string;
    staffManHours: string;
    assetsDurations: string;
    items: ConversionLineItem[];
    rawGeneral?: ProductionGeneralInfoItem;
    rawStaff?: ProductionStaffInfoItem[];
    durationMinutes?: number;
    startTime?: string;
    endTime?: string;
    totalCost?: number;
    [key: string]: any;
}

export interface ConversionStaffLogItem {
    staffInvolved: string;
    startTime: string;
    endTime: string;
    durations: string;
}

export interface ConversionStaffAndAssetData {
    generalInfo: {
        date: string;
        conversionType: string;
        totalInQty: number;
        totalOutQty: number;
        wastage: number;
        narration: string;
        staffInvolved: number;
    };
    staffInfo: ConversionStaffLogItem[];
    assetsInfo: {
        assetName: string;
        startTime: string;
        endTime: string;
        duration: string;
        conversionCost: number | string;
        staffManHours: string;
    };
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
    const iso = raw.length >= 10 ? raw.slice(0, 10) : raw;
    const parsed = dayjs(iso);
    return parsed.isValid() ? parsed.format("DD/MM/YYYY") : raw;
};

const formatApiTime = (val?: string | null): string => {
    const raw = toCleanString(val);
    if (!raw || raw.startsWith("1900-01-01")) return "-";
    const parsed = dayjs(raw);
    return parsed.isValid() ? parsed.format("hh:mm A") : "-";
};

const formatDurationMinutes = (minutes: number): string => {
    if (!Number.isFinite(minutes) || minutes <= 0) return "-";
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
};

const computeDuration = (
    startIso?: string | null,
    endIso?: string | null
): { minutes: number; formatted: string } => {
    const sRaw = toCleanString(startIso);
    const eRaw = toCleanString(endIso);
    if (!sRaw || !eRaw || sRaw.startsWith("1900-01-01") || eRaw.startsWith("1900-01-01")) {
        return { minutes: 0, formatted: "-" };
    }
    const start = dayjs(sRaw);
    const end = dayjs(eRaw);
    if (!start.isValid() || !end.isValid()) return { minutes: 0, formatted: "-" };
    const diffMins = end.diff(start, "minute");
    if (!Number.isFinite(diffMins) || diffMins <= 0) return { minutes: 0, formatted: "-" };
    return { minutes: diffMins, formatted: formatDurationMinutes(diffMins) };
};

export const extractProductionDetailedDatasets = (
    payload: any
): ProductionDetailedDatasets => {
    const root =
        payload?.data && !Array.isArray(payload.data)
            ? payload.data
            : payload || {};
    return {
        Generalinfo: Array.isArray(root.Generalinfo) ? root.Generalinfo : [],
        Sourceinfo: Array.isArray(root.Sourceinfo) ? root.Sourceinfo : [],
        Destinationinfo: Array.isArray(root.Destinationinfo) ? root.Destinationinfo : [],
        StaffInfo: Array.isArray(root.StaffInfo) ? root.StaffInfo : [],
    };
};

export const buildConversionReportData = (
    datasets: ProductionDetailedDatasets,
    voucherFilter = "All"
): {
    abstractData: ConversionAbstractData;
    expandedRows: ConversionExpandedRow[];
    voucherOptions: string[];
} => {
    const sourceByTrans = new Map<string, ProductionSourceItem[]>();
    datasets.Sourceinfo.forEach((s) => {
        const tid = toCleanString(s.Trans_Id);
        if (!tid) return;
        if (!sourceByTrans.has(tid)) sourceByTrans.set(tid, []);
        sourceByTrans.get(tid)!.push(s);
    });

    const destByTrans = new Map<string, ProductionDestinationItem[]>();
    datasets.Destinationinfo.forEach((d) => {
        const tid = toCleanString(d.Trans_Id);
        if (!tid) return;
        if (!destByTrans.has(tid)) destByTrans.set(tid, []);
        destByTrans.get(tid)!.push(d);
    });

    const staffByTrans = new Map<string, ProductionStaffInfoItem[]>();
    datasets.StaffInfo.forEach((st) => {
        const tid = toCleanString(st.Trans_Id);
        const name = toCleanString(st.Cost_Center_Name);
        if (!tid || !name) return;
        if (!staffByTrans.has(tid)) staffByTrans.set(tid, []);
        staffByTrans.get(tid)!.push(st);
    });

    const voucherSet = new Set<string>();
    const allExpandedRows: ConversionExpandedRow[] = datasets.Generalinfo.map(
        (gen, idx) => {
            const tid = toCleanString(gen.Trans_Id) || `row-${idx + 1}`;
            const sources = sourceByTrans.get(tid) || [];
            const dests = destByTrans.get(tid) || [];
            const staffs = staffByTrans.get(tid) || [];

            const voucherLabel =
                toCleanString(gen.Voucher_Type) ||
                toCleanString(gen.sourceType) ||
                (gen.Voucher_Type !== undefined ? String(gen.Voucher_Type) : "-");
            if (voucherLabel && voucherLabel !== "-") {
                voucherSet.add(voucherLabel);
            }

            const cTonnage = round2(
                sources.reduce((sum, s) => sum + toSafeNumber(s.Bill_Qty), 0)
            );
            const pTonnage = round2(
                dests.reduce((sum, d) => sum + toSafeNumber(d.Bill_Qty), 0)
            );
            const totalCost = round2(
                sources.reduce((sum, s) => sum + toSafeNumber(s.Sour_Amt), 0) +
                dests.reduce((sum, d) => sum + toSafeNumber(d.Dest_Amt), 0)
            );
            const wastageVal = round2(cTonnage - pTonnage);
            const diff = round2(pTonnage - cTonnage);
            const diffPercent =
                cTonnage > 0 ? round2((diff / cTonnage) * 100) : 0;

            const uniqueStaffNames = Array.from(
                new Set(staffs.map((s) => toCleanString(s.Cost_Center_Name)).filter(Boolean))
            );
            const staffInvolvedStr =
                uniqueStaffNames.length > 0 ? uniqueStaffNames.join(", ") : "-";

            const dur = computeDuration(gen.StartDateTime, gen.EndDateTime);

            const lineCount = Math.max(sources.length, dests.length);
            const items: ConversionLineItem[] = [];
            for (let i = 0; i < lineCount; i++) {
                const src = sources[i];
                const dst = dests[i];
                items.push({
                    consumption: src ? toCleanString(src.Product_Name) : "",
                    from: src ? toCleanString(src.Godown_Name) : "",
                    cTonnage: src ? toSafeNumber(src.Bill_Qty) : "",
                    productions: dst ? toCleanString(dst.Product_Name) : "",
                    to: dst ? toCleanString(dst.Godown_Name) : "",
                    pTonnage: dst ? toSafeNumber(dst.Bill_Qty) : "",
                    staffInvolved: i === 0 && uniqueStaffNames.length > 0 ? staffInvolvedStr : "",
                });
            }

            const uniqueSrcNames = Array.from(
                new Set(sources.map((s) => toCleanString(s.Product_Name)).filter(Boolean))
            );
            const uniqueFromGodowns = Array.from(
                new Set(sources.map((s) => toCleanString(s.Godown_Name)).filter(Boolean))
            );
            const uniqueDestNames = Array.from(
                new Set(dests.map((d) => toCleanString(d.Product_Name)).filter(Boolean))
            );
            const uniqueToGodowns = Array.from(
                new Set(dests.map((d) => toCleanString(d.Godown_Name)).filter(Boolean))
            );

            const joinExtraFields = (list: Record<string, any>[]): Record<string, string> => {
                const out: Record<string, string> = {};
                const keys = new Set<string>();
                list.forEach((item) => Object.keys(item || {}).forEach((k) => keys.add(k)));
                keys.forEach((k) => {
                    const vals = Array.from(
                        new Set(list.map((item) => toCleanString(item?.[k])).filter(Boolean))
                    );
                    if (vals.length > 0) {
                        out[k] = vals.join(", ");
                    }
                });
                return out;
            };

            return {
                ...joinExtraFields(staffs),
                ...joinExtraFields(dests),
                ...joinExtraFields(sources),
                ...gen,
                id: tid,
                sno: idx + 1,
                date: formatApiDate(gen.Process_date || gen.Ledger_Date),
                vchNo: toCleanString(gen.invoice_no) || toCleanString(gen.PR_Inv_Id) || tid,
                voucher: voucherLabel,
                consumption: uniqueSrcNames.length === 1 ? uniqueSrcNames[0] : uniqueSrcNames.length > 1 ? `${uniqueSrcNames.length} Items` : "",
                from: uniqueFromGodowns.join(", "),
                cTonnage,
                productions: uniqueDestNames.length === 1 ? uniqueDestNames[0] : uniqueDestNames.length > 1 ? `${uniqueDestNames.length} Items` : "",
                to: uniqueToGodowns.join(", "),
                pTonnage,
                conversionWastage: wastageVal !== 0 ? wastageVal : 0,
                diff,
                diffPercent,
                narration: toCleanString(gen.Narration),
                staffInvolved: staffInvolvedStr,
                staffManHours: dur.formatted,
                assetsDurations: dur.formatted,
                items,
                rawGeneral: gen,
                rawStaff: staffs,
                durationMinutes: dur.minutes,
                startTime: formatApiTime(gen.StartDateTime),
                endTime: formatApiTime(gen.EndDateTime),
                totalCost,
            };
        }
    );

    const expandedRows =
        voucherFilter && voucherFilter !== "All"
            ? allExpandedRows.filter((r) => r.voucher === voucherFilter)
            : allExpandedRows;

    const categoryMap = new Map<string, { input: number; output: number }>();
    expandedRows.forEach((r) => {
        const rawVoucherType =
            (r as any).Voucher_Type ??
            (r as any).Voucher_type ??
            (r as any).voucher_type ??
            r.rawGeneral?.Voucher_Type ??
            r.rawGeneral?.Voucher_type ??
            r.rawGeneral?.voucher_type ??
            (r as any).Voucher_Name ??
            r.rawGeneral?.Voucher_Name ??
            r.rawGeneral?.VoucherType ??
            (r as any).VoucherType;
        const cat =
            rawVoucherType !== undefined &&
                rawVoucherType !== null &&
                String(rawVoucherType).trim() !== ""
                ? String(rawVoucherType).trim()
                : "Other";
        const cur = categoryMap.get(cat) || { input: 0, output: 0 };
        cur.input = round2(cur.input + r.cTonnage);
        cur.output = round2(cur.output + r.pTonnage);
        categoryMap.set(cat, cur);
    });

    const tonnageSummary: ConversionTonnageRow[] = Array.from(
        categoryMap.entries()
    )
        .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
        .map(([category, vals]) => ({
            category,
            input: vals.input === 0 && vals.output === 0 ? "-" : vals.input,
            output: vals.input === 0 && vals.output === 0 ? "-" : vals.output,
            wastage:
                vals.input === 0 && vals.output === 0
                    ? "-"
                    : round2(vals.input - vals.output),
        }));

    const totalInputQuantity = round2(
        expandedRows.reduce((s, r) => s + r.cTonnage, 0)
    );
    const totalOutputQuantity = round2(
        expandedRows.reduce((s, r) => s + r.pTonnage, 0)
    );
    const totalWastage = round2(totalInputQuantity - totalOutputQuantity);
    const conversionYield =
        totalInputQuantity > 0
            ? `${Math.round((totalOutputQuantity / totalInputQuantity) * 100)}%`
            : "0%";

    const totalDurationMins = expandedRows.reduce(
        (s, r) => s + (r.durationMinutes || 0),
        0
    );
    const uniqueAllStaff = new Set<string>();
    expandedRows.forEach((r) => {
        (r.rawStaff || []).forEach((st) => {
            const name = toCleanString(st.Cost_Center_Name);
            if (name) uniqueAllStaff.add(name.toUpperCase());
        });
    });

    const grandTotalCost = round2(
        expandedRows.reduce((s, r) => s + (r.totalCost || 0), 0)
    );

    const abstractData: ConversionAbstractData = {
        tonnageSummary,
        overview: {
            totalConversionEntries: expandedRows.length,
            totalInputQuantity,
            totalOutputQuantity,
            totalWastage,
            conversionYield,
            totalDurations:
                totalDurationMins > 0 ? formatDurationMinutes(totalDurationMins) : "-",
            totalStaffInvolved:
                uniqueAllStaff.size > 0 ? uniqueAllStaff.size : "-",
            totalConversionCost: grandTotalCost > 0 ? grandTotalCost : "-",
            averageCostPerTonnage:
                grandTotalCost > 0 && totalOutputQuantity > 0
                    ? round2(grandTotalCost / totalOutputQuantity)
                    : "-",
        },
    };

    return {
        abstractData,
        expandedRows,
        voucherOptions: ["All", ...Array.from(voucherSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))],
    };
};

export const buildConversionStaffAndAsset = (
    row: ConversionExpandedRow
): ConversionStaffAndAssetData => {
    const startTime = row.startTime || "-";
    const endTime = row.endTime || "-";
    const dur = row.assetsDurations || "-";
    const staffNames = Array.from(
        new Set(
            (row.rawStaff || [])
                .map((s) => toCleanString(s.Cost_Center_Name))
                .filter(Boolean)
        )
    );

    return {
        generalInfo: {
            date: row.date,
            conversionType: row.voucher,
            totalInQty: row.cTonnage,
            totalOutQty: row.pTonnage,
            wastage: round2(row.cTonnage - row.pTonnage),
            narration: row.narration || "-",
            staffInvolved: staffNames.length,
        },
        staffInfo: staffNames.map((name) => ({
            staffInvolved: name,
            startTime,
            endTime,
            durations: dur,
        })),
        assetsInfo: {
            assetName: toCleanString(row.rawGeneral?.Machine_No) || "-",
            startTime,
            endTime,
            duration: dur,
            conversionCost: row.totalCost && row.totalCost > 0 ? row.totalCost : "-",
            staffManHours: dur,
        },
    };
};

export const ConversionReportService = {
    getProductionDetailedReport: async (params?: {
        Fromdate?: string;
        Todate?: string;
    }): Promise<ProductionDetailedDatasets> => {
        const response = await axios.get(
            `${getBaseURL()}api/reports/externalAPI/productionDetailedReport`,
            { params }
        );
        return extractProductionDetailedDatasets(response.data);
    },
};
