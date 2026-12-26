import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Menu,
  Paper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import SettingsIcon from "@mui/icons-material/Settings";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import ArrowDropUpIcon from "@mui/icons-material/ArrowDropUp";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import dayjs from "dayjs";
import jsPDF from "jspdf";
import * as XLSX from "xlsx-js-style";
import { toast } from "react-toastify";

import PageHeader from "../../Layout/PageHeader";
import ReportFilterDrawer from "../../Components/ReportFilterDrawer";
import CommonPagination from "../../Components/CommonPagination";
import HeaderFilterMenu from "../../Components/HeaderFilterMenu";
import { SortableHeaderLabel } from "../../Components/SortableHeaderLabel";
import { NumericalFilterMenu } from "../../Components/NumericalFilterMenu";
import { useNumericalFilter } from "../../hooks/useNumericalFilter";
import {
  autoTableWithTamil,
  drawTextWithTamil,
  preparePdfForTamil,
} from "../../utils/tamilPdfHelper";
import {
  INITIAL_INWARD_ACTIVITY_COLUMNS,
  InwardActivityColumnConfig,
  InwardActivityRow,
  InwardActivityService,
  VoucherTypeDropdownItem,
  buildInwardActivityRows,
} from "../../services/InwardActivityService";

const NUMERIC_KEYS = ["Weight", "Rate", "QTY", "Total_Value"];

const COLUMN_WEIGHTS: Record<string, number> = {
  SNo: 3.5,
  Arrival_Date: 7.5,
  Product_Name: 16,
  Weight: 6.5,
  From_Location_Name: 8.5,
  To_Location_Name: 8.5,
  Concern: 8,
  Bill_Type: 9,
  Trip_Status: 8.5,
  P_Order_Label: 6,
  P_Invoices_Label: 6,
  Narration: 12,
  Voucher_Type: 8.5,
  Rate: 6.5,
  Batch: 7.5,
  QTY: 6,
  BillNo: 8,
  Total_Value: 7.5,
  Created_By_Name: 8,
};

