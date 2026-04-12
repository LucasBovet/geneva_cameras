/**
 * cameras.js — Geneva camera sources
 *
 * 1. Highway cameras: fetched live from Canton de Genève ArcGIS REST API (no auth)
 * 2. City webcams:    static list of publicly accessible city-view webcams
 */

// ── Swiss LV95 → WGS84 (swisstopo formula) ────────────────────────────────
function lv95ToWgs84(E, N) {
  const y = (E - 2600000) / 1000000;
  const x = (N - 1200000) / 1000000;
  const lat =
    16.9023892 + 3.238272*x - 0.270978*y*y -
    0.002528*x*x - 0.0447*y*y*x - 0.0140*x*x*x;
  const lng =
    2.6779094 + 4.728982*y + 0.791484*y*x +
    0.1306*y*x*x - 0.0436*y*y*y;
  return { lat: lat*100/36, lng: lng*100/36 };
}

function dirLabel(val) {
  if (!val) return '';
  const v = val.toString().toLowerCase();
  if (v.includes('lausanne') || v.includes('aller'))  return '→ Lausanne';
  if (v.includes('france')  || v.includes('retour'))  return '→ France';
  if (v.includes('gen'))                               return '→ Genève';
  return val;
}

// ── 1. Highway cameras — live from ge.ch API ──────────────────────────────AapServer/0/query' +
  '?where=1%3D1&outFields=*&f=json';

async function fetchHighwayCameras() {
  const resp = await fetch(HIGHWAY_API);
  if (!resp.ok) throw new Error('ge.ch API error');
  const data = await resp.json();

  return (data.features || []).map(f => {
    const a      = f.attributes;
    const camNum = a.ID_CAMERA || a.OBJECTID;
    const coords = lv95ToWgs84(f.geometry.x, f.geometry.y);
    const place  = a.LIEU || a.NOM || `CAM_${camNum}`;
    const dir    = dirLabel(a.DIRECTION || a.SENS || '');

    return {
      id:         `hw-${camNum}`,
      camNum,
      name:       dir ? `${place} — ${dir}` : place,
      location:   'A1 · Canton de Genève',
      lat:        coords.lat,
      lng:        coords.lng,
      category:   'highway',
      imageUrl:   `https://app2.ge.ch/tercameras/CAM_${camNum}.jpg`,
      fallbackUrl:`https://placehold.co/460x230/0f1117/3b82f6?text=CAM_${camNum}+Offline`
    };
  });
}

// ── 2. City webcams — static public sources ───────────────────────────────
//
// These are publicly accessible snapshot or periodically-refreshed JPEG URLs
// from Swiss meteorological, tourism, and municipal webcam networks.
// No authentication required.

// City cameras — URLs verified live (April 2026)
// Sources: feratel.com, webcamgalore.com, bergfex.at, windy.com
const CITY_CAMERAS = [
  {
    id: 'city-01',
    name: 'Jet d\'Eau — Rade de Genève',
    location: 'Quai Gustave-Ador, Genève',
    lat: 46.2044,
    lng: 6.1432,
    category: 'city',
    imageUrl:    'https://images-webcams.windy.com/97/1549544697/current/full/1549544697.jpg',
    fallbackUrl: 'https://placehold.co/460x230/c0c0c0/000080?text=Jet+d\'Eau+Offline'
  },
  {
    id: 'city-02',
    name: 'RTS Building — Vue sur la ville',
    location: 'Avenue du Temple, Vernier',
    lat: 46.1963,
    lng: 6.1361,
    category: 'city',
    imageUrl:    'https://wtvpict.feratel.com/picture/37/4145.jpeg?design=noxdesign&dcsdesign=WTP_feratel.com',
    fallbackUrl: 'https://placehold.co/460x230/c0c0c0/000080?text=RTS+Building+Offline'
  },
  {
    id: 'city-03',
    name: 'Centre-ville — Vue générale',
    location: 'Genève centre',
    lat: 46.2044,
    lng: 6.1432,
    category: 'city',
    imageUrl:    'https://images.webcamgalore.com/webcamimages/webcam-026964.jpg',
    fallbackUrl: 'https://placehold.co/460x230/c0c0c0/000080?text=Centre-ville+Offline'
  },
  {
    id: 'city-04',
    name: 'Plage du Vengeron — Lac Léman',
    location: 'Chemin du Vengeron, Chambésy',
    lat: 46.2456,
    lng: 6.1537,
    category: 'city',
    imageUrl:    'https://images.bergfex.at/webcams/?id=25188&format=4',
    fallbackUrl: 'https://placehold.co/460x230/c0c0c0/000080?text=Vengeron+Offline'
  },
  {
    id: 'city-05',
    name: 'Vengeron — Panorama 360°',
    location: 'Plage du Vengeron, Chambésy',
    lat: 46.2456,
    lng: 6.1540,
    category: 'city',
    imageUrl:    'https://images.webcamgalore.com/webcamimages/webcam-025408.jpg',
    fallbackUrl: 'https://placehold.co/460x230/c0c0c0/000080?text=Vengeron+360+Offline'
  },
  {
    id: 'city-06',
    name: 'Hôtel d\'Angleterre — Lac & Jet d\'Eau',
    location: 'Quai du Mont-Blanc, Genève',
    lat: 46.2060,
    lng: 6.1480,
    category: 'city',
    imageUrl:    'https://images-webcams.windy.com/37/1510914337/current/full/1510914337.jpg',
    fallbackUrl: 'https://placehold.co/460x230/c0c0c0/000080?text=Hotel+Angleterre+Offline'
  },
  {
    id: 'city-07',
    name: 'Meyrin — Secteur Aéroport',
    location: 'Meyrin / Aéroport GVA',
    lat: 46.2330,
    lng: 6.1050,
    category: 'city',
    imageUrl:    'https://images-webcams.windy.com/74/1697037474/current/full/1697037474.jpg',
    fallbackUrl: 'https://placehold.co/460x230/c0c0c0/000080?text=Meyrin+Offline'
  },
  {
    id: 'city-08',
    name: 'HEPIA — Vue sud-est',
    location: 'Route de Chêne, Genève',
    lat: 46.1980,
    lng: 6.1750,
    category: 'city',
    imageUrl:    'https://images-webcams.windy.com/57/1306928257/current/full/1306928257.jpg',
    fallbackUrl: 'https://placehold.co/460x230/c0c0c0/000080?text=HEPIA+Offline'
  }
];

// ── Main export ───────────────────────────────────────────────────────────
async function fetchCameras() {
  const [highwayCams] = await Promise.allSettled([fetchHighwayCameras()]);
  const highway = highwayCams.status === 'fulfilled' ? highwayCams.value : [];
  return [...highway, ...CITY_CAMERAS];
}
