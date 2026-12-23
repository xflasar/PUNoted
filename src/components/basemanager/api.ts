import { useCallback, useEffect, useState } from "react";
import { API_BASE_URL } from "../../config/api";
import type { BaseManagerApiResponse } from "./types";

export const useBaseManagerData = (cx: string = "IC1") => {
	const [data, setData] = useState<BaseManagerApiResponse | null>(null);
	const [isLoading, setIsLoading] = useState<boolean>(true);
	const [error, setError] = useState<string | null>(null);

	const loadData = useCallback(async (cxName: string) => {
		setIsLoading(true);
		setError(null);

		try {
			const res = await fetch(`${API_BASE_URL}internal/cx/prices?cx=${cxName}`);
			if (!res.ok) throw new Error("Failed to fetch base manager data.");
			const fetchedData = await res.json();

			// Support both pivoted uppercase keys (Ticker, `${cx}-AskPrice`, ...) and legacy lowercase keys
			const parseNum = (v: any): number => {
				const n = Number(v);
				return Number.isFinite(n) && n > 0 ? n : 0;
			};
			const rows = Array.isArray(fetchedData) ? fetchedData : [];
			const transformedData: BaseManagerApiResponse = {
				cxPrices: rows
					.map((item: any) => {
						const rawTicker = item.Ticker ?? item.ticker ?? "";
						const ticker = String(rawTicker).split(".")[0].trim().toUpperCase();
						const price =
							parseNum(item[`${cxName}-AskPrice`]) ||
							parseNum(item[`${cxName}-Average`]) ||
							parseNum(item[`${cxName}-7dAvg`]) ||
							parseNum(item.askprice) ||
							parseNum(item.askprice_7d_avg) ||
							0;
						return { ticker, price };
					})
					.filter((r) => r.ticker && r.price > 0),

				corpPrices: rows
					.map((item: any) => {
						const rawTicker = item.Ticker ?? item.ticker ?? "";
						const ticker = String(rawTicker).split(".")[0].trim().toUpperCase();
						const price =
							parseNum(item[`${cxName}-BidPrice`]) ||
							parseNum(item[`${cxName}-Average`]) ||
							parseNum(item[`${cxName}-7dAvg`]) ||
							parseNum(item.bidprice) ||
							parseNum(item.bidprice_7d_avg) ||
							0;
						return { ticker, price };
					})
					.filter((r) => r.ticker && r.price > 0),
			};

			setData(transformedData);
		} catch (err: any) {
			setError(err.message);
		} finally {
			setIsLoading(false);
		}
	}, []);

	useEffect(() => {
		loadData(cx);
	}, [cx, loadData]);

	return {
		data,
		isLoading,
		error,
		forceRefetch: () => loadData(cx),
	};
};
