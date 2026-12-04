/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState, useCallback } from 'react';
import { loadGoogleMaps } from '@/lib/google-maps';

type P = [number, number];
const ll = (p: P) => ({ lat: p[0], lng: p[1] });

export type RideMapProps = {
  pickup: P | null;
  drop: P | null;
  route?: P[] | null | undefined;
  me?: P | null | undefined;
  driver?: P | null | undefined;
  onPick?: ((p: P) => void) | undefined;
  navigationMode?: boolean | undefined;
  heading?: number | null | undefined;
  speedKmh?: number | null | undefined;
  vehicleCategory?: string | undefined;
  targetAddress?: string | undefined;
  remainingKm?: number | null | undefined;
  etaMinutes?: number | null | undefined;
  onLaunchGoogleMaps?: (() => void) | undefined;
};

function getVehicleIcon(cat?: string): string {
  const c = (cat || '').toLowerCase();
  if (c.includes('bike') || c.includes('moto')) return '🏍️';
  if (c.includes('car') || c.includes('taxi') || c.includes('cab')) return '🚕';
  if (c.includes('load') || c.includes('truck')) return '🛻';
  return '🛺';
}

const pinASvg = `data:image/svg+xml;utf-8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="34" height="42" viewBox="0 0 34 42">
  <path d="M17 0C7.6 0 0 7.6 0 17c0 11.9 17 25 17 25s17-13.1 17-25c0-9.4-7.6-17-17-17z" fill="#188038"/>
  <circle cx="17" cy="17" r="13" fill="#ffffff"/>
  <text x="17" y="22" font-family="Arial,sans-serif" font-size="14" font-weight="bold" fill="#188038" text-anchor="middle">A</text>
</svg>
`)}`;

const pinBSvg = `data:image/svg+xml;utf-8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="34" height="42" viewBox="0 0 34 42">
  <path d="M17 0C7.6 0 0 7.6 0 17c0 11.9 17 25 17 25s17-13.1 17-25c0-9.4-7.6-17-17-17z" fill="#d93025"/>
  <circle cx="17" cy="17" r="13" fill="#ffffff"/>
  <text x="17" y="22" font-family="Arial,sans-serif" font-size="14" font-weight="bold" fill="#d93025" text-anchor="middle">B</text>
</svg>
`)}`;

