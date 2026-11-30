export interface TripAbstractMetrics {
    inventoryTripSheetTonnage: number;
    materialInwardsTonnage: number;
    otherGodownTonnage: number;
    salesTripSheetTonnage: number;
    totalTonnage: number;
    totalTrips: number;
    noOfStops: number | string;
    totalDistanceKm: number | string;
    totalStaffInvolved: number | string;
    totalDuration: string;
    totalTripCost: number | string;
    averageCostPerTonnage: number | string;
}

export interface TripSheetExpandedRow {
    id: string | number;
    sNo: number;
    date: string;
    type: "Sales" | "Journal" | string;
    driverName: string;
    tripNo: number;
    staffInvolved: number | string;
    noOfStops: number | string;
    vehicleNo: string;
    totalKgs: number;
    startTime: string;
    endTime: string;
    duration: string;
    startKms: number | string;
    endKms: number | string;
    distance: number | string;
    cost: number | string;
    godownId?: number;
    godownName?: string;
}

export interface DeliveryChallanItem {
    sNo: number;
    reason: string;
    party: string;
    address: string;
    item: string;
    hsn: string;
    qty: number;
    kgs: number;
    rate: number;
    amount: number;
    transferTo: string;
}

export interface DeliveryChallanData {
    companyName: string;
    gstin: string;
    fssaiNo: string;
    hoAddress: string;
    goAddress: string;
    phone: string;
    challanNo: string | number;
    date: string;
    reasonForTransfer: string;
    vehicleNo: string;
    driverName: string;
    loadMan: string;
    tripNo: number | string;
    startTime: string;
    endTime: string;
    startKm: number;
    endKm: number;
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
    executedBy: string;
    verifiedBy: string;
}

export interface StaffLogItem {
    staffName: string;
    startTime: string;
    endTime: string;
    duration: string;
}

export interface StaffAndAssetData {
    generalInfo: {
        date: string;
        godownTrfOrSales: string;
        noOfStops: number | string;
        totalQty: number;
        narration: string;
        staffInvolved: number;
    };
    staffInfo: StaffLogItem[];
    assetsInfo: {
        vehicleNo: string;
        startTime: string;
        endTime: string;
        duration: string;
        tripNo: number | string;
        startKms: number;
        endKms: number;
        distance: number;
        tripCost: number | string;
    };
}

