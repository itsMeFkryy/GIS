/* ═══════════════════════════════════════════════════════════
   SIG STUNTING – app.js
   Leaflet map, Chart.js visualisasi, Flask API integration
   ═══════════════════════════════════════════════════════════ */

"use strict";

/* ══════════════════════════════════════════════════
   CONFIG — sesuaikan dengan Flask API Anda
══════════════════════════════════════════════════ */
const API_BASE = "http://localhost:5000/api";   // Flask backend URL

/* ══════════════════════════════════════════════════
   DUMMY DATA (aktif ketika Flask belum terhubung)
══════════════════════════════════════════════════ */
const DUMMY_REGIONS = [
  {
    id: "RW01", name: "RW 01",
    prevalensi: 12.5, jumlah_balita: 98, kasus_stunting: 12,
    kemiskinan: 14.2, sanitasi: 74, air_bersih: 80,
    lat: -7.560, lng: 110.810, risiko: "rendah",
    color: "#22C55E"
  },
  {
    id: "RW02", name: "RW 02",
    prevalensi: 15.2, jumlah_balita: 118, kasus_stunting: 18,
    kemiskinan: 15.8, sanitasi: 70, air_bersih: 75,
    lat: -7.548, lng: 110.822, risiko: "sedang",
    color: "#EAB308"
  },
  {
    id: "RW03", name: "RW 03",
    prevalensi: 11.3, jumlah_balita: 105, kasus_stunting: 12,
    kemiskinan: 13.0, sanitasi: 78, air_bersih: 82,
    lat: -7.550, lng: 110.835, risiko: "sedang",
    color: "#EAB308"
  },
  {
    id: "RW04", name: "RW 04",
    prevalensi: 21.4, jumlah_balita: 145, kasus_stunting: 31,
    kemiskinan: 18.7, sanitasi: 62, air_bersih: 68,
    lat: -7.562, lng: 110.828, risiko: "tinggi",
    color: "#F59E0B"
  },
  {
    id: "RW05", name: "RW 05",
    prevalensi: 18.8, jumlah_balita: 133, kasus_stunting: 25,
    kemiskinan: 17.4, sanitasi: 65, air_bersih: 71,
    lat: -7.572, lng: 110.819, risiko: "tinggi",
    color: "#F59E0B"
  },
  {
    id: "RW06", name: "RW 06",
    prevalensi: 9.7, jumlah_balita: 92, kasus_stunting: 9,
    kemiskinan: 11.5, sanitasi: 85, air_bersih: 90,
    lat: -7.568, lng: 110.808, risiko: "rendah",
    color: "#22C55E"
  },
  {
    id: "RW07", name: "RW 07",
    prevalensi: 8.2, jumlah_balita: 87, kasus_stunting: 7,
    kemiskinan: 10.0, sanitasi: 88, air_bersih: 92,
    lat: -7.558, lng: 110.800, risiko: "rendah",
    color: "#22C55E"
  },
  {
    id: "RW08", name: "RW 08",
    prevalensi: 24.6, jumlah_balita: 155, kasus_stunting: 38,
    kemiskinan: 20.1, sanitasi: 58, air_bersih: 62,
    lat: -7.575, lng: 110.832, risiko: "tinggi",
    color: "#DC2626"
  },
  {
    id: "RW09", name: "RW 09",
    prevalensi: 13.1, jumlah_balita: 110, kasus_stunting: 14,
    kemiskinan: 14.8, sanitasi: 72, air_bersih: 78,
    lat: -7.545, lng: 110.812, risiko: "sedang",
    color: "#EAB308"
  }
];

const DUMMY_HEALTH_FACILITIES = [
  { name: "Puskesmas Kresnomulyo", type: "puskesmas", lat: -7.559, lng: 110.815 },
  { name: "Posyandu Melati I",     type: "posyandu",  lat: -7.553, lng: 110.820 },
  { name: "Posyandu Melati II",    type: "posyandu",  lat: -7.565, lng: 110.825 },
  { name: "Posyandu Anggrek",      type: "posyandu",  lat: -7.570, lng: 110.810 },
  { name: "MCK Umum RW 04",        type: "mck",       lat: -7.562, lng: 110.829 }
];

