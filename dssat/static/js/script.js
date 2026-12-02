var map = L.map('map', { zoomControl: false }).setView([32.806671, -86.791130], 7);
L.control.zoom({ position: 'topright' }).addTo(map);

L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);

function getCookie(name) {
    let cookieValue = null;
    if (document.cookie && document.cookie !== '') {
        const cookies = document.cookie.split(';');
        for (let i = 0; i < cookies.length; i++) {
            const cookie = cookies[i].trim();
            if (cookie.substring(0, name.length + 1) === (name + '=')) {
                cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
                break;
            }
        }
    }
    return cookieValue;
}

// Build and submit a hidden POST form (used by the county popup buttons).
function postToUrl(url, params) {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = url;

    const csrfToken = getCookie('csrftoken');
    if (csrfToken) {
        const csrfInput = document.createElement('input');
        csrfInput.type = 'hidden';
        csrfInput.name = 'csrfmiddlewaretoken';
        csrfInput.value = csrfToken;
        form.appendChild(csrfInput);
    }
    for (const key in params) {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = key;
        input.value = params[key];
        form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
}

// -------------------------------------------------------------------------
//  County choropleth driven by an editable GeoJSON + colormap config.
//  Data:   static/data/county_map.geojson  (one property per variable)
//  Config: static/data/map_config.json     (variable catalog + colormaps)
//  Add a variable by adding its property to every feature in the GeoJSON
//  and a matching entry (with a 5-stop colormap) in map_config.json.
// -------------------------------------------------------------------------
var MAP = { geo: null, layer: null, field: null, variables: {} };

function quantileBreaks(values, n) {
    const s = values.filter(v => v != null && !isNaN(v)).sort((a, b) => a - b);
    const br = [];
    for (let i = 1; i < n; i++) br.push(s[Math.floor(i * s.length / n)]);
    return br;
}

function currentVar() { return MAP.variables[MAP.field]; }

function fmtVal(v) {
    const cfg = currentVar();
    if (v == null || isNaN(v)) return 'n/a';
    return Number(v).toFixed(cfg.decimals) + (cfg.unit || '');
}

function colorFor(v) {
    const cfg = currentVar();
    if (v == null || isNaN(v)) return '#cccccc';
    let k = 0;
    while (k < cfg._breaks.length && v >= cfg._breaks[k]) k++;
    return cfg.colormap[k];
}

function styleFeature(feature) {
    return {
        fillColor: colorFor(feature.properties[MAP.field]),
        weight: 1.5,
        opacity: 1,
        color: '#ffffff',
        fillOpacity: 0.78
    };
}

// Reset the single currently-hovered county (border + tooltip), if any.
function clearHover() {
    if (MAP.hovered) {
        MAP.layer.resetStyle(MAP.hovered);
        MAP.hovered.closeTooltip();
        MAP.hovered = null;
    }
}

function highlightFeature(e) {
    const layer = e.target;
    // Guarantee only one highlighted county at a time, even if a mouseout was missed.
    if (MAP.hovered && MAP.hovered !== layer) clearHover();
    layer.setStyle({ weight: 4, color: '#333333', fillOpacity: 0.85 });
    layer.bringToFront();
    MAP.hovered = layer;
}

function resetHighlight(e) {
    if (MAP.hovered === e.target) clearHover();
}

function whenClicked_region(e) {
    const props = e.target.feature.properties;
    const county = props.NAME;

    // Feature-flagged: open the slide-in analysis panel instead of the redirect popup.
    if (typeof SLIDE_IN_PANEL !== 'undefined' && SLIDE_IN_PANEL) {
        openAnalysisPanel(county, e.target.getBounds());
        return;
    }

    const str = "'" + county + "_alabama'";

    const popup = L.popup({ maxWidth: 'auto', minWidth: 500, autoPan: true });
    popup.setLatLng(e.latlng)
        .setContent(
            '<h4>' + county + ' County</h4>' +
            '<div>' + currentVar().label + ': <b>' + fmtVal(props[MAP.field]) + '</b></div>' +
            '<br><div class="d-flex justify-content-between w-100"><center>' +
            '<button id="charts" class="btn btn-secondary" style="font-weight: bold; background: green" ' +
            'onclick="postToUrl(\'/demo/sensitivity/\', { param1: ' + str + ' })">Sensitivity Analysis</button>' +
            '&nbsp;' +
            '<button id="irrigation_charts" class="btn btn-secondary" style="font-weight: bold; background: green" ' +
            'onclick="postToUrl(\'/demo/irrigation/\', { param1: ' + str + ' })">Irrigation Analysis</button>' +
            '</center></div>'
        )
        .openOn(map);
}

function onEachFeature_regions(feature, layer) {
    // Mouse-following tooltip; content reflects the currently selected variable.
    layer.bindTooltip(function () {
        const p = feature.properties;
        return '<strong>' + p.NAME + ' County</strong><br>' +
            currentVar().label + ': ' + fmtVal(p[MAP.field]);
    }, { sticky: true, direction: 'top', opacity: 0.95, className: 'county-tooltip' });

    layer.on({
        click: whenClicked_region,
        mouseover: highlightFeature,
        mouseout: resetHighlight
    });
}

// Bottom-right bar: variable selector (left) next to the legend (right).
var bottomBar = L.control({ position: 'bottomright' });
bottomBar.onAdd = function () {
    const wrap = L.DomUtil.create('div', 'map-bottombar');
    wrap.innerHTML =
        '<div class="info var-control">' +
            '<label for="choroField" class="var-control-label">Map variable</label>' +
            '<select id="choroField" class="form-select form-select-sm" aria-label="Select map variable"></select>' +
            '<div id="varNote" class="var-note"></div>' +
        '</div>' +
        '<div class="info map-legend"></div>';
    L.DomEvent.disableClickPropagation(wrap);
    L.DomEvent.disableScrollPropagation(wrap);
    return wrap;
};

function renderLegend() {
    const cfg = currentVar();
    const vals = MAP.geo.features.map(f => f.properties[MAP.field]);
    const min = Math.min.apply(null, vals.filter(v => v != null && !isNaN(v)));
    const max = Math.max.apply(null, vals.filter(v => v != null && !isNaN(v)));
    const edges = [min].concat(cfg._breaks).concat([max]);
    const box = document.querySelector('.map-legend');
    let html = '<div class="legend-title">' + cfg.label + '</div>';
    for (let i = 0; i < cfg.colormap.length; i++) {
        const lo = Number(edges[i]).toFixed(cfg.decimals);
        const hi = Number(edges[i + 1]).toFixed(cfg.decimals);
        html += '<div class="legend-row"><i style="background:' + cfg.colormap[i] + '"></i>' +
            lo + ' – ' + hi + '</div>';
    }
    box.innerHTML = html;
}

function applyVariable(field) {
    MAP.field = field;
    const cfg = currentVar();
    const vals = MAP.geo.features.map(f => f.properties[field]);
    cfg._breaks = Array.isArray(cfg.breaks) ? cfg.breaks : quantileBreaks(vals, cfg.colormap.length);
    MAP.layer.setStyle(styleFeature);
    renderLegend();
    const note = document.getElementById('varNote');
    if (note) {
        note.innerHTML = cfg.placeholder
            ? '<span class="sample-flag">Sample data &mdash; not authoritative</span>'
            : '';
    }
}

function initChoropleth(geo, config) {
    MAP.geo = geo;
    config.variables.forEach(v => { MAP.variables[v.key] = v; });

    MAP.layer = L.geoJSON(geo, {
        onEachFeature: onEachFeature_regions,
        style: styleFeature
    }).addTo(map);

    bottomBar.addTo(map);

    const sel = document.getElementById('choroField');
    config.variables.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.key;
        opt.textContent = v.label;
        sel.appendChild(opt);
    });
    const def = config.defaultVariable || config.variables[0].key;
    sel.value = def;
    sel.addEventListener('change', e => applyVariable(e.target.value));

    applyVariable(def);
    try { map.fitBounds(MAP.layer.getBounds(), { padding: [10, 10] }); } catch (err) {}
}

