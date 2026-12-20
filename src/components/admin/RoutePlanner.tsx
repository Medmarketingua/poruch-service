"use client";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import L from "leaflet";
import { schedule, type Pt } from "@/lib/route";
import { saveRouteOrder } from "@/app/admin/plan-actions";

type Stop = {
  id: number; patientId: number; name: string; address: string; lat: number | null; lng: number | null;
  minutes: number; windowFrom: string; windowTo: string; priority: string; status: string; dueBy: string; note: string;
};
type Props = { day: string; staffId: number; start: string; base: Pt; route: Stop[]; pool: Stop[]; today: string };

const PRI_COLOR: Record<string, string> = { urgent: "#d64045", high: "#e0a800", normal: "#5b7bb5" };
const STATUS: Record<string, string> = { planned: "", en_route: "у дорозі", on_site: "на місці", done: "завершено", missed: "не відбувся" };
const movable = (s: Stop) => s.status === "planned";

export default function RoutePlanner({ day, staffId, start, base, route, pool, today }: Props) {
  const router = useRouter();
  const [order, setOrder] = useState(route.filter((r) => r.status !== "missed"));
  const missed = route.filter((r) => r.status === "missed");
  const [drag, setDrag] = useState<number | null>(null);
  const [onlyDue, setOnlyDue] = useState(true);
  const [pending, start_] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const sch = useMemo(() => schedule(order, start, base), [order, start, base]);
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);

  function commit(next: Stop[]) {
    setOrder(next);
    setErr(null);
    start_(async () => {
      const r = await saveRouteOrder(day, staffId, next.map((s) => s.id));
      if (r.error) setErr(r.error);
      router.refresh();
    });
  }
  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= order.length) return;
    if (!movable(order[from]) || !movable(order[to])) return; // розпочаті й завершені візити лишаються на місці
    const next = [...order];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    commit(next);
  }

  // Карта створюється один раз.
  useEffect(() => {
    if (!mapEl.current || map.current) return;
    const m = L.map(mapEl.current, { scrollWheelZoom: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false }).setView([base.lat, base.lng], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: "© OpenStreetMap",
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, [base.lat, base.lng]);

  // Точки й лінія маршруту перемальовуються при зміні порядку чи фільтра.
  useEffect(() => {
    const g = layer.current, m = map.current;
    if (!g || !m) return;
    g.clearLayers();
    const pts: L.LatLngExpression[] = [[base.lat, base.lng]];
    L.marker([base.lat, base.lng], { icon: L.divIcon({ className: "pin base", html: "<span>🏥</span>", iconSize: [28, 28] }), title: "База служби" }).addTo(g);
    for (const p of pool) {
      if (p.lat == null || p.lng == null) continue;
      if (onlyDue && p.dueBy > day) continue;
      L.circleMarker([p.lat, p.lng], { radius: 8, color: "#fff", weight: 2, fillColor: PRI_COLOR[p.priority] ?? "#5b7bb5", fillOpacity: 0.9 })
        .bindPopup(`<b>${esc(p.name)}</b><br>${esc(p.address)}<br>у пулі, до ${p.dueBy.slice(8)}.${p.dueBy.slice(5, 7)}${p.windowFrom ? `<br>вікно ${p.windowFrom}–${p.windowTo}` : ""}`)
        .on("click", () => document.getElementById(`pool-${p.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }))
        .addTo(g);
    }
    order.forEach((s, i) => {
      if (s.lat == null || s.lng == null) return;
      pts.push([s.lat, s.lng]);
      L.marker([s.lat, s.lng], { icon: L.divIcon({ className: `pin n ${s.status} ${s.priority}`, html: `<span>${i + 1}</span>`, iconSize: [28, 28] }) })
        .bindPopup(`<b>${i + 1}. ${esc(s.name)}</b><br>${esc(s.address)}<br>≈ ${sch.rows[i]?.arrive ?? ""}`)
        .addTo(g);
    });
    if (pts.length > 1) L.polyline(pts, { color: "#1f5fd1", weight: 4, opacity: 0.7, dashArray: "6 6" }).addTo(g);
    const all = [...pts, ...pool.filter((p) => p.lat != null && (!onlyDue || p.dueBy <= day)).map((p) => [p.lat!, p.lng!] as L.LatLngExpression)];
    if (all.length > 1) m.fitBounds(L.latLngBounds(all), { padding: [30, 30], maxZoom: 15, animate: false });
  }, [order, pool, onlyDue, day, base.lat, base.lng, sch.rows]);

  return (
    <div className="planner">
      <div className="card mapcard">
        <div ref={mapEl} className="map" role="region" aria-label="Карта району" />
        <div className="legend">
          <span><i style={{ background: "#1f5fd1" }} />у маршруті</span>
          <span><i style={{ background: PRI_COLOR.urgent }} />терміново</span>
          <span><i style={{ background: PRI_COLOR.high }} />високий</span>
          <span><i style={{ background: PRI_COLOR.normal }} />звичайний</span>
          <label><input type="checkbox" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} /> пул лише зі строком до цього дня</label>
        </div>
      </div>
      <div className="card stops">
        <h2 className="h2">Порядок об’їзду {pending && <span className="hint">збереження…</span>}</h2>
        {err && <p className="flash bad">{err}</p>}
        {order.length === 0 ? <p className="off">Маршрут порожній. Додайте візити з пулу нижче{day < today ? "" : " або натисніть «В маршрут» у пулі завдань"}.</p> : (
          <>
            <p className="hint">Виїзд о {start} з бази. Перетягніть рядок або скористайтеся стрілками.</p>
            <ol>
              {order.map((s, i) => {
                const r = sch.rows[i];
                return (
                  <li key={s.id} draggable={movable(s)} className={`${drag === i ? "drag" : ""} ${s.status}`}
                    onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(null)}
                    onDragOver={(e) => { if (drag != null) e.preventDefault(); }}
                    onDrop={(e) => { e.preventDefault(); if (drag != null) move(drag, i); setDrag(null); }}>
                    <span className="num">{i + 1}</span>
                    <div className="body">
                      <div><b>{r?.arrive}</b> · {s.name} {STATUS[s.status] && <span className={`ts ${s.status}`}>{STATUS[s.status]}</span>} {s.priority !== "normal" && <span className={`pri ${s.priority}`}>{s.priority === "urgent" ? "терміново" : "високий"}</span>}</div>
                      <div className="hint">{s.address || "адреса не вказана"}</div>
                      <div className="hint">
                        дорога ≈ {r?.travel} хв{r?.wait ? ` · очікування вікна ${r.wait} хв` : ""} · візит {s.minutes} хв
                        {s.windowFrom && <> · вікно {s.windowFrom}–{s.windowTo}</>}
                        {r?.late && <b className="warn-t"> · не встигаємо у вікно</b>}
                        {s.lat == null && <b className="warn-t"> · немає точки</b>}
                      </div>
                    </div>
                    {movable(s) && (
                      <div className="arrows">
                        <button type="button" aria-label="Вище" onClick={() => move(i, i - 1)} disabled={i === 0 || !movable(order[i - 1])}>▲</button>
                        <button type="button" aria-label="Нижче" onClick={() => move(i, i + 1)} disabled={i === order.length - 1}>▼</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            <p className="hint">Повернення ≈ {sch.end} · ≈ {sch.km} км</p>
          </>
        )}
        {missed.length > 0 && <p className="hint">Не відбулися: {missed.map((m) => m.name).join(", ")}</p>}
      </div>
    </div>
  );
}

function esc(v: string) {
  return v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
