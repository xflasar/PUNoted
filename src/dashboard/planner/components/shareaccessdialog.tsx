import React, { useEffect, useState } from "react";
import {
	Alert,
	Autocomplete,
	Box,
	Button,
	Chip,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Divider,
	FormControlLabel,
	IconButton,
	MenuItem,
	Select,
	Stack,
	Switch,
	TextField,
	Tooltip,
	Typography,
} from "@mui/material";
import {
	Check,
	ContentCopy,
	Delete,
	Lock,
	PersonAdd,
	Public,
	Share,
} from "@mui/icons-material";
import {
	removeEmpireMemberApi,
	removePlanMemberApi,
	savePlanApi,
	searchPlannerUsersApi,
	upsertEmpireMemberApi,
	upsertPlanMemberApi,
} from "../api";
import type {
	BasePlanRecord,
	EmpireRecord,
	PlannerMember,
	UserSearchResult,
} from "../types";

export interface ShareAccessDialogProps {
	open: boolean;
	onClose: () => void;
	mode: "empire" | "plan";
	target: EmpireRecord | BasePlanRecord | null;
	onUpdated: () => void;
}

export const ShareAccessDialog: React.FC<ShareAccessDialogProps> = ({
	open,
	onClose,
	mode,
	target,
	onUpdated,
}) => {
	const [members, setMembers] = useState<PlannerMember[]>([]);
	const [isPublic, setIsPublic] = useState(false);
	const [togglingPublic, setTogglingPublic] = useState(false);
	const [searchQuery, setSearchQuery] = useState("");
	const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
	const [searching, setSearching] = useState(false);
	const [selectedUser, setSelectedUser] = useState<UserSearchResult | null>(
		null,
	);
	const [newRole, setNewRole] = useState<"viewer" | "editor">("editor");
	const [busy, setBusy] = useState(false);
	const [copiedKey, setCopiedKey] = useState<"public" | "collab" | null>(null);
	const [feedback, setFeedback] = useState<{
		type: "success" | "error";
		msg: string;
	} | null>(null);

	useEffect(() => {
		if (!open || !target) return;
		setMembers(target.members || []);
		setFeedback(null);
		setSelectedUser(null);
		setSearchQuery("");
		if (mode === "plan") {
			setIsPublic(Boolean((target as BasePlanRecord).is_public));
		}
	}, [open, target, mode]);

	useEffect(() => {
		const trimmed = searchQuery.trim();
		if (trimmed.length < 2) {
			setSearchResults([]);
			return;
		}
		const timer = setTimeout(async () => {
			setSearching(true);
			try {
				const users = await searchPlannerUsersApi(trimmed);
				setSearchResults(users);
			} catch {
				setSearchResults([]);
			} finally {
				setSearching(false);
			}
		}, 300);
		return () => clearTimeout(timer);
	}, [searchQuery]);

	if (!target) return null;

	const publicUrl =
		mode === "plan"
			? `${window.location.origin}/base-planner/${target.id}?share=true`
			: "";
	const collabUrl =
		mode === "plan"
			? `${window.location.origin}/dashboard/base-planner/${target.id}?share=false`
			: "";

	const handleCopy = (key: "public" | "collab", url: string) => {
		navigator.clipboard.writeText(url);
		setCopiedKey(key);
		setTimeout(() => setCopiedKey(null), 2000);
	};

	const handleTogglePublic = async (checked: boolean) => {
		if (mode !== "plan") return;
		setTogglingPublic(true);
		setFeedback(null);
		try {
			await savePlanApi(target.id, { is_public: checked });
			setIsPublic(checked);
			setFeedback({
				type: "success",
				msg: checked
					? "Public read-only link is now active (no login required)."
					: "Public access disabled.",
			});
			onUpdated();
		} catch (err: any) {
			setFeedback({
				type: "error",
				msg: err?.message || "Failed to update public status.",
			});
		} finally {
			setTogglingPublic(false);
		}
	};

	const handleAddMember = async () => {
		if (!selectedUser) return;
		setBusy(true);
		setFeedback(null);
		try {
			const updated =
				mode === "empire"
					? await upsertEmpireMemberApi(target.id, {
							accountid: selectedUser.accountid,
							role: newRole,
						})
					: await upsertPlanMemberApi(target.id, {
							accountid: selectedUser.accountid,
							role: newRole,
						});
			setMembers(updated);
			setSelectedUser(null);
			setSearchQuery("");
			onUpdated();
		} catch (err: any) {
			setFeedback({
				type: "error",
				msg: err?.message || "Failed to add collaborator.",
			});
		} finally {
			setBusy(false);
		}
	};

	const handleRoleChange = async (
		member: PlannerMember,
		role: "viewer" | "editor",
	) => {
		setBusy(true);
		setFeedback(null);
		try {
			const updated =
				mode === "empire"
					? await upsertEmpireMemberApi(target.id, {
							accountid: member.accountid,
							role,
						})
					: await upsertPlanMemberApi(target.id, {
							accountid: member.accountid,
							role,
						});
			setMembers(updated);
			onUpdated();
		} catch (err: any) {
			setFeedback({
				type: "error",
				msg: err?.message || "Failed to update role.",
			});
		} finally {
			setBusy(false);
		}
	};

	const handleRemoveMember = async (member: PlannerMember) => {
		setBusy(true);
		setFeedback(null);
		try {
			if (mode === "empire") {
				await removeEmpireMemberApi(target.id, member.accountid);
			} else {
				await removePlanMemberApi(target.id, member.accountid);
			}
			setMembers((prev) =>
				prev.filter((m) => m.accountid !== member.accountid),
			);
			onUpdated();
		} catch (err: any) {
			setFeedback({
				type: "error",
				msg: err?.message || "Failed to remove collaborator.",
			});
		} finally {
			setBusy(false);
		}
	};

	return (
		<Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
			<DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
				<Share fontSize="small" color="primary" />
				{mode === "empire"
					? `Share Empire: ${target.name}`
					: `Share Base Plan: ${target.name}`}
			</DialogTitle>
			<DialogContent>
				<Stack spacing={2.5} sx={{ mt: 0.5 }}>
					{feedback && <Alert severity={feedback.type}>{feedback.msg}</Alert>}

					{mode === "plan" && (
						<Box
							sx={{
								p: 2,
								borderRadius: 1.5,
								border: "1px solid rgba(255,255,255,0.12)",
								bgcolor: "rgba(255,255,255,0.02)",
							}}
						>
							<Stack
								direction="row"
								justifyContent="space-between"
								alignItems="center"
								sx={{ mb: 1 }}
							>
								<Stack direction="row" spacing={1} alignItems="center">
									{isPublic ? (
										<Public color="success" fontSize="small" />
									) : (
										<Lock color="action" fontSize="small" />
									)}
									<Typography variant="subtitle2" fontWeight={700}>
										Public View-Only Link
									</Typography>
								</Stack>
								<FormControlLabel
									control={
										<Switch
											checked={isPublic}
											disabled={togglingPublic}
											onChange={(e) => handleTogglePublic(e.target.checked)}
										/>
									}
									label={isPublic ? "Public" : "Private"}
								/>
							</Stack>
							<Typography
								variant="caption"
								color="text.secondary"
								display="block"
								sx={{ mb: 1.5 }}
							>
								Anyone with the public link can view this base plan without
								logging in (strictly read-only).
							</Typography>
							<Stack spacing={1.2}>
								<TextField
									size="small"
									label="Public Read-Only URL"
									value={publicUrl}
									InputProps={{
										readOnly: true,
										endAdornment: (
											<Tooltip
												title={
													copiedKey === "public" ? "Copied!" : "Copy public URL"
												}
											>
												<IconButton
													size="small"
													onClick={() => handleCopy("public", publicUrl)}
												>
													{copiedKey === "public" ? (
														<Check fontSize="small" color="success" />
													) : (
														<ContentCopy fontSize="small" />
													)}
												</IconButton>
											</Tooltip>
										),
									}}
									fullWidth
								/>
								<TextField
									size="small"
									label="Collaborator Dashboard URL"
									value={collabUrl}
									InputProps={{
										readOnly: true,
										endAdornment: (
											<Tooltip
												title={
													copiedKey === "collab"
														? "Copied!"
														: "Copy collaborator URL"
												}
											>
												<IconButton
													size="small"
													onClick={() => handleCopy("collab", collabUrl)}
												>
													{copiedKey === "collab" ? (
														<Check fontSize="small" color="success" />
													) : (
														<ContentCopy fontSize="small" />
													)}
												</IconButton>
											</Tooltip>
										),
									}}
									fullWidth
								/>
							</Stack>
						</Box>
					)}

					<Divider />

					<Box>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
							{mode === "empire"
								? "Empire Collaborators (inherits to all plans in this Empire)"
								: "Plan Collaborators"}
						</Typography>
						<Stack
							direction={{ xs: "column", sm: "row" }}
							spacing={1}
							alignItems="center"
						>
							<Autocomplete
								sx={{ flex: 1, width: "100%" }}
								size="small"
								options={searchResults}
								loading={searching}
								value={selectedUser}
								inputValue={searchQuery}
								onInputChange={(_, v) => setSearchQuery(v)}
								onChange={(_, v) => setSelectedUser(v)}
								getOptionLabel={(opt) =>
									`${opt.displayname || opt.username}${
										opt.companycode ? ` [${opt.companycode}]` : ""
									}`
								}
								isOptionEqualToValue={(a, b) => a.accountid === b.accountid}
								renderInput={(params) => (
									<TextField
										{...params}
										label="Search PUNoted user..."
										placeholder="Username, display name, or company code"
									/>
								)}
							/>
							<Select
								size="small"
								value={newRole}
								onChange={(e) =>
									setNewRole(e.target.value as "viewer" | "editor")
								}
								sx={{ minWidth: 110 }}
							>
								<MenuItem value="editor">Editor</MenuItem>
								<MenuItem value="viewer">Viewer</MenuItem>
							</Select>
							<Button
								variant="contained"
								size="small"
								startIcon={
									busy ? <CircularProgress size={14} /> : <PersonAdd />
								}
								disabled={!selectedUser || busy}
								onClick={handleAddMember}
								sx={{ height: 40, px: 2 }}
							>
								Add
							</Button>
						</Stack>

						<Stack spacing={1} sx={{ mt: 2 }}>
							{members.length === 0 ? (
								<Typography variant="body2" color="text.secondary">
									No collaborators added yet.
								</Typography>
							) : (
								members.map((m) => (
									<Stack
										key={m.accountid}
										direction="row"
										alignItems="center"
										justifyContent="space-between"
										sx={{
											px: 1.5,
											py: 0.75,
											borderRadius: 1,
											bgcolor: "rgba(255,255,255,0.03)",
											border: "1px solid rgba(255,255,255,0.08)",
										}}
									>
										<Box>
											<Typography variant="body2" fontWeight={600}>
												{m.displayname || m.username || m.accountid}
												{m.companycode && (
													<Chip
														size="small"
														label={m.companycode}
														sx={{ ml: 1, height: 18, fontSize: "0.65rem" }}
													/>
												)}
											</Typography>
										</Box>
										<Stack direction="row" spacing={1} alignItems="center">
											<Select
												size="small"
												value={m.role}
												disabled={busy}
												onChange={(e) =>
													handleRoleChange(
														m,
														e.target.value as "viewer" | "editor",
													)
												}
												sx={{ minWidth: 105, height: 32 }}
											>
												<MenuItem value="editor">Editor</MenuItem>
												<MenuItem value="viewer">Viewer</MenuItem>
											</Select>
											<IconButton
												size="small"
												color="error"
												disabled={busy}
												onClick={() => handleRemoveMember(m)}
											>
												<Delete fontSize="small" />
											</IconButton>
										</Stack>
									</Stack>
								))
							)}
						</Stack>
					</Box>
				</Stack>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Close</Button>
			</DialogActions>
		</Dialog>
	);
};
