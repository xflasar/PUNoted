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
	FormControl,
	InputLabel,
	MenuItem,
	Select,
	Stack,
	TextField,
	Typography,
} from "@mui/material";
import { createEmpireApi, updateEmpireApi } from "../api";
import { normalizeCxCode } from "../planetutils";
import type {
	EmpireRecord,
	PlannerHQ,
	PlannerPlanet,
	PlannerPlanetsCatalog,
} from "../types";

export interface EmpireFormDialogProps {
	open: boolean;
	onClose: () => void;
	editingEmpire?: EmpireRecord | null;
	planetsCatalog: PlannerPlanetsCatalog | null;
	hq: PlannerHQ | null;
	onSaved: (empire: EmpireRecord) => void;
}

const STATION_OPTIONS = [
	{ value: "AI1", label: "AI1 (Antares)" },
	{ value: "IC1", label: "IC1 (Hortus)" },
	{ value: "CI1", label: "CI1 (Castor)" },
	{ value: "NC1", label: "NC1 (Benten)" },
	{ value: "NC2", label: "NC2 (Moria)" },
	{ value: "CI2", label: "CI2 (Hubur)" },
];

export const EmpireFormDialog: React.FC<EmpireFormDialogProps> = ({
	open,
	onClose,
	editingEmpire,
	planetsCatalog,
	hq,
	onSaved,
}) => {
	const [name, setName] = useState("");
	const [primaryStation, setPrimaryStation] = useState("AI1");
	const [cxSettings, setCxSettings] = useState<"market" | "corp">("market");
	const [homePlanet, setHomePlanet] = useState<PlannerPlanet | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!open) return;
		setError(null);
		if (editingEmpire) {
			setName(editingEmpire.name || "");
			setPrimaryStation(normalizeCxCode(editingEmpire.primary_station));
			setCxSettings(editingEmpire.cx_settings || "market");
			const found =
				planetsCatalog?.planets.find(
					(p) =>
						p.planetid === editingEmpire.home_planet_id ||
						p.naturalid === editingEmpire.home_planet_natural_id,
				) || null;
			setHomePlanet(found);
		} else {
			setName("");
			setPrimaryStation("AI1");
			setCxSettings("market");
			setHomePlanet(null);
		}
	}, [open, editingEmpire, planetsCatalog]);

	const handleSave = async () => {
		const trimmed = name.trim();
		if (!trimmed) return;
		setSaving(true);
		setError(null);
		try {
			let saved: EmpireRecord;
			if (editingEmpire) {
				saved = await updateEmpireApi(editingEmpire.id, {
					name: trimmed,
					primary_station: primaryStation,
					cx_settings: cxSettings,
					home_planet_id: homePlanet?.planetid || null,
					home_planet_natural_id: homePlanet?.naturalid || null,
					home_planet_name: homePlanet?.name || null,
					home_system_id: homePlanet?.systemid || null,
					clear_home: !homePlanet && Boolean(editingEmpire.home_planet_id),
				});
			} else {
				saved = await createEmpireApi({
					name: trimmed,
					primary_station: primaryStation,
					cx_settings: cxSettings,
					home_planet_id: homePlanet?.planetid || null,
					home_planet_natural_id: homePlanet?.naturalid || null,
					home_planet_name: homePlanet?.name || null,
					home_system_id: homePlanet?.systemid || null,
				});
			}
			onSaved(saved);
			onClose();
		} catch (err: any) {
			setError(err?.message || "Failed to save empire");
		} finally {
			setSaving(false);
		}
	};

	return (
		<Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
			<DialogTitle>
				{editingEmpire ? "Edit Empire" : "Create Empire"}
			</DialogTitle>
			<DialogContent>
				<Stack spacing={2.2} sx={{ mt: 1 }}>
					{error && <Alert severity="error">{error}</Alert>}
					<TextField
						label="Empire Name"
						value={name}
						onChange={(e) => setName(e.target.value)}
						required
						fullWidth
						autoFocus
						placeholder="e.g. Antares Industrial Core"
					/>
					<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
						<FormControl fullWidth>
							<InputLabel>Primary CX Station</InputLabel>
							<Select
								label="Primary CX Station"
								value={primaryStation}
								onChange={(e) => setPrimaryStation(String(e.target.value))}
							>
								{STATION_OPTIONS.map((opt) => (
									<MenuItem key={opt.value} value={opt.value}>
										{opt.label}
									</MenuItem>
								))}
							</Select>
						</FormControl>
						<FormControl fullWidth>
							<InputLabel>Default Pricing</InputLabel>
							<Select
								label="Default Pricing"
								value={cxSettings}
								onChange={(e) =>
									setCxSettings(e.target.value as "market" | "corp")
								}
							>
								<MenuItem value="market">CX Market</MenuItem>
								<MenuItem value="corp">Corp Internal</MenuItem>
							</Select>
						</FormControl>
					</Stack>
					<Box>
						<Autocomplete
							value={homePlanet}
							onChange={(_, val) => setHomePlanet(val)}
							options={planetsCatalog?.planets || []}
							getOptionLabel={(opt) =>
								opt.name && opt.name !== opt.naturalid
									? `${opt.naturalid} (${opt.name})`
									: opt.naturalid
							}
							isOptionEqualToValue={(a, b) => a.planetid === b.planetid}
							filterOptions={(options, state) => {
								const q = state.inputValue.trim().toLowerCase();
								if (!q) return options.slice(0, 50);
								const out: PlannerPlanet[] = [];
								for (const p of options) {
									if (
										p.naturalid.toLowerCase().includes(q) ||
										(p.name && p.name.toLowerCase().includes(q))
									) {
										out.push(p);
										if (out.length >= 50) break;
									}
								}
								return out;
							}}
							renderInput={(params) => (
								<TextField
									{...params}
									label="Home Base Planet (Optional)"
									placeholder="Search planet ID or name..."
								/>
							)}
						/>
						<Stack
							direction="row"
							spacing={1}
							alignItems="center"
							sx={{ mt: 1 }}
						>
							{homePlanet ? (
								<Chip
									size="small"
									color="primary"
									variant="outlined"
									label={`Home Base: ${homePlanet.naturalid}${
										homePlanet.name ? ` · ${homePlanet.name}` : ""
									}`}
									onDelete={() => setHomePlanet(null)}
								/>
							) : (
								<Typography variant="caption" color="text.secondary">
									Not set — jump distances default to your Game HQ (
									{hq?.planet_natural_id || "none detected"}).
								</Typography>
							)}
						</Stack>
					</Box>
				</Stack>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose} disabled={saving}>
					Cancel
				</Button>
				<Button
					variant="contained"
					onClick={handleSave}
					disabled={!name.trim() || saving}
					startIcon={saving ? <CircularProgress size={16} /> : undefined}
				>
					{editingEmpire ? "Save Changes" : "Create Empire"}
				</Button>
			</DialogActions>
		</Dialog>
	);
};