(function loadMapData() {
    Promise.all([
        fetch(MAP_CONFIG_URL).then(r => r.json()),
        fetch(MAP_DATA_URL).then(r => r.json())
    ]).then(([config, geo]) => {
        initChoropleth(geo, config);
    }).catch(err => {
        console.error('Failed to load county map data', err);
        const div = document.getElementById('floating_div');
        if (div) div.textContent = 'Unable to load county map data.';
    });
})();

// ---------------------------------------------------------------------------
//  Slide-in analysis panel (enabled via data.json "ENABLE_SLIDE_PANEL").
//  Each tab renders its analysis as native content (no iframes): the
//  Sensitivity & Irrigation fragments are fetched from the server and injected
//  (their scripts re-executed); Economic is client-side. A Classic/Enhanced
//  skin toggle re-renders the active tab under the chosen theme.
// ---------------------------------------------------------------------------
var PANEL = { county: null, activeTab: 'irr', skin: 'enhanced', loaded: {}, width: null };
var AP_CONTENT = { sens: 'apContentSens', irr: 'apContentIrr', econ: 'apContentEcon' };

// innerHTML-inserted <script> tags never run; re-create them so they execute.
// JSON data islands are left alone; external scripts keep order via async=false.
function runPanelScripts(container) {
    const scripts = Array.prototype.slice.call(container.querySelectorAll('script'));
    scripts.forEach(function (old) {
        const type = (old.getAttribute('type') || '').toLowerCase();
        if (type === 'application/json') return;
        const s = document.createElement('script');
        if (old.src) { s.src = old.src; s.async = false; }
        else { s.textContent = old.textContent; }
        old.parentNode.replaceChild(s, old);
    });
}

