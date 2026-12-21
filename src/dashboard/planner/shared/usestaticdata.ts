import { API_BASE_URL } from "../../../config/api";
import { useState, useEffect, useCallback } from "react";
import type { StaticData } from "../types";

const CACHE_KEY = "pu_static_data_cache";

export const useStaticData = () => {
	const [staticData, setStaticData] = useState<StaticData | null>(null);
	const [isStaticDataLoading, setIsStaticDataLoading] = useState<boolean>(true);
	const [staticDataError, setStaticDataError] = useState<string | null>(null);

	const loadData = useCallback(async (forceBypass = false) => {
		setIsStaticDataLoading(true);
		setStaticDataError(null);

		try {
			// Fetch buildings catalog from backend
			const buildingsRes = await fetch(`${API_BASE_URL}internal/buildings/`);
			if (!buildingsRes.ok) throw new Error("Failed to fetch buildings.");
			const buildings = await buildingsRes.json();

			// Fetch materials catalog and recipes from backend
			const materialsRes = await fetch(`${API_BASE_URL}internal/materials/`);
			if (!materialsRes.ok) throw new Error("Failed to fetch materials.");
			const materials = await materialsRes.json();
			const prices = {};
			const needs = {};

			const fetchedData: StaticData = {
				materials,
				buildings,
				prices,
				needs,
			};

			// Persist fetched static data to localStorage as an offline fallback
			localStorage.setItem(
				CACHE_KEY,
				JSON.stringify({
					data: fetchedData,
					hash: `manual-${Date.now()}`,
				}),
			);

			setStaticData(fetchedData);
			console.log("Successfully fetched buildings from DB!", buildings);
		} catch (err: any) {
			console.error("Static Data Fetch Error:", err);

			const cachedPayload = localStorage.getItem(CACHE_KEY);
			if (cachedPayload) {
				setStaticData(JSON.parse(cachedPayload).data);
			} else {
				setStaticDataError(err.message);
			}
		} finally {
			setIsStaticDataLoading(false);
		}
	}, []);

	useEffect(() => {
		loadData();
	}, [loadData]);

	return {
		staticData,
		isStaticDataLoading,
		staticDataError,
		forceRefetch: () => loadData(true),
	};
};
