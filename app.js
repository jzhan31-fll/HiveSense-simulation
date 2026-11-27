"use strict";

const DEFAULTS = {
  temperature: 95,
  outdoor: 75,
  wind: 2.4,
  temperatureRange: [90, 100],
  windRange: [0, 5],
  conversionFactor: 9
};
const HISTORY_LIMIT = 30;
const SAMPLE_INTERVAL = 2000;
const $ = (id) => document.getElementById(id);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// A future hardware adapter can provide the same read() interface as this source.
class SimulatedSensorSource {
  constructor() {
    this.temperatureTarget = DEFAULTS.temperature;
    this.outdoorTarget = DEFAULTS.outdoor;
    this.windTarget = DEFAULTS.wind;
    this.temperature = this.temperatureTarget;
    this.outdoor = this.outdoorTarget;
    this.wind = this.windTarget;
    this.conversionFactor = DEFAULTS.conversionFactor;
  }

  read(advance = false) {
    if (advance) {
      this.outdoor = clamp(this.outdoor + (this.outdoorTarget - this.outdoor) * 0.3 + (Math.random() - 0.5) * 0.3, 30, 110);
      this.wind = clamp(this.wind + (this.windTarget - this.wind) * 0.3 + (Math.random() - 0.5) * 0.16, 0, this.conversionFactor * 5);
      // Illustrative per-sample coupling, not a measured relationship between wind and hive ventilation.
      const exchange = 0.005 + 0.04 * this.wind / (this.wind + 5);
      const setpointEffect = (this.temperatureTarget - this.temperature) * 0.15;
      const outdoorEffect = (this.outdoor - this.temperature) * exchange;
      this.temperature = clamp(this.temperature + setpointEffect + outdoorEffect + (Math.random() - 0.5) * 0.28, 30, 110);
    }
    // The simulated anemometer outputs 0–5 V; speed is voltage × the configured scale.
    const voltage = this.wind / this.conversionFactor;
    return { temperature: this.temperature, outdoor: Number(this.outdoor.toFixed(1)), voltage, wind: voltage * this.conversionFactor };
  }

  setTemperature(value) {
    this.temperatureTarget = this.temperature = value;
  }

  setOutdoor(value) {
    this.outdoorTarget = this.outdoor = value;
  }

  setWind(value) {
    this.windTarget = this.wind = value;
  }

  setConversionFactor(value) {
    this.conversionFactor = value;
    this.windTarget = clamp(this.windTarget, 0, value * 5);
    this.wind = clamp(this.wind, 0, value * 5);
  }
}

let source = new SimulatedSensorSource();
let ranges = { temperature: [...DEFAULTS.temperatureRange], wind: [...DEFAULTS.windRange] };
let running = true;
let manualWarning = false;
let history = [];

function createChart(canvas, color, fill, unit) {
  return new Chart(canvas, {
    type: "line",
    data: { labels: [], datasets: [{ data: [], borderColor: color, backgroundColor: fill, fill: true, tension: 0.35, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2 }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { intersect: false, mode: "index" },
      plugins: {
        legend: { display: false },
        tooltip: { displayColors: false, callbacks: { label: (context) => `${context.parsed.y.toFixed(1)} ${unit}` } }
      },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: "#718074", maxTicksLimit: 5, maxRotation: 0, font: { size: 10 } } },
        y: { grid: { color: "#e8eee6" }, border: { display: false, dash: [3, 3] }, ticks: { color: "#718074", maxTicksLimit: 4, font: { size: 10 }, padding: 8 } }
      }
    }
  });
}

const temperatureChart = createChart($("temperature-chart"), "#d3ad45", "rgba(224, 193, 103, 0.12)", "°F");
const windChart = createChart($("wind-chart"), "#7fa27d", "rgba(143, 180, 139, 0.13)", "m/s");

