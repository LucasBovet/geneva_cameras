// ── State ──────────────────────────────────────────────────────────────────
let map, userMarker;
let cameraMarkers = {};
let activeCamera  = null;
let userCoords    = null;
let allCameras    = [];
let currentFilter = 'all';

// ── Init ───────────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', async () => {
  initMap();
  startClock();
  locateUser();
  await loadCameras();
});

function initMap() {
  map = L.map('map', { center: [46.205, 6.105], zoom: 12, zoomControl: true });

  // Light/road tile suits the Win98 aesthetic better than dark
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(map);
}

// ── Taskbar clock ──────────────────────────────────────────────────────────
function startClock() {
  const el = document.getElementById('taskbar-clock');
  function tick() {
    const now = new Date();
    const h   = String(now.getHours()).padStart(2, '0');
    const m   = String(now.getMinutes()).padStart(2, '0');
    el.textContent = `${h}:${m}`;
  }
  tick();
  setInterval(tick, 10000);
}

// ── Load cameras ───────────────────────────────────────────────────────────
async function loadCameras() {
  setStatus('Loading cameras…');
  try {
    allCameras = await fetchCameras();
    placeCameraMarkers();
    renderCameraList();
    const hw   = allCameras.filter(c => c.category === 'highway').length;
    const city = allCameras.filter(c => c.category === 'city').length;
    setStatus(`${hw + city} objects — ${hw} highway, ${city} city`);
  } catch (e) {
    console.error(e);
    setStatus('Error loading cameras');
  }
}

// ── Geolocation ────────────────────────────────────────────────────────────
function locateUser() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(pos => {
    userCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    placeUserMarker(userCoords);
    map.setView([userCoords.lat, userCoords.lng], 13);
    renderCameraList();
  }, () => {}, { enableHighAccuracy: true, timeout: 8000 });
}

function placeUserMarker(c) {
  if (userMarker) userMarker.remove();
  const icon = L.divIcon({
    className: '',
    html: `<div style="width:12px;height:12px;background:#ff0000;border:2px solid #000;border-radius:50%"></div>`,
    iconSize: [12, 12], iconAnchor: [6, 6]
  });
  userMarker = L.marker([c.lat, c.lng], { icon }).addTo(map)
    .bindPopup('<b>Your location</b>');
}

// ── Map markers ────────────────────────────────────────────────────────────
function placeCameraMarkers() {
  allCameras.forEach(cam => {
    const icon = L.divIcon({
      className: '',
      html: `<div class="cam-marker ${cam.category === 'city' ? 'city-cam' : ''}" title="${cam.name}">📷</div>`,
      iconSize: [22, 22], iconAnchor: [11, 11]
    });
    const m = L.marker([cam.lat, cam.lng], { icon })
      .addTo(map)
      .on('click', () => openCamera(cam));
    cameraMarkers[cam.id] = m;
  });
}

