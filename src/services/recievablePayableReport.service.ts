import axios from "axios";
import { getBaseURL } from "../config/portalBaseURL";

/* ================= TYPES ================= */

export interface RecievablePayableItem {
  Acc_Id: string;
  Account_name: string;
  invoice_date: string;
  invoice_no: string;
  Bal_Amount: number;
  CR_DR?: string;
  Group_Name?: string;
  Group_Id?: string | number;
}

/* ================= API SERVICES ================= */

export const RecievablePayableReportService = {
  getRecievablePayable: (params?: {
    Todate?: string;
    Acc_Id?: string | number;
  }) =>
    axios.get<{ success: boolean; data: RecievablePayableItem[] }>(
      `${getBaseURL()}api/reports/externalAPI/recievablePayable`,
      { params }
    ),

  getReceivables: (params?: { Todate?: string }) =>
    axios.get<{ success: boolean; data: RecievablePayableItem[] }>(
      `${getBaseURL()}api/reports/externalAPI/recievable`,
      { params }
    ),

  getPayables: (params?: { Todate?: string }) =>
    axios.get<{ success: boolean; data: RecievablePayableItem[] }>(
      `${getBaseURL()}api/reports/externalAPI/payable`,
      { params }
    ),
};