export default function RideMap({
  pickup,
  drop,
  route,
  me,
  driver,
  onPick,
  navigationMode = false,
  heading,
  speedKmh = 0,
  vehicleCategory,
  targetAddress,
  remainingKm,
  etaMinutes,
  onLaunchGoogleMaps,
}: RideMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const items = useRef<any[]>([]);
  const trafficLayer = useRef<any>(null);

  const cb = useRef(onPick);
  cb.current = onPick;

  const [satOn, setSatOn] = useState(false);
  const [trafficOn, setTrafficOn] = useState(true);
  const [isFollowing, setIsFollowing] = useState(true);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');

  // 1. Google Maps लोड और इनिशियलाइज़ (3D 45° टिल्ट)
  useEffect(() => {
    let off = false;
    loadGoogleMaps()
      .then(g => {
        if (off || !el.current) return;
        const initialCenter = driver ? ll(driver) : me ? ll(me) : { lat: 22.7196, lng: 75.8577 };
        const m = new g.maps.Map(el.current, {
          center: initialCenter,
          zoom: navigationMode ? 17 : 14,
          tilt: navigationMode ? 45 : 0,
          heading: typeof heading === 'number' && !isNaN(heading) ? heading : 0,
          clickableIcons: false,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          gestureHandling: 'greedy',
        });

        m.addListener('click', (e: any) => cb.current?.([e.latLng.lat(), e.latLng.lng()]));
        m.addListener('dragstart', () => setIsFollowing(false));

        map.current = m;
        setReady(true);
      })
      .catch(e => setErr(String(e.message ?? e)));
    return () => { off = true; };
  }, []);

  // 2. सैटेलाइट टॉगल
  useEffect(() => {
    map.current?.setMapTypeId(satOn ? 'hybrid' : 'roadmap');
  }, [satOn, ready]);

  // 3. ट्रैफ़िक लेयर टॉगल
  useEffect(() => {
    const m = map.current;
    const g = (window as any).google;
    if (!m || !g) return;
    if (trafficOn) {
      if (!trafficLayer.current) trafficLayer.current = new g.maps.TrafficLayer();
      trafficLayer.current.setMap(m);
    } else {
      trafficLayer.current?.setMap(null);
    }
  }, [trafficOn, ready]);

  // 4. री-सेंटर बटन हैंडलर
  const recenter = useCallback(() => {
    setIsFollowing(true);
    const m = map.current;
    const pos = driver || me;
    if (m && pos) {
      m.panTo(ll(pos));
      m.setZoom(17);
      if (navigationMode) {
        m.setTilt(45);
        if (typeof heading === 'number' && !isNaN(heading)) m.setHeading(heading);
      }
    }
  }, [driver, me, navigationMode, heading]);

  // 5. 3D कैमरा मूवमेंट और हेडिंग फ़ॉलो
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !navigationMode || !isFollowing) return;
    const pos = driver || me;
    if (pos) {
      m.panTo(ll(pos));
      if (typeof heading === 'number' && !isNaN(heading)) {
        m.setHeading(heading);
      }
    }
  }, [driver, me, heading, navigationMode, isFollowing, ready]);

  // 6. मार्कर, 2-लेयर रूट और व्हीकल सिंबल
  useEffect(() => {
    const m = map.current;
    const g = (window as any).google;
    if (!m || !g) return;

    items.current.forEach(i => i.setMap(null));
    items.current = [];
    const add = (i: any) => items.current.push(i);
    const b = new g.maps.LatLngBounds();
    let n = 0;
    const ext = (p: P) => { b.extend(ll(p)); n++; };

    // 2-लेयर बोल्ड रूट (Navy Blue बॉर्डर + Vivid Cyan Center)
    if (route && route.length > 1) {
      add(
        new g.maps.Polyline({
          map: m,
          path: route.map(ll),
          strokeColor: '#174ea6',
          strokeWeight: 8,
          strokeOpacity: 0.95,
          zIndex: 1,
        })
      );
      add(
        new g.maps.Polyline({
          map: m,
          path: route.map(ll),
          strokeColor: '#4285f4',
          strokeWeight: 5,
          strokeOpacity: 1.0,
          zIndex: 2,
        })
      );
      route.forEach(ext);
    } else if (pickup && drop) {
      add(
        new g.maps.Polyline({
          map: m,
          path: [ll(pickup), ll(drop)],
          strokeColor: '#1a73e8',
          strokeOpacity: 0,
          icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 3 }, offset: '0', repeat: '14px' }],
        })
      );
    }

    // पिकअप (A) - हरा पिन
    if (pickup) {
      add(
        new g.maps.Marker({
          map: m,
          position: ll(pickup),
          icon: { url: pinASvg, scaledSize: new g.maps.Size(34, 42), anchor: new g.maps.Point(17, 42) },
          title: 'Pickup (A)',
          zIndex: 10,
        })
      );
      ext(pickup);
    }

    // ड्रॉप (B) - लाल पिन
    if (drop) {
      add(
        new g.maps.Marker({
          map: m,
          position: ll(drop),
          icon: { url: pinBSvg, scaledSize: new g.maps.Size(34, 42), anchor: new g.maps.Point(17, 42) },
          title: 'Drop (B)',
          zIndex: 10,
        })
      );
      ext(drop);
    }

    // ड्राइवर का वाहन मार्कर (ऑटो 🛺, बाइक 🏍️, कार 🚕, लोडिंग 🛻)
    const vehiclePos = driver || (navigationMode ? me : null);
    if (vehiclePos) {
      const iconEmoji = getVehicleIcon(vehicleCategory);
      add(
        new g.maps.Marker({
          map: m,
          position: ll(vehiclePos),
          label: { text: iconEmoji, fontSize: '28px' },
          icon: { path: g.maps.SymbolPath.CIRCLE, scale: 0 },
          title: 'Driver Vehicle',
          zIndex: 25,
        })
      );
      ext(vehiclePos);
    } else if (me && !navigationMode) {
      add(
        new g.maps.Marker({
          map: m,
          position: ll(me),
          icon: { path: g.maps.SymbolPath.CIRCLE, scale: 8, fillColor: '#1a73e8', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 },
          title: 'You',
        })
      );
      ext(me);
    }

    // सामान्य मोड में ऑटो-फिट बाउंड्स
    if (!navigationMode) {
      if (n > 1) m.fitBounds(b, 40);
      else if (n === 1) { m.setCenter(b.getCenter()); m.setZoom(15); }
    }
  }, [pickup, drop, route, me, driver, ready, navigationMode, vehicleCategory]);

  return (
    <div className={`ride-map-wrap ${navigationMode ? 'nav-mode' : ''}`}>
      <div ref={el} className={`ride-map ${navigationMode ? 'nav-mode' : ''}`} role="application" aria-label="Map">
        {err && <p className="muted small" style={{ padding: 16 }}>{err}</p>}
      </div>

      {/* मैप लेयर कंट्रोल्स (Traffic & Satellite) */}
      <div className="map-controls-stack">
        <button
          type="button"
          className={`traffic-toggle ${trafficOn ? 'active' : ''}`}
          onClick={() => setTrafficOn(t => !t)}
        >
          {trafficOn ? '🚦 Traffic ON' : '🚦 Traffic OFF'}
        </button>
        <button type="button" className="sat-toggle" onClick={() => setSatOn(s => !s)}>
          {satOn ? '🗺️ Map' : '🛰️ Satellite'}
        </button>
      </div>

      {/* लाइव स्पीडोमीटर बैज */}
      {navigationMode && (
        <div className="speed-badge" title="Live Speed">
          <span className="speed-val">{Math.max(0, Math.round(speedKmh || 0))}</span>
          <span className="speed-unit">km/h</span>
        </div>
      )}

      {/* री-सेंटर फ़्लोटिंग बटन */}
      {navigationMode && (
        <button
          type="button"
          className={`recenter-btn ${isFollowing ? 'following' : ''}`}
          onClick={recenter}
          title="Re-center My Location"
        >
          🎯
        </button>
      )}

      {/* बॉटम लाइव ETA और 1-क्लिक गूगल मैप्स बटन */}
      {navigationMode && (remainingKm != null || etaMinutes != null || targetAddress) && (
        <div className="nav-eta-card">
          <div className="nav-eta-row">
            <div className="nav-eta-stat">
              <span className="nav-eta-time">{etaMinutes ?? 1} min</span>
              <span className="nav-eta-dist">({Number(remainingKm ?? 0).toFixed(1)} km)</span>
            </div>
            {onLaunchGoogleMaps && (
              <button type="button" className="nav-google-btn" onClick={onLaunchGoogleMaps}>
                🧭 Start in Google Maps
              </button>
            )}
          </div>
          {targetAddress && <div className="nav-eta-address">📍 {targetAddress}</div>}
        </div>
      )}
    </div>
  );
}