const formatDecimal = (val: number | null | undefined): string => {
  const num = Number(val ?? 0);
  if (isNaN(num)) return "0.00";
  return num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const SortableColumnRow = ({
  column,
  onToggle,
}: {
  column: InwardActivityColumnConfig;
  onToggle: (key: string, enabled: boolean) => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: column.key,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <Box
      ref={setNodeRef}
      style={style}
      display="flex"
      alignItems="center"
      gap={1}
      mb={0.5}
      p={0.5}
      sx={{
        borderRadius: 1,
        "&:hover": { bgcolor: "#f8fafc" },
      }}
    >
      <Box {...listeners} {...attributes} sx={{ cursor: "grab", display: "flex", alignItems: "center" }}>
        <DragIndicatorIcon fontSize="small" sx={{ color: "#94a3b8" }} />
      </Box>
      <Typography variant="body2" sx={{ flex: 1, fontSize: "0.82rem" }}>
        {column.label}
      </Typography>
      <Switch
        size="small"
        checked={column.enabled}
        onChange={(e) => onToggle(column.key, e.target.checked)}
      />
    </Box>
  );
};

const InwardActivity: React.FC = () => {
  const today = dayjs().format("YYYY-MM-DD");

  // Date filter drawer states
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [tempFromDate, setTempFromDate] = useState(today);
  const [tempToDate, setTempToDate] = useState(today);

  // Voucher Type filter states
  const [selectedVoucherType, setSelectedVoucherType] = useState<string>("");
  const [voucherTypeList, setVoucherTypeList] = useState<VoucherTypeDropdownItem[]>([]);

  // Data states
  const [rawRows, setRawRows] = useState<InwardActivityRow[]>([]);
  const [loading, setLoading] = useState(false);

  // Column settings states
  const [columns, setColumns] = useState<InwardActivityColumnConfig[]>(
    INITIAL_INWARD_ACTIVITY_COLUMNS
  );
  const [settingsAnchor, setSettingsAnchor] = useState<null | HTMLElement>(null);

  // Header filter & sort states
  const [filterAnchor, setFilterAnchor] = useState<null | HTMLElement>(null);
  const [activeHeader, setActiveHeader] = useState<string | null>(null);
  const [columnFilters, setColumnFilters] = useState<Record<string, string[] | undefined>>({});
  const [sortConfig, setSortConfig] = useState<{
    key: string | null;
    direction: "asc" | "desc";
  }>({ key: null, direction: "asc" });

  // Pagination
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(100);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  useEffect(() => {
    const loadVoucherTypes = async () => {
      try {
        const res = await InwardActivityService.getVoucherTypeDropdown();
        if (res.data?.success) {
          setVoucherTypeList(Array.isArray(res.data.data) ? res.data.data : []);
        }
      } catch (err) {
        console.error("Failed to fetch voucher type dropdown:", err);
      }
    };
    loadVoucherTypes();
  }, []);

  const loadData = useCallback(async (from: string, to: string, voucherType: string) => {
    try {
      setLoading(true);
      const res = await InwardActivityService.getInwardActivity({
        Fromdate: from,
        Todate: to,
        ...(voucherType ? { VoucherType: voucherType } : {}),
      });
      const list = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data)
          ? res.data
          : [];
      setRawRows(buildInwardActivityRows(list));
      setPage(1);
    } catch (err) {
      console.error("Failed to fetch inward activity:", err);
      toast.error("Failed to load Inward Activity data");
      setRawRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(fromDate, toDate, selectedVoucherType);
  }, [fromDate, toDate, selectedVoucherType, loadData]);

  const handleApplyFilters = () => {
    setFromDate(tempFromDate);
    setToDate(tempToDate);
    setDrawerOpen(false);
  };

  const voucherTypeDropdownOptions = useMemo(() => {
    const opts: Array<{ label: string; value: string }> = [
      { label: "All", value: "" },
    ];
    const seen = new Set<string>();
    voucherTypeList.forEach((vt) => {
      const label = String(vt.label || vt.Voucher_Type || "").trim();
      const val = String(vt.value ?? vt.Vocher_Type_Id ?? label).trim();
      if (label && !seen.has(val)) {
        seen.add(val);
        opts.push({ label, value: val });
      }
    });
    return opts;
  }, [voucherTypeList]);

  /* ================= COLUMN SETTINGS HANDLERS ================= */

  const handleToggleColumn = (key: string, enabled: boolean) => {
    setColumns((prev) =>
      prev.map((col) => (col.key === key ? { ...col, enabled } : col))
    );
  };

  const handleDragEnd = (event: any) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setColumns((prev) => {
      const oldIdx = prev.findIndex((c) => c.key === active.id);
      const newIdx = prev.findIndex((c) => c.key === over.id);
      if (oldIdx === -1 || newIdx === -1) return prev;
      return arrayMove(prev, oldIdx, newIdx).map((c, idx) => ({ ...c, order: idx }));
    });
  };

  const handleResetColumns = () => {
    setColumns(INITIAL_INWARD_ACTIVITY_COLUMNS);
  };

  /* ================= FILTERING & SORTING ================= */

  const enabledColumns = useMemo(
    () => [...columns].filter((c) => c.enabled).sort((a, b) => a.order - b.order),
    [columns]
  );

  const normalizedWidths = useMemo(() => {
    const totalWeightScore =
      COLUMN_WEIGHTS.SNo +
      enabledColumns.reduce((sum, col) => sum + (COLUMN_WEIGHTS[col.key] || 7), 0);

    const map: Record<string, string> = {
      SNo: `${((COLUMN_WEIGHTS.SNo / totalWeightScore) * 100).toFixed(2)}%`,
    };
    enabledColumns.forEach((col) => {
      const w = COLUMN_WEIGHTS[col.key] || 7;
      map[col.key] = `${((w / totalWeightScore) * 100).toFixed(2)}%`;
    });
    return map;
  }, [enabledColumns]);

  const filteredByCols = useMemo(() => {
    return rawRows.filter((row) => {
      for (const [key, filterVals] of Object.entries(columnFilters)) {
        if (filterVals && filterVals.length > 0) {
          const val = String(row[key] ?? "");
          if (!filterVals.includes(val)) return false;
        }
      }
      return true;
    });
  }, [rawRows, columnFilters]);

  const {
    sortConfig: numSortConfig,
    rangeFilter: numRangeFilter,
    setRangeFilter: setNumRangeFilter,
    filterAnchor: numFilterAnchor,
    setFilterAnchor: setNumFilterAnchor,
    activeHeader: numActiveHeader,
    handleSort: handleNumSort,
    openFilter: openNumFilter,
    filteredAndSortedData: numFilteredRows,
    getMinMax,
    clearRangeFilter,
  } = useNumericalFilter(filteredByCols, NUMERIC_KEYS);

  const sortedRows = useMemo(() => {
    const rows = [...numFilteredRows];
    if (sortConfig.key) {
      const k = sortConfig.key;
      const dir = sortConfig.direction === "asc" ? 1 : -1;
      rows.sort((a, b) => {
        if (k === "Arrival_Date") {
          return String(a.rawDate || "").localeCompare(String(b.rawDate || ""), undefined, { numeric: true, sensitivity: "base" }) * dir;
        }
        const valA = String(a[k] ?? "").toLowerCase();
        const valB = String(b[k] ?? "").toLowerCase();
        return valA.localeCompare(valB, undefined, { numeric: true, sensitivity: "base" }) * dir;
      });
    }
    return rows;
  }, [numFilteredRows, sortConfig]);

  const paginatedRows = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    return sortedRows.slice(start, start + rowsPerPage);
  }, [sortedRows, page, rowsPerPage]);

  const totalWeight = useMemo(
    () => sortedRows.reduce((sum, r) => sum + Number(r.Weight || 0), 0),
    [sortedRows]
  );

  /* ================= EXPORTS ================= */

  const handleExportExcel = () => {
    if (!sortedRows.length) {
      toast.warning("No data to export");
      return;
    }

    try {
      const titleRow = ["Inward Activity Report"];
      const periodRow = [
        `Period: ${dayjs(fromDate).format("DD-MM-YYYY")} to ${dayjs(toDate).format("DD-MM-YYYY")}`,
      ];
      const headers = ["S.No", ...enabledColumns.map((c) => c.label)];

      const dataRows = sortedRows.map((row, idx) => [
        idx + 1,
        ...enabledColumns.map((col) => {
          if (col.isNumeric) return Number(row[col.key] || 0);
          return row[col.key] ?? "";
        }),
      ]);

      const totalRow: any[] = [
        "",
        "Total",
        ...enabledColumns.slice(1).map((col) => {
          if (col.key === "Weight") return totalWeight;
          return "";
        }),
      ];

      const wsData = [titleRow, periodRow, [], headers, ...dataRows, totalRow];
      const ws = XLSX.utils.aoa_to_sheet(wsData);

      ws["!merges"] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: enabledColumns.length } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: enabledColumns.length } },
      ];

      const range = XLSX.utils.decode_range(ws["!ref"] || "A1");
      const borderAll = {
        top: { style: "thin", color: { rgb: "CBD5E1" } },
        bottom: { style: "thin", color: { rgb: "CBD5E1" } },
        left: { style: "thin", color: { rgb: "CBD5E1" } },
        right: { style: "thin", color: { rgb: "CBD5E1" } },
      };

      for (let R = range.s.r; R <= range.e.r; ++R) {
        for (let C = range.s.c; C <= range.e.c; ++C) {
          const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
          const cell = ws[cellRef];
          if (!cell) continue;

          if (R === 0) {
            cell.s = {
              font: { name: "prosans", sz: 13, bold: true, color: { rgb: "1E3A8A" } },
              alignment: { horizontal: "left", vertical: "center" },
            };
          } else if (R === 1) {
            cell.s = {
              font: { name: "prosans", sz: 10, italic: true, color: { rgb: "475569" } },
              alignment: { horizontal: "left", vertical: "center" },
            };
          } else if (R === 3) {
            cell.s = {
              fill: { fgColor: { rgb: "FFFF00" } },
              font: { name: "prosans", sz: 10, bold: true, color: { rgb: "000000" } },
              alignment: { horizontal: "center", vertical: "center" },
              border: {
                top: { style: "thin", color: { rgb: "000000" } },
                bottom: { style: "thin", color: { rgb: "000000" } },
                left: { style: "thin", color: { rgb: "000000" } },
                right: { style: "thin", color: { rgb: "000000" } },
              },
            };
          } else if (R === range.e.r) {
            cell.s = {
              fill: { fgColor: { rgb: "E2E8F0" } },
              font: { name: "prosans", sz: 10, bold: true, color: { rgb: "0F172A" } },
              alignment: {
                horizontal: typeof cell.v === "number" ? "right" : "left",
                vertical: "center",
              },
              border: borderAll,
            };
          } else if (R > 3) {
            const colKey = C === 0 ? "SNo" : enabledColumns[C - 1]?.key;
            const isNumeric = typeof cell.v === "number";
            let textColor = "000000";
            let fillColor: string | undefined;
            let bold = false;

            if (colKey === "P_Order_Label" || colKey === "P_Invoices_Label") {
              bold = true;
              if (cell.v === "Yes") {
                textColor = "15803D";
                fillColor = "DCFCE7";
              } else {
                textColor = "B91C1C";
                fillColor = "FEE2E2";
              }
            } else if (colKey === "Trip_Status") {
              bold = true;
              if (cell.v === "Converted") {
                textColor = "15803D";
                fillColor = "DCFCE7";
              } else if (cell.v === "Not converted") {
                textColor = "854D0E";
                fillColor = "FEF9C3";
              } else {
                textColor = "B91C1C";
                fillColor = "FEE2E2";
              }
            }

            cell.s = {
              font: { name: "prosans", sz: 10, bold, color: { rgb: textColor } },
              ...(fillColor ? { fill: { fgColor: { rgb: fillColor } } } : {}),
              alignment: {
                horizontal:
                  C === 0 || colKey === "P_Order_Label" || colKey === "P_Invoices_Label" || colKey === "Trip_Status"
                    ? "center"
                    : isNumeric
                      ? "right"
                      : "left",
                vertical: "center",
              },
              border: borderAll,
            };
          }
        }
      }

      ws["!cols"] = [
        { wch: 7 },
        ...enabledColumns.map((col) => {
          if (col.key === "Product_Name" || col.key === "Narration") return { wch: 28 };
          if (col.key === "From_Location_Name" || col.key === "To_Location_Name" || col.key === "Concern") return { wch: 20 };
          if (col.key === "Batch" || col.key === "Bill_Type") return { wch: 16 };
          return { wch: 14 };
        }),
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "InwardActivity");
      XLSX.writeFile(wb, `Inward_Activity_${fromDate}_to_${toDate}.xlsx`);
      toast.success("Excel exported successfully");
    } catch (err) {
      console.error("Excel export error:", err);
      toast.error("Failed to export Excel");
    }
  };

  const handleExportPDF = async () => {
    if (!sortedRows.length) {
      toast.warning("No data to export");
      return;
    }

    try {
      const doc = new jsPDF("l", "mm", "a4");
      const activeFont = await preparePdfForTamil(doc);

      drawTextWithTamil(doc, "Inward Activity Report", 14, 12, {
        fontSizePt: 14,
        fontStyle: "bold",
        color: [30, 58, 138],
      });
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Period: ${dayjs(fromDate).format("DD-MM-YYYY")} to ${dayjs(toDate).format("DD-MM-YYYY")}   |   Total Records: ${sortedRows.length}`,
        14,
        18
      );

      const headers = [["S.No", ...enabledColumns.map((c) => c.label)]];
      const body = sortedRows.map((row, idx) => [
        String(idx + 1),
        ...enabledColumns.map((col) => {
          if (col.isNumeric) return formatDecimal(row[col.key]);
          return String(row[col.key] ?? "");
        }),
      ]);

      autoTableWithTamil(doc, {
        startY: 22,
        head: headers,
        body,
        theme: "grid",
        styles: {
          font: activeFont,
          fontSize: 8,
          cellPadding: 2,
          lineColor: [203, 213, 225],
          lineWidth: 0.25,
        },
        headStyles: {
          font: activeFont,
          fillColor: [30, 58, 138],
          textColor: [255, 255, 255],
          fontStyle: "bold",
          halign: "center",
        },
        didParseCell: (data) => {
          if (data.section !== "body") return;
          if (data.column.index === 0) {
            data.cell.styles.halign = "center";
            return;
          }
          const col = enabledColumns[data.column.index - 1];
          if (!col) return;

          if (col.isNumeric) {
            data.cell.styles.halign = "right";
          } else if (col.key === "P_Order_Label" || col.key === "P_Invoices_Label") {
            data.cell.styles.halign = "center";
            data.cell.styles.fontStyle = "bold";
            if (data.cell.raw === "Yes") {
              data.cell.styles.textColor = [21, 128, 61];
              data.cell.styles.fillColor = [220, 252, 231];
            } else {
              data.cell.styles.textColor = [185, 28, 28];
              data.cell.styles.fillColor = [254, 226, 226];
            }
          } else if (col.key === "Trip_Status") {
            data.cell.styles.halign = "center";
            data.cell.styles.fontStyle = "bold";
            if (data.cell.raw === "Converted") {
              data.cell.styles.textColor = [21, 128, 61];
              data.cell.styles.fillColor = [220, 252, 231];
            } else if (data.cell.raw === "Not converted") {
              data.cell.styles.textColor = [133, 77, 14];
              data.cell.styles.fillColor = [254, 249, 195];
            } else {
              data.cell.styles.textColor = [185, 28, 28];
              data.cell.styles.fillColor = [254, 226, 226];
            }
          }
        },
      });

      doc.save(`Inward_Activity_${fromDate}_to_${toDate}.pdf`);
      toast.success("PDF exported successfully");
    } catch (err) {
      console.error("PDF export error:", err);
      toast.error("Failed to export PDF");
    }
  };

  /* ================= COLUMN MENU OPTIONS ================= */

  const activeHeaderOptions = useMemo(() => {
    if (!activeHeader) return [];
    const set = new Set<string>();
    rawRows.forEach((row) => {
      const val = String(row[activeHeader] ?? "");
      if (activeHeader === "Bill_Type" && (!val.trim() || /^unknown$/i.test(val.trim()))) {
        return;
      }
      set.add(val);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
  }, [rawRows, activeHeader]);

  /* ================= CELL RENDERER ================= */

  const renderCellContent = (row: InwardActivityRow, col: InwardActivityColumnConfig) => {
    if (col.key === "Weight" || col.key === "QTY" || col.key === "Rate" || col.key === "Total_Value") {
      return (
        <Typography
          variant="body2"
          fontWeight={col.key === "Weight" || col.key === "Total_Value" ? 600 : 400}
          sx={{ fontSize: "0.74rem" }}
        >
          {formatDecimal(row[col.key])}
        </Typography>
      );
    }

    if (col.key === "Batch") {
      return row.Batch ? (
        <Typography
          variant="body2"
          fontWeight={600}
          sx={{ fontSize: "0.74rem", wordBreak: "break-word", lineHeight: 1.25 }}
        >
          {row.Batch}
        </Typography>
      ) : null;
    }

    if (col.key === "Trip_Status") {
      const isConverted = row.Trip_Status === "Converted";
      const isNotConverted = row.Trip_Status === "Not converted";
      return (
        <Chip
          label={row.Trip_Status}
          size="small"
          sx={{
            height: 20,
            fontSize: "0.68rem",
            fontWeight: 700,
            bgcolor: isConverted ? "#dcfce7" : isNotConverted ? "#fef9c3" : "#fee2e2",
            color: isConverted ? "#15803d" : isNotConverted ? "#854d0e" : "#b91c1c",
            border: `1px solid ${isConverted ? "#86efac" : isNotConverted ? "#fde047" : "#fca5a5"
              }`,
            "& .MuiChip-label": { px: 0.75 },
          }}
        />
      );
    }

    if (col.key === "P_Order_Label") {
      const isYes = row.ConvertedAsOrder === 1;
      return (
        <Chip
          label={isYes ? "Yes" : "No"}
          size="small"
          sx={{
            height: 20,
            fontSize: "0.68rem",
            fontWeight: 700,
            bgcolor: isYes ? "#dcfce7" : "#fee2e2",
            color: isYes ? "#15803d" : "#b91c1c",
            border: `1px solid ${isYes ? "#86efac" : "#fca5a5"}`,
            "& .MuiChip-label": { px: 0.85 },
          }}
        />
      );
    }

    if (col.key === "P_Invoices_Label") {
      const isYes = row.ConvertedAsInvoice === 1;
      return (
        <Chip
          label={isYes ? "Yes" : "No"}
          size="small"
          sx={{
            height: 20,
            fontSize: "0.68rem",
            fontWeight: 700,
            bgcolor: isYes ? "#dcfce7" : "#fee2e2",
            color: isYes ? "#15803d" : "#b91c1c",
            border: `1px solid ${isYes ? "#86efac" : "#fca5a5"}`,
            "& .MuiChip-label": { px: 0.85 },
          }}
        />
      );
    }

    return (
      <Typography
        variant="body2"
        sx={{ fontSize: "0.74rem", wordBreak: "break-word", lineHeight: 1.25 }}
      >
        {row[col.key] ?? ""}
      </Typography>
    );
  };

  /* ================= RENDER ================= */

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        width: "100%",
        overflow: "hidden",
      }}
    >
      <PageHeader
        parentReportName="INWARD ACTIVITY"
        showTemplates={false}
        onExportExcel={handleExportExcel}
        onExportPDF={handleExportPDF}
        settingsSlot={
          <Tooltip title="Table Column Settings">
            <IconButton
              size="small"
              onClick={(e) => setSettingsAnchor(e.currentTarget)}
              sx={{
                height: 24,
                width: 24,
                backgroundColor: "#fff",
                borderRadius: 0.5,
              }}
            >
              <SettingsIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        }
      />

      <ReportFilterDrawer
        open={drawerOpen}
        onToggle={() => {
          setDrawerOpen((prev) => {
            if (!prev) {
              setTempFromDate(fromDate);
              setTempToDate(toDate);
            }
            return !prev;
          });
        }}
        onClose={() => setDrawerOpen(false)}
        fromDate={tempFromDate}
        onFromDateChange={setTempFromDate}
        toDate={tempToDate}
        onToDateChange={setTempToDate}
        onApply={handleApplyFilters}
      >
        <Autocomplete
          options={voucherTypeDropdownOptions}
          getOptionLabel={(option) => (typeof option === "string" ? option : option.label || "")}
          isOptionEqualToValue={(option, val) => String(option.value) === String(val.value)}
          value={
            voucherTypeDropdownOptions.find(
              (opt) => String(opt.value) === String(selectedVoucherType)
            ) || voucherTypeDropdownOptions[0]
          }
          onChange={(_, newValue) => {
            setSelectedVoucherType(newValue ? String(newValue.value) : "");
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Voucher Type"
              placeholder="Search Voucher Type..."
            />
          )}
          sx={{ mb: 2 }}
        />
      </ReportFilterDrawer>

      {/* Main Table */}
      <Box sx={{ flex: 1, minHeight: 0, p: 1, display: "flex", flexDirection: "column", width: "100%", boxSizing: "border-box" }}>
        {Boolean(selectedVoucherType) && (
          <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1, mb: 0.75, px: 0.5 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
              <Typography sx={{ fontSize: "0.76rem", fontWeight: 600, color: "#475569" }}>
                Voucher Type:
              </Typography>
              <Chip
                label={`${voucherTypeDropdownOptions.find(
                  (opt) => String(opt.value) === String(selectedVoucherType)
                )?.label || selectedVoucherType
                  } (${sortedRows.length})`}
                size="small"
                onDelete={() => setSelectedVoucherType("")}
                sx={{
                  fontWeight: 700,
                  fontSize: "0.72rem",
                  bgcolor: "#eff6ff",
                  color: "#1E3A8A",
                  border: "1px solid #bfdbfe",
                }}
              />
            </Box>
          </Box>
        )}

        <Paper
          elevation={0}
          sx={{
            flex: 1,
            minHeight: 0,
            width: "100%",
            display: "flex",
            flexDirection: "column",
            border: "1px solid #cbd5e1",
            borderRadius: 1.5,
            overflow: "hidden",
          }}
        >
          <TableContainer sx={{ flex: 1, overflowY: "auto", overflowX: "hidden" }}>
            <Table stickyHeader size="small" sx={{ width: "100%", tableLayout: "fixed" }}>
              <TableHead>
                <TableRow>
                  <TableCell
                    align="center"
                    sx={{
                      bgcolor: "#1e3a8a",
                      color: "#fff",
                      fontWeight: 700,
                      fontSize: "0.72rem",
                      width: normalizedWidths.SNo,
                      px: 0.5,
                      py: 0.75,
                    }}
                  >
                    S.No
                  </TableCell>
                  {enabledColumns.map((col) => {
                    const isSorted = sortConfig.key === col.key;
                    const isFiltered = Boolean(columnFilters[col.key]?.length);

                    return (
                      <TableCell
                        key={col.key}
                        align={
                          col.isNumeric
                            ? "right"
                            : col.key === "P_Order_Label" ||
                              col.key === "P_Invoices_Label" ||
                              col.key === "Trip_Status"
                              ? "center"
                              : "left"
                        }
                        sx={{
                          bgcolor: "#1e3a8a",
                          color: "#fff",
                          fontWeight: 700,
                          fontSize: "0.72rem",
                          width: normalizedWidths[col.key] || "auto",
                          px: 0.75,
                          py: 0.75,
                          cursor: "pointer",
                        }}
                      >
                        {col.isNumeric ? (
                          <SortableHeaderLabel
                            label={col.label}
                            columnKey={col.key}
                            sortConfig={numSortConfig}
                            onSort={handleNumSort}
                            isFiltered={isFiltered}
                            onOpenFilter={(e) => openNumFilter(e, col.key)}
                          />
                        ) : (
                          <Box
                            display="inline-flex"
                            alignItems="center"
                            gap={0.2}
                            onClick={(e) => {
                              setActiveHeader(col.key);
                              setFilterAnchor(e.currentTarget);
                            }}
                          >
                            <span
                              style={{
                                textDecoration: isFiltered ? "underline" : "none",
                                lineHeight: 1.15,
                              }}
                            >
                              {col.label}
                            </span>
                            {isFiltered && (
                              <FilterAltIcon sx={{ fontSize: "0.9rem", color: "#fff", ml: 0.3 }} />
                            )}
                            <IconButton
                              size="small"
                              sx={{ p: 0, color: "#fff" }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSortConfig((prev) => ({
                                  key: col.key,
                                  direction:
                                    prev.key === col.key && prev.direction === "asc"
                                      ? "desc"
                                      : "asc",
                                }));
                              }}
                            >
                              {isSorted && sortConfig.direction === "desc" ? (
                                <ArrowDropDownIcon sx={{ fontSize: 16 }} />
                              ) : (
                                <ArrowDropUpIcon
                                  sx={{ fontSize: 16, opacity: isSorted ? 1 : 0.6 }}
                                />
                              )}
                            </IconButton>
                          </Box>
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={enabledColumns.length + 1} align="center" sx={{ py: 6 }}>
                      <CircularProgress size={30} />
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                        Loading Inward Activity...
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : paginatedRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={enabledColumns.length + 1} align="center" sx={{ py: 6 }}>
                      <Typography variant="body2" color="text.secondary" fontWeight={600}>
                        No inward activity records found for the selected period.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedRows.map((row, idx) => (
                    <TableRow
                      key={row.id}
                      hover
                      sx={{
                        "&:nth-of-type(even)": { bgcolor: "#f8fafc" },
                      }}
                    >
                      <TableCell
                        align="center"
                        sx={{ fontSize: "0.74rem", fontWeight: 600, px: 0.5, py: 0.6 }}
                      >
                        {(page - 1) * rowsPerPage + idx + 1}
                      </TableCell>
                      {enabledColumns.map((col) => (
                        <TableCell
                          key={col.key}
                          align={
                            col.isNumeric
                              ? "right"
                              : col.key === "P_Order_Label" ||
                                col.key === "P_Invoices_Label" ||
                                col.key === "Trip_Status"
                                ? "center"
                                : "left"
                          }
                          sx={{
                            px: 0.75,
                            py: 0.6,
                            verticalAlign: "middle",
                            whiteSpace: "normal",
                            wordBreak: "break-word",
                          }}
                        >
                          {renderCellContent(row, col)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>

        <CommonPagination
          totalRows={sortedRows.length}
          page={page}
          rowsPerPage={rowsPerPage}
          onPageChange={setPage}
          onRowsPerPageChange={(newLimit) => {
            setRowsPerPage(newLimit);
            setPage(1);
          }}
        />
      </Box>

      {/* Column Settings Menu */}
      <Menu
        anchorEl={settingsAnchor}
        open={Boolean(settingsAnchor)}
        onClose={() => setSettingsAnchor(null)}
        PaperProps={{
          sx: {
            width: 320,
            maxHeight: 520,
            p: 1.5,
          },
        }}
      >
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
          <Typography variant="subtitle2" sx={{ fontWeight: "bold", color: "#1E3A8A" }}>
            Configure Columns
          </Typography>
          <Button
            size="small"
            color="info"
            sx={{ fontSize: "0.75rem", textTransform: "none", p: 0.5 }}
            onClick={handleResetColumns}
          >
            Reset
          </Button>
        </Box>

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <Box sx={{ maxHeight: 420, overflowY: "auto", pr: 0.5 }}>
            {/* ENABLED COLUMNS */}
            <Typography fontSize="0.75rem" fontWeight={700} color="#1e3a8a" mb={0.5}>
              Enabled Columns ({columns.filter((c) => c.enabled).length})
            </Typography>

            <SortableContext
              items={columns.filter((c) => c.enabled).map((c) => c.key)}
              strategy={verticalListSortingStrategy}
            >
              {columns
                .filter((c) => c.enabled)
                .map((col) => (
                  <SortableColumnRow
                    key={col.key}
                    column={col}
                    onToggle={(key) => handleToggleColumn(key, false)}
                  />
                ))}
            </SortableContext>

            {/* DISABLED COLUMNS */}
            <Typography fontSize="0.75rem" fontWeight={700} color="#64748b" mt={2} mb={0.5}>
              Disabled Columns ({columns.filter((c) => !c.enabled).length})
            </Typography>

            <SortableContext
              items={columns.filter((c) => !c.enabled).map((c) => c.key)}
              strategy={verticalListSortingStrategy}
            >
              {columns
                .filter((c) => !c.enabled)
                .map((col) => (
                  <SortableColumnRow
                    key={col.key}
                    column={col}
                    onToggle={(key) => handleToggleColumn(key, true)}
                  />
                ))}
            </SortableContext>
          </Box>
        </DndContext>
      </Menu>

      {/* String Column Filter Menu */}
      <HeaderFilterMenu
        anchorEl={filterAnchor}
        open={Boolean(filterAnchor)}
        onClose={() => {
          setFilterAnchor(null);
          setActiveHeader(null);
        }}
        columnKey={activeHeader}
        columnLabel={columns.find((c) => c.key === activeHeader)?.label || ""}
        options={activeHeaderOptions}
        rows={rawRows}
        columnFilters={columnFilters}
        selectedValues={activeHeader ? columnFilters[activeHeader] : undefined}
        onFilterChange={(vals) => {
          if (!activeHeader) return;
          setColumnFilters((prev) => ({
            ...prev,
            [activeHeader]: vals,
          }));
          setPage(1);
        }}
      />

      {/* Numerical Range Filter Menu */}
      {numActiveHeader && (
        <NumericalFilterMenu
          anchorEl={numFilterAnchor}
          open={Boolean(numFilterAnchor)}
          onClose={() => setNumFilterAnchor(null)}
          activeHeader={numActiveHeader}
          min={getMinMax(numActiveHeader).min}
          max={getMinMax(numActiveHeader).max}
          rangeFilter={numRangeFilter}
          onRangeChange={(key, range) =>
            setNumRangeFilter((prev) => ({ ...prev, [key]: range }))
          }
          onClear={clearRangeFilter}
        />
      )}
    </Box>
  );
};

export default InwardActivity;
