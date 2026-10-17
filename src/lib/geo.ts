// Free map services: OpenStreetMap Nominatim (search) and OSRM (road routes).
export type LatLng = [number, number];
export type Place = { label: string; pos: LatLng };
export type RoadRoute = { km: number; minutes: number; line: LatLng[] };

const NOM = 'https://nominatim.openstreetmap.org';

export async function searchPlaces(q: string, near?: LatLng | null, signal?: AbortSignal): Promise<Place[]> {
  if (q.trim().length < 3) return [];
  const p = new URLSearchParams({ format: 'json', q, countrycodes: 'in', limit: '6', addressdetails: '0' });
  if (near) p.set('viewbox', `${near[1] - 0.5},${near[0] + 0.5},${near[1] + 0.5},${near[0] - 0.5}`);
  const r = await fetch(`${NOM}/search?${p}`, { signal: signal ?? null, headers: { 'Accept-Language': 'en,hi' } });
  if (!r.ok) return [];
  const rows = (await r.json()) as { display_name: string; lat: string; lon: string }[];
  return rows.map(x => ({ label: x.display_name, pos: [Number(x.lat), Number(x.lon)] }));
}

export async function reverseGeocode(pos: LatLng): Promise<string> {
  try {
    const r = await fetch(`${NOM}/reverse?format=json&zoom=17&lat=${pos[0]}&lon=${pos[1]}`, { headers: { 'Accept-Language': 'en,hi' } });
    const j = (await r.json()) as { display_name?: string };
    return j.display_name ?? `${pos[0].toFixed(5)}, ${pos[1].toFixed(5)}`;
  } catch { return `${pos[0].toFixed(5)}, ${pos[1].toFixed(5)}`; }
}

export async function roadRoute(a: LatLng, b: LatLng): Promise<RoadRoute | null> {
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson`);
    const j = (await r.json()) as { routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] };
    const rt = j.routes?.[0]; if (!rt) return null;
    return { km: rt.distance / 1000, minutes: Math.max(1, Math.round(rt.duration / 60)), line: rt.geometry.coordinates.map(([lng, lat]) => [lat, lng]) };
  } catch { return null; }
}

export function currentPosition(): Promise<LatLng> {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('no gps'));
    navigator.geolocation.getCurrentPosition(p => res([p.coords.latitude, p.coords.longitude]), rej, { enableHighAccuracy: true, timeout: 15000 });
  });
}
