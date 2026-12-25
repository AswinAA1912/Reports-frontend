import axios from "axios";
import { getBaseURL } from "../config/portalBaseURL";

export interface DirectExpenseCostingRow {
    "S.No"?: number;
    Date?: string;
    "Voucher No"?: string;
    "Debit-Acc"?: string;
    "Debit Amount"?: number;
    Item_Id?: number | null;
    Item_Name?: string;
    Batch_No?: string;
    Expence_Value?: number;
    Debit_Cost_Unmapped_Amount?: number;
    "Credit Amount"?: number;
    "Credit Cost Mapping"?: string;
    Voucher_Name?: string;
    Source_Type?: string;
    Ref_Id?: number | string;
    Acc_Id?: number | string;
    Remarks?: string;
    [key: string]: any;
}

export interface DirectExpenseAccount {
    Acc_Id: number | string;
    Account_name: string;
    Group_Name: string;
    Group_Id: number | string;
}

export interface DirectExpenseCostingResponse {
    rows: DirectExpenseCostingRow[];
    directExpenseAccounts: DirectExpenseAccount[];
}

export const DirectExpenseCostingService = {
    getDirectExpenseCosting: async (params?: {
        Fromdate?: string;
        Todate?: string;
    }): Promise<DirectExpenseCostingResponse> => {
        const res = await axios.get<{
            success: boolean;
            data: any;
        }>(`${getBaseURL()}api/reports/externalAPI/directExpenseCosting`, {
            params,
        });

        const data = res.data?.data || {};

        return {
            rows: Array.isArray(data.rows) ? data.rows : [],
            directExpenseAccounts: Array.isArray(data.directExpenseAccounts)
                ? data.directExpenseAccounts
                : [],
        };
    },
};