function showPanelLoading(on) {
    const l = document.getElementById('apLoading');
    if (l) l.hidden = !on;
}

// The panel shares the map's flex row, so opening/closing it resizes the map.
// Leaflet needs invalidateSize() after the width transition to redraw tiles.
function resizeMapAfterPanel(bounds) {
    if (typeof map === 'undefined' || !map || !map.invalidateSize) return;
    setTimeout(function () {
        map.invalidateSize({ pan: false });
        if (bounds) {
            try { map.fitBounds(bounds, { padding: [20, 20], maxZoom: 10 }); } catch (e) {}
        }
    }, 320);
}

function setForecastMinimized(on) {
    const w = document.querySelector('.forecast-widget');
    if (w) w.classList.toggle('minimized', on);
}

function openAnalysisPanel(county, bounds) {
    const panel = document.getElementById('analysis-panel');
    if (!panel) return;
    PANEL.county = county;
    PANEL.loaded = { sens: false, irr: false, econ: false };
    const label = document.getElementById('apCounty');
    if (label) label.textContent = county + ' County';
    panel.classList.add('open');
    panel.style.width = PANEL.width ? PANEL.width + 'px' : '';   // honor a dragged width
    panel.setAttribute('aria-hidden', 'false');
    setForecastMinimized(true);
    activateAnalysisTab(PANEL.activeTab || 'irr');
    resizeMapAfterPanel(bounds);
}

function closeAnalysisPanel() {
    const panel = document.getElementById('analysis-panel');
    if (!panel) return;
    panel.classList.remove('open');
    panel.style.width = '';   // collapse via base CSS
    panel.setAttribute('aria-hidden', 'true');
    setForecastMinimized(false);
    resizeMapAfterPanel();
}

