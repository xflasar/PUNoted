import React, { useEffect, useState } from "react";
import {
	Alert,
	Autocomplete,
	Box,
	Button,
	Checkbox,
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
import { Delete, PersonAdd, Shield, SwapHoriz } from "@mui/icons-material";
import { searchPlannerUsersApi } from "../api";
import type {
	BasePlanRecord,
	EmpireSector,
	SectorContractPrice,
	SectorMember,
	SectorPlannedContract,
	UserSearchResult,
} from "../types";

export interface SectorMembersDialogProps {
	open: boolean;
	onClose: () => void;
	sector: EmpireSector | null;
	/** Plans currently assigned to this sector (for Viewer visibility toggles). */
	sectorPlans: BasePlanRecord[];
	currentUserRole: "owner" | "admin" | "viewer" | null;
	empireOwnerId?: string | null;
	empireOwnerName?: string | null;
	onSave: (updated: EmpireSector) => void;
	onDeleteSector?: (sectorId: string) => void;
}

export const SectorMembersDialog: React.FC<SectorMembersDialogProps> = ({
	open,
	onClose,
	sector,
	sectorPlans,
	currentUserRole,
	empireOwnerId,
	empireOwnerName,
	onSave,
	onDeleteSector,
}) => {
	const [name, setName] = useState("");
	const [color, setColor] = useState("#38bdf8");
	const [ownerAccountId, setOwnerAccountId] = useState<string | null>(null);
	const [ownerName, setOwnerName] = useState<string | null>(null);
	const [members, setMembers] = useState<SectorMember[]>([]);
	const [viewerEnabledPlanIds, setViewerEnabledPlanIds] = useState<string[]>(
		[],
	);
	const [isolated, setIsolated] = useState(false);
	const [excessPolicy, setExcessPolicy] = useState<"sector" | "producer">(
		"sector",
	);
	const [contractPrices, setContractPrices] = useState<
		Record<string, SectorContractPrice>
	>({});
	const [plannedContracts, setPlannedContracts] = useState<
		SectorPlannedContract[]
	>([]);
	const [newPcDir, setNewPcDir] = useState<"in" | "out">("in");
	const [newPcPartner, setNewPcPartner] = useState("");
	const [newPcTicker, setNewPcTicker] = useState("");
	const [newPcQty, setNewPcQty] = useState("");
	const [newPriceTicker, setNewPriceTicker] = useState("");
	const [newPriceAmount, setNewPriceAmount] = useState("");
	const [newPriceCurrency, setNewPriceCurrency] = useState("ICA");
	const [searchQuery, setSearchQuery] = useState("");
	const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
	const [searching, setSearching] = useState(false);
	const [selectedUser, setSelectedUser] = useState<UserSearchResult | null>(
		null,
	);
	const [newRole, setNewRole] = useState<"admin" | "viewer">("viewer");
	const [transferTarget, setTransferTarget] = useState<string>("");
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [feedback, setFeedback] = useState<{
		type: "info" | "warning" | "error";
		msg: string;
	} | null>(null);

	useEffect(() => {
		if (!open || !sector) return;
		setName(sector.name);
		setColor(sector.color || "#38bdf8");
		setOwnerAccountId(sector.ownerAccountId || empireOwnerId || null);
		setOwnerName(sector.ownerName || empireOwnerName || "Owner");
		setMembers(sector.members || []);
		setViewerEnabledPlanIds(sector.viewerEnabledPlanIds || []);
		setIsolated(Boolean(sector.isolated));
		setExcessPolicy(sector.excessPolicy === "producer" ? "producer" : "sector");
		setContractPrices(sector.contractPrices || {});
		setPlannedContracts(sector.plannedContracts || []);
		setNewPcDir("in");
		setNewPcPartner("");
		setNewPcTicker("");
		setNewPcQty("");
		setNewPriceTicker("");
		setNewPriceAmount("");
		setNewPriceCurrency("ICA");
		setSearchQuery("");
		setSearchResults([]);
		setSelectedUser(null);
		setNewRole("viewer");
		setTransferTarget("");
		setConfirmDelete(false);
		setFeedback(null);
	}, [open, sector, empireOwnerId, empireOwnerName]);

	useEffect(() => {
		if (!open) return;
		const trimmed = searchQuery.trim();
		if (trimmed.length < 2) {
			setSearchResults([]);
			return;
		}
		let cancelled = false;
		const timer = setTimeout(async () => {
			setSearching(true);
			try {
				const users = await searchPlannerUsersApi(trimmed);
				if (!cancelled) setSearchResults(users);
			} catch {
				if (!cancelled) setSearchResults([]);
			} finally {
				if (!cancelled) setSearching(false);
			}
		}, 250);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [open, searchQuery]);

	if (!sector) return null;

	const isOwner = currentUserRole === "owner";
	const canManage = currentUserRole === "owner" || currentUserRole === "admin";

	const handleAddMember = () => {
		if (!selectedUser) return;
		if (ownerAccountId && selectedUser.accountid === ownerAccountId) {
			setFeedback({
				type: "warning",
				msg: "That user is already the sector owner.",
			});
			return;
		}
		const entry: SectorMember = {
			accountid: selectedUser.accountid,
			role: newRole,
			status: "pending",
			displayname: selectedUser.displayname || selectedUser.username,
			username: selectedUser.username,
			companycode: selectedUser.companycode || null,
		};
		setMembers((prev) => {
			const idx = prev.findIndex((m) => m.accountid === entry.accountid);
			if (idx >= 0) {
				const copy = [...prev];
				copy[idx] = { ...entry, status: prev[idx].status || "accepted" };
				return copy;
			}
			return [...prev, entry];
		});
		setSelectedUser(null);
		setSearchQuery("");
		setFeedback(null);
	};

	const handleTransferOwnership = () => {
		if (!isOwner || !transferTarget) return;
		const target = members.find((m) => m.accountid === transferTarget);
		if (!target) return;
		const prevOwnerId = ownerAccountId;
		const prevOwnerName = ownerName || "Previous Owner";
		const nextOwnerLabel =
			target.displayname || target.username || target.companycode || "Owner";

		// Demote old owner to admin so they keep access, remove new owner from members list
		const nextMembers: SectorMember[] = members.filter(
			(m) => m.accountid !== target.accountid,
		);
		if (prevOwnerId && prevOwnerId !== target.accountid) {
			nextMembers.push({
				accountid: prevOwnerId,
				role: "admin",
				displayname: prevOwnerName,
				username: prevOwnerName,
			});
		}
		setOwnerAccountId(target.accountid);
		setOwnerName(nextOwnerLabel);
		setMembers(nextMembers);
		setTransferTarget("");
		setFeedback({
			type: "info",
			msg: `Ownership queued for transfer to ${nextOwnerLabel} (you become Admin). Click Save to apply.`,
		});
	};

	const toggleViewerPlan = (planId: string) => {
		setViewerEnabledPlanIds((prev) =>
			prev.includes(planId)
				? prev.filter((id) => id !== planId)
				: [...prev, planId],
		);
	};

	const handleSave = () => {
		const cleanName = name.trim().slice(0, 48);
		if (!cleanName) return;
		onSave({
			...sector,
			name: cleanName,
			color: color || "#38bdf8",
			ownerAccountId,
			ownerName,
			members,
			viewerEnabledPlanIds,
			isolated,
			excessPolicy,
			contractPrices,
			plannedContracts,
		});
		onClose();
	};

	return (
		<Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
			<DialogTitle>
				<Stack
					direction="row"
					justifyContent="space-between"
					alignItems="center"
					spacing={1}
				>
					<Stack direction="row" spacing={1} alignItems="center">
						<Shield sx={{ color: sector.color, fontSize: 20 }} />
						<Typography variant="h6" fontWeight={700}>
							Sector Settings &amp; Access
						</Typography>
					</Stack>
					{currentUserRole && (
						<Chip
							size="small"
							color={
								isOwner
									? "success"
									: currentUserRole === "admin"
										? "primary"
										: "default"
							}
							variant="outlined"
							label={`Your role: ${currentUserRole.toUpperCase()}`}
							sx={{ fontWeight: 700, fontSize: "0.68rem" }}
						/>
					)}
				</Stack>
			</DialogTitle>
			<DialogContent dividers>
				<Stack spacing={2}>
					{feedback && <Alert severity={feedback.type}>{feedback.msg}</Alert>}

					<Stack direction="row" spacing={1.25} alignItems="center">
						<TextField
							size="small"
							fullWidth
							label="Sector Name"
							value={name}
							disabled={!canManage}
							onChange={(e) => setName(e.target.value)}
						/>
						<input
							type="color"
							value={color}
							disabled={!canManage}
							onChange={(e) => setColor(e.target.value)}
							style={{
								width: 40,
								height: 36,
								border: "none",
								background: "transparent",
								cursor: canManage ? "pointer" : "default",
								padding: 0,
							}}
						/>
					</Stack>

					<Box
						sx={{
							p: 1.15,
							borderRadius: 1.25,
							border: "1px solid rgba(56,189,248,0.22)",
							bgcolor: "rgba(56,189,248,0.05)",
						}}
					>
						<FormControlLabel
							sx={{ m: 0, width: "100%", justifyContent: "space-between" }}
							labelPlacement="start"
							control={
								<Switch
									size="small"
									disabled={!canManage}
									checked={isolated}
									onChange={(e) => setIsolated(e.target.checked)}
								/>
							}
							label={
								<Box>
									<Typography
										variant="body2"
										fontWeight={700}
										sx={{ fontSize: "0.78rem" }}
									>
										Closed / Self-Contained Sector
									</Typography>
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{ fontSize: "0.66rem" }}
									>
										Isolates CX Buy/Sell, Contracts &amp; Storage to this sector
										only. Does not pull from unassigned plans or other sectors
										unless explicitly linked.
									</Typography>
								</Box>
							}
						/>
						<FormControlLabel
							control={
								<Switch
									size="small"
									disabled={!canManage}
									checked={excessPolicy === "producer"}
									onChange={(e) =>
										setExcessPolicy(e.target.checked ? "producer" : "sector")
									}
								/>
							}
							label={
								<Box>
									<Typography
										variant="body2"
										fontWeight={700}
										sx={{ fontSize: "0.78rem" }}
									>
										Producer Keeps / Sells Excess Material
									</Typography>
									<Typography
										variant="caption"
										color="text.secondary"
										sx={{ fontSize: "0.66rem" }}
									>
										When enabled, unallocated surplus belongs to the producing
										player and counts toward their personal Daily Financial.
										Otherwise it stays in sector Overflow Storage.
									</Typography>
								</Box>
							}
						/>
					</Box>

					<Box
						sx={{
							p: 1.25,
							borderRadius: 1.25,
							border: "1px solid rgba(255,255,255,0.1)",
							bgcolor: "rgba(255,255,255,0.02)",
						}}
					>
						<Stack
							direction="row"
							justifyContent="space-between"
							alignItems="center"
							spacing={1}
							flexWrap="wrap"
							useFlexGap
						>
							<Typography
								variant="caption"
								fontWeight={700}
								color="text.secondary"
							>
								SECTOR OWNER:{" "}
								<span style={{ color: "#e2e8f0" }}>{ownerName || "Owner"}</span>
							</Typography>
							{isOwner && members.length > 0 && (
								<Stack direction="row" spacing={0.75} alignItems="center">
									<Select
										size="small"
										displayEmpty
										value={transferTarget}
										onChange={(e) => setTransferTarget(String(e.target.value))}
										sx={{ minWidth: 150, height: 28, fontSize: "0.72rem" }}
									>
										<MenuItem value="">
											<em>Transfer to…</em>
										</MenuItem>
										{members.map((m) => (
											<MenuItem key={m.accountid} value={m.accountid}>
												{m.displayname ||
													m.username ||
													m.companycode ||
													m.accountid}
											</MenuItem>
										))}
									</Select>
									<Tooltip title="Transfer sector ownership (you become Admin)">
										<span>
											<Button
												size="small"
												variant="outlined"
												color="warning"
												disabled={!transferTarget}
												startIcon={<SwapHoriz sx={{ fontSize: 15 }} />}
												onClick={handleTransferOwnership}
												sx={{
													height: 28,
													fontSize: "0.68rem",
													textTransform: "none",
													fontWeight: 700,
												}}
											>
												Transfer
											</Button>
										</span>
									</Tooltip>
								</Stack>
							)}
						</Stack>
					</Box>

					<Divider />

					<Box>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.75 }}>
							Sector Collaborators
						</Typography>
						<Typography
							variant="caption"
							color="text.secondary"
							display="block"
							sx={{ mb: 1 }}
						>
							<strong>Admin:</strong> sees &amp; edits every plan in this sector
							(cannot delete or transfer ownership). <strong>Viewer:</strong>{" "}
							sees only their own, directly shared, or viewer-enabled plans
							below.
						</Typography>

						{canManage && (
							<Stack
								direction={{ xs: "column", sm: "row" }}
								spacing={1}
								alignItems="center"
								sx={{ mb: 1.5 }}
							>
								<Autocomplete
									sx={{ flex: 1, width: "100%" }}
									size="small"
									options={searchResults}
									loading={searching}
									value={selectedUser}
									inputValue={searchQuery}
									filterOptions={(x) => x}
									onInputChange={(_, v) => setSearchQuery(v)}
									onChange={(_, v) => setSelectedUser(v)}
									getOptionLabel={(u) =>
										`${u.displayname || u.username}${u.companycode ? ` [${u.companycode}]` : ""}`
									}
									isOptionEqualToValue={(a, b) => a.accountid === b.accountid}
									noOptionsText={
										searchQuery.trim().length < 2
											? "Type at least 2 characters"
											: "No registered users found"
									}
									renderInput={(params) => (
										<TextField
											{...params}
											label="Add registered PUNoted user..."
											placeholder="Username or company code"
										/>
									)}
								/>
								<Select
									size="small"
									value={newRole}
									onChange={(e) =>
										setNewRole(e.target.value as "admin" | "viewer")
									}
									sx={{ minWidth: 110 }}
								>
									<MenuItem value="admin">Admin</MenuItem>
									<MenuItem value="viewer">Viewer</MenuItem>
								</Select>
								<Button
									size="small"
									variant="contained"
									startIcon={<PersonAdd />}
									disabled={!selectedUser}
									onClick={handleAddMember}
									sx={{ height: 40, px: 2 }}
								>
									Add
								</Button>
							</Stack>
						)}

						<Stack spacing={0.75}>
							{members.length === 0 ? (
								<Typography variant="caption" color="text.secondary">
									No sector collaborators yet.
								</Typography>
							) : (
								members.map((m) => (
									<Stack
										key={m.accountid}
										direction="row"
										alignItems="center"
										justifyContent="space-between"
										sx={{
											px: 1.25,
											py: 0.65,
											borderRadius: 1,
											border: "1px solid rgba(255,255,255,0.08)",
											bgcolor: "rgba(255,255,255,0.02)",
										}}
									>
										<Box>
											<Typography variant="body2" fontWeight={700}>
												{m.displayname || m.username || "User"}
												{m.companycode ? (
													<Typography
														component="span"
														variant="caption"
														color="text.secondary"
														sx={{ ml: 0.75 }}
													>
														[{m.companycode}]
													</Typography>
												) : null}
											</Typography>
										</Box>
										<Stack direction="row" spacing={0.75} alignItems="center">
											<Select
												size="small"
												disabled={!canManage}
												value={m.role}
												onChange={(e) =>
													setMembers((prev) =>
														prev.map((x) =>
															x.accountid === m.accountid
																? {
																		...x,
																		role: e.target.value as "admin" | "viewer",
																	}
																: x,
														),
													)
												}
												sx={{ minWidth: 100, height: 28, fontSize: "0.74rem" }}
											>
												<MenuItem value="admin">Admin</MenuItem>
												<MenuItem value="viewer">Viewer</MenuItem>
											</Select>
											{canManage && (
												<IconButton
													size="small"
													color="error"
													onClick={() =>
														setMembers((prev) =>
															prev.filter((x) => x.accountid !== m.accountid),
														)
													}
												>
													<Delete fontSize="small" />
												</IconButton>
											)}
										</Stack>
									</Stack>
								))
							)}
						</Stack>
					</Box>

					<Divider />

					<Box>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
							Delegated Material Prices (Internal Contracts)
						</Typography>
						<Typography
							variant="caption"
							color="text.secondary"
							display="block"
							sx={{ mb: 0.75 }}
						>
							Set what you pay builders per unit for delegated materials (e.g.{" "}
							<strong>GAL → 300 ICA/u</strong>). Used for payout previews across
							the sector.
						</Typography>
						{canManage && (
							<Stack
								direction="row"
								spacing={0.75}
								alignItems="center"
								sx={{ mb: 1 }}
							>
								<TextField
									size="small"
									label="Ticker"
									placeholder="GAL"
									value={newPriceTicker}
									onChange={(e) =>
										setNewPriceTicker(e.target.value.toUpperCase().slice(0, 8))
									}
									sx={{ width: 95 }}
								/>
								<TextField
									size="small"
									label="Price / u"
									type="number"
									placeholder="300"
									value={newPriceAmount}
									onChange={(e) => setNewPriceAmount(e.target.value)}
									sx={{ flex: 1 }}
								/>
								<Select
									size="small"
									value={newPriceCurrency}
									onChange={(e) => setNewPriceCurrency(String(e.target.value))}
									sx={{ width: 82 }}
								>
									<MenuItem value="ICA">ICA</MenuItem>
									<MenuItem value="CIS">CIS</MenuItem>
									<MenuItem value="AIC">AIC</MenuItem>
									<MenuItem value="NCC">NCC</MenuItem>
								</Select>
								<Button
									size="small"
									variant="outlined"
									disabled={
										!newPriceTicker.trim() || !(Number(newPriceAmount) > 0)
									}
									onClick={() => {
										const tkr = newPriceTicker.trim().toUpperCase();
										const price = Number(newPriceAmount);
										if (!tkr || !(price > 0)) return;
										setContractPrices((prev) => ({
											...prev,
											[tkr]: { price, currency: newPriceCurrency },
										}));
										setNewPriceTicker("");
										setNewPriceAmount("");
									}}
									sx={{
										height: 40,
										px: 1.5,
										textTransform: "none",
										fontWeight: 700,
									}}
								>
									Set
								</Button>
							</Stack>
						)}
						{Object.keys(contractPrices).length === 0 ? (
							<Typography variant="caption" color="text.secondary">
								No custom contract prices set yet.
							</Typography>
						) : (
							<Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
								{Object.entries(contractPrices).map(([tkr, cp]) => (
									<Chip
										key={tkr}
										size="small"
										color="warning"
										variant="outlined"
										label={`${tkr}: ${cp.price.toLocaleString()} ${cp.currency}/u`}
										onDelete={
											canManage
												? () =>
														setContractPrices((prev) => {
															const copy = { ...prev };
															delete copy[tkr];
															return copy;
														})
												: undefined
										}
										sx={{ fontWeight: 700, fontSize: "0.7rem" }}
									/>
								))}
							</Stack>
						)}
					</Box>

					<Divider />

					<Box>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
							Planned Sector Contracts (In / Out)
						</Typography>
						<Typography
							variant="caption"
							color="text.secondary"
							display="block"
							sx={{ mb: 0.75 }}
						>
							Sector-only planned deliveries (independent of historical game
							contracts). Visible to everyone in this sector.
						</Typography>
						{canManage && (
							<Stack
								direction="row"
								spacing={0.6}
								alignItems="center"
								sx={{ mb: 1 }}
								flexWrap="wrap"
								useFlexGap
							>
								<Select
									size="small"
									value={newPcDir}
									onChange={(e) => setNewPcDir(e.target.value as "in" | "out")}
									sx={{ width: 82 }}
								>
									<MenuItem value="in">IN</MenuItem>
									<MenuItem value="out">OUT</MenuItem>
								</Select>
								<TextField
									size="small"
									label="Partner"
									placeholder="X3M"
									value={newPcPartner}
									onChange={(e) => setNewPcPartner(e.target.value.slice(0, 48))}
									sx={{ width: 120 }}
								/>
								<TextField
									size="small"
									label="Ticker"
									placeholder="LST"
									value={newPcTicker}
									onChange={(e) =>
										setNewPcTicker(e.target.value.toUpperCase().slice(0, 10))
									}
									sx={{ width: 85 }}
								/>
								<TextField
									size="small"
									label="Qty/d"
									type="number"
									placeholder="500"
									value={newPcQty}
									onChange={(e) => setNewPcQty(e.target.value)}
									sx={{ flex: 1, minWidth: 80 }}
								/>
								<Button
									size="small"
									variant="outlined"
									disabled={
										!newPcPartner.trim() ||
										!newPcTicker.trim() ||
										!(Number(newPcQty) > 0)
									}
									onClick={() => {
										const id = `pc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
										setPlannedContracts((prev) => [
											...prev,
											{
												id,
												direction: newPcDir,
												partner: newPcPartner.trim(),
												ticker: newPcTicker.trim().toUpperCase(),
												qtyPerDay: Number(newPcQty),
											},
										]);
										setNewPcPartner("");
										setNewPcTicker("");
										setNewPcQty("");
									}}
									sx={{
										height: 40,
										px: 1.5,
										textTransform: "none",
										fontWeight: 700,
									}}
								>
									Add
								</Button>
							</Stack>
						)}
						{plannedContracts.length === 0 ? (
							<Typography variant="caption" color="text.secondary">
								No planned sector contracts yet.
							</Typography>
						) : (
							<Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
								{plannedContracts.map((pc) => (
									<Chip
										key={pc.id}
										size="small"
										color={pc.direction === "in" ? "info" : "warning"}
										variant="outlined"
										label={`${pc.direction.toUpperCase()} · ${pc.partner} · ${pc.qtyPerDay.toLocaleString()} ${pc.ticker}/d`}
										onDelete={
											canManage
												? () =>
														setPlannedContracts((prev) =>
															prev.filter((x) => x.id !== pc.id),
														)
												: undefined
										}
										sx={{ fontWeight: 700, fontSize: "0.7rem" }}
									/>
								))}
							</Stack>
						)}
					</Box>

					<Divider />

					<Box>
						<Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>
							Viewer-Enabled Plans (
							{
								viewerEnabledPlanIds.filter((id) =>
									sectorPlans.some((p) => p.id === id),
								).length
							}
							/{sectorPlans.length})
						</Typography>
						<Typography
							variant="caption"
							color="text.secondary"
							display="block"
							sx={{ mb: 0.75 }}
						>
							Admins &amp; Owners always see every plan in this sector. Toggle
							which plans <strong>Viewers</strong> are allowed to see (their own
							&amp; directly shared plans are always visible to them).
						</Typography>
						{sectorPlans.length === 0 ? (
							<Typography variant="caption" color="text.secondary">
								No plans in this sector yet.
							</Typography>
						) : (
							<Stack spacing={0.25} sx={{ maxHeight: 180, overflowY: "auto" }}>
								{sectorPlans.map((p) => (
									<FormControlLabel
										key={p.id}
										sx={{
											m: 0,
											px: 0.5,
											borderRadius: 0.75,
											"&:hover": { bgcolor: "rgba(255,255,255,0.03)" },
										}}
										control={
											<Checkbox
												size="small"
												disabled={!canManage}
												checked={viewerEnabledPlanIds.includes(p.id)}
												onChange={() => toggleViewerPlan(p.id)}
											/>
										}
										label={
											<Typography variant="caption" fontWeight={600}>
												{p.name}
												{p.planet_natural_id ? (
													<span style={{ opacity: 0.65 }}>
														{" "}
														· {p.planet_natural_id}
													</span>
												) : null}
											</Typography>
										}
									/>
								))}
							</Stack>
						)}
					</Box>

					{isOwner && onDeleteSector && (
						<>
							<Divider />
							<Box
								sx={{
									display: "flex",
									alignItems: "center",
									justifyContent: "space-between",
									gap: 1,
								}}
							>
								<Typography variant="caption" color="text.secondary">
									Only the <strong>Sector Owner</strong> can delete this sector
									(plans return to Unassigned).
								</Typography>
								{confirmDelete ? (
									<Stack direction="row" spacing={0.75}>
										<Button
											size="small"
											onClick={() => setConfirmDelete(false)}
										>
											Cancel
										</Button>
										<Button
											size="small"
											color="error"
											variant="contained"
											onClick={() => {
												onDeleteSector(sector.id);
												onClose();
											}}
										>
											Confirm Delete
										</Button>
									</Stack>
								) : (
									<Button
										size="small"
										color="error"
										variant="outlined"
										startIcon={<Delete sx={{ fontSize: 15 }} />}
										onClick={() => setConfirmDelete(true)}
									>
										Delete Sector
									</Button>
								)}
							</Box>
						</>
					)}
				</Stack>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose}>Close</Button>
				{canManage && (
					<Button
						variant="contained"
						disabled={!name.trim()}
						onClick={handleSave}
					>
						Save Settings
					</Button>
				)}
			</DialogActions>
		</Dialog>
	);
};
