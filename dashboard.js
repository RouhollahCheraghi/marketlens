// MarketLens dashboard: draws charts from data/metrics.json (made by
// src/export_dashboard_data.py). No database needed while viewing.

// One fixed colour per company (the colour follows the company, never its rank).
const COLORS = {
  AAPL: "#338ced", MSFT: "#e76624", GOOGL: "#00a888", AMZN: "#d28e05",
  META: "#e24d8b", NVDA: "#0aac23", TSLA: "#9887ef",
};

const els = {
  metric: document.getElementById("metric"),
  viewTrend: document.getElementById("view-trend"),
  viewYear: document.getElementById("view-year"),
  yearControl: document.getElementById("year-control"),
  year: document.getElementById("year"),
  chips: document.getElementById("company-chips"),
  title: document.getElementById("chart-title"),
  sub: document.getElementById("chart-sub"),
  chartBox: document.getElementById("chart-box"),
  canvas: document.getElementById("chart"),
  table: document.getElementById("dash-table"),
  toggleTable: document.getElementById("toggle-table"),
  note: document.getElementById("dash-note"),
};

const state = { metric: "revenue", view: "trend", year: null, showTable: false };
const active = new Set();
let DATA = null;
let chart = null;


// ---------- helpers ----------
function formatValue(value, unit) {
  if (value === null || value === undefined) return "no data";
  if (unit === "USD billions") {
    const sign = value < 0 ? "-" : "";
    return `${sign}$${Math.abs(value).toLocaleString("en-US", { maximumFractionDigits: 1 })}B`;
  }
  return `$${value.toFixed(2)}`;
}

function chosenTickers() {
  return Object.keys(DATA.companies).filter(t => active.has(t));
}


// ---------- controls ----------
function buildControls() {
  Object.entries(DATA.metrics).forEach(([key, m]) => {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = m.label;
    els.metric.appendChild(option);
  });
  els.metric.value = state.metric;

  [...DATA.years].reverse().forEach(y => {
    const option = document.createElement("option");
    option.value = y;
    option.textContent = `FY${y}`;
    els.year.appendChild(option);
  });
  state.year = DATA.years[DATA.years.length - 1];
  els.year.value = state.year;

  Object.entries(DATA.companies).forEach(([ticker, name]) => {
    active.add(ticker);
    const chip = document.createElement("button");
    chip.className = "chip company";
    chip.style.setProperty("--c", COLORS[ticker] || "#999");
    chip.textContent = `${name} (${ticker})`;
    chip.dataset.ticker = ticker;
    chip.addEventListener("click", () => {
      if (active.has(ticker)) {
        if (active.size === 1) return;       // keep at least one company
        active.delete(ticker);
      } else {
        active.add(ticker);
      }
      chip.classList.toggle("off", !active.has(ticker));
      render();
    });
    els.chips.appendChild(chip);
  });
}

els.metric.addEventListener("change", () => { state.metric = els.metric.value; render(); });
els.year.addEventListener("change", () => { state.year = Number(els.year.value); render(); });
els.viewTrend.addEventListener("click", () => setView("trend"));
els.viewYear.addEventListener("click", () => setView("year"));
els.toggleTable.addEventListener("click", () => {
  state.showTable = !state.showTable;
  render();
});

function setView(view) {
  state.view = view;
  els.viewTrend.classList.toggle("active", view === "trend");
  els.viewYear.classList.toggle("active", view === "year");
  els.yearControl.hidden = view !== "year";
  render();
}


// ---------- drawing ----------
function chartDefaults() {
  Chart.defaults.color = "#b8b5aa";
  Chart.defaults.font.family = "system-ui, -apple-system, 'Segoe UI', sans-serif";
  Chart.defaults.font.size = 13;
}

function baseOptions(m) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 250 },
    plugins: {
      legend: { display: false },     // the company buttons above are the legend
      tooltip: {
        backgroundColor: "#1f1f1e",
        borderColor: "#3d3d3a",
        borderWidth: 1,
        padding: 10,
        titleColor: "#b8b5aa",
        bodyColor: "#efefef",
        itemSort: (a, b) => (b.parsed.y ?? -Infinity) - (a.parsed.y ?? -Infinity),
      },
    },
    scales: {
      x: { grid: { display: false }, border: { color: "#3d3d3a" } },
      y: {
        grid: { color: "#3d3d3a" },
        border: { display: false },
        title: { display: true, text: m.unit },
        ticks: { callback: v => (m.unit === "USD billions" ? `$${v}B` : `$${v}`) },
      },
    },
  };
}

