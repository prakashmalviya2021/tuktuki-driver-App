import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
type P=[number,number];
export default function RideMap({pickup,drop,onPick}:{pickup:P|null;drop:P|null;onPick:(p:P)=>void}){
 const el=useRef<HTMLDivElement>(null);const map=useRef<L.Map|null>(null);const layer=useRef<L.LayerGroup|null>(null);const cb=useRef(onPick);cb.current=onPick;
 useEffect(()=>{if(!el.current)return;const m=L.map(el.current).setView([22.7196,75.8577],13);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap',maxZoom:19}).addTo(m);layer.current=L.layerGroup().addTo(m);m.on('click',e=>cb.current([e.latlng.lat,e.latlng.lng]));navigator.geolocation?.getCurrentPosition(p=>m.setView([p.coords.latitude,p.coords.longitude],14));map.current=m;return ()=>{m.remove();};},[]);
 useEffect(()=>{const g=layer.current;if(!g)return;g.clearLayers();const dot=(p:P,c:string)=>L.circleMarker(p,{radius:9,color:c,fillColor:c,fillOpacity:.9}).addTo(g);if(pickup)dot(pickup,'#16a34a');if(drop)dot(drop,'#dc2626');if(pickup&&drop){L.polyline([pickup,drop],{color:'#111',dashArray:'6 6'}).addTo(g);map.current?.fitBounds(L.latLngBounds([pickup,drop]),{padding:[40,40]});}},[pickup,drop]);
 return <div ref={el} className="ride-map" role="application" aria-label="Map"/>;
}
