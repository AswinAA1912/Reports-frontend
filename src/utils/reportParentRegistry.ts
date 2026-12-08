/**
 * Central Registry & Matching Utilities for Report Parent Names across:
 * - Report Screens & Quick-Save Templates (PageHeader & SettingsService.saveReportSettings)
 * - User Rights Management (UserRights.tsx & menuRights.ts)
 * - Report Settings (ReportSettings.tsx)
 * - Batch Export (BatchExportScreen.tsx)
 */

const menuRouteToNameMap = new Map<string, string>();
const menuNameAliasCache = new Map<string, string>();

/**
 * Registers menu route -> menu name mappings returned from MenuService.getMenus().
 * Keeps the menuMaster `sub.name` as the canonical Parent Report Name across the app.
 */
export function registerMenuParentNames(menus: any[]): void {
  if (!Array.isArray(menus)) return;
  menus.forEach((main: any) => {
    const subList = Array.isArray(main?.SubMenu) ? main.SubMenu : [];
    subList.forEach((sub: any) => {
      const rUrl = String(sub?.rUrl || sub?.path || "").trim();
      const name = String(sub?.name || sub?.label || "").trim();
      if (rUrl && name) {
        menuRouteToNameMap.set(normalizeRoutePath(rUrl), name);
        menuNameAliasCache.set(normalizeWithoutReportWord(name), name);
      }
    });
  });
}

export function normalizeRoutePath(path: string): string {
  return String(path || "")
    .trim()
    .toLowerCase()
    .replace(/\/+/g, "/")
    .replace(/\/$/, "");
}

/**
 * Basic normalization: lowercase, unify common spelling variants (recievable -> receivable),
 * strip punctuation/whitespace.
 */
export function normalizeParentStrict(val: string): string {
  return String(val || "")
    .trim()
    .toLowerCase()
    .replace(/recievable/g, "receivable")
    .replace(/shetsheet/g, "shet sheet")
    .replace(/[\s\-_/&.,():]+/g, "");
}

/**
 * Normalization ignoring the generic trailing/standalone word "report(s)"
 * while keeping distinguishing qualifiers like "admin", "lol", "count", "grouping", "item", etc.
 */
export function normalizeWithoutReportWord(val: string): string {
  const cleaned = String(val || "")
    .trim()
    .toLowerCase()
    .replace(/recievable/g, "receivable")
    .replace(/shetsheet/g, "shet sheet")
    .replace(/\breports?\b/g, " ")
    .replace(/[\s\-_/&.,():]+/g, "");
  return cleaned;
}

/**
 * Known equivalence groups where legacy templates, route paths, or screen titles differ
 * beyond simple spacing / "report" word differences.
 */