export const TripwiseReportService = {
    // API 1: Abstract Overview
    getTripAbstract: async (_params?: { Fromdate?: string; Todate?: string; GodownId?: number | null }): Promise<TripAbstractMetrics> => {
        // Mock fallback to match screenshot 1
        return {
            inventoryTripSheetTonnage: 110735.0,
            materialInwardsTonnage: 57430.0,
            otherGodownTonnage: 53305.0,
            salesTripSheetTonnage: 38244.0,
            totalTonnage: 148979.0,
            totalTrips: 46,
            noOfStops: "-",
            totalDistanceKm: "-",
            totalStaffInvolved: "-",
            totalDuration: "-",
            totalTripCost: "-",
            averageCostPerTonnage: "-",
        };
    },

    // API 2: Expanded Trip Sheet List
    getTripSheetsExpanded: async (_params?: { Fromdate?: string; Todate?: string; GodownId?: number | null }): Promise<TripSheetExpandedRow[]> => {
        // Seeded from provided screenshot 2
        return [
            { id: "t1", sNo: 1, date: "23-11-26", type: "Sales", driverName: "MLM.Malaisamy", tripNo: 2, staffInvolved: "-", noOfStops: "-", vehicleNo: "TN 64 AB 7260", totalKgs: 3090, startTime: "02:11 PM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
            { id: "t2", sNo: 2, date: "23-11-26", type: "Sales", driverName: "MLM.PALANI", tripNo: 2, staffInvolved: "-", noOfStops: "-", vehicleNo: "TN 64 W 0234", totalKgs: 3210, startTime: "05:20 PM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
            { id: "t3", sNo: 3, date: "23-11-26", type: "Sales", driverName: "MLM.PRABHU", tripNo: 2, staffInvolved: "-", noOfStops: "-", vehicleNo: "TN 58 AA 3659", totalKgs: 3850, startTime: "07:10 PM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
            { id: "t4", sNo: 4, date: "23-11-26", type: "Sales", driverName: "MLM.Malaisamy", tripNo: 3, staffInvolved: "-", noOfStops: "-", vehicleNo: "TN 64 AB 7260", totalKgs: 2758, startTime: "07:56 PM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
            { id: "t5", sNo: 5, date: "23-11-26", type: "Sales", driverName: "MLM.Guna", tripNo: 2, staffInvolved: "-", noOfStops: "-", vehicleNo: "TN 64 P 1549", totalKgs: 4270, startTime: "09:45 PM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
            { id: "t6", sNo: 6, date: "23-11-26", type: "Sales", driverName: "MLM.PRABHU", tripNo: 3, staffInvolved: "-", noOfStops: "-", vehicleNo: "TN 58 AA 3659", totalKgs: 2610, startTime: "10:45 PM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
            { id: "t7", sNo: 7, date: "23-11-26", type: "Sales", driverName: "MLM.PALANI", tripNo: 3, staffInvolved: "-", noOfStops: "-", vehicleNo: "TN 64 W 0234", totalKgs: 2560, startTime: "11:00 PM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
            { id: "t8", sNo: 8, date: "23-11-26", type: "Sales", driverName: "12-2pm", tripNo: 8, staffInvolved: "-", noOfStops: "-", vehicleNo: "12-2 PM", totalKgs: 1300, startTime: "05:21 AM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
            { id: "t9", sNo: 9, date: "23-11-26", type: "Sales", driverName: "2pm-4pm", tripNo: 9, staffInvolved: "-", noOfStops: "-", vehicleNo: "2-4 PM", totalKgs: 2062, startTime: "05:21 AM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
            { id: "t10", sNo: 10, date: "23-11-26", type: "Sales", driverName: "4pm-6pm", tripNo: 11, staffInvolved: "-", noOfStops: "-", vehicleNo: "4-6 pm", totalKgs: 880, startTime: "05:21 AM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
            { id: "t11", sNo: 11, date: "23-11-26", type: "Journal", driverName: "Raja", tripNo: 1, staffInvolved: "-", noOfStops: "-", vehicleNo: "TN 64 X 8246", totalKgs: 5100, startTime: "05:21 AM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
            { id: "t12", sNo: 12, date: "23-11-26", type: "Journal", driverName: "MLM.SamyDurai", tripNo: 2, staffInvolved: "-", noOfStops: "-", vehicleNo: "TN 64 W 6487", totalKgs: 3900, startTime: "05:21 AM", endTime: "-", duration: "-", startKms: "-", endKms: "-", distance: "-", cost: "-" },
        ];
    },

    // API 3: Delivery Challan Details (Modal Tab 1)
    getDeliveryChallanDetails: async (_tripId: string | number): Promise<DeliveryChallanData> => {
        return {
            companyName: "S.M TRADERS",
            gstin: "33AADFS4987M1ZL",
            fssaiNo: "12418012000818",
            hoAddress: "153, CHITRAKARA STREET, MADURAI - 625001",
            goAddress: "746-A, PULIYUR, SAYANAPURAM, SIVAGANGAI - 630611",
            phone: "9842131353, 9786131353",
            challanNo: "23705",
            date: "30/11/2026",
            reasonForTransfer: "Branch Transfer / Line Sales / Purchase Return / Job Work",
            vehicleNo: "TN 74 AY 9058",
            driverName: "MLM.Malaisamy",
            loadMan: "-",
            tripNo: 1,
            startTime: "10:23 am",
            endTime: "10:23 am",
            startKm: 0,
            endKm: 0,
            items: [
                {
                    sNo: 1,
                    reason: "Branch Transfer",
                    party: "-",
                    address: "-",
                    item: "NEW WHITEKANAM 30KG",
                    hsn: "071350",
                    qty: 3000,
                    kgs: 0,
                    rate: 0,
                    amount: 0,
                    transferTo: "Smt Mill",
                },
            ],
            taxableValue: 0,
            igst: 0,
            cgst: 0,
            sgst: 0,
            totalTax: 0,
            otherExpenses: 0,
            roundOff: 0,
            grandTotal: 0,
            preparedBy: "Staff",
            executedBy: "Supervisor",
            verifiedBy: "Manager",
        };
    },

    // API 4: Staff & Assets Info (Modal Tab 2)
    getStaffAndAssetDetails: async (_tripId: string | number): Promise<StaffAndAssetData> => {
        return {
            generalInfo: {
                date: "23-11-26",
                godownTrfOrSales: "Sales",
                noOfStops: 12,
                totalQty: 3090,
                narration: "-",
                staffInvolved: 4,
            },
            staffInfo: [
                { staffName: "Saravanan", startTime: "01:10 PM", endTime: "01:20 PM", duration: "0:10" },
                { staffName: "Kumar", startTime: "01:10 PM", endTime: "01:30 PM", duration: "0:20" },
                { staffName: "PAVAN KUMAR", startTime: "01:10 PM", endTime: "03:11 PM", duration: "2:01" },
                { staffName: "UDAY KUMAR", startTime: "01:10 PM", endTime: "03:11 PM", duration: "2:01" },
                { staffName: "MLM.Malaisamy", startTime: "02:11 PM", endTime: "03:11 PM", duration: "1:00" },
            ],
            assetsInfo: {
                vehicleNo: "TN 64 AB 7260",
                startTime: "02:11 PM",
                endTime: "03:11 PM",
                duration: "1:00",
                tripNo: 2,
                startKms: 10100,
                endKms: 10159,
                distance: 59,
                tripCost: "-",
            },
        };
    },
};
