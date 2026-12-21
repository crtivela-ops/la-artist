/* Community arts directory (/community-arts/) and the homepage community map.
   Org data comes from src/_data/communityArts.json, embedded as JSON in the page. */
(function () {
  var dataEl = document.getElementById('community-arts-data');
  if (!dataEl) return;
  var ORGS = JSON.parse(dataEl.textContent);
  var FORMS = [
    {id:'visual', label:'Visual Arts'},
    {id:'photo', label:'Photography'},
    {id:'music', label:'Music'},
    {id:'dance', label:'Dance'},
    {id:'theater', label:'Theater'},
    {id:'multi', label:'Multidisciplinary'}
  ];
  var COLORS = {visual:'#a66fb5', photo:'#1a9fd9', music:'#d9a21a', dance:'#f26a35', theater:'#3f8f7a', multi:'#5b6475'};
  var LABEL = {}; FORMS.forEach(function(f){ LABEL[f.id] = f.label; });
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function formsText(o){ return o.forms.map(function(f){ return LABEL[f]; }).join(' · ') + (o.detail ? ' · ' + o.detail : ''); }
  function isRing(o){ return !!o.ring; }

  function addTiles(map){
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
  }
  function makeMarker(map, o, popup){
    var color = COLORS[o.primary];
    var ring = isRing(o);
    var html = ring
      ? '<span class="pin-city" style="--pin:' + color + '"><b></b><span class="pin-city-label">' + esc(o.ring) + '</span></span>'
      : '<span class="pin-dot" style="--pin:' + color + '"></span>';
    var size = ring ? [30, 30] : [18, 18];
    var icon = L.divIcon({className:'pin', html: html, iconSize: size, iconAnchor: [size[0]/2, size[1]/2]});
    var m = L.marker(o.ll, {icon: icon, title: o.name, alt: o.name, keyboard: true, riseOnHover: true}).addTo(map);
    if (popup) {
      // Homepage map: click a pin for a popup with the org name, its neighborhood and a link to its directory card.
      m.bindPopup(
        '<b class="home-org-pop-name">' + esc(o.name) + '</b>' +
        '<span class="home-org-pop-hood">' + esc(o.hood) + '</span>' +
        '<a class="home-org-pop-link" href="/community-arts/#cad-org-' + encodeURIComponent(o.id) + '">View in directory →</a>',
        {className:'home-org-pop', offset:[0, ring ? -14 : -8], autoPanPadding:[20, 20]}
      );
    } else {
      m.bindTooltip('<b>' + esc(o.name) + '</b><span>' + esc(o.hood) + ' · ' + esc(formsText(o)) + '</span>', {className:'org-tip', direction:'top', offset:[0, ring ? -16 : -10]});
    }
    return m;
  }
  function legendHTML(){
    var h = FORMS.map(function(f){
      var n = ORGS.filter(function(o){ return o.forms.indexOf(f.id) !== -1; }).length;
      return '<span' + (n ? '' : ' class="is-empty"') + '><i style="--pin:' + COLORS[f.id] + '"></i>' + esc(f.label) + ' (' + n + ')</span>';
    }).join('');
    return h + '<span><i class="ring" style="--pin:#6b6670"></i>Citywide, countywide or multiple sites</span>';
  }
  function fit(map, pts){
    if (!pts.length) pts = ORGS.map(function(o){ return o.ll; });
    map.fitBounds(L.latLngBounds(pts).pad(0.12), {animate:false});
  }

  /* ── Homepage: community arts organizations map, directly below the ArtCard ZIP map ── */
  var homeEl = document.getElementById('home-community-map');
  if (homeEl) {
    var homeLegend = document.getElementById('home-community-legend');
    if (homeLegend) homeLegend.innerHTML = legendHTML();
    if (!window.L) { homeEl.innerHTML = '<p class="cad-fallback">The map could not load.</p>'; return; }
    // scrollWheelZoom off so the page keeps scrolling over the map; on touch screens,
    // one-finger drags scroll the page and two fingers move the map.
    var hmap = L.map(homeEl, {scrollWheelZoom:false, dragging: !isTouch, touchZoom: true, tap: true});
    addTiles(hmap);
    ORGS.forEach(function(o){
      makeMarker(hmap, o, true);
    });
    fit(hmap, ORGS.map(function(o){ return o.ll; }));
    return;
  }

  /* ── Directory page ── */
  var orgsEl = document.getElementById('cad-orgs');
  if (!orgsEl) return;
  var filtersEl = document.getElementById('cad-filters');
  var emptyEl = document.getElementById('cad-empty');
  var countEl = document.getElementById('cad-count');
  var legendEl = document.getElementById('cad-legend');
  var linksSvg = document.getElementById('cad-links');
  var mapEl = document.getElementById('cad-map');
  var current = 'all';
  var activeId = null;
  var cards = {}, markers = {};

  // Keep the sticky map below the site's sticky header.
  var header = document.querySelector('header.top');
  function setTop(){ if (header) document.documentElement.style.setProperty('--cad-top', (header.offsetHeight + 12) + 'px'); }
  setTop(); window.addEventListener('resize', setTop);

  [{id:'all', label:'All'}].concat(FORMS).forEach(function(f){
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'cad-chip'; b.dataset.filter = f.id;
    b.setAttribute('aria-pressed', f.id === 'all' ? 'true' : 'false');
    if (COLORS[f.id]) b.style.setProperty('--chip', COLORS[f.id]);
    b.innerHTML = (COLORS[f.id] ? '<i></i>' : '') + esc(f.label);
    b.addEventListener('click', function(){ setFilter(f.id); });
    filtersEl.appendChild(b);
  });

  ORGS.forEach(function(o){
    var li = document.createElement('li');
    li.className = 'cad-org'; li.id = 'cad-org-' + o.id; li.dataset.id = o.id;
    li.style.setProperty('--pin', COLORS[o.primary]);
    li.tabIndex = 0;
    var site = o.url
      ? '<a class="cad-link" href="' + esc(o.url) + '" target="_blank" rel="noopener">' + esc(o.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) + ' ↗</a>'
      : '';
    li.innerHTML =
      '<p class="cad-meta"><span>' + esc(o.hood) + '</span><span class="cad-dot" aria-hidden="true"></span><span>' + esc(formsText(o)) + '</span></p>' +
      '<h3><button type="button">' + esc(o.name) + '</button></h3>' +
      '<p class="cad-desc">' + esc(o.desc) + '</p>' +
      '<ul class="cad-tags" aria-label="Tags">' + o.tags.map(function(t){ var c = (t === 'Seasonal' || t === 'Year-round') ? ' class="sched"' : (['Library','Faith-based','Queer-led / LGBTQ+','Rec & Parks','Education'].indexOf(t) !== -1 ? ' class="kind"' : ''); return '<li' + c + '>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      site;
    orgsEl.appendChild(li);
    cards[o.id] = li;
    li.addEventListener('mouseenter', function(){ highlight(o.id, 'card'); });
    li.addEventListener('mouseleave', function(){ unhighlight(o.id); });
    li.addEventListener('focusin', function(){ highlight(o.id, 'card'); });
    li.addEventListener('focusout', function(e){ if (!li.contains(e.relatedTarget)) unhighlight(o.id); });
    li.querySelector('h3 button').addEventListener('click', function(){ highlight(o.id, 'card'); panTo(o.id); });
  });

  legendEl.innerHTML = legendHTML();

  var map = null;
  if (window.L) {
    map = L.map(mapEl, {scrollWheelZoom:false, dragging: !isTouch, touchZoom: true, tap: true});
    addTiles(map);
    ORGS.forEach(function(o){
      var m = makeMarker(map, o);
      m.on('mouseover', function(){ if (!isTouch) highlight(o.id, 'pin'); });
      m.on('mouseout', function(){ if (!isTouch) unhighlight(o.id); });
      m.on('click', function(){ highlight(o.id, 'pin'); });
      markers[o.id] = m;
    });
    map.on('move zoom viewreset resize moveend zoomend', drawLink);
  } else {
    mapEl.innerHTML = '<p class="cad-fallback">The map could not load. The directory list on this page still works.</p>';
  }

  function visible(o){ return current === 'all' || o.forms.indexOf(current) !== -1; }

  function fitAll(){
    if (!map) return;
    fit(map, ORGS.filter(visible).map(function(o){ return o.ll; }));
  }

  function setFilter(f){
    current = f; clearActive();
    Array.prototype.forEach.call(filtersEl.children, function(b){ b.setAttribute('aria-pressed', b.dataset.filter === f ? 'true' : 'false'); });
    var n = 0;
    ORGS.forEach(function(o){
      var show = visible(o);
      cards[o.id].hidden = !show;
      if (show) n++;
      var m = markers[o.id];
      if (m && map) {
        if (show && !map.hasLayer(m)) m.addTo(map);
        if (!show && map.hasLayer(m)) map.removeLayer(m);
      }
    });
    emptyEl.hidden = n !== 0;
    countEl.textContent = n === 0 ? '' : (n + (n === 1 ? ' organization' : ' organizations'));
    fitAll();
  }

  function panTo(id){
    var m = markers[id];
    if (m && map && map.hasLayer(m)) map.panTo(m.getLatLng(), {animate: !reduceMotion});
  }

  function highlight(id, from){
    if (activeId && activeId !== id) clearActive();
    activeId = id;
    var card = cards[id], m = markers[id];
    card.classList.add('is-active');
    if (m) { var el = m.getElement(); if (el) el.classList.add('is-active'); if (m.getTooltip()) m.openTooltip(); }
    if (from === 'pin' && !card.hidden) {
      var r = card.getBoundingClientRect();
      var fullyVisible = r.top >= 0 && r.bottom <= window.innerHeight;
      if (!fullyVisible) card.scrollIntoView({behavior: reduceMotion ? 'auto' : 'smooth', block: window.innerWidth < 900 ? 'nearest' : 'center'});
    }
    drawLink();
  }
  function unhighlight(id){ if (activeId === id) clearActive(); }
  function clearActive(){
    if (!activeId) { if (linksSvg) linksSvg.innerHTML = ''; return; }
    var card = cards[activeId], m = markers[activeId];
    card.classList.remove('is-active');
    if (m) { var el = m.getElement(); if (el) el.classList.remove('is-active'); m.closeTooltip(); }
    activeId = null;
    if (linksSvg) linksSvg.innerHTML = '';
  }

  // Connector: a dashed curve from the active card's right edge to its pin (desktop only).
  function drawLink(){
    if (!linksSvg) return;
    linksSvg.innerHTML = '';
    if (!activeId || !map || window.innerWidth < 900) return;
    var m = markers[activeId]; if (!m || !map.hasLayer(m)) return;
    var card = cards[activeId]; if (card.hidden) return;
    var svgBox = linksSvg.getBoundingClientRect();
    var cr = card.getBoundingClientRect();
    var p = map.latLngToContainerPoint(m.getLatLng());
    var mapBox = mapEl.getBoundingClientRect();
    var x1 = cr.right - svgBox.left, y1 = cr.top + Math.min(cr.height / 2, 40) - svgBox.top;
    var x2 = mapBox.left + p.x - svgBox.left, y2 = mapBox.top + p.y - svgBox.top;
    if (y1 < 0 || y1 > svgBox.height) return;
    var cx = (x1 + x2) / 2;
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M' + x1 + ',' + y1 + ' C' + cx + ',' + y1 + ' ' + cx + ',' + y2 + ' ' + x2 + ',' + y2);
    linksSvg.appendChild(path);
  }
  window.addEventListener('scroll', drawLink, {passive:true});
  window.addEventListener('resize', drawLink);

  setFilter('all');
})();