function drawTrend(m, tickers) {
  const options = baseOptions(m);
  options.interaction = { mode: "index", intersect: false };
  options.plugins.tooltip.callbacks = {
    title: items => `FY${items[0].label}`,
    label: item => `${item.dataset.label}: ${formatValue(item.parsed.y, m.unit)}`,
  };
  return new Chart(els.canvas, {
    type: "line",
    data: {
      labels: DATA.years,
      datasets: tickers.map(t => ({
        label: t,
        data: m.series[t],
        borderColor: COLORS[t],
        backgroundColor: COLORS[t],
        borderWidth: 2,
        pointRadius: 3.5,
        pointHoverRadius: 6,
        pointBorderColor: "#30302e",
        pointBorderWidth: 2,
        tension: 0.15,
        spanGaps: false,
      })),
    },
    options,
  });
}

function drawYear(m, tickers) {
  const index = DATA.years.indexOf(state.year);
  const rows = tickers
    .map(t => ({ ticker: t, value: m.series[t][index] }))
    .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));

  const options = baseOptions(m);
  options.interaction = { mode: "nearest", intersect: true };
  options.plugins.tooltip.callbacks = {
    title: items => DATA.companies[items[0].label],
    label: item => `FY${state.year}: ${formatValue(item.parsed.y, m.unit)}`,
  };
  return new Chart(els.canvas, {
    type: "bar",
    data: {
      labels: rows.map(r => r.ticker),
      datasets: [{
        data: rows.map(r => r.value),
        backgroundColor: rows.map(r => COLORS[r.ticker]),
        borderRadius: 4,
        maxBarThickness: 64,
      }],
    },
    options,
  });
}

function drawTable(m, tickers) {
  els.table.textContent = "";
  const table = document.createElement("table");
  table.className = "simple";

  const head = document.createElement("tr");
  ["COMPANY", ...DATA.years.map(y => `FY${y}`)].forEach(text => {
    const th = document.createElement("th");
    th.textContent = text;
    head.appendChild(th);
  });
  table.appendChild(head);

  tickers.forEach(t => {
    const tr = document.createElement("tr");
    const first = document.createElement("td");
    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.background = COLORS[t];
    first.appendChild(dot);
    first.appendChild(document.createTextNode(t));
    tr.appendChild(first);
    m.series[t].forEach(v => {
      const td = document.createElement("td");
      td.textContent = v === null ? "-" : formatValue(v, m.unit).replace("$", "").replace("B", "");
      tr.appendChild(td);
    });
    table.appendChild(tr);
  });
  els.table.appendChild(table);
}

function updateNote(m, tickers) {
  const none = [];
  const partial = [];
  tickers.forEach(t => {
    const have = m.series[t].filter(v => v !== null).length;
    if (have === 0) none.push(t);
    else if (have < DATA.years.length) partial.push(`${t} (${have} of ${DATA.years.length} years)`);
  });
  const parts = [];
  if (none.length) parts.push(`Not reported under this name: ${none.join(", ")}.`);
  if (partial.length) parts.push(`Some years are missing: ${partial.join(", ")}.`);
  els.note.textContent = parts.join(" ");
}

function render() {
  const m = DATA.metrics[state.metric];
  const tickers = chosenTickers();

  els.title.textContent = m.label;
  els.sub.textContent = state.view === "trend"
    ? `${m.unit}, FY${DATA.years[0]} to FY${DATA.years[DATA.years.length - 1]}`
    : `${m.unit}, FY${state.year}, companies from highest to lowest`;

  if (chart) { chart.destroy(); chart = null; }

  els.toggleTable.textContent = state.showTable ? "Show as chart" : "Show as table";
  els.chartBox.hidden = state.showTable;
  els.table.hidden = !state.showTable;

  if (state.showTable) {
    drawTable(m, tickers);
  } else {
    chart = state.view === "trend" ? drawTrend(m, tickers) : drawYear(m, tickers);
  }
  updateNote(m, tickers);
}


// ---------- start ----------
async function start() {
  try {
    const response = await fetch("data/metrics.json");
    if (!response.ok) throw new Error("missing");
    DATA = await response.json();
  } catch (error) {
    els.title.textContent = "No data file found";
    els.sub.textContent = "Run   python src\\export_dashboard_data.py   once, then refresh this page.";
    return;
  }
  chartDefaults();
  buildControls();
  render();
}

start();
