"use client";
import dynamic from "next/dynamic";

/** Карта Leaflet працює лише в браузері. */
const RoutePlannerClient = dynamic(() => import("./RoutePlanner"), { ssr: false, loading: () => <div className="card">Завантаження карти…</div> });
export default RoutePlannerClient;