function activateAnalysisTab(tab) {
    PANEL.activeTab = tab;
    document.querySelectorAll('.ap-tab').forEach(function (b) {
        const on = b.dataset.tab === tab;
        b.classList.toggle('active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    Object.keys(AP_CONTENT).forEach(function (k) {
        const el = document.getElementById(AP_CONTENT[k]);
        if (el) el.classList.toggle('active', k === tab);
    });
    loadAnalysisTab(tab);
}

function loadAnalysisTab(tab) {
    if (!PANEL.county || PANEL.loaded[tab]) return;
    PANEL.loaded[tab] = true;

    if (tab === 'econ') {
        if (window.initEconTool) window.initEconTool({ skin: PANEL.skin });
        return;
    }

    const url = (tab === 'sens' ? '/demo/sensitivity/' : '/demo/irrigation/') + '?fragment=1';
    const target = document.getElementById(AP_CONTENT[tab]);
    const body = 'param1=' + encodeURIComponent(PANEL.county + '_alabama');
    showPanelLoading(true);
    fetch(url, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'X-CSRFToken': getCookie('csrftoken'), 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body
    }).then(function (r) { return r.text(); })
      .then(function (html) {
          target.innerHTML = html;
          runPanelScripts(target);
          if (tab === 'irr' && window.loadIrrigationChart) window.loadIrrigationChart(PANEL.skin);
          if (tab === 'sens' && window.initSensitivityCharts) window.initSensitivityCharts(PANEL.skin);
          showPanelLoading(false);
      }).catch(function (err) {
          target.innerHTML = '<div class="ap-error">Unable to load this analysis. Please try again.</div>';
          showPanelLoading(false);
          console.error('panel load failed', err);
      });
}

// Drag the panel's left edge to resize it (the map shrinks/grows to match).
function initPanelResizer() {
    const panel = document.getElementById('analysis-panel');
    const handle = document.getElementById('apResizer');
    if (!panel || !handle) return;
    let dragging = false, raf = null;

    function onMove(e) {
        if (!dragging) return;
        const x = e.touches ? e.touches[0].clientX : e.clientX;
        let w = window.innerWidth - x;
        w = Math.max(320, Math.min(w, window.innerWidth * 0.9));
        PANEL.width = w;
        panel.style.width = w + 'px';
        if (!raf) raf = requestAnimationFrame(function () {
            raf = null;
            if (typeof map !== 'undefined' && map) map.invalidateSize({ pan: false });
        });
        if (e.cancelable) e.preventDefault();
    }
    function stop() {
        if (!dragging) return;
        dragging = false;
        panel.classList.remove('resizing');
        document.body.style.userSelect = '';
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', stop);
        window.removeEventListener('touchmove', onMove);
        window.removeEventListener('touchend', stop);
        if (typeof map !== 'undefined' && map) map.invalidateSize({ pan: false });
    }
    function start(e) {
        dragging = true;
        panel.classList.add('resizing');
        document.body.style.userSelect = 'none';
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', stop);
        window.addEventListener('touchmove', onMove, { passive: false });
        window.addEventListener('touchend', stop);
        if (e.cancelable) e.preventDefault();
    }
    handle.addEventListener('mousedown', start);
    handle.addEventListener('touchstart', start, { passive: false });
}

(function wireAnalysisPanel() {
    const panel = document.getElementById('analysis-panel');
    if (!panel) return;
    const closeBtn = document.getElementById('apClose');
    if (closeBtn) closeBtn.addEventListener('click', closeAnalysisPanel);
    document.querySelectorAll('.ap-tab').forEach(function (b) {
        b.addEventListener('click', function () { activateAnalysisTab(b.dataset.tab); });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAnalysisPanel(); });
    initPanelResizer();
    // Let the user re-open the minimized forecast by clicking its header.
    const fwHeader = document.querySelector('.forecast-widget .fw-header');
    if (fwHeader) fwHeader.addEventListener('click', function () {
        document.querySelector('.forecast-widget').classList.toggle('minimized');
    });
})();

// Accessibility: Leaflet attribution SVG logo uses hardcoded fills; override
// after tiles load so it meets contrast requirements (SC 1.4.3).
map.on('load', function () {
    document.querySelectorAll('.leaflet-control-attribution a svg *').forEach(function (el) {
        el.style.fill = '#004080';
    });
});
setTimeout(function () {
    document.querySelectorAll('.leaflet-control-attribution a svg *').forEach(function (el) {
        el.style.fill = '#004080';
    });
}, 500);
