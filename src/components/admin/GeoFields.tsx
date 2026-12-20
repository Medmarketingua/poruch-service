"use client";
import { useState } from "react";

/** Координати пацієнта для карти маршрутів: пошук за адресою (OpenStreetMap Nominatim) або вручну. */
export default function GeoFields({ lat, lng }: { lat: number | null; lng: number | null }) {
  const [la, setLa] = useState(lat?.toString() ?? "");
  const [ln, setLn] = useState(lng?.toString() ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function find(e: React.MouseEvent<HTMLButtonElement>) {
    const form = e.currentTarget.form!;
    const addr = (form.elements.namedItem("address") as HTMLInputElement).value.trim();
    if (!addr) { setMsg("Спершу вкажіть адресу"); return; }
    setBusy(true); setMsg(null);
    try {
      // Номер квартири й поверх заважають пошуку — беремо вулицю й будинок.
      const q = addr.split(/,\s*(кв|під|пов|код|п\.|эт)/i)[0];
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ua&accept-language=uk&q=${encodeURIComponent(`${q}, Київ`)}`);
      const j = (await r.json()) as { lat: string; lon: string; display_name: string }[];
      if (!j.length) setMsg("Адресу не знайдено. Вкажіть координати вручну (правий клік на Google Maps → координати).");
      else { setLa((+j[0].lat).toFixed(6)); setLn((+j[0].lon).toFixed(6)); setMsg(`Знайдено: ${j[0].display_name}`); }
    } catch { setMsg("Пошук недоступний. Вкажіть координати вручну."); }
    finally { setBusy(false); }
  }

  return (
    <label className="w">Точка на карті <span className="hint">для маршрутів; широта й довгота</span>
      <span className="inl">
        <input name="lat" inputMode="decimal" placeholder="50.4050" value={la} onChange={(e) => setLa(e.target.value)} style={{ width: 130 }} />
        <input name="lng" inputMode="decimal" placeholder="30.6380" value={ln} onChange={(e) => setLn(e.target.value)} style={{ width: 130 }} />
        <button type="button" className="btn ghost sm" onClick={find} disabled={busy}>{busy ? "Пошук…" : "Знайти за адресою"}</button>
        {la && ln && <a className="hint" href={`https://www.openstreetmap.org/?mlat=${la}&mlon=${ln}#map=17/${la}/${ln}`} target="_blank" rel="noreferrer">перевірити на карті ↗</a>}
      </span>
      {msg && <span className="hint">{msg}</span>}
    </label>
  );
}