const DUMMY_TRENDS = {
  labels:     ["Des 2024","Jan 2025","Feb 2025","Mar 2025","Apr 2025","Mei 2025"],
  kasus:      [38, 40, 43, 44, 42, 45],
  prevalensi: [19.8, 20.2, 21.1, 21.5, 21.0, 21.4]
};

const PRIORITY_DATA = [
  { rw:"RW 04", pct:"21.4%", risk:"tinggi",  desc:"Prioritas utama penanganan stunting" },
  { rw:"RW 05", pct:"18.8%", risk:"tinggi",  desc:"Faktor sanitasi dan kemiskinan berpengaruh" },
  { rw:"RW 02", pct:"15.2%", risk:"sedang",  desc:"Perlu intervensi dan pemantauan" }
];

/* ══════════════════════════════════════════════════
   LEAFLET MAP INIT
══════════════════════════════════════════════════ */
let map, choroplethLayer, kasusLayer, faskesLayer;
let currentOpacity = 0.70;

function initMap() {
  const CENTER = [-7.562, 110.818];
  map = L.map("map", {
    center: CENTER,
    zoom: 13,
    zoomControl: false,
    attributionControl: false
  });

  // Dark tile layer
  L.tileLayer(
    "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    { maxZoom: 19 }
  ).addTo(map);

  // Attribution minimal
  L.control.attribution({ prefix: false })
    .addAttribution('© <a href="https://carto.com">CARTO</a>')
    .addTo(map);

  drawChoropleth();
  drawFaskes();

  // Custom zoom buttons
  document.getElementById("btnZoomIn").onclick  = () => map.zoomIn();
  document.getElementById("btnZoomOut").onclick = () => map.zoomOut();
  document.getElementById("btnLocate").onclick  = () => map.setView(CENTER, 13);
  document.getElementById("btnFullscreen").onclick = toggleFullscreen;
}

/* ── Choropleth ─────────────────────────────────── */
function getRegionColor(pct) {
  if (pct > 20) return "#DC2626";
  if (pct > 15) return "#F59E0B";
  if (pct > 10) return "#EAB308";
  return "#22C55E";
}

function drawChoropleth() {
  if (choroplethLayer) map.removeLayer(choroplethLayer);

  // Simulate approximate polygons from center points
  const layers = DUMMY_REGIONS.map(r => {
    const size = 0.008;
    const poly = L.polygon([
      [r.lat + size,       r.lng - size * 1.5],
      [r.lat + size,       r.lng + size * 1.5],
      [r.lat - size * 0.5, r.lng + size * 2  ],
      [r.lat - size * 1.2, r.lng + size * 0.5],
      [r.lat - size * 1.2, r.lng - size * 0.5],
      [r.lat - size * 0.5, r.lng - size * 2  ]
    ], {
      color: "#1e40af",
      weight: 1.5,
      fillColor: getRegionColor(r.prevalensi),
      fillOpacity: currentOpacity
    });

    // Label
    const labelIcon = L.divIcon({
      html: `<div style="
        background:rgba(11,18,32,0.75);
        color:white;
        font-size:10px;
        font-weight:700;
        padding:2px 5px;
        border-radius:4px;
        border:1px solid rgba(255,255,255,0.2);
        white-space:nowrap;
        pointer-events:none;
      ">${r.name}</div>`,
      className: "",
      iconAnchor: [20, 10]
    });
    L.marker([r.lat + 0.001, r.lng], { icon: labelIcon, interactive: false }).addTo(map);

    poly.on("click", () => showPopup(r));
    poly.on("mouseover", function() { this.setStyle({ weight: 2.5, color: "#60a5fa" }); });
    poly.on("mouseout",  function() { this.setStyle({ weight: 1.5, color: "#1e40af" }); });

    return poly;
  });

  choroplethLayer = L.layerGroup(layers).addTo(map);
}