function assess(value, range, zeroIsFloor = false) {
  const [min, max] = range;
  if (value < min || value > max) return "critical";
  // The inner 10% at either boundary is a warning; zero is a natural airflow floor.
  const margin = (max - min) * 0.1;
  if ((!zeroIsFloor || min !== 0) && value <= min + margin || value >= max - margin) return "warning";
  return "normal";
}

function renderMetricStatus(id, state) {
  const element = $(id);
  element.className = `status-text ${state}`;
  const icon = state === "normal" ? "check" : "alert";
  const label = { normal: "Within range", warning: "Near a limit", critical: "Outside range" }[state];
  element.innerHTML = `<svg><use href="#i-${icon}"></use></svg> ${label}`;
}

function assessOutdoor(value) {
  if (value < 50) return { state: "warning", label: "Warning", title: "Below the demonstration range", message: "Outdoor temperature below 50°F may be too low for effective vaporization." };
  if (value < 86) return { state: "normal", label: "Suitable", title: "Within the demonstration range", message: "Outdoor temperature is within the reference range provided for this demonstration." };
  if (value < 92) return { state: "warning", label: "Caution", title: "Approaching the upper limit", message: "Outdoor temperature is approaching the upper limit of the demonstration range." };
  return { state: "critical", label: "Critical", title: "Above the upper limit", message: "Outdoor temperature of 92°F or higher may increase the risk of excessive vaporization." };
}

function renderTreatment(reading, windState) {
  const outdoor = reading.outdoor;
  const condition = assessOutdoor(outdoor);
  $("outdoor-value").textContent = outdoor.toFixed(1);
  $("outdoor-target").textContent = `${source.outdoorTarget.toFixed(1)} °F`;
  $("outdoor-status").className = `treatment-badge ${condition.state}`;
  $("outdoor-status").textContent = condition.label;
  $("outdoor-title").textContent = condition.title;
  $("outdoor-message").textContent = condition.message;
  $("treatment-wind-value").textContent = reading.wind.toFixed(1);
  $("treatment-wind-status").className = `treatment-badge ${windState}`;
  $("treatment-wind-status").textContent = { normal: "Within demonstration range", warning: "Near a demonstration limit", critical: "Outside demonstration range" }[windState];
  $("treatment-wind-message").textContent = {
    normal: "Airflow is within the adjustable demonstration range.",
    warning: "Airflow is near a limit of the adjustable demonstration range.",
    critical: "Airflow is outside the adjustable demonstration range."
  }[windState];

  // Illustrative offsets only: this is not a weather forecast.
  const forecast = [[-6, 2], [-5, 4], [-4, 8], [-7, 3], [-6, 1]]
    .map(([low, high]) => ({ low: outdoor + low, high: outdoor + high }));
  $("forecast-days").innerHTML = forecast.map((day, index) => {
    const state = day.high >= 92 ? "critical" : day.low < 50 || day.high >= 86 ? "warning" : "normal";
    return `<div class="forecast-day ${state}"><span>Day ${index + 1}</span><strong>${day.high.toFixed(1)}°F</strong><small>Low ${day.low.toFixed(1)}°F</small><span class="forecast-day-status">${{ normal: "In range", warning: "Caution", critical: "Critical" }[state]}</span></div>`;
  }).join("");
  const criticalDays = forecast.map((day, index) => day.high >= 92 ? index + 1 : null).filter((day) => day !== null);
  const coldDays = forecast.map((day, index) => day.low < 50 ? index + 1 : null).filter((day) => day !== null);
  const cautionDays = forecast.map((day, index) => day.high >= 86 && day.high < 92 ? index + 1 : null).filter((day) => day !== null);
  const spikeDays = forecast.map((day, index) => Number((day.high - outdoor).toFixed(1)) >= 8 ? index + 1 : null).filter((day) => day !== null);
  const alerts = [];
  if (criticalDays.length) alerts.push(`Critical high of 92°F or more on day ${criticalDays.join(", ")}.`);
  if (cautionDays.length) alerts.push(`High approaching the upper limit on day ${cautionDays.join(", ")}.`);
  if (coldDays.length) alerts.push(`Low below 50°F on day ${coldDays.join(", ")}.`);
  if (spikeDays.length) alerts.push(`Temperature spike on day ${spikeDays.join(", ")}: forecast high is at least 8°F above the current simulated temperature.`);
  $("forecast-alert").className = `forecast-alert ${criticalDays.length ? "critical" : alerts.length ? "warning" : "normal"}`;
  $("forecast-alert").textContent = alerts.join(" ") || "No forecast temperature alerts.";
}

