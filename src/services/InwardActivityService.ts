import axios from "axios";
import dayjs from "dayjs";
import { getBaseURL } from "../config/portalBaseURL";

export interface InwardActivityParams {
  Fromdate?: string;
  Todate?: string;
  FromGodown?: number;
  ToGodown?: number;
  ProductId?: number;
  convertedStatus?: number;
  VoucherGroup?: string;
  VoucherType?: string | number;
}

export interface VoucherGroupMappingItem {
  Voucher_Group_Id: number | string;
  Group_Name: string;
  Group_Type?: string | null;
  Voucher_Id?: number | string | null;
  Voucher_Type?: string | null;
  Bill_Type?: string | null;
}

export interface VoucherTypeDropdownItem {
  value: number;
  label: string;
  Vocher_Type_Id: number;
  Voucher_Type: string;
  Voucher_Code?: string | null;
  Type?: string | null;
  GodownId?: number | null;
}

export interface InwardActivityApiItem {
  Arr_Id: string | number;
  Arrival_Date: string;
  Batch_No: string | null;
  From_Location?: number | null;
  To_Location?: number | null;
  Concern?: string;
  BillNo?: string;
  BatchLocation?: string;
  Product_Id: number;
  HSN_Code?: string;
  QTY: number;
  KGS: number;
  Unit_Id?: number;
  Units?: string;
  GST_Inclusive?: number;
  IS_IGST?: number;
  Gst_Rate?: number;
  Gst_P?: number;
  Cgst_P?: number;
  Sgst_P?: number;
  Igst_P?: number;
  Taxable_Value?: number;
  Round_off?: number;
  Total_Value?: number;
  Created_By?: number;
  CreatedAt?: string;
  Updated_By?: number | null;
  T_Auto_Id?: string;
  Product_Name: string;
  FromLocation: string;
  ToLocation: string;
  Arrival_Id?: string | number | null;
  Trip_Id?: string | number | null;
  Voucher_Type_Id?: number | null;
  Bill_Type?: string | null;
  Voucher_Type?: string | null;
  Voucher_Group?: string | null;
  ConvertedAsOrder?: number;
  ConvertedAsInvoice?: number;
  createdByGet?: string;
  isCancelledTrip?: number;
  TripStatus?: string;
  Trip_Status?: string;
  Narration?: string | null;
  Remarks?: string | null;
  alterationHistory?: any[];
  [key: string]: any;
}

export interface InwardActivityColumnConfig {
  key: string;
  label: string;
  enabled: boolean;
  isNumeric?: boolean;
  order: number;
}

export interface InwardActivityRow {
  id: string;
  Arrival_Date: string;
  rawDate: string;
  Product_Name: string;
  Weight: number;
  Rate: number;
  Batch: string;
  From_Location_Name: string;
  To_Location_Name: string;
  Concern: string;
  Bill_Type: string;
  Voucher_Type: string;
  Trip_Status: string;
  ConvertedAsOrder: number;
  P_Order_Label: "Yes" | "No";
  ConvertedAsInvoice: number;
  P_Invoices_Label: "Yes" | "No";
  Narration: string;
  QTY: number;
  BillNo: string;
  Total_Value: number;
  Created_By_Name: string;
  _raw: InwardActivityApiItem;
  [key: string]: any;
}

export const INITIAL_INWARD_ACTIVITY_COLUMNS: InwardActivityColumnConfig[] = [
  { key: "Arrival_Date", label: "Date", enabled: true, order: 0 },
  { key: "Product_Name", label: "Item", enabled: true, order: 1 },
  { key: "Weight", label: "Weight", enabled: true, isNumeric: true, order: 2 },
  { key: "From_Location_Name", label: "From", enabled: true, order: 3 },
  { key: "To_Location_Name", label: "To", enabled: true, order: 4 },
  { key: "Concern", label: "Concern", enabled: true, order: 5 },
  { key: "Bill_Type", label: "Bill Type", enabled: true, order: 6 },
  { key: "Trip_Status", label: "Trip Status", enabled: true, order: 7 },
  { key: "P_Order_Label", label: "P-Order", enabled: true, order: 8 },
  { key: "P_Invoices_Label", label: "P-Invoice", enabled: true, order: 9 },
  { key: "Narration", label: "Narration", enabled: true, order: 10 },
  { key: "Voucher_Type", label: "Voucher Type", enabled: false, order: 11 },
  { key: "Rate", label: "Rate", enabled: false, isNumeric: true, order: 12 },
  { key: "Batch", label: "Batch", enabled: false, order: 13 },
  { key: "QTY", label: "Qty", enabled: false, isNumeric: true, order: 14 },
  { key: "BillNo", label: "Bill No", enabled: false, order: 15 },
  { key: "Total_Value", label: "Total Value", enabled: false, isNumeric: true, order: 16 },
  { key: "Created_By_Name", label: "Created By", enabled: false, order: 17 },
];

const cleanString = (val: unknown): string => {
  if (val === null || val === undefined) return "";
  return String(val).trim();
};