/* ── Fasilitas Kesehatan markers ────────────────── */
function createFaskesIcon(type) {
  const colors = { puskesmas:"#3B82F6", posyandu:"#F59E0B", mck:"#6B7280" };
  const labels = { puskesmas:"Pk", posyandu:"P", mck:"M" };
  const bg  = colors[type] || "#22C55E";
  const lbl = labels[type] || "+";

  return L.divIcon({
    html: `<div style="
      width:22px;height:22px;
      background:${bg};
      border-radius:50%;
      display:flex;align-items:center;justify-content:center;
      color:white;font-size:10px;font-weight:800;
      border:2px solid rgba(255,255,255,0.5);
      box-shadow:0 2px 6px rgba(0,0,0,0.4);
    ">${lbl}</div>`,
    className: "",
    iconSize: [22, 22],
    iconAnchor: [11, 11]
  });
}

function drawFaskes() {
  if (faskesLayer) map.removeLayer(faskesLayer);
  const markers = DUMMY_HEALTH_FACILITIES.map(f => {
    const m = L.marker([f.lat, f.lng], { icon: createFaskesIcon(f.type) });
    m.bindTooltip(f.name, {
      permanent: false,
      className: "faskes-tooltip",
      direction: "top",
      offset: [0, -14]
    });
    return m;
  });
  faskesLayer = L.layerGroup(markers).addTo(map);
}

/* ── Map Popup ──────────────────────────────────── */
let currentPopup = null;

function showPopup(region) {
  const riskLabel = { tinggi:"Tinggi", sedang:"Sedang", rendah:"Rendah" }[region.risiko];
  const riskClass = { tinggi:"danger", sedang:"warning", rendah:"success" }[region.risiko];

  const html = `
    <div class="map-popup">
      <div class="popup-header">
        <span class="popup-title">${region.name}</span>
      </div>
      <table class="popup-table">
        <tr>
          <td>Prevalensi Stunting</td>
          <td class="fw-bold" style="color:var(--warning)">
            ${region.prevalensi}%
            <span class="risk-badge ${riskClass} sm">${riskLabel}</span>
          </td>
        </tr>
        <tr><td>Jumlah Balita</td><td class="fw-bold">${region.jumlah_balita}</td></tr>
        <tr><td>Kasus Stunting</td><td class="fw-bold">${region.kasus_stunting}</td></tr>
        <tr><td>Kemiskinan</td><td>${region.kemiskinan}%</td></tr>
        <tr><td>Sanitasi Layak</td><td>${region.sanitasi}%</td></tr>
        <tr><td>Akses Air Bersih</td><td>${region.air_bersih}%</td></tr>
      </table>
      <button class="popup-detail-btn" onclick="alert('Detail ${region.name} akan dibuka di panel Analisis Wilayah.')">
        Lihat Detail
      </button>
    </div>`;

  if (currentPopup) map.closePopup(currentPopup);
  currentPopup = L.popup({ closeButton: true, maxWidth: 260, className: "sig-popup" })
    .setLatLng([region.lat, region.lng])
    .setContent(html)
    .openOn(map);
}

/* ── Fullscreen ─────────────────────────────────── */
function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.getElementById("map").requestFullscreen?.();
  } else {
    document.exitFullscreen?.();
  }
}

/* ══════════════════════════════════════════════════
   LAYER CONTROLS
══════════════════════════════════════════════════ */
function bindLayerControls() {
  document.getElementById("chk-prevalensi").onchange = function() {
    choroplethLayer && (this.checked ? map.addLayer(choroplethLayer) : map.removeLayer(choroplethLayer));
  };
  document.getElementById("chk-faskes").onchange = function() {
    faskesLayer && (this.checked ? map.addLayer(faskesLayer) : map.removeLayer(faskesLayer));
  };
  // Opacity slider
  const slider   = document.getElementById("opacitySlider");
  const valLabel = document.getElementById("opacityVal");
  slider.oninput = function() {
    currentOpacity = this.value / 100;
    valLabel.textContent = this.value + "%";
    if (choroplethLayer) {
      choroplethLayer.eachLayer(l => {
        if (l.setStyle) l.setStyle({ fillOpacity: currentOpacity });
      });
    }
  };
}