function render() {
  const reading = source.read();
  const tempState = assess(reading.temperature, ranges.temperature);
  const windState = assess(reading.wind, ranges.wind, true);
  const severity = { normal: 0, warning: 1, critical: 2 };
  let state = severity[tempState] >= severity[windState] ? tempState : windState;
  if (manualWarning && state === "normal") state = "warning";

  $("temperature-value").textContent = $("chart-temp-value").textContent = reading.temperature.toFixed(1);
  $("wind-value").textContent = $("chart-wind-value").textContent = reading.wind.toFixed(1);
  $("model-internal").textContent = `${reading.temperature.toFixed(1)} °F`;
  $("model-outdoor").textContent = `${reading.outdoor.toFixed(1)} °F`;
  $("model-wind").textContent = `${reading.wind.toFixed(1)} m/s`;
  $("voltage-value").textContent = `${reading.voltage.toFixed(2)} V`;
  $("temperature-target").textContent = `${source.temperatureTarget.toFixed(1)} °F`;
  $("wind-target").textContent = `${source.windTarget.toFixed(1)} m/s`;
  renderMetricStatus("temperature-status", tempState);
  renderMetricStatus("wind-status", windState);
  renderTreatment(reading, windState);

  const messages = [];
  if (tempState !== "normal") messages.push(`Temperature is ${tempState === "critical" ? "outside" : "near the edge of"} its selected range.`);
  if (windState !== "normal") messages.push(`Airflow is ${windState === "critical" ? "outside" : "near the edge of"} its selected range.`);
  if (manualWarning) messages.push("Manual demonstration warning is active.");
  $("status-card").className = `card status-card ${state}`;
  $("overall-status").textContent = { normal: "Normal", warning: "Warning", critical: "Critical" }[state];
  $("status-title").textContent = { normal: "Conditions in range", warning: "Approaching a limit", critical: "Outside selected range" }[state];
  $("status-message").textContent = messages.join(" ") || "Temperature and airflow are within your selected ranges.";
  $("status-short").firstChild.textContent = { normal: "WITHIN RANGE ", warning: "CHECK CONDITIONS ", critical: "OUTSIDE RANGE " }[state];
  $("status-symbol").innerHTML = `<svg><use href="#i-${state === "normal" ? "check" : "alert"}"></use></svg>`;
}

function recordSample() {
  const reading = source.read();
  history.push({ time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }), ...reading });
  if (history.length > HISTORY_LIMIT) history.shift();
  for (const [chart, key] of [[temperatureChart, "temperature"], [windChart, "wind"]]) {
    chart.data.labels = history.map((sample) => sample.time);
    chart.data.datasets[0].data = history.map((sample) => Number(sample[key].toFixed(2)));
    chart.update();
  }
  render();
}

function updateRunningUI() {
  $("simulation-state").textContent = running ? "Simulation running" : "Simulation paused";
  $("chart-state").textContent = running ? "LIVE SIMULATION" : "SIMULATION PAUSED";
  $("quick-toggle").textContent = running ? "Pause simulation" : "Start simulation";
  $("toggle-simulation").innerHTML = `<svg><use href="#i-${running ? "pause" : "play"}"></use></svg><span>${running ? "Pause simulation" : "Start simulation"}</span>`;
}

