"use client";
import dynamic from "next/dynamic";

/** Форма читає чернетку з localStorage, тому рендериться лише в браузері. */
const MobileVisitClient = dynamic(() => import("./MobileVisit"), { ssr: false, loading: () => <p className="muted">Завантаження…</p> });
export default MobileVisitClient;