/* ══════════════════════════════════════════════════
   PRIORITY LIST
══════════════════════════════════════════════════ */
function renderPriorityList() {
  const container = document.getElementById("priorityList");
  container.innerHTML = PRIORITY_DATA.map((p, i) => {
    const rc = { tinggi:"danger", sedang:"warning", rendah:"success" }[p.risk];
    return `
      <div class="priority-item">
        <span class="priority-num">${i + 1}</span>
        <div class="priority-info">
          <div class="priority-rw">${p.rw}</div>
          <div class="priority-desc">${p.desc}</div>
        </div>
        <div class="priority-right">
          <div class="priority-pct">${p.pct}</div>
          <span class="risk-badge ${rc}">${p.risk.charAt(0).toUpperCase() + p.risk.slice(1)}</span>
        </div>
      </div>`;
  }).join("");
}

/* ══════════════════════════════════════════════════
   CHART.JS – TREN KASUS STUNTING
══════════════════════════════════════════════════ */
function initTrendChart() {
  const ctx = document.getElementById("trendChart").getContext("2d");
  new Chart(ctx, {
    type: "line",
    data: {
      labels: DUMMY_TRENDS.labels,
      datasets: [
        {
          label: "Kasus Stunting",
          data: DUMMY_TRENDS.kasus,
          borderColor: "#DC2626",
          backgroundColor: "rgba(220,38,38,0.12)",
          tension: 0.4,
          pointBackgroundColor: "#DC2626",
          pointRadius: 3,
          fill: true,
          yAxisID: "y"
        },
        {
          label: "Prevalensi (%)",
          data: DUMMY_TRENDS.prevalensi,
          borderColor: "#3B82F6",
          backgroundColor: "transparent",
          tension: 0.4,
          pointBackgroundColor: "#3B82F6",
          pointRadius: 3,
          fill: false,
          yAxisID: "y1",
          borderDash: [4, 3]
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "rgba(11,18,32,0.92)",
          borderColor: "rgba(37,99,235,0.4)",
          borderWidth: 1,
          titleColor: "#fff",
          bodyColor: "rgba(255,255,255,0.75)",
          padding: 10,
          callbacks: {
            title: items => items[0].label,
            label: item =>
              item.datasetIndex === 0
                ? `Kasus: ${item.raw}`
                : `Prevalensi: ${item.raw}%`
          }
        }
      },
      scales: {
        x: {
          grid: { color: "rgba(255,255,255,0.05)" },
          ticks: { color: "rgba(255,255,255,0.5)", font: { size: 9 } }
        },
        y: {
          position: "left",
          grid: { color: "rgba(255,255,255,0.05)" },
          ticks: { color: "rgba(255,255,255,0.5)", font: { size: 9 } },
          title: { display: false }
        },
        y1: {
          position: "right",
          grid: { drawOnChartArea: false },
          ticks: {
            color: "rgba(255,255,255,0.5)", font: { size: 9 },
            callback: v => v + "%"
          }
        }
      }
    }
  });
}

/* ══════════════════════════════════════════════════
   CHART.JS – DONUT KATEGORI RISIKO
══════════════════════════════════════════════════ */
function initDonutChart() {
  const ctx = document.getElementById("donutChart").getContext("2d");
  new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Tinggi", "Sedang", "Rendah"],
      datasets: [{
        data: [2, 4, 3],
        backgroundColor: ["#DC2626", "#F59E0B", "#22C55E"],
        borderColor: "rgba(11,18,32,0.8)",
        borderWidth: 3,
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      cutout: "68%",
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "rgba(11,18,32,0.92)",
          borderColor: "rgba(37,99,235,0.4)",
          borderWidth: 1,
          callbacks: {
            label: item => ` ${item.label}: ${item.raw} RW`
          }
        }
      }
    }
  });
}

/* ══════════════════════════════════════════════════
   FLASK API INTEGRATION
   Uncomment saat Flask sudah berjalan
══════════════════════════════════════════════════ */

