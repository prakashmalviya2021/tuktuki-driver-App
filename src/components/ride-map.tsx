import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
type P = [number, number];
const pin = (cls: string) => L.divIcon({ className: '', html: `<div class="map-pin ${cls}"></div>`, iconSize: [26, 34], iconAnchor: [13, 32] });
const pulse = L.divIcon({ className: '', html: '<div class="gps-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });
const car = L.divIcon({ className: '', html: '<div class="driver-dot">🛺</div>', iconSize: [30, 30], iconAnchor: [15, 15] });

export default function RideMap({ pickup, drop, route, me, driver, onPick }: { pickup: P | null; drop: P | null; route?: P[] | null | undefined; me?: P | null | undefined; driver?: P | null | undefined; onPick?: ((p: P) => void) | undefined }) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<L.Map | null>(null); const layer = useRef<L.LayerGroup | null>(null);
  const roads = useRef<L.TileLayer | null>(null); const sat = useRef<L.TileLayer | null>(null);
  const cb = useRef(onPick); cb.current = onPick; const [satOn, setSatOn] = useState(false);
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { zoomControl: true }).setView([22.7196, 75.8577], 13);
    roads.current = L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', { subdomains: '0123', maxZoom: 20, attribution: '© Google' }).addTo(m);
    sat.current = L.tileLayer('https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', { subdomains: '0123', maxZoom: 20, attribution: '© Google' });
    layer.current = L.layerGroup().addTo(m);
    m.on('click', e => cb.current?.([e.latlng.lat, e.latlng.lng]));
    map.current = m; return () => { m.remove(); };
  }, []);
  useEffect(() => { const m = map.current; if (!m || !roads.current || !sat.current) return; if (satOn) { m.removeLayer(roads.current); sat.current.addTo(m); } else { m.removeLayer(sat.current); roads.current.addTo(m); } }, [satOn]);
  useEffect(() => {
    const g = layer.current; const m = map.current; if (!g || !m) return; g.clearLayers();
    const pts: P[] = [];
    if (route && route.length > 1) { L.polyline(route, { color: '#1a73e8', weight: 6, opacity: .9 }).addTo(g); pts.push(...route); }
    else if (pickup && drop) L.polyline([pickup, drop], { color: '#1a73e8', dashArray: '6 8', weight: 3 }).addTo(g);
    if (me) { L.marker(me, { icon: pulse }).addTo(g); pts.push(me); }
    if (driver) { L.marker(driver, { icon: car }).addTo(g); pts.push(driver); }
    if (pickup) { L.marker(pickup, { icon: pin('pin-green') }).addTo(g); pts.push(pickup); }
    if (drop) { L.marker(drop, { icon: pin('pin-red') }).addTo(g); pts.push(drop); }
    if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { padding: [40, 40] }); else if (pts.length === 1) m.setView(pts[0]!, 15);
  }, [pickup, drop, route, me, driver]);
  return <div className="ride-map-wrap"><div ref={el} className="ride-map" role="application" aria-label="Map" /><button type="button" className="map-toggle" onClick={() => setSatOn(s => !s)}>{satOn ? 'Map' : 'Satellite'}</button></div>;
}
