(function () {
  const el = document.getElementById('map'); if (!el || !window.L) return;
  const P = el.dataset.prefix || '/';
  const map = L.map(el, { scrollWheelZoom: false, tap: true }).setView([34.05, -118.25], 9);
  el._artcardMap = map;
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 17,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · ZIPs: LA County eGIS'
  }).addTo(map);
  const steps = [1, 3, 6, 11, 26, 51];
  const colors = ['#f3e6f7', '#ddbfe8', '#c497d6', '#a66fb5', '#83479a', '#5b2470'];
  const color = (n) => { if (!n) return null; let c = colors[0]; steps.forEach((s, i) => { if (n >= s) c = colors[i]; }); return c; };
  Promise.all([fetch(P + 'assets/la_zips.geojson').then(r => r.json()), fetch(P + 'assets/zip-counts.json').then(r => r.json())])
    .then(([geo, counts]) => {
      const layer = L.geoJSON(geo, {
        style: f => { const n = counts[f.properties.ZIPCODE] || 0; return { color: n ? '#5b2470' : '#9a9a9a', weight: n ? 0.8 : 0.4, fillColor: color(n) || '#ffffff', fillOpacity: n ? 0.75 : 0.15 }; },
        onEachFeature: (f, l) => {
          const z = f.properties.ZIPCODE, n = counts[z] || 0;
          l.bindPopup(n ? `<b>ZIP ${z}</b><br>${n} ArtCard${n === 1 ? '' : 's'}<br><a href="${P}zip/${z}/">See the cards →</a>` : `<b>ZIP ${z}</b><br>No ArtCards yet`);
          l.on('mouseover', () => l.setStyle({ weight: 2.5 })); l.on('mouseout', () => layer.resetStyle(l));
        }
      }).addTo(map);
      const hit = L.featureGroup(); layer.eachLayer(l => { if (counts[l.feature.properties.ZIPCODE]) hit.addLayer(L.geoJSON(l.feature)); });
      map.fitBounds(hit.getBounds(), { padding: [12, 12] });
      const lg = document.getElementById('legend');
      if (lg) lg.innerHTML = steps.map((s, i) => `<span><i style="background:${colors[i]}"></i>${s}${steps[i + 1] ? '–' + (steps[i + 1] - 1) : '+'}</span>`).join('') + ' cards';
    });
})();

/* ── Homepage only: community arts org pins as a second layer on top of the ZIP map ──
   Org data comes from src/_data/communityArts.json, embedded as #community-arts-data on the homepage.
   The ZIP layer above is untouched; these pins live in their own layer group and map pane. */
(function () {
  const mapEl = document.getElementById('map');
  const dataEl = document.getElementById('community-arts-data');
  const toggle = document.getElementById('org-toggle');
  if (!mapEl || !dataEl || !toggle || !window.L || !mapEl._artcardMap) return;
  const map = mapEl._artcardMap;
  let orgs;
  try { orgs = JSON.parse(dataEl.textContent); } catch (e) { return; }
  if (!Array.isArray(orgs) || !orgs.length) return;
  const P = mapEl.dataset.prefix || '/';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  map.createPane('orgPane');
  map.getPane('orgPane').style.zIndex = 650; // above overlayPane (ZIP polygons, 400) and markerPane (600)

  const orgLayer = L.layerGroup();
  orgs.forEach((o) => {
    const ring = !!o.ring;
    const size = ring ? [30, 30] : [18, 18];
    const html = ring
      ? `<span class="opin-ring"><b></b><span class="opin-label">${esc(o.ring)}</span></span>`
      : '<span class="opin-dot"></span>';
    const icon = L.divIcon({ className: 'org-pin', html, iconSize: size, iconAnchor: [size[0] / 2, size[1] / 2] });
    const m = L.marker(o.ll, { icon, pane: 'orgPane', alt: o.name, keyboard: true, riseOnHover: true });
    m.bindPopup(
      '<span class="org-pop-kicker">Community arts org</span>' +
      `<span class="org-pop-name">${esc(o.name)}</span>` +
      `<span class="org-pop-hood">${esc(o.hood)}</span>` +
      `<a class="org-pop-link" href="${P}community-arts/#cad-org-${encodeURIComponent(o.id)}">View in directory →</a>`,
      { className: 'org-pop', offset: [0, ring ? -12 : -6], autoPanPadding: [20, 20] }
    );
    m.on('popupopen', () => { const e = m.getElement(); if (e) e.classList.add('is-open'); });
    m.on('popupclose', () => { const e = m.getElement(); if (e) e.classList.remove('is-open'); });
    orgLayer.addLayer(m);
  });
  orgLayer.addTo(map);

  const countEl = document.getElementById('org-count');
  if (countEl) countEl.textContent = String(orgs.length);
  toggle.hidden = false;
  const legend = document.getElementById('org-legend');
  if (legend) legend.hidden = false;
  toggle.addEventListener('click', () => {
    const on = map.hasLayer(orgLayer);
    if (on) { map.closePopup(); map.removeLayer(orgLayer); } else { orgLayer.addTo(map); }
    toggle.setAttribute('aria-pressed', on ? 'false' : 'true');
    if (legend) legend.hidden = on;
  });
})();