const PARENT_REPORT_ALIAS_GROUPS: string[][] = [
  [
    "RECIEVABLE PAYABLE",
    "RECEIVABLE PAYABLE",
    "RECEIVABLE & PAYABLE",
    "RECIEVABLE & PAYABLE",
    "RECEIVABLE & PAYABLE REPORT",
    "RECIEVABLE PAYABLE REPORT",
    "OUTSTANDING MANAGEMENT",
    "OUTSTANDING MANAGEMENT REPORT",
    "/recievablePayable",
    "/outstandingManagement",
  ],
  [
    "SHET SHEET",
    "SHET SHEET REPORT",
    "SHETSHEET",
    "SHETSHEET REPORT",
    "SHET SHEET PENDING REPORT",
    "/shetSheet",
  ],
  [
    "STOCK DIFFERENCE",
    "STOCK DIFFERENCE REPORT",
    "STOCK DIFF",
    "STOCK DIFF REPORT",
    "/stockDifference",
  ],
  [
    "GROUP WISE ITEM",
    "GROUP WISE ITEM REPORT",
    "OVERALL ITEMWISE",
    "OVERALL ITEMWISE REPORT",
    "/overallItemwise",
  ],
  [
    "RATE MASTER ADMIN",
    "RATE MASTER ADMIN REPORT",
    "STOCK VALUE RATE MASTER ADMIN",
    "/rateMasterAdmin",
  ],
  [
    "RATE MASTER",
    "STOCK VALUE RATE MASTER",
    "STOCK VALUE RATE MASTER REPORT",
    "/rateMaster",
  ],
  [
    "ACCOUNTING OUTSTANDING",
    "ACCOUNTING OUTSTANDING REPORT",
    "ACCOUNT OUTSTANDING",
    "/accountingOutstanding",
    "/accountOutstanding",
  ],
  [
    "UNIT ECONOMICS ADMIN",
    "UNIT ECONOMICS ADMIN REPORT",
    "/uniteconomicsAdmin",
  ],
  [
    "UNIT ECONOMICS",
    "UNIT ECONOMICS REPORT",
    "/uniteconomics",
  ],
  [
    "OVERALL STAFF",
    "OVERALL STAFF REPORT",
    "/overallStaffReport",
  ],
  [
    "TRIPWISE",
    "TRIPWISE REPORT",
    "TRIP DETAILS",
    "TRIP DETAILS REPORT",
    "/tripDetails",
    "/tripwiseReport",
  ],
  [
    "CONVERSION",
    "CONVERSION REPORT",
    "/conversionReport",
    "/conversionreport",
  ],
  [
    "SALES STOCK GODOWN",
    "SALES STOCK GODOWN TONNAGE",
    "SALES STOCK GODOWN TONNAGE REPORT",
    "/salesStockGodown",
  ],
  [
    "BATCHWISE STOCK",
    "BATCHWISE STOCK REPORT",
    "/batchwisestock",
  ],
  [
    "ONLINE SALES REPORT LOL",
    "ONLINE SALES LOL",
    "/salesreportLOL",
  ],
  [
    "ONLINE SALES",
    "ONLINE SALES REPORT",
    "/salesreport",
  ],
  [
    "ONLINE PURCHASE",
    "ONLINE PURCHASE REPORT",
    "/purchasereport",
  ],
  [
    "PURCHASE ITEM PAYMENT",
    "PURCHASE ITEM & INVOICE PAYMENT REPORT",
    "PURCHASE ITEM INVOICE PAYMENT REPORT",
    "/purchaseItemPayment",
  ],
  [
    "PURCHASE PAYMENT",
    "PURCHASE PAYMENT REPORT",
    "/purchasePayment",
  ],
  [
    "PURCHASE DELIVERY",
    "PURCHASE DELIVERY REPORT",
    "/purchaseDelivery",
  ],
  [
    "PURCHASE DETAILED",
    "PURCHASE REPORT",
    "/purchaseDetailed",
  ],
  [
    "LEDGER WISE ITEM",
    "LEDGER WISE ITEM DETAILS",
    "LEDGER ITEM",
    "/reports/ledger-item",
  ],
  [
    "LOS STAFF BASED",
    "LOS STAFF BASED REPORT",
    "/staffBasedLOS",
  ],
  [
    "EXPENSE",
    "EXPENSES",
    "EXPENSES REPORT",
    "/expense",
  ],
  [
    "CASH BOX",
    "CASHBOX",
    "CASH BOX REPORT",
    "/cashbox",
  ],
  [
    "DAY ABSTRACT",
    "DAY ABSTRACT REPORT",
    "/dayAbstract",
  ],
  [
    "STOCK ABSTRACT",
    "STOCK ABSTRACT REPORT",
    "/stockAbstract",
  ],
  [
    "BANK ABSTRACT",
    "BANK ABSTRACT REPORT",
    "/bankAbstract",
  ],
  [
    "INWARD ACTIVITY",
    "INWARD ACTIVITY REPORT",
    "/inwardActivity",
    "/inward-activity",
  ],
  [
    "STOCK VALUE",
    "STOCK VALUE REPORT",
    "STOCKVALUE",
    "/stockValue",
    "/stockvalue",
  ],
  [
    "PENDING PURCHASE ORDER",
    "PENDING PURCHASE ORDER REPORT",
    "/pendingpurchaseorder",
    "/pendingPurchaseOrder",
  ],
  [
    "SALES EXPENSE DIFF",
    "SALES EXPENSE DIFF REPORT",
    "/salesexpensediff",
    "/salesExpenseDiff",
  ],
];

// Precompute normalized lookup -> group index
const aliasGroupLookup = new Map<string, number>();
PARENT_REPORT_ALIAS_GROUPS.forEach((group, groupIdx) => {
  group.forEach((alias) => {
    const normStrict = normalizeParentStrict(alias);
    const normNoReport = normalizeWithoutReportWord(alias);
    if (normStrict) aliasGroupLookup.set(normStrict, groupIdx);
    if (normNoReport) aliasGroupLookup.set(normNoReport, groupIdx);
  });
});

function getAliasGroupIndex(val: string): number | undefined {
  const s1 = normalizeParentStrict(val);
  if (s1 && aliasGroupLookup.has(s1)) return aliasGroupLookup.get(s1);
  const s2 = normalizeWithoutReportWord(val);
  if (s2 && aliasGroupLookup.has(s2)) return aliasGroupLookup.get(s2);
  return undefined;
}

/**
 * Checks whether two report parent identifiers / menu names / route paths refer to the same report.
 */
export function areParentReportsEquivalent(a?: string | null, b?: string | null): boolean {
  const strA = String(a || "").trim();
  const strB = String(b || "").trim();
  if (!strA || !strB) return false;

  if (strA.toUpperCase() === strB.toUpperCase()) return true;

  const strictA = normalizeParentStrict(strA);
  const strictB = normalizeParentStrict(strB);
  if (strictA && strictB && strictA === strictB) return true;

  const noRepA = normalizeWithoutReportWord(strA);
  const noRepB = normalizeWithoutReportWord(strB);
  if (noRepA && noRepB && noRepA === noRepB) return true;

  const grpA = getAliasGroupIndex(strA);
  const grpB = getAliasGroupIndex(strB);
  if (grpA !== undefined && grpB !== undefined && grpA === grpB) return true;

  return false;
}