const toNumber = (val: unknown): number => {
  if (typeof val === "number") return isNaN(val) ? 0 : val;
  if (typeof val === "string") {
    const parsed = parseFloat(val.replace(/,/g, "").trim());
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
};

/**
 * Normalizes raw `/api/masters/arrival` entries into display-ready rows for Inward Activity.
 */
export function buildInwardActivityRows(items: InwardActivityApiItem[]): InwardActivityRow[] {
  if (!Array.isArray(items)) return [];

  return items
    .filter((item) => {
      const billType = cleanString(item.Bill_Type);
      return Boolean(billType) && !/^unknown$/i.test(billType);
    })
    .map((item, idx) => {
    const rawDateStr = cleanString(item.Arrival_Date);
    const parsedDate = rawDateStr ? dayjs(rawDateStr) : null;
    const formattedDate = parsedDate && parsedDate.isValid() ? parsedDate.format("DD-MM-YYYY") : rawDateStr || "-";
    const isoDate = parsedDate && parsedDate.isValid() ? parsedDate.format("YYYY-MM-DD") : rawDateStr;

    const kgs = toNumber(item.KGS);
    const qty = toNumber(item.QTY);
    const weight = kgs > 0 ? kgs : toNumber(item.Weight ?? qty);

    const rate = toNumber(item.Gst_Rate ?? item.Rate ?? 0);

    const rawBatch = cleanString(item.Batch_No);
    const batch = !rawBatch || rawBatch.toLowerCase() === "null" || rawBatch === "-" ? "" : rawBatch;

    const fromLoc = cleanString(item.FromLocation) || "-";
    const toLoc = cleanString(item.ToLocation) || "-";

    const rawTripId = cleanString(item.Trip_Id ?? item.TripId ?? item.Arrival_Id);
    const hasTrip = Boolean(
      rawTripId && rawTripId !== "0" && rawTripId.toLowerCase() !== "null"
    );
    const isConvertedFlag =
      Number(item.convertedStatus ?? item.ConvertedStatus) === 1;
    const explicitTripStatus = cleanString(item.TripStatus ?? item.Trip_Status);

    const tripStatus =
      Number(item.isCancelledTrip) === 1
        ? "Cancelled"
        : explicitTripStatus.toLowerCase() === "converted" ||
          hasTrip ||
          isConvertedFlag
        ? "Converted"
        : "Not converted";

    const convertedAsOrder = Number(item.ConvertedAsOrder) === 1 ? 1 : 0;
    const convertedAsInvoice = Number(item.ConvertedAsInvoice) === 1 ? 1 : 0;

    const createdBy =
      cleanString(item.createdByGet) ||
      (item.Created_By !== undefined && item.Created_By !== null && String(item.Created_By).trim() !== ""
        ? String(item.Created_By)
        : "-");

    const uniqueId = `${cleanString(item.Arr_Id) || "row"}_${cleanString(item.Trip_Id) || idx}_${idx}`;

    const rawBillType = cleanString(item.Bill_Type);
    const billType = /^unknown$/i.test(rawBillType) ? "" : rawBillType;

    return {
      id: uniqueId,
      Arrival_Date: formattedDate,
      rawDate: isoDate,
      Product_Name: cleanString(item.Product_Name) || "-",
      Weight: weight,
      Rate: rate,
      Batch: batch,
      From_Location_Name: fromLoc,
      To_Location_Name: toLoc,
      Concern: cleanString(item.Concern) || "-",
      Bill_Type: billType,
      Voucher_Type: cleanString(item.Voucher_Type) || "Unknown",
      Trip_Status: tripStatus,
      ConvertedAsOrder: convertedAsOrder,
      P_Order_Label: convertedAsOrder === 1 ? "Yes" : "No",
      ConvertedAsInvoice: convertedAsInvoice,
      P_Invoices_Label: convertedAsInvoice === 1 ? "Yes" : "No",
      Narration: cleanString(item.Narration ?? item.narration ?? item.Remarks ?? item.remarks),
      QTY: qty,
      BillNo: cleanString(item.BillNo),
      Total_Value: toNumber(item.Total_Value),
      Created_By_Name: createdBy,
      _raw: item,
    };
  });
}

export const InwardActivityService = {
  getInwardActivity: (params?: InwardActivityParams) =>
    axios.get<{ success: boolean; data: InwardActivityApiItem[]; message?: string }>(
      `${getBaseURL()}api/masters/arrival`,
      { params }
    ),

  getVoucherGroups: (params?: { groupName?: string; voucherGroupId?: number | string }) =>
    axios.get<{ success: boolean; data: VoucherGroupMappingItem[]; message?: string }>(
      `${getBaseURL()}api/masters/voucherGroup`,
      { params }
    ),

  getVoucherTypeDropdown: (params?: { GodownId?: number | string }) =>
    axios.get<{ success: boolean; data: VoucherTypeDropdownItem[]; message?: string }>(
      `${getBaseURL()}api/masters/voucherTypeDropdown`,
      { params }
    ),
};
