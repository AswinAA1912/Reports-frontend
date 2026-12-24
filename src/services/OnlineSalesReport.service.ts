import axios from "axios";
import { getBaseURL } from "../config/portalBaseURL";

/* =========================
   Types
========================= */

export interface OnlineSalesReport {
    Ledger_Date: string;
    Retailer_Name: string;
    voucher_name: string;
    Ref_Brokers: string;
    Party_Location: string;
    Party_District: string;
    invoice_no: string;
    Total_Invoice_value: string;
    Item_Count: String;
    Product_Name: string;
    Bill_Qty: string;
    Rate: string;
    Amount: string;
}

export interface SalesGroupConfig {
    filterType?: string;
    tableId?: number;
    columnName: string;
    tableName?: string;
    aliasName?: string;
    valueColumn?: string;

    FilterLevel?: number;
    Level_Id?: number;

    isGroupFilter?: boolean;
    listTypes?: string;

    displayName?: string;
    groupOrder?: number;

    options?: {
        value: string;
        label: string;
    }[];
}

/* ---------------- GROUPING API ---------------- */

export const stockGroupingService = {
    getGroupingConfig: (reportName: string) =>
        axios.get<{ success: boolean; data: SalesGroupConfig[] }>(
            `${getBaseURL()}api/sales/salesFilterDropdown`,
            { params: { reportName } }
        ),
};

/* =========================
   Service
========================= */

export const OnlineSalesReportService = {
    getReports: (params?: { Fromdate?: string; Todate?: string; invoice_no?: string }) =>
        axios.get<{ success: boolean; data: OnlineSalesReport[] }>(
            `${getBaseURL()}api/reports/externalAPI/onlineSalesReport`,
            { params }
        ),
};

export const OnlineSalesReportItemService = {
    getReportsitem: (params?: { Fromdate?: string; Todate?: string; invoice_no?: string }) =>
        axios.get<{ success: boolean; data: OnlineSalesReport[] }>(
            `${getBaseURL()}api/reports/externalAPI/onlineSalesReportItem`,
            { params }
        ),
};

export const onlineSalesReportLOLService = {
    getReportsLOL: (params?: { Fromdate?: string; Todate?: string; invoice_no?: string }) =>
        axios.get<{ success: boolean; data: OnlineSalesReport[] }>(
            `${getBaseURL()}api/reports/externalAPI/onlineSalesReportLOL`,
            { params }
        ),
};

export const onlineSalesReportItemLOLService = {
    getReportsItemLOL: (params?: { Fromdate?: string; Todate?: string; invoice_no?: string }) =>
        axios.get<{ success: boolean; data: OnlineSalesReport[] }>(
            `${getBaseURL()}api/reports/externalAPI/onlineSalesReportItemLOL`,
            { params }
        )
}

export interface SalesInvoicePaidItem {
    Do_Id?: string | number;
    Do_Inv_No?: string;
    invoice_no?: string;
    Inv_No?: string;
    Credit_Amt?: number | string;
    Debit_Amt?: number | string;
    Total_Invoice_value?: number | string;
    Paid_Amount?: number | string;
    paid_amount?: number | string;
    Paid_Amt?: number | string;
    Total_Paid?: number | string;
    Receipt_Amount?: number | string;
    Paid?: number | string;
    Bal_Amount?: number | string;
    Balance_Amount?: number | string;
    Pending_Amount?: number | string;
    Payment_Status?: string;
    Status?: string;
    [key: string]: any;
}

export const salesInvoicePaymentDetailsService = {
    getPaidDetails: (params?: { Fromdate?: string; Todate?: string; fromDate?: string; toDate?: string }) => {
        const fromVal = params?.Fromdate ?? params?.fromDate;
        const toVal = params?.Todate ?? params?.toDate;
        return axios.get<{ success: boolean; data: SalesInvoicePaidItem[] }>(
            `${getBaseURL()}api/reports/externalAPI/SalesReportPaymentDetails`,
            {
                params: {
                    Fromdate: fromVal,
                    FromDate: fromVal,
                    Todate: toVal,
                },
            }
        );
    },
};