/**
 * Resolves the canonical Parent Report Name for saving templates & Batch Export.
 * Prefers the registered menuMaster `sub.name` for the given route path so
 * Template, User Rights, and Batch Export always share the exact same Parent Name.
 */
export function resolveCanonicalParentName(routePath?: string, fallbackName?: string): string {
  const cleanRoute = normalizeRoutePath(routePath || "");
  if (cleanRoute && menuRouteToNameMap.has(cleanRoute)) {
    return menuRouteToNameMap.get(cleanRoute)!;
  }

  const fb = String(fallbackName || "").trim();
  if (fb) {
    const fbNorm = normalizeWithoutReportWord(fb);
    if (menuNameAliasCache.has(fbNorm)) {
      return menuNameAliasCache.get(fbNorm)!;
    }
    const grpIdx = getAliasGroupIndex(fb);
    if (grpIdx !== undefined) {
      for (const [, menuName] of menuRouteToNameMap.entries()) {
        if (getAliasGroupIndex(menuName) === grpIdx) {
          return menuName;
        }
      }
    }
    return fb;
  }

  return cleanRoute.replace("/", "").replace(/-/g, " ").toUpperCase();
}

/**
 * Returns all possible parent report query strings / aliases to query via `getReportsByParent`.
 */
export function getParentReportQueryVariants(
  menuOrParentName?: string,
  routePath?: string,
  extraFallbackName?: string
): string[] {
  const candidates = new Set<string>();
  const addVariants = (raw?: string) => {
    const clean = String(raw || "").trim();
    if (!clean) return;
    candidates.add(clean);
    candidates.add(clean.toUpperCase());
    candidates.add(clean.toLowerCase());
  };

  addVariants(menuOrParentName);
  addVariants(extraFallbackName);

  const canonical = resolveCanonicalParentName(routePath, menuOrParentName || extraFallbackName);
  addVariants(canonical);

  [menuOrParentName, extraFallbackName, routePath, canonical].forEach((val) => {
    if (!val) return;
    const grpIdx = getAliasGroupIndex(val);
    if (grpIdx !== undefined) {
      PARENT_REPORT_ALIAS_GROUPS[grpIdx].forEach((alias) => {
        if (!alias.startsWith("/")) {
          addVariants(alias);
        }
      });
    }
  });

  return Array.from(candidates);
}

/**
 * Extracts and deduplicates all matching templates for a menu/report item
 * from `SettingsService.getReportList()` (`templatesData`).
 * Supports both grouped object (`{ [parent]: ReportItem[] }`) and flat array shapes.
 */
export function getTemplatesForMenuItem(
  templatesData: Record<string, any> | any[] | null | undefined,
  menuName?: string,
  routePath?: string,
  extraFallbackName?: string
): any[] {
  if (!templatesData) return [];

  const matched: any[] = [];
  const seenIds = new Set<number>();

  const targets = [menuName, routePath, extraFallbackName].filter(
    (t): t is string => Boolean(t && String(t).trim())
  );

  const isMatch = (parentKey: string, itemName?: string) => {
    return targets.some(
      (target) =>
        areParentReportsEquivalent(parentKey, target) ||
        (itemName && areParentReportsEquivalent(itemName, target))
    );
  };

  if (Array.isArray(templatesData)) {
    templatesData.forEach((item: any) => {
      const pKey = String(item?.Parent_Report || item?.parentReport || "").trim();
      if (isMatch(pKey, item?.Report_Name)) {
        const id = Number(item.Report_Id ?? item.id);
        if (!isNaN(id) && !seenIds.has(id)) {
          seenIds.add(id);
          matched.push(item);
        }
      }
    });
    return matched;
  }

  Object.entries(templatesData).forEach(([parentKey, items]) => {
    if (!Array.isArray(items)) return;
    if (isMatch(parentKey)) {
      items.forEach((t: any) => {
        const id = Number(t?.Report_Id ?? t?.id);
        if (!isNaN(id) && !seenIds.has(id)) {
          seenIds.add(id);
          matched.push(t);
        }
      });
    } else {
      // Also inspect individual items in case Parent_Report field differs from object key
      items.forEach((t: any) => {
        const itemParent = String(t?.Parent_Report || "").trim();
        if (itemParent && isMatch(itemParent)) {
          const id = Number(t?.Report_Id ?? t?.id);
          if (!isNaN(id) && !seenIds.has(id)) {
            seenIds.add(id);
            matched.push(t);
          }
        }
      });
    }
  });

  return matched;
}

/**
 * Checks whether any granted `allowedParentReports` string matches a menu item (`sub.name` / `sub.rUrl`).
 */
export function isMenuAllowedByParentReports(
  allowedParentReports: Iterable<string>,
  menuName?: string,
  routePath?: string
): boolean {
  for (const granted of allowedParentReports) {
    if (
      (menuName && areParentReportsEquivalent(granted, menuName)) ||
      (routePath && areParentReportsEquivalent(granted, routePath))
    ) {
      return true;
    }
  }
  return false;
}
