export type GeoAd={target_latitude:number|null;target_longitude:number|null;target_radius_km:number|null};
export function distanceKm(aLat:number,aLng:number,bLat:number,bLng:number){const r=(d:number)=>d*Math.PI/180;const dLat=r(bLat-aLat),dLng=r(bLng-aLng);const h=Math.sin(dLat/2)**2+Math.cos(r(aLat))*Math.cos(r(bLat))*Math.sin(dLng/2)**2;return 12742*Math.asin(Math.sqrt(h));}
/** Without device location every ad is shown; with location, only ads within the ad's radius (default 50 km) of its city centre. */
export function adsNear<T extends GeoAd>(ads:T[],pos:{lat:number;lng:number}|null):T[]{if(!pos)return ads;return ads.filter(a=>a.target_latitude!=null&&a.target_longitude!=null&&distanceKm(pos.lat,pos.lng,a.target_latitude,a.target_longitude)<=(a.target_radius_km??50));}
