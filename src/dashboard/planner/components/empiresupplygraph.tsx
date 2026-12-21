import React, { useEffect, useMemo, useRef, useState } from "react";
import { Box, Chip, Stack, Typography } from "@mui/material";
import MaterialBadge from "../../../cosm/components/materialbadge";
import type { EmpireSupplyRoute } from "../empireAnalytics";
import type { BasePlanRecord } from "../types";

export interface EmpireSupplyGraphProps {
	routes: EmpireSupplyRoute[];
}

interface NodePos {
	x: number;
	y: number;
	plan: BasePlanRecord;
	outCount: number;
	inCount: number;
}

interface EdgeGroup {
	key: string;
	fromId: string;
	toId: string;
	items: EmpireSupplyRoute[];
	totalVol: number;
	totalWgt: number;
	jumps: number | null;
	hasReverse: boolean;
}

const SVG_W = 760;
const SVG_H = 360;
const NODE_W = 136;
const NODE_H = 48;

export const EmpireSupplyGraph: React.FC<EmpireSupplyGraphProps> = ({
	routes,
}) => {
	const svgRef = useRef<SVGSVGElement | null>(null);
	const [positions, setPositions] = useState<
		Record<string, { x: number; y: number }>
	>({});
	const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
	const [selectedEdgeKey, setSelectedEdgeKey] = useState<string | null>(null);
	const [draggingId, setDraggingId] = useState<string | null>(null);

	const { nodes, edges } = useMemo(() => {
		const planMap = new Map<string, BasePlanRecord>();
		const outCounts = new Map<string, number>();
		const inCounts = new Map<string, number>();
		const edgeMap = new Map<string, EdgeGroup>();

		for (const r of routes) {
			planMap.set(r.fromPlan.id, r.fromPlan);
			planMap.set(r.toPlan.id, r.toPlan);
			outCounts.set(r.fromPlan.id, (outCounts.get(r.fromPlan.id) || 0) + 1);
			inCounts.set(r.toPlan.id, (inCounts.get(r.toPlan.id) || 0) + 1);

			const key = `${r.fromPlan.id}->${r.toPlan.id}`;
			let grp = edgeMap.get(key);
			if (!grp) {
				grp = {
					key,
					fromId: r.fromPlan.id,
					toId: r.toPlan.id,
					items: [],
					totalVol: 0,
					totalWgt: 0,
					jumps: r.jumps,
					hasReverse: false,
				};
				edgeMap.set(key, grp);
			}
			grp.items.push(r);
			grp.totalVol += r.volPerDay;
			grp.totalWgt += r.wgtPerDay;
		}

		for (const grp of edgeMap.values()) {
			if (edgeMap.has(`${grp.toId}->${grp.fromId}`)) {
				grp.hasReverse = true;
			}
		}

		const plans = Array.from(planMap.values());
		const cx = SVG_W / 2;
		const cy = SVG_H / 2;
		const rx = Math.min(260, Math.max(150, plans.length * 42));
		const ry = Math.min(125, Math.max(90, plans.length * 22));

		const nodeList: NodePos[] = plans.map((plan, idx) => {
			const angle =
				(idx / Math.max(1, plans.length)) * Math.PI * 2 - Math.PI / 2;
			const defX = plans.length === 1 ? cx : cx + Math.cos(angle) * rx;
			const defY = plans.length === 1 ? cy : cy + Math.sin(angle) * ry;
			const pos = positions[plan.id] || { x: defX, y: defY };
			return {
				x: pos.x,
				y: pos.y,
				plan,
				outCount: outCounts.get(plan.id) || 0,
				inCount: inCounts.get(plan.id) || 0,
			};
		});

		return { nodes: nodeList, edges: Array.from(edgeMap.values()) };
	}, [routes, positions]);

	useEffect(() => {
		setSelectedNodeId(null);
		setSelectedEdgeKey(null);
	}, [routes.length]);

	const nodeById = useMemo(
		() => new Map(nodes.map((n) => [n.plan.id, n])),
		[nodes],
	);

	const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
		if (!draggingId || !svgRef.current) return;
		const rect = svgRef.current.getBoundingClientRect();
		const scaleX = SVG_W / rect.width;
		const scaleY = SVG_H / rect.height;
		const x = Math.max(
			NODE_W / 2 + 8,
			Math.min(SVG_W - NODE_W / 2 - 8, (e.clientX - rect.left) * scaleX),
		);
		const y = Math.max(
			NODE_H / 2 + 8,
			Math.min(SVG_H - NODE_H / 2 - 8, (e.clientY - rect.top) * scaleY),
		);
		setPositions((prev) => ({ ...prev, [draggingId]: { x, y } }));
	};

	const activeEdge = edges.find((e) => e.key === selectedEdgeKey) || null;
	const activeNode = nodes.find((n) => n.plan.id === selectedNodeId) || null;

	return (
		<Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
			<Box
				sx={{
					border: "1px solid rgba(123, 104, 238, 0.22)",
					borderRadius: 1.5,
					bgcolor: "rgba(8, 8, 20, 0.72)",
					overflow: "hidden",
				}}
			>
				<svg
					ref={svgRef}
					viewBox={`0 0 ${SVG_W} ${SVG_H}`}
					style={{
						width: "100%",
						height: "auto",
						maxHeight: 360,
						display: "block",
						userSelect: "none",
					}}
					onPointerMove={handlePointerMove}
					onPointerUp={() => setDraggingId(null)}
					onPointerLeave={() => setDraggingId(null)}
				>
					<defs>
						<marker
							id="supply-arrow"
							viewBox="0 0 10 10"
							refX="8"
							refY="5"
							markerWidth="6"
							markerHeight="6"
							orient="auto-start-reverse"
						>
							<path d="M 0 1 L 10 5 L 0 9 z" fill="#8b7cf6" />
						</marker>
						<marker
							id="supply-arrow-active"
							viewBox="0 0 10 10"
							refX="8"
							refY="5"
							markerWidth="7"
							markerHeight="7"
							orient="auto-start-reverse"
						>
							<path d="M 0 1 L 10 5 L 0 9 z" fill="#facc15" />
						</marker>
					</defs>

					{/* Edges */}
					{edges.map((edge) => {
						const from = nodeById.get(edge.fromId);
						const to = nodeById.get(edge.toId);
						if (!from || !to) return null;

						const dx = to.x - from.x;
						const dy = to.y - from.y;
						const dist = Math.max(1, Math.hypot(dx, dy));
						const ux = dx / dist;
						const uy = dy / dist;
						// Perpendicular normal for curving return arrows
						const nx = -uy;
						const ny = ux;
						const curveOffset = edge.hasReverse ? 28 : 0;

						const startX = from.x + ux * (NODE_W * 0.42);
						const startY = from.y + uy * (NODE_H * 0.45);
						const endX = to.x - ux * (NODE_W * 0.44);
						const endY = to.y - uy * (NODE_H * 0.48);

						const ctrlX = (startX + endX) / 2 + nx * curveOffset;
						const ctrlY = (startY + endY) / 2 + ny * curveOffset;
						const labelX = (startX + 2 * ctrlX + endX) / 4;
						const labelY = (startY + 2 * ctrlY + endY) / 4;

						const isHighlighted =
							selectedEdgeKey === edge.key ||
							selectedNodeId === edge.fromId ||
							selectedNodeId === edge.toId;

						const labelText =
							edge.items.length === 1
								? `${edge.items[0].qtyPerDay.toFixed(0)} ${edge.items[0].ticker}/d`
								: `${edge.items.length} mats/d`;

						return (
							<g
								key={edge.key}
								style={{ cursor: "pointer" }}
								onClick={(ev) => {
									ev.stopPropagation();
									setSelectedEdgeKey(
										edge.key === selectedEdgeKey ? null : edge.key,
									);
									setSelectedNodeId(null);
								}}
							>
								<path
									d={`M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`}
									fill="none"
									stroke={
										isHighlighted ? "#facc15" : "rgba(139, 124, 246, 0.55)"
									}
									strokeWidth={isHighlighted ? 2.6 : 1.75}
									markerEnd={
										isHighlighted
											? "url(#supply-arrow-active)"
											: "url(#supply-arrow)"
									}
								/>
								<rect
									x={labelX - 36}
									y={labelY - 10}
									width={72}
									height={18}
									rx={5}
									fill="#121226"
									stroke={
										isHighlighted ? "#facc15" : "rgba(139, 124, 246, 0.4)"
									}
									strokeWidth={1}
								/>
								<text
									x={labelX}
									y={labelY + 2.5}
									textAnchor="middle"
									fill={isHighlighted ? "#facc15" : "#e2e8f0"}
									fontSize="9.5"
									fontWeight="700"
								>
									{labelText}
								</text>
							</g>
						);
					})}

					{/* Nodes */}
					{nodes.map((node) => {
						const isSelected = selectedNodeId === node.plan.id;
						const nat = node.plan.planet_natural_id || node.plan.planet_id;
						return (
							<g
								key={node.plan.id}
								transform={`translate(${node.x - NODE_W / 2}, ${node.y - NODE_H / 2})`}
								style={{
									cursor: draggingId === node.plan.id ? "grabbing" : "grab",
								}}
								onPointerDown={(ev) => {
									ev.stopPropagation();
									setDraggingId(node.plan.id);
									setSelectedNodeId(node.plan.id);
									setSelectedEdgeKey(null);
								}}
							>
								<rect
									width={NODE_W}
									height={NODE_H}
									rx={8}
									fill={isSelected ? "rgba(123, 104, 238, 0.24)" : "#14142b"}
									stroke={isSelected ? "#facc15" : "rgba(123, 104, 238, 0.45)"}
									strokeWidth={isSelected ? 2 : 1.25}
								/>
								<text
									x={NODE_W / 2}
									y={19}
									textAnchor="middle"
									fill="#f8fafc"
									fontSize="11"
									fontWeight="700"
								>
									{node.plan.name.length > 16
										? `${node.plan.name.slice(0, 15)}…`
										: node.plan.name}
								</text>
								<text
									x={NODE_W / 2}
									y={34}
									textAnchor="middle"
									fill="#94a3b8"
									fontSize="9.5"
								>
									{nat} · ↑{node.outCount} ↓{node.inCount}
								</text>
							</g>
						);
					})}
				</svg>
			</Box>

			{/* Selection Inspector */}
			{activeEdge && (
				<Box
					sx={{
						p: 1,
						borderRadius: 1,
						bgcolor: "rgba(255,255,255,0.03)",
						border: "1px solid rgba(250, 204, 21, 0.35)",
					}}
				>
					<Stack
						direction="row"
						justifyContent="space-between"
						alignItems="center"
						flexWrap="wrap"
						gap={0.75}
						sx={{ mb: 0.75 }}
					>
						<Typography variant="caption" fontWeight={800}>
							Route: {nodeById.get(activeEdge.fromId)?.plan.name} →{" "}
							{nodeById.get(activeEdge.toId)?.plan.name}
						</Typography>
						<Typography variant="caption" color="text.secondary">
							{activeEdge.totalVol.toFixed(1)} m³ ·{" "}
							{activeEdge.totalWgt.toFixed(1)} t / d
							{activeEdge.jumps !== null ? ` · ${activeEdge.jumps}j` : ""}
						</Typography>
					</Stack>
					<Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
						{activeEdge.items.map((item, idx) => (
							<Chip
								key={`${item.ticker}-${idx}`}
								size="small"
								variant="outlined"
								icon={<MaterialBadge ticker={item.ticker} />}
								label={`${item.qtyPerDay.toFixed(1)}/d`}
								sx={{ height: 22, fontSize: "0.7rem" }}
							/>
						))}
					</Stack>
				</Box>
			)}

			{!activeEdge && activeNode && (
				<Typography variant="caption" color="text.secondary">
					Selected <strong>{activeNode.plan.name}</strong> (
					{activeNode.plan.planet_natural_id || activeNode.plan.planet_id}) —
					drag nodes to rearrange, or click an arrow to inspect cargo.
				</Typography>
			)}

			{!activeEdge && !activeNode && (
				<Typography variant="caption" color="text.secondary">
					Drag bases to arrange · Click a base or arrow to inspect internal
					transfer cargo.
				</Typography>
			)}
		</Box>
	);
};
