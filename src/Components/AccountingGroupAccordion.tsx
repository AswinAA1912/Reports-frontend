import React, { useEffect, useMemo, useState } from "react";
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Box,
    Chip,
    CircularProgress,
    Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import SubdirectoryArrowRightIcon from "@mui/icons-material/SubdirectoryArrowRight";
import {
    AccountingGroupItem,
    AccountingOutstandingService,
} from "../services/accountingOutstanding.service";

export interface AccountingGroupAccordionProps {
    /** Optional pre-loaded groups from `api/masters/accountingGroup`. If omitted, loads automatically. */
    groups?: AccountingGroupItem[];
    /** Number of initial root rows to show (defaults to 21). */
    initialRootLimit?: number;
    /** Currently selected Group_Id for highlighting. */
    selectedGroupId?: string | number | null;
    /** Called whenever a group accordion is clicked/selected. */
    onSelectGroup?: (group: AccountingGroupItem) => void;
    /** Optional right-aligned summary slot on each group header (e.g., Debit/Credit/Pending totals). */
    renderGroupSummary?: (group: AccountingGroupItem) => React.ReactNode;
    /** Optional body slot rendered inside an expanded group (e.g., mapped accounts/invoices/balances). */
    renderGroupDetails?: (group: AccountingGroupItem) => React.ReactNode;
    /** Optional parent Group_Id to scope root level for drill-down navigation. */
    rootParentId?: string | number | null;
    /** Currently navigated-into group (for drill-down mode); its renderGroupDetails renders inside the component. */
    currentGroup?: AccountingGroupItem | null;
    /** When true, clicking a group calls onSelectGroup without inline accordion expansion. */
    disableInlineExpand?: boolean;
    /** Optional custom empty-state message. */
    emptyMessage?: string;
}

const getParentId = (item: AccountingGroupItem): string =>
    String(item.Parent_AC_id ?? item.Parent_Acc_Id ?? "").trim();

const getGroupId = (item: AccountingGroupItem): string =>
    String(item.Group_Id ?? "").trim();

