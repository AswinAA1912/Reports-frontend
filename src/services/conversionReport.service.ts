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

const MOCK_CONVERSION_ABSTRACT: ConversionAbstractData = {
    tonnageSummary: [
        { category: "Adj Tonnage", input: 5146, output: 4542, wastage: 604 },
        { category: "Wt.Chk Tonnage", input: 15113, output: 15026, wastage: 87 },
        { category: "Cleaning Tonnage", input: 2658, output: 2551, wastage: 107 },
        { category: "Atty Tonnage", input: "-", output: "-", wastage: "-" },
        { category: "Diff tonnage", input: 69145, output: 69100, wastage: 45 },
    ],
    overview: {
        totalConversionEntries: 12,
        totalInputQuantity: 92063,
        totalOutputQuantity: 91221,
        totalWastage: 842,
        conversionYield: "99%",
        totalDurations: "-",
        totalStaffInvolved: 12,
        totalConversionCost: "-",
        averageCostPerTonnage: "-",
    },
};

const MOCK_CONVERSION_EXPANDED_ROWS: ConversionExpandedRow[] = [
    {
        id: "conv-1",
        sno: 1,
        date: "23/11/2026",
        vchNo: "GA/002430/26-27",
        voucher: "ON_G.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 300,
        productions: "",
        to: "",
        pTonnage: 300,
        conversionWastage: "",
        diff: 0,
        diffPercent: 0,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "DD GRAM-DHALL 50KG",
                from: "Main Location",
                cTonnage: 300,
                productions: "SMT GRAM-DHALL 30KG",
                to: "Main Location",
                pTonnage: 300,
            },
        ],
    },
    {
        id: "conv-2",
        sno: 2,
        date: "23/11/2026",
        vchNo: "GA/002429/26-27",
        voucher: "ON_G.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 60,
        productions: "",
        to: "",
        pTonnage: 60,
        conversionWastage: "",
        diff: 0,
        diffPercent: 0,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "SUMO MALDA 30KG",
                from: "Main Location",
                cTonnage: 60,
                productions: "SMT MALDA 30KG",
                to: "Main Location",
                pTonnage: 60,
            },
        ],
    },
    {
        id: "conv-3",
        sno: 3,
        date: "23/11/2026",
        vchNo: "GA/002431/26-27",
        voucher: "ON_G.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 30,
        productions: "",
        to: "",
        pTonnage: 30,
        conversionWastage: "",
        diff: 0,
        diffPercent: 0,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "999 WHITEGRAM-AA 30KG",
                from: "Main Location",
                cTonnage: 30,
                productions: "999 WhiteGram-AA 1kg",
                to: "Main Location",
                pTonnage: 30,
            },
        ],
    },
    {
        id: "conv-4",
        sno: 4,
        date: "23/11/2026",
        vchNo: "GA/002422/26-27",
        voucher: "ON_G.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 9.7,
        productions: "",
        to: "",
        pTonnage: 2.6,
        conversionWastage: "",
        diff: -7.1,
        diffPercent: -73.2,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "1000 Whitegram-AA 1Kg",
                from: "Main Location",
                cTonnage: 3,
                productions: "5-Star Whitegram-AA 1kg",
                to: "Main Location",
                pTonnage: 1.5,
                staffInvolved: "VELMURUGAN",
            },
            {
                consumption: "Akash Toor-Dhall 1kg",
                from: "Main Location",
                cTonnage: 1.9,
                productions: "Black Rice 1kg",
                to: "Main Location",
                pTonnage: 0.6,
            },
            {
                consumption: "Batcha Gulabi 1kg",
                from: "Main Location",
                cTonnage: 1.8,
                productions: "G.R Toor-Dhall 1kg",
                to: "Main Location",
                pTonnage: 0.5,
            },
            {
                consumption: "Brazil Thattai 1kg",
                from: "Main Location",
                cTonnage: 0.1,
            },
            {
                consumption: "USA Green-Peas 1kg",
                from: "Main Location",
                cTonnage: 2,
            },
            {
                consumption: "II Moong 1kg",
                from: "Main Location",
                cTonnage: 0.9,
            },
        ],
    },
    {
        id: "conv-5",
        sno: 5,
        date: "23/11/2026",
        vchNo: "GA/002423/26-27",
        voucher: "ON_G.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 30,
        productions: "",
        to: "",
        pTonnage: 30,
        conversionWastage: "",
        diff: 0,
        diffPercent: 0,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "DD PEAS-DHALL 30KG",
                from: "Main Location",
                cTonnage: 30,
                productions: "ROSE PEAS-DHALL 30KG",
                to: "Main Location",
                pTonnage: 30,
            },
        ],
    },
    {
        id: "conv-6",
        sno: 6,
        date: "23/11/2026",
        vchNo: "GA/002424/26-27",
        voucher: "ON_G.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 400,
        productions: "",
        to: "",
        pTonnage: 400,
        conversionWastage: "",
        diff: 0,
        diffPercent: 0,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "ROSE PEAS-DHALL 50KG",
                from: "Main Location",
                cTonnage: 400,
                productions: "DD PEAS-DHALL 50KG",
                to: "Main Location",
                pTonnage: 400,
            },
        ],
    },
    {
        id: "conv-7",
        sno: 7,
        date: "23/11/2026",
        vchNo: "GA/002425/26-27",
        voucher: "ON_G.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 150,
        productions: "",
        to: "",
        pTonnage: 150,
        conversionWastage: "",
        diff: 0,
        diffPercent: 0,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "NADU MOONG 50KG",
                from: "Main Location",
                cTonnage: 150,
                productions: "NADU MOONG 30KG",
                to: "Main Location",
                pTonnage: 150,
            },
        ],
    },
    {
        id: "conv-8",
        sno: 8,
        date: "23/11/2026",
        vchNo: "GA/002426/26-27",
        voucher: "ON_G.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 60,
        productions: "",
        to: "",
        pTonnage: 60,
        conversionWastage: "",
        diff: 0,
        diffPercent: 0,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "BLACK PEARL BLACKKANAM 30KG",
                from: "Main Location",
                cTonnage: 60,
                productions: "BLACK-PEARL BLACKKANAM 50KG",
                to: "Main Location",
                pTonnage: 50,
            },
            {
                productions: "Black-Pearl Blackkanam 1kg",
                to: "Main Location",
                pTonnage: 10,
            },
        ],
    },
    {
        id: "conv-9",
        sno: 9,
        date: "23/11/2026",
        vchNo: "GA/002428/26-27",
        voucher: "ON_G.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 50,
        productions: "",
        to: "",
        pTonnage: 50,
        conversionWastage: "",
        diff: 0,
        diffPercent: 0,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "G.R TOOR-DHALL 50KG",
                from: "Main Location",
                cTonnage: 50,
                productions: "G.R TOOR-DHALL 30KG",
                to: "Main Location",
                pTonnage: 30,
            },
            {
                productions: "G.R Toor-Dhall 1kg",
                to: "Main Location",
                pTonnage: 20,
            },
        ],
    },
    {
        id: "conv-10",
        sno: 10,
        date: "23/11/2026",
        vchNo: "GA/002427/26-27",
        voucher: "ON_G.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 30,
        productions: "",
        to: "",
        pTonnage: 30,
        conversionWastage: "",
        diff: 0,
        diffPercent: 0,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "STRAWBERRY MOONG 30KG",
                from: "Main Location",
                cTonnage: 30,
                productions: "Strawberry Moong 1Kg",
                to: "Main Location",
                pTonnage: 30,
            },
        ],
    },
    {
        id: "conv-11",
        sno: 11,
        date: "23/11/2026",
        vchNo: "GA/002432/26-27",
        voucher: "ON_G.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 1,
        productions: "",
        to: "",
        pTonnage: 1,
        conversionWastage: "",
        diff: 0,
        diffPercent: 0,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "AM-Rengoon Mochai 1kg",
                from: "Main Location",
                cTonnage: 1,
                productions: "AM-Rengoon Mochai 1kg",
                to: "Main Location",
                pTonnage: 1,
            },
        ],
    },
    {
        id: "conv-12",
        sno: 12,
        date: "23/11/2026",
        vchNo: "MA/003509/26-27",
        voucher: "ON_M.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 1.1,
        productions: "",
        to: "",
        pTonnage: 0,
        conversionWastage: "",
        diff: -1.1,
        diffPercent: -100,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "Nadu Moong 1kg",
                from: "Smt Mill",
                cTonnage: 0.5,
                staffInvolved: "VASUGI",
            },
            {
                consumption: "AM-Rengoon Mochai 1kg",
                from: "Smt Mill",
                cTonnage: 0.6,
                staffInvolved: "A.KAVITHA",
            },
            {
                staffInvolved: "THEERTHAM",
            },
        ],
    },
    {
        id: "conv-13",
        sno: 13,
        date: "23/11/2026",
        vchNo: "MA/003501/26-27",
        voucher: "ON_M.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 90,
        productions: "",
        to: "",
        pTonnage: 0,
        conversionWastage: "",
        diff: -90,
        diffPercent: -100,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "LION MASOOR-DHALL 30KG",
                from: "Smt Mill",
                cTonnage: 30,
            },
            {
                consumption: "SMT MOONG DHALL 30KG",
                from: "Smt Mill",
                cTonnage: 30,
            },
            {
                consumption: "AM-RENGOON MOCHAI 30KG",
                from: "Smt Mill",
                cTonnage: 30,
            },
        ],
    },
    {
        id: "conv-14",
        sno: 14,
        date: "23/11/2026",
        vchNo: "MA/003508/26-27",
        voucher: "ON_M.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 92,
        productions: "",
        to: "",
        pTonnage: 90,
        conversionWastage: "",
        diff: -2,
        diffPercent: -2.17,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                consumption: "Salippu-Kadalai Mochai 1kg",
                from: "Smt Mill",
                cTonnage: 30,
                productions: "SALIPPU-KADALAI MOCHAI 30KG",
                to: "Smt Mill",
                pTonnage: 30,
                staffInvolved: "VASUGI",
            },
            {
                consumption: "1000 Whitegram-AA 1Kg",
                from: "Smt Mill",
                cTonnage: 30,
                productions: "1000 WHITEGRAM-AA 30KG",
                to: "Smt Mill",
                pTonnage: 30,
                staffInvolved: "A.KAVITHA",
            },
            {
                consumption: "AM-Rengoon Mochai 1kg",
                from: "Smt Mill",
                cTonnage: 30,
                productions: "AM-RENGOON MOCHAI 30KG",
                to: "Smt Mill",
                pTonnage: 30,
                staffInvolved: "THEERTHAM",
            },
            {
                consumption: "ZZ AM.MOCHAI-BAG 30KG",
                from: "Smt Mill",
                cTonnage: 1,
            },
            {
                consumption: "ZZ SKYPE-BAG 30KG",
                from: "Smt Mill",
                cTonnage: 1,
            },
        ],
    },
    {
        id: "conv-15",
        sno: 15,
        date: "23/11/2026",
        vchNo: "MA/003502/26-27",
        voucher: "ON_M.ADJ - SJ",
        consumption: "",
        from: "",
        cTonnage: 0,
        productions: "",
        to: "",
        pTonnage: 1.4,
        conversionWastage: "",
        diff: 1.4,
        diffPercent: 0,
        narration: "",
        staffInvolved: "",
        staffManHours: "",
        assetsDurations: "",
        items: [
            {
                productions: "Mochai Kalivu 1kg",
                to: "Smt Mill",
                pTonnage: 0.1,
                staffInvolved: "VASUGI",
            },
            {
                productions: "II Thattai Dhall 1kg",
                to: "Smt Mill",
                pTonnage: 0.8,
                staffInvolved: "A.KAVITHA",
            },
            {
                productions: "II Malda-Dhall 1kg",
                to: "Smt Mill",
                pTonnage: 0.5,
                staffInvolved: "THEERTHAM",
            },
        ],
    },
];

