// Sun position for a place and time, based on the well-known SunCalc formulas
// (Vladimir Agafonkin, BSD-2). Works offline.

const rad = Math.PI / 180;
const dayMs = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const e = rad * 23.4397;

const toDays = (date) => date.valueOf() / dayMs - 0.5 + J1970 - J2000;
const rightAscension = (l, b) => Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
const declination = (l, b) => Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
const solarMeanAnomaly = (d) => rad * (357.5291 + 0.98560028 * d);
function eclipticLongitude(M) {
  const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  return M + C + rad * 102.9372 + Math.PI;
}
const siderealTime = (d, lw) => rad * (280.16 + 360.9856235 * d) - lw;

// altitude: radians above horizon. azimuth: radians from south, positive toward west.
export function sunPosition(date, lat, lng) {
  const lw = rad * -lng;
  const phi = rad * lat;
  const d = toDays(date);
  const L = eclipticLongitude(solarMeanAnomaly(d));
  const dec = declination(L, 0);
  const ra = rightAscension(L, 0);
  const H = siderealTime(d, lw) - ra;
  return {
    azimuth: Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)),
    altitude: Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)),
  };
}

// Sunrise, sunset and solar noon for the local calendar day of `date`,
// found by scanning the day in 2-minute steps.
export function sunTimes(date, lat, lng) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const step = 2 * 60 * 1000;
  const h0 = -0.833 * rad;
  let prev = sunPosition(start, lat, lng).altitude;
  let sunrise = null, sunset = null, noon = start, maxAlt = -Infinity;
  for (let t = start.getTime() + step; t <= start.getTime() + dayMs; t += step) {
    const alt = sunPosition(new Date(t), lat, lng).altitude;
    if (alt > maxAlt) { maxAlt = alt; noon = new Date(t); }
    if (prev < h0 && alt >= h0 && !sunrise) sunrise = new Date(t - step * ((alt - h0) / (alt - prev)));
    if (prev >= h0 && alt < h0 && !sunset) sunset = new Date(t - step * ((alt - h0) / (alt - prev)));
    prev = alt;
  }
  return { sunrise, sunset, noon };
}

export const LOCATIONS = [
  { id: 'namche', name: 'Namche Bazaar', lat: 27.8057, lng: 86.7144 },
  { id: 'lukla', name: 'Lukla', lat: 27.6869, lng: 86.7314 },
  { id: 'ebc', name: 'Everest Base Camp', lat: 28.0026, lng: 86.8528 },
  { id: 'gokyo', name: 'Gokyo', lat: 27.9536, lng: 86.6947 },
  { id: 'abc', name: 'Annapurna Base Camp', lat: 28.5307, lng: 83.878 },
  { id: 'pokhara', name: 'Pokhara', lat: 28.2096, lng: 83.9856 },
  { id: 'kedarnath', name: 'Kedarnath', lat: 30.7346, lng: 79.0669 },
  { id: 'valley', name: 'Valley of Flowers', lat: 30.728, lng: 79.605 },
  { id: 'manali', name: 'Manali', lat: 32.2432, lng: 77.1892 },
  { id: 'leh', name: 'Leh', lat: 34.1526, lng: 77.5771 },
  { id: 'darjeeling', name: 'Darjeeling', lat: 27.041, lng: 88.2663 },
  { id: 'sandakphu', name: 'Sandakphu', lat: 27.1063, lng: 88.0015 },
];
