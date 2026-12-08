import axios from "axios";
import { getBaseURL } from "../config/portalBaseURL";

export const EXPENSE_COL_PREFIX = "exp__";
export const EXPENSE_ACTUAL_COL_PREFIX = "expActual__";
export const EXPENSE_DIFF_COL_PREFIX = "expDiff__";
export const COSTCENTER_COL_PREFIX = "cc__";

export interface SalesExpenseDiffParams {
    Fromdate?: string;
    Todate?: string;
    invoice_no?: string;
}

export interface GeneralInfoItem {
    invoice_no: string;
    Batch?: string;
    Ledger_Date: string;
    Month_No?: number;
    Invoice_Month?: string;
    Invoice_Year?: number;
    Month_Year?: string;
    Product_Id?: number | string;
    Product_Name: string;
    Godown_Id?: string | number;
    Godown_Name?: string;
    Bill_Qty: number | string;
    Rate: number | string;
    Amount: number | string;
    Trans_Id: string | number;
    voucher_name?: string;
    Retailer_Name: string;
    Cancel_status?: string | number;
    Coolie?: number | string | null;
    NagalBrokerage?: number | string | null;
    Packing_CH?: number | string | null;
    Total_Invoice_value: number | string;
    Retailer_Id?: number | string;
    Contact_Person?: string;
    Reatailer_Address?: string;
    Reatailer_City?: string;
    Mobile_No?: string;
    Narration?: string;
    Created_on?: string;
    Created_By?: string;
    creditLimit?: number;
    creditDays?: number;
    COST_RATE?: number;
    RM_Min_Rate?: number;
    List_Rate?: number | null;
    [key: string]: any;
}

export interface CostCenterItem {
    Trans_Id: string | number;
    Cost_Center_Name?: string;
    Cost_Category?: string;
    Cost_Category_Allias?: string;
    [key: string]: any;
}

export interface ExpenseLedgerItem {
    Trans_Id: string | number;
    Account_name: string;
    Sno?: string | number;
    Expence_Value_DR?: number | string | null;
    Expence_Value_CR?: number | string | null;
    Expense_Value_DR?: number | string | null;
    Expense_Value_CR?: number | string | null;
    [key: string]: any;
}

export interface OnlineSalesCoolieDatasets {
    Generalinfo: GeneralInfoItem[];
    Costcenter: CostCenterItem[];
    Expenses: ExpenseLedgerItem[];
}

export interface SalesExpenseAbstractRow {
    _rowKey: string;
    Trans_Id: string;
    Ledger_Date: string;
    Retailer_Name: string;
    voucher_name?: string;
    Godown_Name?: string;
    Cost_Center_Name?: string;
    Cost_Category?: string;
    invoice_no: string;
    Total_Invoice_value: number;
    Item_Count: number;
    Created_on?: string;
    Created_By?: string;
    Narration?: string;
    Actual_Coolie: number;
    Invoice_Coolie: number;
    Diff: number;
    NagalBrokerage?: number;
    Packing_CH?: number;
    [key: string]: any;
}

export interface SalesExpenseDiffBuildResult {
    abstractRows: SalesExpenseAbstractRow[];
    itemsByRowKey: Record<string, GeneralInfoItem[]>;
    costCentersByTransId: Record<string, CostCenterItem[]>;
    expensesByTransId: Record<string, ExpenseLedgerItem[]>;
    costCenterCategories: string[];
    expenseAccounts: string[];
}

/**
 * Calculates Coolie Difference in the frontend: Invoice Coolie - Actual Coolie.
 */
export const calculateCoolieDiff = (
    actualCoolie: number | string | null | undefined,
    invoiceCoolie: number | string | null | undefined
): number => {
    const actual = Number(actualCoolie ?? 0);
    const invoice = Number(invoiceCoolie ?? 0);
    const safeActual = Number.isFinite(actual) ? actual : 0;
    const safeInvoice = Number.isFinite(invoice) ? invoice : 0;
    return Number((safeInvoice - safeActual).toFixed(2));
};

/**
 * Computes signed expense value from DR / CR columns:
 * DR side is positive (+value), CR side is negative (-value).
 */
export const computeSignedExpenseValue = (
    dr: number | string | null | undefined,
    cr: number | string | null | undefined
): number => {
    const drNum = Number(dr ?? 0);
    const crNum = Number(cr ?? 0);
    const safeDr = Number.isFinite(drNum) ? drNum : 0;
    const safeCr = Number.isFinite(crNum) ? crNum : 0;
    return Number((safeDr - safeCr).toFixed(2));
};

