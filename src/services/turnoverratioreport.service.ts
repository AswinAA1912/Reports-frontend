import axios from "axios";
import { getBaseURL } from "../config/portalBaseURL";

export interface TurnoverInventoryItem {
    Product_Id: string | number;
    Item_Name: string;
    Y1?: number;
    M6?: number;
    M2?: number;
    LM?: number;
    M3?: number;
    M9?: number;
    Total_Qty?: number;
    Bal_Qty?: number;
    Brand?: string;
    Group_ST?: string;
    Bag?: string;
    Stock_Group?: string;
    S_Sub_Group_1?: string;
    Grade_Item_Group?: string;
    Item_Name_Modified?: string;
    POS_Group?: string;
    Active?: string | number;
    POS_Item_Name?: string;
    Purchase_Expected?: string | number;
    [key: string]: any;
}

export interface StockStatusInfo {
    stockStatus: "0" | "One Week" | "Two Week" | "30 Days Stock" | "Above 30Days";
    managementAction:
    | "Immediate Purchase"
    | "Purchase Planning"
    | "Maintain Stock"
    | "Review Stock";
    badgeBg: string;
    badgeColor: string;
}

export const TURNOVER_SALES_KEYS = ["Y1", "M6", "M2", "LM", "M3", "M9"] as const;
export type TurnoverSalesKey = (typeof TURNOVER_SALES_KEYS)[number];

export interface TurnoverRatioRow extends TurnoverInventoryItem {
    Y1: number;
    M6: number;
    M2: number;
    LM: number;
    M3: number;
    M9: number;
    Total_Qty: number;
    Bal_Qty: number;
    Stock_Available_Days: number;
    Stock_Status: StockStatusInfo["stockStatus"];
    Management_Action: StockStatusInfo["managementAction"];
    Status: string;
    Purchase_Expected: string;
}

export const toSafeNumber = (val: unknown): number => {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
};

export const calculateStockAvailableDays = (
    item: Partial<Record<TurnoverSalesKey, number>> & { Total_Qty?: number; Bal_Qty?: number },
    enabledSalesKeys: TurnoverSalesKey[],
    divisor = 30
): number => {
    const currentStock = toSafeNumber(item.Bal_Qty ?? item.Total_Qty);
    if (currentStock <= 0 || enabledSalesKeys.length === 0) return 0;

    const effectiveDivisor = Number.isFinite(divisor) && divisor > 0 ? divisor : 30;
    const avgSales =
        enabledSalesKeys.reduce((sum, key) => sum + toSafeNumber(item[key]), 0) /
        enabledSalesKeys.length;

    const value = avgSales / effectiveDivisor;
    if (value <= 0) return 0;

    return Math.round(currentStock / value);
};

export const getStockStatusInfo = (availableDays: number): StockStatusInfo => {
    const days = Number(availableDays) || 0;
    if (days <= 0) {
        return {
            stockStatus: "0",
            managementAction: "Immediate Purchase",
            badgeBg: "#fee2e2",
            badgeColor: "#b91c1c",
        };
    }
    if (days <= 7) {
        return {
            stockStatus: "One Week",
            managementAction: "Immediate Purchase",
            badgeBg: "#fee2e2",
            badgeColor: "#b91c1c",
        };
    }
    if (days <= 15) {
        return {
            stockStatus: "Two Week",
            managementAction: "Purchase Planning",
            badgeBg: "#fef3c7",
            badgeColor: "#b45309",
        };
    }
    if (days <= 30) {
        return {
            stockStatus: "30 Days Stock",
            managementAction: "Maintain Stock",
            badgeBg: "#dcfce7",
            badgeColor: "#15803d",
        };
    }
    return {
        stockStatus: "Above 30Days",
        managementAction: "Review Stock",
        badgeBg: "#dbeafe",
        badgeColor: "#1d4ed8",
    };
};

export const buildTurnoverRatioRows = (
    items: TurnoverInventoryItem[],
    enabledSalesKeys: TurnoverSalesKey[] = ["LM"],
    divisor = 30
): TurnoverRatioRow[] => {
    if (!Array.isArray(items)) return [];

    return items.map((item) => {
        const y1 = toSafeNumber(item.Y1);
        const m6 = toSafeNumber(item.M6);
        const m2 = toSafeNumber(item.M2);
        const lm = toSafeNumber(item.LM);
        const m3 = toSafeNumber(item.M3);
        const m9 = toSafeNumber(item.M9);
        const totalQty = toSafeNumber(item.Total_Qty);
        const balQty = toSafeNumber(item.Bal_Qty);

        const availableDays = calculateStockAvailableDays(
            { Y1: y1, M6: m6, M2: m2, LM: lm, M3: m3, M9: m9, Bal_Qty: balQty },
            enabledSalesKeys,
            divisor
        );
        const statusInfo = getStockStatusInfo(availableDays);

        return {
            ...item,
            Item_Name: String(item.Item_Name ?? item.stock_item_name ?? "").trim(),
            Stock_Group: String(item.Stock_Group ?? "").trim(),
            Group_ST: String(item.Group_ST ?? "").trim(),
            Y1: y1,
            M6: m6,
            M2: m2,
            LM: lm,
            M3: m3,
            M9: m9,
            Total_Qty: totalQty,
            Bal_Qty: balQty,
            Stock_Available_Days: availableDays,
            Stock_Status: statusInfo.stockStatus,
            Management_Action: statusInfo.managementAction,
            Status: `${statusInfo.stockStatus} - ${statusInfo.managementAction}`,
            Purchase_Expected: String(item.Purchase_Expected ?? "").trim() || "7 Days",
        };
    });
};