// ── Filter ─────────────────────────────────────────────────────────────────
function setFilter(type) {
  currentFilter = type;
  document.querySelectorAll('.filter-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.type === type));
  renderCameraList();
  allCameras.forEach(cam => {
    const m = cameraMarkers[cam.id];
    if (!m) return;
    (type === 'all' || cam.category === type) ? m.addTo(map) : map.removeLayer(m);
  });
}

// ── Sidebar list ───────────────────────────────────────────────────────────
function renderCameraList() {
  const list = document.getElementById('camera-list');
  list.innerHTML = '';

  const filtered = allCameras.filter(c =>
    currentFilter === 'all' || c.category === currentFilter);

  const sorted = filtered.map(cam => ({
    ...cam,
    distance: userCoords ? haversine(userCoords, cam) : null
  })).sort((a, b) => a.distance === null ? 0 : a.distance - b.distance);

  sorted.forEach(cam => {
    const item = document.createElement('div');
    item.className = 'camera-item';
    item.id = `list-${cam.id}`;
    item.onclick = () => openCamera(cam);

    const icon = cam.category === 'city' ? '🏙️' : '🛣️';
    const dist = cam.distance !== null
      ? `<span class="camera-item-dist">${formatDist(cam.distance)}</span>` : '';

    item.innerHTML = `
      <span class="camera-item-icon">${icon}</span>
      <span class="camera-item-name">${cam.name}</span>
      ${dist}`;
    list.appendChild(item);
  });
}


function openCamera(cam) {
  activeCamera = cam;

  document.querySelectorAll('.camera-item').forEach(el => el.classList.remove('active'));
  const listItem = document.getElementById(`list-${cam.id}`);
  if (listItem) {
    listItem.classList.add('active');
    listItem.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  Object.values(cameraMarkers).forEach(m =>
    m.getElement()?.querySelector('.cam-marker')?.classList.remove('active-cam'));
  cameraMarkers[cam.id]?.getElement()
    ?.querySelector('.cam-marker')?.classList.add('active-cam');

  map.panTo([cam.lat, cam.lng]);

  // Update viewer window title bar
  document.getElementById('viewer-title').textContent    = cam.name;
  document.getElementById('viewer-location').textContent = ` ${cam.location}`;
  document.getElementById('viewer-type').textContent     =
    cam.category === 'city' ? '🏙 City webcam' : '🛣 Highway · ge.ch';

  document.getElementById('capture-result').classList.add('hidden');

  loadCameraImage(cam);
  startAutoRefresh(cam);
}

// ── Auto-refresh state ─────────────────────────────────────────────────────
let _refreshTimer    = null;
let _countdownTimer  = null;
const REFRESH_SECS   = 60;

function startAutoRefresh(cam) {
  stopAutoRefresh();

  let remaining = REFRESH_SECS;
  updateRefreshInfo(remaining);

  _countdownTimer = setInterval(() => {
    remaining--;
    updateRefreshInfo(remaining);
    if (remaining <= 0) {
      remaining = REFRESH_SECS;
      loadCameraImage(cam);
    }
  }, 1000);
}

function stopAutoRefresh() {
  clearInterval(_refreshTimer);
  clearInterval(_countdownTimer);
  _refreshTimer   = null;
  _countdownTimer = null;
}

function updateRefreshInfo(secs) {
  const el = document.getElementById('viewer-refresh-info');
  if (el) el.textContent = `↻ in ${secs}s`;
}

// ── Load image (fetch-based, bypasses browser cache) ───────────────────────
async function loadCameraImage(cam) {
  const img    = document.getElementById('viewer-img');
  const loader = document.getElementById('img-loader');

  loader.classList.remove('hidden');
  img.style.opacity = '0.4';

  // Revoke any previous blob URL to free memory
  if (img._blobUrl) {
    URL.revokeObjectURL(img._blobUrl);
    img._blobUrl = null;
  }

  try {
    // force a real network request — no cache
    const resp = await fetch(cam.imageUrl, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' }
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const blob   = await resp.blob();
    const blobUrl = URL.createObjectURL(blob);

    img._blobUrl  = blobUrl;
    img.onload    = () => { loader.classList.add('hidden'); img.style.opacity = '1'; };
    img.onerror   = () => { loader.classList.add('hidden'); img.style.opacity = '1'; };
    img.src       = blobUrl;
  } catch (_) {
    // CORS or network error — fall back to direct src with timestamp
    img.onload  = () => { loader.classList.add('hidden'); img.style.opacity = '1'; };
    img.onerror = () => {
      img.src = cam.fallbackUrl;
      loader.classList.add('hidden');
      img.style.opacity = '1';
    };
    img.src = cam.imageUrl + '?_=' + Date.now();
  }
}

function closeViewer() {
  stopAutoRefresh();
  activeCamera = null;
  document.getElementById('viewer-title').textContent       = 'No camera selected';
  document.getElementById('viewer-location').textContent    = ' —';
  document.getElementById('viewer-type').textContent        = '—';
  document.getElementById('viewer-refresh-info').textContent = '';
  document.getElementById('viewer-img').src                 = '';
  document.getElementById('capture-result').classList.add('hidden');
  document.querySelectorAll('.camera-item').forEach(el => el.classList.remove('active'));
  Object.values(cameraMarkers).forEach(m =>
    m.getElement()?.querySelector('.cam-marker')?.classList.remove('active-cam'));
}

function refreshFeed() {
  if (activeCamera) {
    document.getElementById('capture-result').classList.add('hidden');
    loadCameraImage(activeCamera);
    startAutoRefresh(activeCamera); // reset countdown
  }
}

// ── Capture frame ──────────────────────────────────────────────────────────
async function captureFrame() {
  if (!activeCamera) return;

  const flash = document.getElementById('flash');
  flash.classList.remove('flashing');
  void flash.offsetWidth;
  flash.classList.add('flashing');

  const canvas = document.getElementById('capture-canvas');
  const result = document.getElementById('capture-result');
  const ctx    = canvas.getContext('2d');

  const img       = new Image();
  img.crossOrigin = 'anonymous';

  img.onload = () => {
    const W = img.naturalWidth  || 640;
    const H = img.naturalHeight || 360;
    canvas.width  = W;
    canvas.height = H;

    ctx.drawImage(img, 0, 0, W, H);

    // Scanlines
    ctx.globalAlpha = 0.07;
    for (let y = 0; y < H; y += 4) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, y, W, 2);
    }
    ctx.globalAlpha = 1;

    drawHUD(ctx, W, H);
    result.classList.remove('hidden');
  };

  img.onerror = () => {
    // CORS fallback — draw from the visible img element
    const src = document.getElementById('viewer-img');
    const W   = src.naturalWidth  || 310;
    const H   = src.naturalHeight || 180;
    canvas.width  = W;
    canvas.height = H;
    try { ctx.drawImage(src, 0, 0, W, H); } catch (_) {}
    drawHUD(ctx, W, H);
    result.classList.remove('hidden');
  };

  img.src = activeCamera.imageUrl + '?_=' + Date.now();
}

function drawHUD(ctx, W, H) {
  const fs   = Math.max(10, Math.round(W * 0.022));
  const barH = Math.max(18, Math.round(H * 0.09));
  const pad  = n => String(n).padStart(2, '0');
  const now  = new Date();
  const ts   = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} `
             + `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const camId = activeCamera?.camNum
    ? `CAM_${activeCamera.camNum}` : (activeCamera?.id || 'CAM').toUpperCase();

  ctx.font        = `bold ${fs}px "Courier New", monospace`;
  ctx.shadowColor = 'rgba(0,220,60,0.85)';
  ctx.shadowBlur  = 5;

  // Top bar
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, W, barH);

  ctx.fillStyle = '#ff3030';
  ctx.fillText('● REC', W * 0.02, barH * 0.72);

  ctx.fillStyle = '#00e040';
  ctx.textAlign = 'center';
  ctx.fillText(camId, W / 2, barH * 0.72);

  ctx.textAlign = 'right';
  ctx.fillText(ts, W * 0.98, barH * 0.72);

  // Bottom bar
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, H - barH, W, barH);

  ctx.fillStyle = '#00e040';
  ctx.textAlign = 'left';
  const loc = (activeCamera?.location || 'GENÈVE').toUpperCase();
  ctx.fillText(loc, W * 0.02, H - barH * 0.28);

  ctx.textAlign = 'right';
  ctx.fillText('CANTON DE GENÈVE — SURVEILLANCE', W * 0.98, H - barH * 0.28);

  ctx.shadowBlur = 0;
  ctx.textAlign  = 'left';
}

function downloadCapture() {
  const canvas = document.getElementById('capture-canvas');
  const a = Object.assign(document.createElement('a'), {
    href:     canvas.toDataURL('image/jpeg', 0.92),
    download: `geneva-cam-${activeCamera?.id || 'snapshot'}-${Date.now()}.jpg`
  });
  a.click();
}

// ── Utilities ──────────────────────────────────────────────────────────────
function haversine(a, b) {
  const R = 6371000, dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat/2)**2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
function toRad(d)    { return d * Math.PI / 180; }
function formatDist(m) { return m < 1000 ? `${Math.round(m)}m` : `${(m/1000).toFixed(1)}km`; }
function setStatus(msg) { document.getElementById('status-text').textContent = msg; }
