/** Розрахунок маршруту (ФТ-17, ФТ-18). Чисті функції: працюють і на сервері, і в браузері. */

export type Pt = { lat: number; lng: number };
export type Stop = {
  id: number; lat: number | null; lng: number | null;
  minutes: number; windowFrom: string; windowTo: string; priority: string;
};

/** База служби — КНП «ЦПМСД №2 Дарницького району» (приблизно). Змінюється в налаштуваннях. */
export const DEFAULT_BASE: Pt = { lat: 50.4053, lng: 30.6386 };
/** Середня швидкість у місті з урахуванням пробок і паркування. */
const KMH = 20;
const PARK_MIN = 7;

export function km(a: Pt, b: Pt) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h)) * 1.3; // ×1.3 — дороги не по прямій
}

export const travelMin = (a: Pt | null, b: Pt | null) => (a && b ? Math.round((km(a, b) / KMH) * 60) + PARK_MIN : 20);
export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
export const fromMin = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const pt = (s: { lat: number | null; lng: number | null }): Pt | null => (s.lat != null && s.lng != null ? { lat: s.lat, lng: s.lng } : null);

export type Timed = { id: number; arrive: string; leave: string; travel: number; wait: number; late: boolean };

/** Час прибуття до кожної точки: старт із бази, дорога, очікування початку вікна родини. */
export function schedule(stops: Stop[], start: string, base: Pt = DEFAULT_BASE): { rows: Timed[]; end: string; km: number } {
  let t = toMin(start), prev: Pt | null = base, dist = 0;
  const rows: Timed[] = [];
  for (const s of stops) {
    const p = pt(s);
    const travel = travelMin(prev, p);
    if (prev && p) dist += km(prev, p);
    t += travel;
    let wait = 0;
    if (s.windowFrom && toMin(s.windowFrom) > t) { wait = toMin(s.windowFrom) - t; t += wait; }
    const late = !!s.windowTo && t > toMin(s.windowTo);
    rows.push({ id: s.id, arrive: fromMin(t), leave: fromMin(t + s.minutes), travel, wait, late });
    t += s.minutes;
    prev = p ?? prev;
  }
  return { rows, end: fromMin(t), km: Math.round(dist * 10) / 10 };
}

const PRI: Record<string, number> = { urgent: 0, high: 1, normal: 2 };

/**
 * Простий порядок об'їзду (дозволено ТЗ для MVP): спершу термінові, далі найближчий сусід;
 * точки з раннім кінцем вікна родини — раніше.
 */
export function nearestNeighbor(stops: Stop[], base: Pt = DEFAULT_BASE): number[] {
  const left = [...stops];
  const out: number[] = [];
  let cur: Pt = base;
  while (left.length) {
    const minPri = Math.min(...left.map((s) => PRI[s.priority] ?? 2));
    const cand = left.filter((s) => (PRI[s.priority] ?? 2) === minPri);
    const score = (s: Stop) => {
      const p = pt(s);
      const d = p ? km(cur, p) : 50;
      const w = s.windowTo ? toMin(s.windowTo) / 60 : 24; // вікно, що закінчується раніше, підтягуємо вперед
      return d + w * 0.8;
    };
    cand.sort((a, b) => score(a) - score(b));
    const next = cand[0];
    out.push(next.id);
    left.splice(left.indexOf(next), 1);
    cur = pt(next) ?? cur;
  }
  return out;
}