const pages = {
  overview: ["Overview", "Hive overview", "Monitor simulated conditions during formic acid treatment."],
  treatment: ["Treatment monitoring", "Varroa treatment monitoring", "Review simulated outdoor conditions during formic acid treatment."],
  history: ["Sensor history", "Sensor history", "View simulated temperature and airflow trends."],
  controls: ["Simulation controls", "Simulation controls", "Change sensor readings and alert settings."],
  hardware: ["Hardware connection", "Hardware connection", "Explore the components in the physical prototype."]
};

function showPage() {
  const requested = location.hash.slice(1);
  const page = Object.prototype.hasOwnProperty.call(pages, requested) ? requested : "overview";
  for (const section of document.querySelectorAll("[data-page]")) section.hidden = section.id !== page;
  for (const link of document.querySelectorAll(".side-nav .nav-link")) {
    const active = link.getAttribute("href") === `#${page}`;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const [breadcrumb, title, description] = pages[page];
  $("page-breadcrumb").textContent = breadcrumb;
  $("page-title").textContent = title;
  $("page-description").textContent = description;
  document.title = `${title} — HiveSense`;
  if (page === "history") {
    temperatureChart.resize();
    windChart.resize();
  }
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", showPage);

$("temperature-input").addEventListener("input", (event) => {
  source.setTemperature(Number(event.target.value));
  recordSample();
});
$("outdoor-input").addEventListener("input", (event) => {
  source.setOutdoor(Number(event.target.value));
  recordSample();
});
$("wind-input").addEventListener("input", (event) => {
  source.setWind(Number(event.target.value));
  recordSample();
});
function toggleSimulation() {
  running = !running;
  updateRunningUI();
}
$("toggle-simulation").addEventListener("click", toggleSimulation);
$("quick-toggle").addEventListener("click", toggleSimulation);
$("trigger-warning").addEventListener("click", () => {
  manualWarning = !manualWarning;
  $("trigger-warning").setAttribute("aria-pressed", String(manualWarning));
  $("trigger-warning").querySelector("span").textContent = manualWarning ? "Clear warning" : "Trigger warning";
  render();
});
$("threshold-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const tempMin = Number($("temp-min").value);
  const tempMax = Number($("temp-max").value);
  const windMin = Number($("wind-min").value);
  const windMax = Number($("wind-max").value);
  const factor = Number($("conversion-factor").value);
  if (![tempMin, tempMax, windMin, windMax, factor].every(Number.isFinite) || tempMin >= tempMax || windMin < 0 || windMin >= windMax || factor < 0.1 || factor > 100) {
    $("threshold-error").textContent = "Enter valid ranges with minimums below maximums, and a conversion factor from 0.1 to 100.";
    return;
  }
  $("threshold-error").textContent = "";
  ranges = { temperature: [tempMin, tempMax], wind: [windMin, windMax] };
  source.setConversionFactor(factor);
  $("conversion-display").textContent = factor;
  $("wind-input").max = factor * 5;
  $("wind-max-label").textContent = `${factor * 5} m/s`;
  $("wind-input").value = source.windTarget;
  recordSample();
});
$("reset-simulation").addEventListener("click", () => {
  source = new SimulatedSensorSource();
  ranges = { temperature: [...DEFAULTS.temperatureRange], wind: [...DEFAULTS.windRange] };
  running = true;
  manualWarning = false;
  history = [];
  $("threshold-form").reset();
  $("threshold-error").textContent = "";
  $("temperature-input").value = DEFAULTS.temperature;
  $("outdoor-input").value = DEFAULTS.outdoor;
  $("wind-input").max = DEFAULTS.conversionFactor * 5;
  $("wind-max-label").textContent = `${DEFAULTS.conversionFactor * 5} m/s`;
  $("wind-input").value = DEFAULTS.wind;
  $("conversion-display").textContent = DEFAULTS.conversionFactor;
  $("trigger-warning").setAttribute("aria-pressed", "false");
  $("trigger-warning").querySelector("span").textContent = "Trigger warning";
  updateRunningUI();
  recordSample();
});

recordSample();
showPage();
setInterval(() => {
  if (running) {
    source.read(true);
    recordSample();
  }
}, SAMPLE_INTERVAL);