const MOCK_STAFF_ASSET_DETAILS: ConversionStaffAndAssetData = {
    generalInfo: {
        date: "23-11-2026",
        conversionType: "Cleaning",
        totalInQty: 5000,
        totalOutQty: 4900,
        wastage: 100,
        narration: "-",
        staffInvolved: 4,
    },
    staffInfo: [
        { staffInvolved: "Saravanan", startTime: "01:10 PM", endTime: "01:20 PM", durations: "00:10" },
        { staffInvolved: "Kumar", startTime: "01:10 PM", endTime: "01:30 PM", durations: "00:20" },
        { staffInvolved: "PAVAN KUMAR", startTime: "01:10 PM", endTime: "03:11 PM", durations: "02:01" },
        { staffInvolved: "UDAY KUMAR", startTime: "01:10 PM", endTime: "03:11 PM", durations: "02:01" },
    ],
    assetsInfo: {
        assetName: "Colour Sort",
        startTime: "02:11 PM",
        endTime: "03:11 PM",
        duration: "01:00",
        conversionCost: "-",
        staffManHours: "04:32",
    },
};

export const ConversionReportService = {
    getConversionAbstract: async (_params?: {
        Fromdate?: string;
        Todate?: string;
        Voucher?: string;
    }): Promise<ConversionAbstractData> => {
        return MOCK_CONVERSION_ABSTRACT;
    },

    getConversionExpanded: async (params?: {
        Fromdate?: string;
        Todate?: string;
        Voucher?: string;
    }): Promise<ConversionExpandedRow[]> => {
        if (params?.Voucher && params.Voucher !== "All") {
            return MOCK_CONVERSION_EXPANDED_ROWS.filter(
                (r) => r.voucher === params.Voucher
            );
        }
        return MOCK_CONVERSION_EXPANDED_ROWS;
    },

    getConversionStaffAndAssetDetails: async (
        _entryId: string
    ): Promise<ConversionStaffAndAssetData> => {
        return MOCK_CONVERSION_ASSET_DETAILS_WITH_DEFAULTS();
    },
};

function MOCK_CONVERSION_ASSET_DETAILS_WITH_DEFAULTS(): ConversionStaffAndAssetData {
    return MOCK_STAFF_ASSET_DETAILS;
}
