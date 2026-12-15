import axios from "axios";
import { getBaseURL } from "../config/portalBaseURL";

export interface PendingPurchaseOrderItem {
    Trans_Id?: string | number;
    invoice_no: string;
    Ledger_Date: string;
    Invoice_Month?: string;
    Invoice_Year?: number;
    Month_Year?: string;
    Product_Id?: number;
    Product_Name?: string;
    Bill_Qty?: number;
    Bal_Qty?: number;
    Rate?: number;
    Amount?: number;
    voucher_name?: string;
    Retailer_Name?: string;
    Item_Count?: number;
    Total_Invoice_value?: number;
    Cancel_status?: string;
    Retailer_Id?: number;
    Contact_Person?: string;
    Reatailer_Address?: string;
    Reatailer_City?: string;
    Mobile_No?: string;
    Narration?: string;
    Order_Created?: string;
    Status_Cancel?: string;
    Created_on?: string;
    Stock_Item?: string;
    Brand?: string;
    Group_ST?: string;
    Bag?: string;
    Stock_Group?: string;
    S_Sub_Group_1?: string;
    Grade_Item_Group?: string;
    Item_Name_Modified?: string;
    POS_Group?: string;
    Active?: string;
    POS_Item_Name?: string;
    Brokerage?: number | null;
    Coolie?: number | null;
    Ledger_Name?: string;
    Ledger_Alias?: string;
    Actual_Party_Name_with_Brokers?: string;
    Party_Name?: string;
    Party_Location?: string;
    Party_Nature?: string;
    Party_Group?: string;
    Ref_Brokers?: string;
    Ref_Owners?: string;
    Party_Mobile_1?: string;
    Party_Mobile_2?: string;
    Party_District?: string;
    File_No?: string;
    Date_Added?: string;
    Payment_Mode?: string;
    Party_Mailing_Name?: string;
    Party_Mailing_Address?: string;
    GST_No?: string;
    Route_Name?: string;
    A1?: string;
    A2?: string;
    A3?: string;
    A4?: string;
    A5?: string;
    [key: string]: any;
}

export interface PendingPurchaseOrderResponse {
    data: PendingPurchaseOrderItem[];
}

export interface PendingPurchaseOrderQueryParams {
    Fromdate?: string;
    Todate?: string;
    Retailer_Id?: string | number;
    Created_by?: string | number;
    VoucherType?: string | number;
}

export const PendingPurchaseOrderReportService = {
    getPendingPurchaseOrder: (params?: PendingPurchaseOrderQueryParams) =>
        axios.get<{ success: boolean; data: PendingPurchaseOrderResponse | PendingPurchaseOrderItem[] }>(
            `${getBaseURL()}api/reports/externalAPI/pendingPurchaseOrder`,
            { params }
        ),
};

export const PendingPurchaseOrderItemReportService = {
    getPendingPurchaseOrderItem: (params?: PendingPurchaseOrderQueryParams) =>
        axios.get<{ success: boolean; data: PendingPurchaseOrderResponse | PendingPurchaseOrderItem[] }>(
            `${getBaseURL()}api/reports/externalAPI/pendingPurchaseOrderItem`,
            { params }
        ),
};