/**
 * Computes item Bags count from explicit Bag/Bags fields or by dividing Bill_Qty by KG pack weight in Product_Name (e.g. "50KG" -> Qty / 50).
 */
export const computeItemBags = (item: Record<string, any>): number | string => {
    if (!item || typeof item !== "object") return "-";
    const explicit =
        item.Bags ?? item.bags ?? item.No_Of_Bags ?? item.Bag_Count ?? item.Alt_Act_Qty;
    if (explicit !== undefined && explicit !== null && String(explicit).trim() !== "") {
        const num = Number(explicit);
        if (Number.isFinite(num)) {
            return Number.isInteger(num) ? num : Number(num.toFixed(2));
        }
    }

    const qty = Number(item.Bill_Qty ?? 0);
    if (!Number.isFinite(qty) || qty === 0) return 0;

    let bagKg = 0;
    if (item.Bag !== undefined && item.Bag !== null && String(item.Bag).trim() !== "") {
        const parsed = parseFloat(String(item.Bag).replace(/[^0-9.]/g, ""));
        if (Number.isFinite(parsed) && parsed > 0) bagKg = parsed;
    }

    if (!bagKg && item.Product_Name) {
        const match = String(item.Product_Name).match(/(\d+(?:\.\d+)?)\s*KGS?\b/i);
        if (match) {
            const parsed = parseFloat(match[1]);
            if (Number.isFinite(parsed) && parsed > 0) bagKg = parsed;
        }
    }

    if (bagKg > 0) {
        const bags = qty / bagKg;
        return Number.isInteger(bags) ? bags : Number(bags.toFixed(2));
    }

    return "-";
};

/**
 * Calculates Actual Coolie for a single Generalinfo item as Bags * Coolie.
 * Falls back to 1 * Coolie when Bill_Qty > 0 has no pack weight on Product_Name/Bag.
 */
export const computeItemActualCoolie = (item: Record<string, any>): number => {
    const coolieRate = Number(item?.Coolie ?? 0) || 0;
    if (!coolieRate) return 0;
    const bags = computeItemBags(item);
    const bagCount = typeof bags === "number" ? bags : 1;
    return Number((bagCount * coolieRate).toFixed(2));
};