export const mergeSalesAndStockProducts = (
    salesItems: TurnoverInventoryItem[],
    stockItems: TurnoverInventoryItem[],
    onlyGodownItems = false
): TurnoverInventoryItem[] => {
    if (onlyGodownItems) {
        if (!Array.isArray(stockItems) || stockItems.length === 0) return [];

        const salesByProductId = new Map<string, TurnoverInventoryItem>();
        if (Array.isArray(salesItems)) {
            salesItems.forEach((item) => {
                const pid = String(item.Product_Id ?? "").trim();
                if (pid) {
                    salesByProductId.set(pid, item);
                }
            });
        }

        const godownByProductId = new Map<string, TurnoverInventoryItem>();
        stockItems.forEach((st) => {
            const pid = String(st.Product_Id ?? "").trim();
            if (!pid) return;
            const prev = godownByProductId.get(pid);
            if (!prev) {
                godownByProductId.set(pid, {
                    ...st,
                    Bal_Qty: toSafeNumber(st.Bal_Qty),
                });
            } else {
                prev.Bal_Qty = toSafeNumber(prev.Bal_Qty) + toSafeNumber(st.Bal_Qty);
            }
        });

        return Array.from(godownByProductId.entries()).map(([pid, st]) => {
            const sales = salesByProductId.get(pid);
            return {
                ...(sales ?? {}),
                ...st,
                Product_Id: st.Product_Id ?? sales?.Product_Id ?? pid,
                stock_item_name: st.stock_item_name || st.Stock_Item || sales?.stock_item_name || "",
                Brand: st.Brand ?? sales?.Brand ?? "",
                Group_ST: st.Group_ST ?? sales?.Group_ST ?? "",
                Stock_Group: st.Stock_Group ?? sales?.Stock_Group ?? "",
                S_Sub_Group_1: st.S_Sub_Group_1 ?? sales?.S_Sub_Group_1 ?? "",
                Grade_Item_Group: st.Grade_Item_Group ?? sales?.Grade_Item_Group ?? "",
                Item_Name_Modified: st.Item_Name_Modified ?? sales?.Item_Name_Modified ?? "",
                POS_Group: st.POS_Group ?? sales?.POS_Group ?? "",
                POS_Item_Name: st.POS_Item_Name ?? sales?.POS_Item_Name ?? "",
                Stock_Item: st.Stock_Item ?? sales?.Stock_Item ?? "",
                Y1: sales?.Y1 ?? 0,
                M6: sales?.M6 ?? 0,
                M2: sales?.M2 ?? 0,
                LM: sales?.LM ?? 0,
                M3: sales?.M3 ?? 0,
                M9: sales?.M9 ?? 0,
                Total_Qty: sales?.Total_Qty ?? 0,
                Bal_Qty: Number(toSafeNumber(st.Bal_Qty).toFixed(2)),
            };
        });
    }

    const stockByProductId = new Map<string, number>();

    if (Array.isArray(stockItems)) {
        stockItems.forEach((st) => {
            const pid = String(st.Product_Id ?? "").trim();
            if (!pid) return;
            const prev = stockByProductId.get(pid) || 0;
            stockByProductId.set(pid, prev + toSafeNumber(st.Bal_Qty));
        });
    }

    if (!Array.isArray(salesItems)) return [];

    return salesItems.map((item) => {
        const pid = String(item.Product_Id ?? "").trim();
        const balQty = pid ? stockByProductId.get(pid) ?? 0 : 0;
        return {
            ...item,
            Bal_Qty: Number(balQty.toFixed(2)),
        };
    });
};

export const TurnoverRatioReportService = {
    getSalesProducts: (params?: { Fromdate?: string; Todate?: string }) =>
        axios.get<{ success?: boolean; data?: TurnoverInventoryItem[] }>(
            `${getBaseURL()}api/reports/salesReport/products`,
            { params }
        ),
    getStorageStock: (params?: { Fromdate?: string; Todate?: string }) =>
        axios.get<{ success?: boolean; data?: TurnoverInventoryItem[] }>(
            `${getBaseURL()}api/reports/storageStock/itemWiseMobile`,
            { params }
        ),
    getStorageGodownwiseStock: (params?: {
        Fromdate?: string;
        Todate?: string;
        Godown_Id?: string | number;
    }) =>
        axios.get<{ success?: boolean; data?: TurnoverInventoryItem[] }>(
            `${getBaseURL()}api/reports/storageStock/godownitemWise`,
            { params }
        ),
    getGodownMaster: () =>
        axios.get<{
            success?: boolean;
            data?: { Godown_Id: string | number; Godown_Name: string }[];
        }>(`${getBaseURL()}api/masters/godown`),
};
