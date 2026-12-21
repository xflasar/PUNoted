import React, { useEffect, useMemo, useState } from "react";
import {
	Alert,
	Box,
	Button,
	Card,
	Chip,
	Snackbar,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	TextField,
	Typography,
} from "@mui/material";
import {
	Business as BusinessIcon,
	Code as CodeIcon,
	ContentCopy as ContentCopyIcon,
	Upload as UploadIcon,
} from "@mui/icons-material";
import MaterialBadge from "../../../cosm/components/materialbadge";
import { formatCurrency } from "../../../components/basemanager/helpers";
import { generateSupplyXit } from "../../../utils/xitgenerator";

export interface EmpireHqPricingTabProps {
	cxCode: string;
	getMatProps: (ticker: string) => { weight: number; volume: number };
	getPrice: (ticker: string) => number;
	customPrices: Record<string, number>;
	onSaveCustomPrices: (prices: Record<string, number>) => Promise<void>;
}

const numSx = {
	fontVariantNumeric: "tabular-nums",
	whiteSpace: "nowrap",
} as const;

export const EmpireHqPricingTab: React.FC<EmpireHqPricingTabProps> = ({
	cxCode,
	getMatProps,
	getPrice,
	customPrices,
	onSaveCustomPrices,
}) => {
	const [currentHqLevel, setCurrentHqLevel] = useState<number>(1);
	const [targetHqLevel, setTargetHqLevel] = useState<number>(5);
	const [jsonText, setJsonText] = useState("");
	const [savingPrices, setSavingPrices] = useState(false);
	const [toast, setToast] = useState<string | null>(null);

	useEffect(() => {
		setJsonText(JSON.stringify(customPrices || {}, null, 2));
	}, [customPrices]);

	const hqSummary = useMemo(() => {
		const start = Math.max(1, Math.min(24, currentHqLevel));
		const end = Math.max(start + 1, Math.min(25, targetHqLevel));
		const materials: Record<string, number> = {};
		for (let lvl = start + 1; lvl <= end; lvl++) {
			materials.BSE = (materials.BSE || 0) + lvl * 4;
			materials.BBH = (materials.BBH || 0) + lvl * 4;
			materials.BDE = (materials.BDE || 0) + lvl * 2;
			materials.BTA = (materials.BTA || 0) + lvl * 2;
			materials.HSE = (materials.HSE || 0) + Math.ceil(lvl * 1.5);
			if (lvl >= 3) materials.POW = (materials.POW || 0) + (lvl - 2) * 2;
			if (lvl >= 4) materials.TRU = (materials.TRU || 0) + (lvl - 3) * 2;
			if (lvl >= 6) materials.LTA = (materials.LTA || 0) + (lvl - 5) * 2;
		}
		let totalWeight = 0;
		let totalVolume = 0;
		let totalCost = 0;
		Object.entries(materials).forEach(([ticker, qty]) => {
			const props = getMatProps(ticker);
			totalWeight += qty * (props.weight || 1);
			totalVolume += qty * (props.volume || 1);
			totalCost += qty * getPrice(ticker);
		});
		return { start, end, materials, totalWeight, totalVolume, totalCost };
	}, [currentHqLevel, targetHqLevel, getMatProps, getPrice]);

	const handleCopyHqXit = () => {
		const xit = generateSupplyXit({
			siteName: `HQ Lvl ${hqSummary.start}->${hqSummary.end}`,
			materials: hqSummary.materials,
			exchange: cxCode,
		});
		navigator.clipboard.writeText(xit);
		setToast("Copied HQ Upgrade XIT ACT JSON");
	};

	const handleApplyPrices = async () => {
		try {
			const parsed = JSON.parse(jsonText);
			if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
				setToast("JSON must be an object mapping TICKER -> number");
				return;
			}
			const clean: Record<string, number> = {};
			Object.entries(parsed).forEach(([k, v]) => {
				const num = Number(v);
				if (!isNaN(num) && num >= 0) clean[k.toUpperCase()] = num;
			});
			setSavingPrices(true);
			await onSaveCustomPrices(clean);
			setToast(`Saved ${Object.keys(clean).length} custom corp prices`);
		} catch {
			setToast("Invalid JSON syntax");
		} finally {
			setSavingPrices(false);
		}
	};

	return (
		<Box
			sx={{
				display: "grid",
				gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) minmax(0, 1fr)" },
				gap: 1.5,
				minWidth: 0,
				alignItems: "start",
			}}
		>
			{/* HQ Permit Upgrade Calculator */}
			<Card
				variant="outlined"
				sx={{ p: 1.5, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
			>
				<Stack spacing={1.5}>
					<Stack
						direction="row"
						spacing={1}
						alignItems="center"
						justifyContent="space-between"
						flexWrap="wrap"
					>
						<Stack direction="row" spacing={0.75} alignItems="center">
							<BusinessIcon fontSize="small" color="primary" />
							<Typography variant="subtitle2" fontWeight={800}>
								HQ Upgrade Calculator
							</Typography>
						</Stack>
						<Button
							size="small"
							variant="contained"
							startIcon={<ContentCopyIcon fontSize="small" />}
							onClick={handleCopyHqXit}
						>
							Copy HQ XIT ACT
						</Button>
					</Stack>

					<Stack
						direction="row"
						spacing={1.5}
						alignItems="center"
						flexWrap="wrap"
						useFlexGap
					>
						<TextField
							size="small"
							type="number"
							label="Current HQ Level"
							value={currentHqLevel}
							onChange={(e) =>
								setCurrentHqLevel(Math.max(1, Number(e.target.value) || 1))
							}
							inputProps={{ min: 1, max: 24 }}
							sx={{ width: 135 }}
						/>
						<TextField
							size="small"
							type="number"
							label="Target HQ Level"
							value={targetHqLevel}
							onChange={(e) =>
								setTargetHqLevel(Math.max(2, Number(e.target.value) || 2))
							}
							inputProps={{ min: 2, max: 25 }}
							sx={{ width: 135 }}
						/>
						<Chip
							size="small"
							color="info"
							label={`Cost: $${formatCurrency(hqSummary.totalCost)}`}
							sx={numSx}
						/>
						<Chip
							size="small"
							variant="outlined"
							label={`${hqSummary.totalVolume.toFixed(1)} m³ · ${hqSummary.totalWeight.toFixed(1)} t`}
							sx={numSx}
						/>
					</Stack>

					<Alert severity="info" sx={{ py: 0.4 }}>
						Estimated cumulative HQ permit upgrade materials from level{" "}
						{hqSummary.start} to {hqSummary.end}.
					</Alert>

					<TableContainer sx={{ overflowX: "auto" }}>
						<Table size="small">
							<TableHead>
								<TableRow>
									<TableCell sx={{ fontWeight: 800 }}>Material</TableCell>
									<TableCell align="right" sx={{ fontWeight: 800 }}>
										Qty
									</TableCell>
									<TableCell align="right" sx={{ fontWeight: 800 }}>
										Est. Cost
									</TableCell>
								</TableRow>
							</TableHead>
							<TableBody>
								{Object.entries(hqSummary.materials).map(([ticker, qty]) => (
									<TableRow key={ticker} hover>
										<TableCell>
											<MaterialBadge ticker={ticker} />
										</TableCell>
										<TableCell align="right" sx={{ ...numSx, fontWeight: 700 }}>
											{qty}
										</TableCell>
										<TableCell align="right" sx={numSx}>
											${formatCurrency(qty * getPrice(ticker))}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</TableContainer>
				</Stack>
			</Card>

			{/* Custom Corp Prices JSON */}
			<Card
				variant="outlined"
				sx={{ p: 1.5, bgcolor: "rgba(14, 14, 30, 0.72)", minWidth: 0 }}
			>
				<Stack spacing={1.5}>
					<Stack direction="row" spacing={0.75} alignItems="center">
						<CodeIcon fontSize="small" color="primary" />
						<Typography variant="subtitle2" fontWeight={800}>
							Corp / Custom Material Pricing (JSON)
						</Typography>
					</Stack>
					<Typography variant="caption" color="text.secondary">
						Override internal corp prices across plans using JSON mapping{" "}
						<code>{`{ "TICKER": price }`}</code>.
					</Typography>
					<TextField
						multiline
						minRows={10}
						maxRows={18}
						fullWidth
						value={jsonText}
						onChange={(e) => setJsonText(e.target.value)}
						slotProps={{
							htmlInput: {
								style: { fontFamily: "monospace", fontSize: "0.8rem" },
							},
						}}
					/>
					<Stack
						direction="row"
						spacing={1}
						justifyContent="flex-end"
						flexWrap="wrap"
					>
						<Button
							size="small"
							variant="outlined"
							startIcon={<ContentCopyIcon fontSize="small" />}
							onClick={() => {
								navigator.clipboard.writeText(jsonText);
								setToast("Copied custom prices JSON");
							}}
						>
							Copy JSON
						</Button>
						<Button
							size="small"
							variant="contained"
							startIcon={<UploadIcon fontSize="small" />}
							disabled={savingPrices}
							onClick={handleApplyPrices}
						>
							{savingPrices ? "Saving..." : "Apply & Save Custom Prices"}
						</Button>
					</Stack>
				</Stack>
			</Card>

			<Snackbar
				open={Boolean(toast)}
				autoHideDuration={3000}
				onClose={() => setToast(null)}
				message={toast}
			/>
		</Box>
	);
};