async function fetchFromAPI(endpoint) {
  try {
    const res = await fetch(`${API_BASE}${endpoint}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn(`[API] Gagal fetch ${endpoint}:`, err.message, "– menggunakan data dummy.");
    return null;
  }
}

async function loadSummaryFromAPI() {
  const data = await fetchFromAPI("/summary");
  if (!data) return;

  // Update stats cards
  document.getElementById("statRW").textContent         = data.jumlah_rw        ?? "—";
  document.getElementById("statIndikator").textContent  = data.jumlah_indikator  ?? "—";
  document.getElementById("statKasus").textContent      = data.total_kasus       ?? "—";
  document.getElementById("statPrevalensi").textContent = (data.rata_prevalensi ?? "—") + "%";
}

async function loadGeoJSONFromAPI() {
  const geojson = await fetchFromAPI("/regions");
  if (!geojson) return;

  if (choroplethLayer) map.removeLayer(choroplethLayer);

  choroplethLayer = L.geoJSON(geojson, {
    style: feature => ({
      color: "#1e40af",
      weight: 1.5,
      fillColor: getRegionColor(feature.properties.prevalensi ?? 0),
      fillOpacity: currentOpacity
    }),
    onEachFeature: (feature, layer) => {
      layer.on("click", () => showPopup({
        name:           feature.properties.nama_rw,
        prevalensi:     feature.properties.prevalensi,
        jumlah_balita:  feature.properties.jumlah_balita,
        kasus_stunting: feature.properties.kasus_stunting,
        kemiskinan:     feature.properties.kemiskinan,
        sanitasi:       feature.properties.sanitasi,
        air_bersih:     feature.properties.air_bersih,
        risiko:         feature.properties.kategori_risiko,
        lat: layer.getBounds().getCenter().lat,
        lng: layer.getBounds().getCenter().lng
      }));
    }
  }).addTo(map);
}

/* ══════════════════════════════════════════════════
   SEARCH + FILTER
══════════════════════════════════════════════════ */
function bindSearch() {
  const searchInput = document.querySelector(".map-search");
  searchInput.addEventListener("input", function() {
    const q = this.value.toLowerCase().trim();
    if (!q) return;
    const match = DUMMY_REGIONS.find(r => r.name.toLowerCase().includes(q));
    if (match) {
      map.setView([match.lat, match.lng], 15);
      showPopup(match);
    }
  });

  document.querySelector(".btn-apply").addEventListener("click", function() {
    const indikator = document.querySelectorAll(".filter-select")[0].value;
    const kategori  = document.querySelectorAll(".filter-select")[1].value;
    console.log("[Filter] Indikator:", indikator, "Kategori:", kategori);
    // Tambahkan logika filter GeoJSON di sini
  });

  document.querySelector(".btn-reset").addEventListener("click", function() {
    document.querySelectorAll(".filter-select").forEach(s => s.selectedIndex = 0);
    document.querySelector(".filter-input").value = "";
  });
}

/* ══════════════════════════════════════════════════
   MAIN INIT
══════════════════════════════════════════════════ */
document.addEventListener("DOMContentLoaded", async () => {
  initMap();
  bindLayerControls();
  renderPriorityList();
  initTrendChart();
  initDonutChart();
  bindSearch();

  // Coba load dari Flask; fallback ke dummy otomatis jika gagal
  await loadSummaryFromAPI();
  await loadGeoJSONFromAPI();

  console.log("[SIG Stunting] Dashboard siap. API target:", API_BASE);
});

/*
  ══════════════════════════════════════════════════════════════
  CATATAN INTEGRASI FLASK

  Contoh endpoint Flask yang dibutuhkan:

  GET /api/summary
  Response: {
    "jumlah_rw": 9,
    "jumlah_indikator": 7,
    "total_kasus": 145,
    "rata_prevalensi": 21.4
  }

  GET /api/regions
  Response: GeoJSON FeatureCollection, setiap feature.properties berisi:
  {
    "nama_rw": "RW 04",
    "prevalensi": 21.4,
    "jumlah_balita": 145,
    "kasus_stunting": 31,
    "kemiskinan": 18.7,
    "sanitasi": 62,
    "air_bersih": 68,
    "kategori_risiko": "tinggi"
  }

  GET /api/health-facilities
  Response: [ { "name": "...", "type": "puskesmas|posyandu|mck", "lat": ..., "lng": ... } ]

  GET /api/statistics
  Response: { "trend": {...}, "donut": {...} }

  GET /api/trends
  Response: { "labels": [...], "kasus": [...], "prevalensi": [...] }
  ══════════════════════════════════════════════════════════════
*/