export const AccountingGroupAccordion: React.FC<AccountingGroupAccordionProps> = ({
    groups: propGroups,
    initialRootLimit = 21,
    selectedGroupId = null,
    onSelectGroup,
    renderGroupSummary,
    renderGroupDetails,
    rootParentId = null,
    currentGroup = null,
    disableInlineExpand = false,
    emptyMessage = "No accounting groups found.",
}) => {
    const [fetchedGroups, setFetchedGroups] = useState<AccountingGroupItem[]>([]);
    const [loading, setLoading] = useState<boolean>(false);
    const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});

    useEffect(() => {
        if (propGroups) return;
        let active = true;
        setLoading(true);
        AccountingOutstandingService.getAccountingGroups()
            .then((res) => {
                if (!active) return;
                setFetchedGroups(Array.isArray(res.data?.data) ? res.data.data : []);
            })
            .catch((err) => {
                console.error("Failed to fetch accounting groups:", err);
                if (active) setFetchedGroups([]);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [propGroups]);

    const allGroups = propGroups ?? fetchedGroups;

    const childrenByParentId = useMemo(() => {
        const map = new Map<string, AccountingGroupItem[]>();
        allGroups.forEach((item) => {
            const parentId = getParentId(item);
            const selfId = getGroupId(item);
            if (!parentId || parentId === selfId) return;
            if (!map.has(parentId)) {
                map.set(parentId, []);
            }
            map.get(parentId)!.push(item);
        });
        return map;
    }, [allGroups]);

    const rootGroups = useMemo(() => {
        if (rootParentId !== null && rootParentId !== undefined && String(rootParentId).trim() !== "") {
            return childrenByParentId.get(String(rootParentId).trim()) || [];
        }
        return allGroups.slice(0, initialRootLimit);
    }, [allGroups, initialRootLimit, rootParentId, childrenByParentId]);

    const handleToggle = (group: AccountingGroupItem, isExpanded: boolean) => {
        const gid = getGroupId(group);
        setExpandedMap((prev) => ({ ...prev, [gid]: isExpanded }));
        onSelectGroup?.(group);
    };

    const renderGroupNodes = (
        nodes: AccountingGroupItem[],
        depth: number,
        ancestorIds: Set<string>
    ): React.ReactNode => {
        return nodes.map((group) => {
            const gid = getGroupId(group);
            if (!gid || ancestorIds.has(gid)) return null;

            const children = (childrenByParentId.get(gid) || []).filter(
                (child) => !ancestorIds.has(getGroupId(child))
            );
            const hasChildren = children.length > 0;
            const hasCustomDetails = Boolean(renderGroupDetails);
            const isExpandable = !disableInlineExpand && (hasChildren || hasCustomDetails);
            const isExpanded = Boolean(expandedMap[gid]);
            const isSelected =
                selectedGroupId !== null &&
                selectedGroupId !== undefined &&
                String(selectedGroupId) === gid;

            const nextAncestors = new Set(ancestorIds);
            nextAncestors.add(gid);

            return (
                <Accordion
                    key={`${depth}_${gid}`}
                    expanded={isExpandable ? isExpanded : false}
                    onChange={(_, expanded) => {
                        if (isExpandable) {
                            handleToggle(group, expanded);
                        } else {
                            onSelectGroup?.(group);
                        }
                    }}
                    disableGutters
                    elevation={0}
                    sx={{
                        border: "1px solid #e2e8f0",
                        borderRadius: "6px !important",
                        mb: 0.75,
                        "&:before": { display: "none" },
                        bgcolor: isSelected ? "#eff6ff" : "#ffffff",
                    }}
                >
                    <AccordionSummary
                        expandIcon={
                            isExpandable ? (
                                <ExpandMoreIcon sx={{ fontSize: 18, color: "#1E3A8A" }} />
                            ) : null
                        }
                        sx={{
                            minHeight: 40,
                            px: 1.5,
                            bgcolor: depth === 0 ? "#f8fafc" : "#ffffff",
                            "& .MuiAccordionSummary-content": {
                                my: 0.75,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 1,
                            },
                            "&:hover": { bgcolor: "#f1f5f9" },
                        }}
                    >
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                            {depth === 0 ? (
                                <FolderOutlinedIcon sx={{ fontSize: 17, color: "#1E3A8A" }} />
                            ) : (
                                <SubdirectoryArrowRightIcon sx={{ fontSize: 16, color: "#64748b" }} />
                            )}
                            <Typography
                                sx={{
                                    fontSize: depth === 0 ? "0.84rem" : "0.8rem",
                                    fontWeight: depth === 0 ? 700 : 600,
                                    color: "#0f172a",
                                    wordBreak: "break-word",
                                }}
                            >
                                {group.Group_Name}
                            </Typography>
                            {hasChildren && (
                                <Chip
                                    size="small"
                                    label={children.length}
                                    sx={{
                                        height: 18,
                                        fontSize: "0.68rem",
                                        fontWeight: 700,
                                        bgcolor: "#e0e7ff",
                                        color: "#1E3A8A",
                                    }}
                                />
                            )}
                        </Box>

                        {renderGroupSummary && (
                            <Box sx={{ flexShrink: 0 }}>{renderGroupSummary(group)}</Box>
                        )}
                    </AccordionSummary>

                    {isExpandable && isExpanded && (
                        <AccordionDetails sx={{ pt: 1, pb: 1, pl: 2.5, pr: 1.5, bgcolor: "#fcfdff" }}>
                            {hasChildren && renderGroupNodes(children, depth + 1, nextAncestors)}
                            {renderGroupDetails && renderGroupDetails(group)}
                        </AccordionDetails>
                    )}
                </Accordion>
            );
        });
    };

    if (loading) {
        return (
            <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
                <CircularProgress size={24} />
            </Box>
        );
    }

    const currentGroupDetails =
        currentGroup && renderGroupDetails ? renderGroupDetails(currentGroup) : null;

    if (rootGroups.length === 0 && !currentGroupDetails) {
        return (
            <Typography sx={{ fontSize: "0.82rem", color: "#64748b", py: 2, textAlign: "center" }}>
                {emptyMessage}
            </Typography>
        );
    }

    return (
        <Box>
            {rootGroups.length > 0 && renderGroupNodes(rootGroups, 0, new Set<string>())}
            {currentGroupDetails}
        </Box>
    );
};

export default AccountingGroupAccordion;
