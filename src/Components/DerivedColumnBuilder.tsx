import React, { useEffect, useMemo, useState } from "react";
import {
    Autocomplete,
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    IconButton,
    MenuItem,
    TextField,
    Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import FunctionsIcon from "@mui/icons-material/Functions";

export type FormulaOperator = "+" | "-" | "*" | "/";

export interface FormulaOperand {
    type: "column" | "number";
    columnKey?: string;
    numberValue?: string;
}

export interface FormulaStep {
    operator: FormulaOperator;
    operand: FormulaOperand;
}

export interface DerivedColumnDefinition {
    id: string;
    name: string;
    baseOperand: FormulaOperand;
    steps: FormulaStep[];
}

export interface AvailableFormulaColumn {
    key: string;
    label: string;
    isNumeric?: boolean;
}

export interface DerivedColumnBuilderProps {
    /** Enabled columns (plus any existing derived columns) selectable in formulas */
    availableColumns: AvailableFormulaColumn[];
    /** Currently defined derived columns */
    derivedColumns: DerivedColumnDefinition[];
    /** Called when user adds or removes derived columns */
    onChangeDerivedColumns: (next: DerivedColumnDefinition[]) => void;
    /** Optional sample row to show a live calculated preview value */
    sampleRow?: Record<string, any> | null;
    /** When true, renders a compact trigger button in the drawer and opens the builder in a centered Dialog */
    asPopup?: boolean;
    /** Optional controlled open state for popup Dialog (use when trigger lives inside a closing drawer) */
    open?: boolean;
    /** Optional callback when popup closes */
    onClose?: () => void;
    /** Optional callback when trigger button is clicked */
    onOpenPopup?: () => void;
    /** When true, renders only the Dialog (trigger button rendered separately) */
    hideTrigger?: boolean;
}

const OPERATORS: FormulaOperator[] = ["+", "-", "*", "/"];

const toSafeNumber = (val: unknown): number => {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
};

const resolveOperandValue = (
    row: Record<string, any>,
    operand: FormulaOperand,
    cache: Record<string, number>,
    allDefs: DerivedColumnDefinition[],
    visiting: Set<string>
): number => {
    if (operand.type === "number") {
        return toSafeNumber(operand.numberValue);
    }
    const key = operand.columnKey || "";
    if (!key) return 0;
    if (cache[key] !== undefined) return cache[key];

    const nestedDef = allDefs.find((d) => d.id === key);
    if (nestedDef && !visiting.has(key)) {
        return evaluateDerivedFormula(row, nestedDef, allDefs, cache, visiting);
    }
    return toSafeNumber(row[key]);
};

export const evaluateDerivedFormula = (
    row: Record<string, any>,
    def: DerivedColumnDefinition,
    allDefs: DerivedColumnDefinition[] = [],
    cache: Record<string, number> = {},
    visiting: Set<string> = new Set()
): number => {
    if (cache[def.id] !== undefined) return cache[def.id];
    if (visiting.has(def.id)) return 0;

    visiting.add(def.id);
    let result = resolveOperandValue(row, def.baseOperand, cache, allDefs, visiting);

    for (const step of def.steps) {
        const rhs = resolveOperandValue(row, step.operand, cache, allDefs, visiting);
        switch (step.operator) {
            case "+":
                result = result + rhs;
                break;
            case "-":
                result = result - rhs;
                break;
            case "*":
                result = result * rhs;
                break;
            case "/":
                result = rhs !== 0 ? result / rhs : 0;
                break;
        }
    }

    visiting.delete(def.id);
    const rounded = Number.isFinite(result) ? Number(result.toFixed(2)) : 0;
    cache[def.id] = rounded;
    return rounded;
};

const formatOperandLabel = (
    operand: FormulaOperand,
    availableColumns: AvailableFormulaColumn[]
): string => {
    if (operand.type === "number") {
        return operand.numberValue?.trim() || "0";
    }
    const found = availableColumns.find((c) => c.key === operand.columnKey);
    return found ? found.label : operand.columnKey || "?";
};

export const DerivedColumnBuilder: React.FC<DerivedColumnBuilderProps> = ({
    availableColumns,
    derivedColumns,
    onChangeDerivedColumns,
    sampleRow,
    asPopup = false,
    open: controlledOpen,
    onClose: onControlledClose,
    onOpenPopup,
    hideTrigger = false,
}) => {
    const [internalPopupOpen, setInternalPopupOpen] = useState(false);
    const popupOpen = controlledOpen !== undefined ? controlledOpen : internalPopupOpen;
    const handleOpenPopup = () => {
        if (onOpenPopup) {
            onOpenPopup();
        } else {
            setInternalPopupOpen(true);
        }
    };
    const handleClosePopup = () => {
        if (onControlledClose) {
            onControlledClose();
        } else {
            setInternalPopupOpen(false);
        }
    };
    const [editingId, setEditingId] = useState<string | null>(null);
    const [colName, setColName] = useState("");
    const [baseOperand, setBaseOperand] = useState<FormulaOperand>({
        type: "column",
        columnKey: "",
    });
    const [steps, setSteps] = useState<FormulaStep[]>([
        {
            operator: "/",
            operand: { type: "column", columnKey: "" },
        },
    ]);

    const handleSelectForEdit = (def: DerivedColumnDefinition) => {
        setEditingId(def.id);
        setColName(def.name);
        setBaseOperand({ ...def.baseOperand });
        setSteps(
            def.steps.map((s) => ({
                operator: s.operator,
                operand: { ...s.operand },
            }))
        );
    };

    const handleCancelEdit = () => {
        setEditingId(null);
        setColName("");
        setBaseOperand({ type: "column", columnKey: "" });
        setSteps([
            {
                operator: "/",
                operand: { type: "column", columnKey: "" },
            },
        ]);
    };

    const selectableColumns = useMemo(() => {
        const existingIds = new Set(availableColumns.map((c) => c.key));
        const extraDerived = derivedColumns
            .filter((d) => !existingIds.has(d.id))
            .map((d) => ({ key: d.id, label: d.name, isNumeric: true }));
        return [...availableColumns, ...extraDerived];
    }, [availableColumns, derivedColumns]);

    useEffect(() => {
        const validKeys = new Set(selectableColumns.map((c) => c.key));
        setBaseOperand((prev) =>
            prev.type === "column" && prev.columnKey && !validKeys.has(prev.columnKey)
                ? { ...prev, columnKey: "" }
                : prev
        );
        setSteps((prev) => {
            let changed = false;
            const next = prev.map((s) => {
                if (
                    s.operand.type === "column" &&
                    s.operand.columnKey &&
                    !validKeys.has(s.operand.columnKey)
                ) {
                    changed = true;
                    return { ...s, operand: { ...s.operand, columnKey: "" } };
                }
                return s;
            });
            return changed ? next : prev;
        });
    }, [selectableColumns]);

    const isFormulaComplete = useMemo(() => {
        const baseOk = baseOperand.type === "number" || Boolean(baseOperand.columnKey);
        const stepsOk = steps.every(
            (s) => s.operand.type === "number" || Boolean(s.operand.columnKey)
        );
        return baseOk && stepsOk;
    }, [baseOperand, steps]);

    const previewFormulaText = useMemo(() => {
        let expr = formatOperandLabel(baseOperand, selectableColumns);
        steps.forEach((s) => {
            expr = `(${expr} ${s.operator} ${formatOperandLabel(s.operand, selectableColumns)})`;
        });
        return expr;
    }, [baseOperand, steps, selectableColumns]);

    const previewValue = useMemo(() => {
        if (!sampleRow) return null;
        const tempDef: DerivedColumnDefinition = {
            id: "__preview__",
            name: colName || "Preview",
            baseOperand,
            steps,
        };
        return evaluateDerivedFormula(sampleRow, tempDef, derivedColumns);
    }, [sampleRow, colName, baseOperand, steps, derivedColumns]);

    const handleAddStep = () => {
        setSteps((prev) => [
            ...prev,
            {
                operator: "+",
                operand: { type: "column", columnKey: "" },
            },
        ]);
    };

    const handleRemoveStep = (idx: number) => {
        setSteps((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleSaveDerivedColumn = () => {
        const trimmed = colName.trim();
        if (!trimmed) return;

        if (editingId) {
            const updated = derivedColumns.map((d) =>
                d.id === editingId
                    ? {
                          ...d,
                          name: trimmed,
                          baseOperand: { ...baseOperand },
                          steps: steps.map((s) => ({
                              operator: s.operator,
                              operand: { ...s.operand },
                          })),
                      }
                    : d
            );
            onChangeDerivedColumns(updated);
            handleCancelEdit();
            return;
        }

        const slug = trimmed
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "");
        const id = `derived__${slug || "col"}_${Date.now().toString().slice(-4)}`;

        const newDef: DerivedColumnDefinition = {
            id,
            name: trimmed,
            baseOperand: { ...baseOperand },
            steps: steps.map((s) => ({
                operator: s.operator,
                operand: { ...s.operand },
            })),
        };

        onChangeDerivedColumns([...derivedColumns, newDef]);
        handleCancelEdit();
    };

    const renderOperandEditor = (
        operand: FormulaOperand,
        onChange: (next: FormulaOperand) => void,
        labelPrefix: string
    ) => (
        <Box sx={{ display: "flex", gap: 0.75, alignItems: "center" }}>
            <TextField
                select
                size="small"
                value={operand.type}
                onChange={(e) => {
                    const nextType = e.target.value as "column" | "number";
                    onChange(
                        nextType === "column"
                            ? { type: "column", columnKey: "" }
                            : { type: "number", numberValue: "" }
                    );
                }}
                sx={{ width: 92, bgcolor: "#fff", "& .MuiInputBase-input": { fontSize: "0.75rem" } }}
            >
                <MenuItem value="column">Column</MenuItem>
                <MenuItem value="number">Number</MenuItem>
            </TextField>

            {operand.type === "column" ? (
                <TextField
                    select
                    size="small"
                    fullWidth
                    label={labelPrefix}
                    value={
                        selectableColumns.some((c) => c.key === operand.columnKey)
                            ? operand.columnKey
                            : ""
                    }
                    onChange={(e) => onChange({ type: "column", columnKey: e.target.value })}
                    InputLabelProps={{ shrink: true }}
                    SelectProps={{ displayEmpty: true }}
                    sx={{ bgcolor: "#fff", "& .MuiInputBase-input": { fontSize: "0.75rem" } }}
                >
                    <MenuItem value="" sx={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                        <em>Select Column</em>
                    </MenuItem>
                    {selectableColumns.map((col) => (
                        <MenuItem key={col.key} value={col.key} sx={{ fontSize: "0.78rem" }}>
                            {col.label}
                        </MenuItem>
                    ))}
                </TextField>
            ) : (
                <TextField
                    size="small"
                    fullWidth
                    type="number"
                    label="Value"
                    placeholder="Enter number..."
                    value={operand.numberValue ?? ""}
                    onChange={(e) => onChange({ type: "number", numberValue: e.target.value })}
                    inputProps={{ step: "any" }}
                    sx={{ bgcolor: "#fff", "& .MuiInputBase-input": { fontSize: "0.75rem" } }}
                />
            )}
        </Box>
    );

    const builderContent = (
        <Box
            sx={{
                mt: asPopup ? 0 : 1,
                mb: asPopup ? 0 : 2,
                p: 1.5,
                borderRadius: 1.5,
                bgcolor: "#f8fafc",
                border: "1px solid #cbd5e1",
            }}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1 }}>
                <FunctionsIcon sx={{ fontSize: 17, color: "#1E3A8A" }} />
                <Typography sx={{ fontSize: "0.8rem", fontWeight: 700, color: "#1E3A8A" }}>
                    Custom Formula Column
                </Typography>
            </Box>

            <Autocomplete
                freeSolo
                size="small"
                fullWidth
                openOnFocus={derivedColumns.length > 0}
                forcePopupIcon={derivedColumns.length > 0}
                options={derivedColumns}
                getOptionLabel={(opt) => (typeof opt === "string" ? opt : opt.name)}
                value={
                    editingId
                        ? derivedColumns.find((d) => d.id === editingId) ?? colName
                        : colName
                }
                inputValue={colName}
                onInputChange={(_, newInputValue, reason) => {
                    if (reason === "input" || reason === "clear") {
                        setColName(newInputValue);
                        if (reason === "clear") {
                            handleCancelEdit();
                        }
                    }
                }}
                onChange={(_, newValue) => {
                    if (newValue && typeof newValue !== "string") {
                        handleSelectForEdit(newValue);
                    } else if (!newValue) {
                        handleCancelEdit();
                    }
                }}
                renderOption={(props, option) => (
                    <li {...props} key={option.id} style={{ fontSize: "0.78rem" }}>
                        {option.name}
                    </li>
                )}
                renderInput={(params) => (
                    <TextField
                        {...params}
                        label="Derived Column Name"
                        placeholder={
                            derivedColumns.length > 0
                                ? "Enter new name or select existing to edit"
                                : "e.g. Stock Coverage"
                        }
                        InputLabelProps={{ shrink: true }}
                    />
                )}
                sx={{ mb: 1.25, bgcolor: "#fff" }}
            />

            <Typography sx={{ fontSize: "0.72rem", fontWeight: 600, color: "#475569", mb: 0.5 }}>
                Column 1
            </Typography>
            {renderOperandEditor(baseOperand, setBaseOperand, "Select Column")}

            {steps.map((step, idx) => (
                <Box key={idx} sx={{ mt: 1 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.5 }}>
                        <TextField
                            select
                            size="small"
                            label="Op"
                            value={step.operator}
                            onChange={(e) => {
                                const op = e.target.value as FormulaOperator;
                                setSteps((prev) =>
                                    prev.map((s, i) => (i === idx ? { ...s, operator: op } : s))
                                );
                            }}
                            sx={{ width: 76, bgcolor: "#fff" }}
                        >
                            {OPERATORS.map((op) => (
                                <MenuItem key={op} value={op}>
                                    {op}
                                </MenuItem>
                            ))}
                        </TextField>

                        <Typography sx={{ fontSize: "0.72rem", fontWeight: 600, color: "#475569", flex: 1 }}>
                            Column {idx + 2}
                        </Typography>

                        {steps.length > 0 && (
                            <IconButton
                                size="small"
                                color="error"
                                onClick={() => handleRemoveStep(idx)}
                                title="Remove step"
                            >
                                <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                        )}
                    </Box>

                    {renderOperandEditor(
                        step.operand,
                        (nextOp) =>
                            setSteps((prev) =>
                                prev.map((s, i) => (i === idx ? { ...s, operand: nextOp } : s))
                            ),
                        "Select Column"
                    )}
                </Box>
            ))}

            <Box sx={{ display: "flex", gap: 1, mt: 1.25 }}>
                <Button
                    size="small"
                    variant="outlined"
                    startIcon={<AddIcon />}
                    onClick={handleAddStep}
                    sx={{ textTransform: "none", fontSize: "0.74rem", flex: 1 }}
                >
                    Add Column
                </Button>
                <Button
                    size="small"
                    variant="contained"
                    disabled={!colName.trim() || !isFormulaComplete}
                    onClick={handleSaveDerivedColumn}
                    sx={{
                        textTransform: "none",
                        fontSize: "0.74rem",
                        bgcolor: "#1E3A8A",
                        flex: 1,
                    }}
                >
                    {editingId ? "Update Column" : "Add to Grid"}
                </Button>
                {editingId && (
                    <Button
                        size="small"
                        variant="outlined"
                        color="inherit"
                        onClick={handleCancelEdit}
                        sx={{ textTransform: "none", fontSize: "0.74rem" }}
                    >
                        Cancel Edit
                    </Button>
                )}
            </Box>

            <Box sx={{ mt: 1, p: 0.85, bgcolor: "#fff", borderRadius: 1, border: "1px dashed #cbd5e1" }}>
                <Typography sx={{ fontSize: "0.7rem", color: "#475569", wordBreak: "break-word" }}>
                    <strong>Formula:</strong> {previewFormulaText}
                </Typography>
                {previewValue !== null && (
                    <Typography sx={{ fontSize: "0.72rem", fontWeight: 700, color: "#15803d", mt: 0.25 }}>
                        Sample Preview: {previewValue}
                    </Typography>
                )}
            </Box>

            {derivedColumns.length > 0 && (
                <>
                    <Divider sx={{ my: 1.25 }} />
                    <Typography sx={{ fontSize: "0.74rem", fontWeight: 700, color: "#1E3A8A", mb: 0.6 }}>
                        Active Derived Columns ({derivedColumns.length})
                    </Typography>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.6 }}>
                        {derivedColumns.map((d) => (
                            <Chip
                                key={d.id}
                                size="small"
                                label={d.name}
                                onClick={() => handleSelectForEdit(d)}
                                onDelete={() => {
                                    if (editingId === d.id) {
                                        handleCancelEdit();
                                    }
                                    onChangeDerivedColumns(
                                        derivedColumns.filter((item) => item.id !== d.id)
                                    );
                                }}
                                sx={{
                                    bgcolor: editingId === d.id ? "#1E3A8A" : "#e0e7ff",
                                    color: editingId === d.id ? "#fff" : "#1E3A8A",
                                    fontWeight: 600,
                                    fontSize: "0.72rem",
                                    cursor: "pointer",
                                }}
                            />
                        ))}
                    </Box>
                </>
            )}
        </Box>
    );

    if (!asPopup && controlledOpen === undefined) {
        return builderContent;
    }

    return (
        <Box sx={{ mt: hideTrigger ? 0 : 1, mb: hideTrigger ? 0 : 2 }}>
            {!hideTrigger && (
                <Button
                    fullWidth
                    size="small"
                    variant="outlined"
                    startIcon={<FunctionsIcon />}
                    onClick={handleOpenPopup}
                    sx={{
                        textTransform: "none",
                        fontWeight: 700,
                        fontSize: "0.78rem",
                        color: "#1E3A8A",
                        borderColor: "#1E3A8A",
                        bgcolor: "#f8fafc",
                        py: 0.9,
                        "&:hover": { bgcolor: "#eff6ff", borderColor: "#1E3A8A" },
                    }}
                >
                    Custom Formula Column
                    {derivedColumns.length > 0 ? ` (${derivedColumns.length})` : ""}
                </Button>
            )}

            <Dialog
                open={popupOpen}
                onClose={handleClosePopup}
                maxWidth="md"
                fullWidth
                PaperProps={{
                    sx: {
                        width: "92vw",
                        maxWidth: 860,
                        borderRadius: 2,
                    },
                }}
            >
                <DialogTitle
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        py: 1.25,
                        px: 2,
                        bgcolor: "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                    }}
                >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                        <FunctionsIcon sx={{ fontSize: 19, color: "#1E3A8A" }} />
                        <Typography sx={{ fontWeight: 700, fontSize: "0.95rem", color: "#1E3A8A" }}>
                            Custom Formula Column
                        </Typography>
                    </Box>
                    <IconButton size="small" onClick={handleClosePopup}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </DialogTitle>
                <DialogContent sx={{ p: 2, pt: "16px !important" }}>
                    {builderContent}
                </DialogContent>
                <DialogActions sx={{ px: 2, py: 1.25, borderTop: "1px solid #e2e8f0" }}>
                    <Button
                        size="small"
                        variant="contained"
                        onClick={handleClosePopup}
                        sx={{ textTransform: "none", bgcolor: "#1E3A8A" }}
                    >
                        Done
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default DerivedColumnBuilder;