export const sanitizeKeySlug = (raw: string): string =>
    String(raw ?? "")
        .trim()
        .replace(/[^a-zA-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");

export const getExpenseAccountColumnKey = (accountName: string): string =>
    `${EXPENSE_COL_PREFIX}${sanitizeKeySlug(accountName)}`;

export const isExpenseAccountColumnKey = (key: string): boolean =>
    String(key ?? "").startsWith(EXPENSE_COL_PREFIX);

export const getExpenseActualColumnKey = (accountNameOrSlug: string): string =>
    `${EXPENSE_ACTUAL_COL_PREFIX}${sanitizeKeySlug(accountNameOrSlug)}`;

export const isExpenseActualColumnKey = (key: string): boolean =>
    String(key ?? "").startsWith(EXPENSE_ACTUAL_COL_PREFIX);

export const getExpenseDiffColumnKey = (accountNameOrSlug: string): string =>
    `${EXPENSE_DIFF_COL_PREFIX}${sanitizeKeySlug(accountNameOrSlug)}`;

export const isExpenseDiffColumnKey = (key: string): boolean =>
    String(key ?? "").startsWith(EXPENSE_DIFF_COL_PREFIX);

export const getExpenseAccountNameFromKey = (key: string): string => {
    const k = String(key ?? "");
    if (k.startsWith(EXPENSE_COL_PREFIX)) return k.slice(EXPENSE_COL_PREFIX.length);
    if (k.startsWith(EXPENSE_ACTUAL_COL_PREFIX)) return k.slice(EXPENSE_ACTUAL_COL_PREFIX.length);
    if (k.startsWith(EXPENSE_DIFF_COL_PREFIX)) return k.slice(EXPENSE_DIFF_COL_PREFIX.length);
    return "";
};

/**
 * Computes Actual value for an Expense account from the mapped Generalinfo items:
 * - For percentage expenses (e.g. "Cash Discount @ 1%"), calculates % of mapped items' (Bill_Qty * Rate).
 * - For Packing / Brokerage expenses, sums Packing_CH / NagalBrokerage from mapped items.
 */
export const computeActualExpenseForAccount = (
    accountName: string,
    items: GeneralInfoItem[]
): number => {
    const name = String(accountName ?? "").trim();
    if (!name || !Array.isArray(items) || items.length === 0) return 0;

    const pctMatch = name.match(/(\d+(?:\.\d+)?)\s*%/);
    if (pctMatch) {
        const pct = parseFloat(pctMatch[1]);
        if (Number.isFinite(pct) && pct > 0) {
            const totalItemRateValue = items.reduce((sum, it) => {
                const qty = Number(it.Bill_Qty ?? 0);
                const rate = Number(it.Rate ?? 0);
                const lineVal =
                    Number.isFinite(qty) && Number.isFinite(rate) && qty * rate !== 0
                        ? qty * rate
                        : Number(it.Amount ?? 0) || 0;
                return sum + lineVal;
            }, 0);
            return Number(((totalItemRateValue * pct) / 100).toFixed(2));
        }
    }

    if (/packing/i.test(name)) {
        return Number(
            items.reduce((sum, it) => sum + (Number(it.Packing_CH ?? 0) || 0), 0).toFixed(2)
        );
    }

    if (/broker|nagal/i.test(name)) {
        return Number(
            items.reduce((sum, it) => sum + (Number(it.NagalBrokerage ?? 0) || 0), 0).toFixed(2)
        );
    }

    return 0;
};

/**
 * Computes Diff for an Expense account between Invoice (Expenses DR - CR) and Actual.
 * Formula is Invoice - Actual:
 * - For discount/rebate accounts (credited on invoices, CR = negative), effective invoice discount is -invoiceSignedValue,
 *   so Diff = -invoiceSignedValue - actualValue (matched CR 270.66 vs Actual 270.66 yields 0; missing invoice yields -actualValue).
 * - For other expenses, Diff = invoiceSignedValue - actualValue.
 */
export const computeExpenseAccountDiff = (
    accountName: string,
    actualValue: number,
    invoiceSignedValue: number
): number => {
    if (/discount|rebate/i.test(String(accountName ?? ""))) {
        return Number((-invoiceSignedValue - actualValue).toFixed(2));
    }
    return calculateCoolieDiff(actualValue, invoiceSignedValue);
};

export const getCostCenterColumnKey = (categoryName: string): string =>
    `${COSTCENTER_COL_PREFIX}${sanitizeKeySlug(categoryName)}`;

export const isCostCenterColumnKey = (key: string): boolean =>
    String(key ?? "").startsWith(COSTCENTER_COL_PREFIX);

export const isCoolieAccountName = (accountName?: string): boolean =>
    /coolie/i.test(String(accountName ?? ""));

/**
 * Normalizes any response shape from /api/reports/externalAPI/onlineSalesCoolie
 * into the 3 datasets: Generalinfo, Costcenter, and Expenses.
 */
export const extractOnlineSalesCoolieDatasets = (
    rawResponse: any
): OnlineSalesCoolieDatasets => {
    const level1 = rawResponse?.data !== undefined ? rawResponse.data : rawResponse;
    const payload =
        level1 && typeof level1 === "object" && !Array.isArray(level1) && level1.data !== undefined
            ? level1.data
            : level1;

    if (Array.isArray(payload)) {
        if (payload.length > 0 && Array.isArray(payload[0])) {
            return {
                Generalinfo: Array.isArray(payload[0]) ? payload[0] : [],
                Costcenter: Array.isArray(payload[1]) ? payload[1] : [],
                Expenses: Array.isArray(payload[2]) ? payload[2] : [],
            };
        }
        return {
            Generalinfo: payload,
            Costcenter: [],
            Expenses: [],
        };
    }

    if (payload && typeof payload === "object") {
        const generalInfo =
            payload.Generalinfo ??
            payload.GeneralInfo ??
            payload.generalInfo ??
            payload.generalinfo ??
            [];
        const costCenter =
            payload.Costcenter ??
            payload.CostCenter ??
            payload.costCenter ??
            payload.costcenter ??
            [];
        const expenses = payload.Expenses ?? payload.expenses ?? [];

        return {
            Generalinfo: Array.isArray(generalInfo) ? generalInfo : [],
            Costcenter: Array.isArray(costCenter) ? costCenter : [],
            Expenses: Array.isArray(expenses) ? expenses : [],
        };
    }

    return {
        Generalinfo: [],
        Costcenter: [],
        Expenses: [],
    };
};

/**
 * Groups Generalinfo into Invoice-level abstract rows, maps Costcenter & Expenses via Trans_Id,
 * loads Actual Coolie from Generalinfo, Invoice Coolie from Expenses (DR positive, CR negative),
 * and exposes fields from all 3 datasets onto the abstract rows for Main Table Column Settings.
 */
export const buildSalesExpenseDiffData = (
    datasets: OnlineSalesCoolieDatasets
): SalesExpenseDiffBuildResult => {
    const generalRows = datasets.Generalinfo || [];
    const costCenterRows = datasets.Costcenter || [];
    const expenseRows = datasets.Expenses || [];

    const costCentersByTransId: Record<string, CostCenterItem[]> = {};
    const costCenterCategoriesSet = new Set<string>();
    costCenterRows.forEach((cc) => {
        const transId = String(cc?.Trans_Id ?? "").trim();
        const catName = String(cc?.Cost_Category || cc?.Cost_Category_Allias || "").trim();
        if (catName) costCenterCategoriesSet.add(catName);
        if (!transId) return;
        if (!costCentersByTransId[transId]) costCentersByTransId[transId] = [];
        costCentersByTransId[transId].push(cc);
    });

    const expensesByTransId: Record<string, ExpenseLedgerItem[]> = {};
    const expenseAccountsSet = new Set<string>();
    expenseRows.forEach((exp) => {
        const transId = String(exp?.Trans_Id ?? "").trim();
        const accName = String(exp?.Account_name ?? "").trim();
        if (accName && !isCoolieAccountName(accName)) {
            expenseAccountsSet.add(accName);
        }
        if (!transId) return;
        if (!expensesByTransId[transId]) expensesByTransId[transId] = [];
        expensesByTransId[transId].push(exp);
    });

    const costCenterCategories = Array.from(costCenterCategoriesSet);
    const expenseAccounts = Array.from(expenseAccountsSet);

    const groupedByInvoice = new Map<string, GeneralInfoItem[]>();
    generalRows.forEach((item) => {
        const transId = String(item?.Trans_Id ?? "").trim();
        const invNo = String(item?.invoice_no ?? "").trim();
        const rowKey = transId || invNo;
        if (!rowKey) return;
        if (!groupedByInvoice.has(rowKey)) {
            groupedByInvoice.set(rowKey, []);
        }
        groupedByInvoice.get(rowKey)!.push(item);
    });

    const itemsByRowKey: Record<string, GeneralInfoItem[]> = {};
    const abstractRows: SalesExpenseAbstractRow[] = [];

    groupedByInvoice.forEach((items, rowKey) => {
        const first = items[0] || ({} as GeneralInfoItem);
        const transId = String(first.Trans_Id ?? "").trim();
        const invNo = String(first.invoice_no ?? "").trim();
        itemsByRowKey[rowKey] = items;

        const actualCoolie = Number(
            items.reduce((sum, it) => sum + computeItemActualCoolie(it), 0).toFixed(2)
        );
        const nagalBrokerage = Number(
            items.reduce((sum, it) => sum + (Number(it.NagalBrokerage ?? 0) || 0), 0).toFixed(2)
        );
        const packingCharges = Number(
            items.reduce((sum, it) => sum + (Number(it.Packing_CH ?? 0) || 0), 0).toFixed(2)
        );
        const totalBillQty = Number(
            items.reduce((sum, it) => sum + (Number(it.Bill_Qty ?? 0) || 0), 0).toFixed(2)
        );
        const totalItemAmount = Number(
            items.reduce((sum, it) => sum + (Number(it.Amount ?? 0) || 0), 0).toFixed(2)
        );
        const totalBags = Number(
            items
                .reduce((sum, it) => {
                    const b = computeItemBags(it);
                    return sum + (typeof b === "number" ? b : 0);
                }, 0)
                .toFixed(2)
        );

        const mappedCostCenters = transId ? costCentersByTransId[transId] || [] : [];
        const costCenterNames = Array.from(
            new Set(
                mappedCostCenters
                    .map((c) => String(c.Cost_Center_Name ?? "").trim())
                    .filter(Boolean)
            )
        ).join(", ");
        const costCategories = Array.from(
            new Set(
                mappedCostCenters
                    .map((c) => String(c.Cost_Category || c.Cost_Category_Allias || "").trim())
                    .filter(Boolean)
            )
        ).join(", ");
        const costCategoryAliases = Array.from(
            new Set(
                mappedCostCenters
                    .map((c) => String(c.Cost_Category_Allias ?? "").trim())
                    .filter(Boolean)
            )
        ).join(", ");

        const costCenterCategoryFields: Record<string, string> = {};
        costCenterCategories.forEach((catName) => {
            const matchedNames = Array.from(
                new Set(
                    mappedCostCenters
                        .filter(
                            (cc) =>
                                String(cc.Cost_Category || cc.Cost_Category_Allias || "").trim() ===
                                catName
                        )
                        .map((cc) => String(cc.Cost_Center_Name ?? "").trim())
                        .filter(Boolean)
                )
            );
            costCenterCategoryFields[getCostCenterColumnKey(catName)] = matchedNames.join(", ");
        });

        const mappedExpenses = transId ? expensesByTransId[transId] || [] : [];
        const invoiceCoolie = Number(
            mappedExpenses
                .filter((e) => isCoolieAccountName(e.Account_name))
                .reduce(
                    (sum, e) =>
                        sum +
                        computeSignedExpenseValue(
                            e.Expence_Value_DR ?? e.Expense_Value_DR,
                            e.Expence_Value_CR ?? e.Expense_Value_CR
                        ),
                    0
                )
                .toFixed(2)
        );

        const totalExpenseDR = Number(
            mappedExpenses
                .reduce(
                    (sum, e) =>
                        sum + (Number(e.Expence_Value_DR ?? e.Expense_Value_DR ?? 0) || 0),
                    0
                )
                .toFixed(2)
        );
        const totalExpenseCR = Number(
            mappedExpenses
                .reduce(
                    (sum, e) =>
                        sum + (Number(e.Expence_Value_CR ?? e.Expense_Value_CR ?? 0) || 0),
                    0
                )
                .toFixed(2)
        );

        const diff = calculateCoolieDiff(actualCoolie, invoiceCoolie);

        const godownNames = Array.from(
            new Set(
                items.map((it) => String(it.Godown_Name ?? "").trim()).filter(Boolean)
            )
        ).join(", ");

        const productNames = Array.from(
            new Set(
                items.map((it) => String(it.Product_Name ?? "").trim()).filter(Boolean)
            )
        ).join(", ");

        const narrations = Array.from(
            new Set(
                items.map((it) => String(it.Narration ?? "").trim()).filter(Boolean)
            )
        ).join(" | ");

        const totalInvoiceVal =
            first.Total_Invoice_value !== undefined && first.Total_Invoice_value !== null
                ? Number(first.Total_Invoice_value) || 0
                : totalItemAmount;

        const expenseAccountFields: Record<string, number> = {};
        expenseAccounts.forEach((accName) => {
            const invoiceSignedVal = Number(
                mappedExpenses
                    .filter((e) => String(e.Account_name ?? "").trim() === accName)
                    .reduce(
                        (sum, e) =>
                            sum +
                            computeSignedExpenseValue(
                                e.Expence_Value_DR ?? e.Expense_Value_DR,
                                e.Expence_Value_CR ?? e.Expense_Value_CR
                            ),
                        0
                    )
                    .toFixed(2)
            );
            const actualVal = computeActualExpenseForAccount(accName, items);
            const diffVal = computeExpenseAccountDiff(accName, actualVal, invoiceSignedVal);

            expenseAccountFields[getExpenseActualColumnKey(accName)] = actualVal;
            expenseAccountFields[getExpenseAccountColumnKey(accName)] = invoiceSignedVal;
            expenseAccountFields[getExpenseDiffColumnKey(accName)] = diffVal;
        });

        abstractRows.push({
            ...first,
            ...costCenterCategoryFields,
            ...expenseAccountFields,
            _rowKey: rowKey,
            Trans_Id: transId,
            invoice_no: invNo,
            Ledger_Date: first.Ledger_Date,
            Retailer_Name: first.Retailer_Name,
            Product_Name: productNames,
            Bill_Qty: totalBillQty,
            Bags: totalBags,
            Amount: totalItemAmount,
            Godown_Name: godownNames,
            Cost_Center_Name: costCenterNames,
            Cost_Category: costCategories,
            Cost_Category_Allias: costCategoryAliases,
            Expence_Value_DR: totalExpenseDR,
            Expence_Value_CR: totalExpenseCR,
            Item_Count: items.length,
            Total_Invoice_value: totalInvoiceVal,
            Actual_Coolie: actualCoolie,
            Invoice_Coolie: invoiceCoolie,
            Diff: diff,
            NagalBrokerage: nagalBrokerage,
            Packing_CH: packingCharges,
            Narration: narrations,
        });
    });

    return {
        abstractRows,
        itemsByRowKey,
        costCentersByTransId,
        expensesByTransId,
        costCenterCategories,
        expenseAccounts,
    };
};

export const SalesExpenseDiffService = {
    getOnlineSalesCoolie: (params?: SalesExpenseDiffParams) =>
        axios.get<OnlineSalesCoolieDatasets | { success?: boolean; data?: OnlineSalesCoolieDatasets }>(
            `${getBaseURL()}api/reports/externalAPI/onlineSalesCoolie`,
            { params }
        ),
};
