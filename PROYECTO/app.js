/* =========================================================
   PetroMonitor — Lógica Principal, Gráficos SVG y Filtros
   100% Vanilla JavaScript (sin dependencias externas)
   ========================================================= */

(() => {
  const DATA = window.PETRO_DATA;
  if (!DATA) return;

  const SERIES_META = {
    gas93: { key: "gas93", label: "Bencina 93 / Reg.", color: "var(--color-93)", hex: "#f59e0b" },
    gas95: { key: "gas95", label: "Gasolina 95 / Est.", color: "var(--color-95)", hex: "#10b981" },
    gas97: { key: "gas97", label: "Bencina 97 / Prem.", color: "var(--color-97)", hex: "#38bdf8" },
    diesel: { key: "diesel", label: "Diésel", color: "var(--color-diesel)", hex: "#a78bfa" }
  };

  const RANGE_POINTS = {
    "1M": 5,
    "3M": 8,
    "6M": 14,
    "1A": DATA.TIMELINE_LABELS.length
  };

  // Estado central de la aplicación
  const state = {
    currency: "CLP", // 'CLP' | 'USD' | 'EUR'
    chileRegionId: "rm",
    selectedCountryId: "CL",
    regionFilter: "all",
    searchQuery: "",
    fuelFilter: "gas95",
    sortBy: "price-desc",
    range: "6M",
    activeSeries: {
      gas93: true,
      gas95: true,
      gas97: true,
      diesel: true
    },
    compareChile: false,
    compareGlobal: true,
    fx: { ...DATA.DEFAULT_FX },
    isLiveFx: false,
    hoverIndex: null
  };

  // Referencias DOM
  const els = {
    currencyBtns: document.querySelectorAll("[data-currency]"),
    refreshBtn: document.getElementById("refreshBtn"),
    refreshIcon: document.getElementById("refreshIcon"),
    syncText: document.getElementById("syncText"),
    themeToggle: document.getElementById("themeToggle"),
    themeIconSun: document.getElementById("themeIconSun"),
    themeIconMoon: document.getElementById("themeIconMoon"),

    kpiGlobalGas: document.getElementById("kpiGlobalGas"),
    kpiGlobalDiesel: document.getElementById("kpiGlobalDiesel"),
    kpiUsdClp: document.getElementById("kpiUsdClp"),
    kpiFxSource: document.getElementById("kpiFxSource"),
    kpiCheapest: document.getElementById("kpiCheapest"),
    kpiExpensive: document.getElementById("kpiExpensive"),

    chileRegionSelect: document.getElementById("chileRegionSelect"),
    chileCardsGrid: document.getElementById("chileCardsGrid"),

    countrySearch: document.getElementById("countrySearch"),
    countrySelect: document.getElementById("countrySelect"),
    fuelFilter: document.getElementById("fuelFilter"),
    sortFilter: document.getElementById("sortFilter"),
    regionPills: document.getElementById("regionPills"),

    activeCountryName: document.getElementById("activeCountryName"),
    activeCountryRegion: document.getElementById("activeCountryRegion"),
    chartSubtitle: document.getElementById("chartSubtitle"),
    timeframeControl: document.getElementById("timeframeControl"),
    seriesToggles: document.getElementById("seriesToggles"),
    compareChileToggle: document.getElementById("compareChileToggle"),
    compareGlobalToggle: document.getElementById("compareGlobalToggle"),

    lineChartWrap: document.getElementById("lineChartWrap"),
    fluctuationChart: document.getElementById("fluctuationChart"),
    chartTooltip: document.getElementById("chartTooltip"),
    chartStatsStrip: document.getElementById("chartStatsStrip"),

    barChartList: document.getElementById("barChartList"),
    barUnitBadge: document.getElementById("barUnitBadge"),

    countriesTableBody: document.getElementById("countriesTableBody"),
    filteredCount: document.getElementById("filteredCount"),
    emptyState: document.getElementById("emptyState"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    lastUpdatedNote: document.getElementById("lastUpdatedNote")
  };

  /* ---------------- Utilidades de Conversión y Formato ---------------- */

  function getChileRegion() {
    return DATA.CHILE_REGIONS.find((r) => r.id === state.chileRegionId) || DATA.CHILE_REGIONS[0];
  }

  function getChileOffsetClp(fuelKey, region) {
    if (fuelKey === "gas93") return region.offset93;
    if (fuelKey === "gas95") return region.offset95;
    if (fuelKey === "gas97") return region.offset97;
    return region.offsetDiesel;
  }

  // Convierte un valor desde USD/L a la moneda seleccionada
  function fromUsd(usdVal) {
    if (state.currency === "USD") return usdVal;
    if (state.currency === "EUR") return usdVal * state.fx.USD_EUR;
    return usdVal * state.fx.USD_CLP;
  }

  // Convierte un valor desde CLP/L a la moneda seleccionada
  function fromClp(clpVal) {
    if (state.currency === "CLP") return clpVal;
    const usdVal = clpVal / state.fx.USD_CLP;
    if (state.currency === "USD") return usdVal;
    return usdVal * state.fx.USD_EUR;
  }

  // Obtiene el precio actual de un país y combustible en la moneda activa
  function getCountryPrice(country, fuelKey) {
    if (country.isChile) {
      const series = DATA.CHILE_CLP_HISTORY[fuelKey];
      const baseClp = series[series.length - 1];
      const regOffset = getChileOffsetClp(fuelKey, getChileRegion());
      return fromClp(baseClp + regOffset);
    }
    return fromUsd(country.usd[fuelKey]);
  }

  // Obtiene la serie histórica completa (27 puntos) de un país en la moneda activa
  function getCountrySeries(country, fuelKey) {
    if (country.isChile) {
      const regOffset = getChileOffsetClp(fuelKey, getChileRegion());
      return DATA.CHILE_CLP_HISTORY[fuelKey].map((v) => fromClp(v + regOffset));
    }
    return country.historyUsd[fuelKey].map((v) => fromUsd(v));
  }

  function formatPrice(val, withUnit = false) {
    if (state.currency === "CLP") {
      const decimals = val < 100 ? 1 : 0;
      const formatted = new Intl.NumberFormat("es-CL", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      }).format(val);
      return withUnit ? `$${formatted} CLP/L` : `$${formatted}`;
    }

    const decimals = val < 0.1 ? 3 : 2;
    const formatted = new Intl.NumberFormat("es-CL", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    }).format(val);

    if (state.currency === "USD") return withUnit ? `US$ ${formatted}/L` : `US$ ${formatted}`;
    return withUnit ? `€ ${formatted}/L` : `€ ${formatted}`;
  }

  function formatUnitLabel() {
    if (state.currency === "CLP") return "CLP / Litro";
    if (state.currency === "USD") return "USD / Litro";
    return "EUR / Litro";
  }

  function formatDeltaPct(pct) {
    const sign = pct > 0 ? "+" : "";
    return `${sign}${pct.toFixed(2).replace(".", ",")}%`;
  }

  function deltaClass(pct) {
    if (pct < -0.05) return "down";
    if (pct > 0.05) return "up";
    return "neutral";
  }

  function normalizeText(str) {
    return str
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  /* ---------------- Inicialización de Selectores ---------------- */

  function populateSelects() {
    // Regiones de Chile
    els.chileRegionSelect.innerHTML = DATA.CHILE_REGIONS.map(
      (r) => `<option value="${r.id}">${r.name}</option>`
    ).join("");
    els.chileRegionSelect.value = state.chileRegionId;

    // Selector de país en gráfico
    els.countrySelect.innerHTML = DATA.COUNTRIES.map(
      (c) => `<option value="${c.id}">${c.name} (${c.region})</option>`
    ).join("");
    els.countrySelect.value = state.selectedCountryId;
  }

  /* ---------------- Renderizado: KPIs Macro ---------------- */

  function renderMacroStrip() {
    const globalGas = fromUsd(1.47);
    const globalDiesel = fromUsd(1.58);

    els.kpiGlobalGas.textContent = formatPrice(globalGas, true);
    els.kpiGlobalDiesel.textContent = formatPrice(globalDiesel, true);

    const clpFmt = new Intl.NumberFormat("es-CL", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }).format(state.fx.USD_CLP);
    els.kpiUsdClp.textContent = `$${clpFmt}`;
    els.kpiFxSource.textContent = state.fx.source;
    els.kpiFxSource.className = `delta-pill ${state.isLiveFx ? "down" : "neutral"}`;

    const libya = DATA.COUNTRIES.find((c) => c.id === "LY");
    const hk = DATA.COUNTRIES.find((c) => c.id === "HK");
    if (libya) els.kpiCheapest.textContent = `Libia: ${formatPrice(getCountryPrice(libya, "gas95"), true)}`;
    if (hk) els.kpiExpensive.textContent = `Hong Kong: ${formatPrice(getCountryPrice(hk, "gas95"), true)}`;
  }

  /* ---------------- Renderizado: Panel Chile ---------------- */

  function renderChileSpotlight() {
    const chile = DATA.COUNTRIES.find((c) => c.isChile);
    const region = getChileRegion();

    const cards = [
      { key: "gas93", title: "Bencina 93 Octanos", dot: "f93", enap: -33.5 },
      { key: "gas95", title: "Bencina 95 Octanos", dot: "f95", enap: -33.5 },
      { key: "gas97", title: "Bencina 97 Octanos", dot: "f97", enap: -33.5 },
      { key: "diesel", title: "Diésel (Petróleo)", dot: "fdiesel", enap: 0 }
    ];

    els.chileCardsGrid.innerHTML = cards
      .map((item) => {
        const series = DATA.CHILE_CLP_HISTORY[item.key];
        const currentClp = series[series.length - 1] + getChileOffsetClp(item.key, region);
        const prevClp = series[series.length - 2] + getChileOffsetClp(item.key, region);
        const pct = ((currentClp - prevClp) / prevClp) * 100;
        const displayPrice = fromClp(currentClp);

        const enapText =
          item.enap === 0
            ? "ENAP: Sin variación"
            : `ENAP: ${item.enap.toFixed(1).replace(".", ",")} CLP`;

        const pillCls = item.enap < 0 ? "down" : item.enap > 0 ? "up" : "neutral";
        const pillText = item.enap === 0 ? "0,0%" : formatDeltaPct(pct);

        return `
          <article class="fuel-card">
            <div class="fuel-card-top">
              <span class="fuel-name"><span class="fuel-dot ${item.dot}"></span>${item.title}</span>
              <span class="delta-pill ${pillCls}">${pillText}</span>
            </div>
            <div class="fuel-price-main tabular">${formatPrice(displayPrice)}</div>
            <div class="fuel-price-sub">
              <span>${enapText}</span>
              <span class="tabular">${formatUnitLabel()}</span>
            </div>
          </article>
        `;
      })
      .join("");
  }

  /* ---------------- Filtrado y Ordenamiento de Países ---------------- */

  function getFilteredCountries() {
    const query = normalizeText(state.searchQuery.trim());
    const fuel = state.fuelFilter;

    const list = DATA.COUNTRIES.filter((c) => {
      const matchRegion = state.regionFilter === "all" || c.region === state.regionFilter;
      const matchSearch =
        !query ||
        normalizeText(c.name).includes(query) ||
        normalizeText(c.region).includes(query) ||
        normalizeText(c.note).includes(query);
      return matchRegion && matchSearch;
    });

    list.sort((a, b) => {
      if (state.sortBy === "name-asc") return a.name.localeCompare(b.name, "es");
      if (state.sortBy === "delta-desc") return b.weeklyDeltaPct - a.weeklyDeltaPct;
      if (state.sortBy === "delta-asc") return a.weeklyDeltaPct - b.weeklyDeltaPct;

      const pa = getCountryPrice(a, fuel);
      const pb = getCountryPrice(b, fuel);
      return state.sortBy === "price-asc" ? pa - pb : pb - pa;
    });

    return list;
  }

  /* ---------------- Renderizado: Toggles de Series ---------------- */

  function renderSeriesToggles() {
    els.seriesToggles.innerHTML = Object.values(SERIES_META)
      .map((s) => {
        const active = state.activeSeries[s.key];
        return `
          <button type="button" class="series-chip ${active ? "active" : ""}" data-series="${s.key}">
            <span class="dot" style="background:${s.hex}; opacity:${active ? 1 : 0.35}"></span>
            <span>${s.label}</span>
          </button>
        `;
      })
      .join("");

    els.seriesToggles.querySelectorAll("[data-series]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-series");
        const activeCount = Object.values(state.activeSeries).filter(Boolean).length;
        // Evitar desactivar todas las series a la vez
        if (state.activeSeries[key] && activeCount <= 1) return;
        state.activeSeries[key] = !state.activeSeries[key];
        renderSeriesToggles();
        renderMainChart();
      });
    });
  }

  /* ---------------- Renderizado: Gráfico SVG Interactivo ---------------- */

  function buildSmoothPath(points) {
    if (points.length === 0) return "";
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const midX = (p0.x + p1.x) / 2;
      d += ` C ${midX.toFixed(2)} ${p0.y.toFixed(2)}, ${midX.toFixed(2)} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
    }
    return d;
  }

  function renderMainChart() {
    const country = DATA.COUNTRIES.find((c) => c.id === state.selectedCountryId) || DATA.COUNTRIES[0];
    const chile = DATA.COUNTRIES.find((c) => c.isChile);
    const pointCount = RANGE_POINTS[state.range] || 14;
    const totalLen = DATA.TIMELINE_LABELS.length;
    const startIdx = totalLen - pointCount;
    const labels = DATA.TIMELINE_LABELS.slice(startIdx);

    els.activeCountryName.textContent = country.isChile
      ? `${country.name} (${getChileRegion().id === "rm" ? "Promedio Nacional" : getChileRegion().name})`
      : country.name;
    els.activeCountryRegion.textContent = country.region;
    els.chartSubtitle.textContent = `${country.note} · Expresado en ${formatUnitLabel()}`;

    // Construir datasets visibles
    const datasets = [];
    Object.values(SERIES_META).forEach((meta) => {
      if (state.activeSeries[meta.key]) {
        const fullSeries = getCountrySeries(country, meta.key);
        datasets.push({
          id: meta.key,
          label: meta.label,
          hex: meta.hex,
          dashed: false,
          values: fullSeries.slice(startIdx)
        });
      }
    });

    // Comparar con Chile (si otro país está seleccionado)
    if (state.compareChile && !country.isChile) {
      const chileSeries = getCountrySeries(chile, state.fuelFilter).slice(startIdx);
      datasets.push({
        id: "ref-chile",
        label: `Chile (${SERIES_META[state.fuelFilter].label})`,
        hex: "#fb7185",
        dashed: true,
        values: chileSeries
      });
    }

    // Comparar con Promedio Mundial
    if (state.compareGlobal) {
      const globalKey = state.fuelFilter === "diesel" ? "diesel" : "gas95";
      const globalSeries = DATA.GLOBAL_AVG_USD_HISTORY[globalKey]
        .slice(startIdx)
        .map((v) => fromUsd(v));
      datasets.push({
        id: "ref-global",
        label: globalKey === "diesel" ? "Promedio Mundial Diésel" : "Promedio Mundial Gasolina",
        hex: "#94a3b8",
        dashed: true,
        values: globalSeries
      });
    }

    // Calcular dominio Y
    const allValues = datasets.flatMap((d) => d.values);
    let minY = Math.min(...allValues);
    let maxY = Math.max(...allValues);
    if (Math.abs(maxY - minY) < 1e-6) {
      minY *= 0.95;
      maxY *= 1.05;
    } else {
      const pad = (maxY - minY) * 0.14;
      minY = Math.max(0, minY - pad);
      maxY = maxY + pad;
    }

    const W = 840;
    const H = 340;
    const margin = { top: 20, right: 24, bottom: 36, left: 72 };
    const plotW = W - margin.left - margin.right;
    const plotH = H - margin.top - margin.bottom;

    const getX = (idx) => {
      if (labels.length <= 1) return margin.left + plotW / 2;
      return margin.left + (idx / (labels.length - 1)) * plotW;
    };

    const getY = (val) => {
      return margin.top + plotH - ((val - minY) / (maxY - minY)) * plotH;
    };

    let svgHtml = `<defs>`;
    datasets.forEach((ds) => {
      if (!ds.dashed) {
        svgHtml += `
          <linearGradient id="grad-${ds.id}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${ds.hex}" stop-opacity="0.22" />
            <stop offset="100%" stop-color="${ds.hex}" stop-opacity="0.0" />
          </linearGradient>
        `;
      }
    });
    svgHtml += `</defs>`;

    // Gridlines horizontales y etiquetas eje Y
    const yTicks = 5;
    for (let t = 0; t <= yTicks; t++) {
      const ratio = t / yTicks;
      const val = minY + (maxY - minY) * (1 - ratio);
      const y = margin.top + plotH * ratio;
      svgHtml += `<line class="chart-grid-line" x1="${margin.left}" y1="${y.toFixed(1)}" x2="${W - margin.right}" y2="${y.toFixed(1)}" />`;
      svgHtml += `<text class="chart-axis-text" x="${margin.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end">${formatPrice(val)}</text>`;
    }

    // Etiquetas eje X (máx 6-7 etiquetas espaciadas)
    const xStep = Math.max(1, Math.floor((labels.length - 1) / 6));
    labels.forEach((lbl, idx) => {
      if (idx % xStep === 0 || idx === labels.length - 1) {
        const x = getX(idx);
        svgHtml += `<text class="chart-axis-text" x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle">${lbl}</text>`;
      }
    });

    // Área sutil solo para la serie principal del filtro si está activa
    const primaryDs = datasets.find((d) => d.id === state.fuelFilter) || datasets[0];
    if (primaryDs && !primaryDs.dashed) {
      const pts = primaryDs.values.map((v, i) => ({ x: getX(i), y: getY(v) }));
      const linePath = buildSmoothPath(pts);
      const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(2)} ${(margin.top + plotH).toFixed(2)} L ${pts[0].x.toFixed(2)} ${(margin.top + plotH).toFixed(2)} Z`;
      svgHtml += `<path d="${areaPath}" fill="url(#grad-${primaryDs.id})" />`;
    }

    // Líneas de cada dataset
    datasets.forEach((ds) => {
      const pts = ds.values.map((v, i) => ({ x: getX(i), y: getY(v) }));
      const pathD = buildSmoothPath(pts);
      svgHtml += `<path class="chart-line ${ds.dashed ? "dashed" : ""}" d="${pathD}" stroke="${ds.hex}" />`;

      // Punto final destacado
      const last = pts[pts.length - 1];
      svgHtml += `<circle cx="${last.x.toFixed(2)}" cy="${last.y.toFixed(2)}" r="4" fill="${ds.hex}" stroke="var(--bg-surface)" stroke-width="1.5" />`;
    });

    // Elementos de Crosshair (actualizados al hacer hover)
    svgHtml += `<line id="chartCrosshair" class="chart-crosshair hidden" x1="0" y1="${margin.top}" x2="0" y2="${margin.top + plotH}" />`;
    svgHtml += `<g id="chartHoverDots"></g>`;

    // Rectángulo invisible para capturar eventos de mouse/touch con precisión
    svgHtml += `<rect id="chartHitbox" x="${margin.left}" y="${margin.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor: crosshair;" />`;

    els.fluctuationChart.innerHTML = svgHtml;

    // Vincular interactividad de hover
    const hitbox = document.getElementById("chartHitbox");
    const crosshair = document.getElementById("chartCrosshair");
    const hoverDots = document.getElementById("chartHoverDots");

    function updateHover(clientX) {
      const rect = els.fluctuationChart.getBoundingClientRect();
      if (!rect.width) return;
      const svgX = ((clientX - rect.left) / rect.width) * W;
      const clampedX = Math.max(margin.left, Math.min(W - margin.right, svgX));
      const ratio = (clampedX - margin.left) / plotW;
      const idx = Math.round(ratio * (labels.length - 1));

      const xPos = getX(idx);
      crosshair.setAttribute("x1", xPos.toFixed(2));
      crosshair.setAttribute("x2", xPos.toFixed(2));
      crosshair.classList.remove("hidden");

      hoverDots.innerHTML = datasets
        .map((ds) => {
          const yPos = getY(ds.values[idx]);
          return `<circle cx="${xPos.toFixed(2)}" cy="${yPos.toFixed(2)}" r="5" fill="${ds.hex}" stroke="#ffffff" stroke-width="2" />`;
        })
        .join("");

      // Contenido Tooltip
      els.chartTooltip.innerHTML = `
        <div class="tooltip-date">${labels[idx]}</div>
        ${datasets
          .map(
            (ds) => `
          <div class="tooltip-row">
            <span class="tooltip-label"><span class="tooltip-swatch" style="background:${ds.hex}"></span>${ds.label}</span>
            <span class="tooltip-val">${formatPrice(ds.values[idx])}</span>
          </div>
        `
          )
          .join("")}
      `;
      els.chartTooltip.classList.remove("hidden");

      // Posicionar Tooltip evitando desbordes laterales
      const wrapRect = els.lineChartWrap.getBoundingClientRect();
      const pxX = (xPos / W) * wrapRect.width;
      const tipW = els.chartTooltip.offsetWidth || 195;
      const leftPos = pxX + tipW + 24 > wrapRect.width ? Math.max(8, pxX - tipW - 14) : pxX + 14;
      els.chartTooltip.style.left = `${leftPos}px`;
    }

    function clearHover() {
      crosshair.classList.add("hidden");
      hoverDots.innerHTML = "";
      els.chartTooltip.classList.add("hidden");
    }

    hitbox.addEventListener("mousemove", (e) => updateHover(e.clientX));
    hitbox.addEventListener("mouseleave", clearHover);
    hitbox.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches && e.touches[0]) {
          updateHover(e.touches[0].clientX);
        }
      },
      { passive: true }
    );
    hitbox.addEventListener("touchend", clearHover);

    // Estadísticas del período para el combustible principal
    const statSeries =
      (datasets.find((d) => d.id === state.fuelFilter) || datasets[0])?.values || [];
    if (statSeries.length > 0) {
      const minVal = Math.min(...statSeries);
      const maxVal = Math.max(...statSeries);
      const avgVal = statSeries.reduce((acc, v) => acc + v, 0) / statSeries.length;
      const firstVal = statSeries[0];
      const lastVal = statSeries[statSeries.length - 1];
      const periodPct = ((lastVal - firstVal) / firstVal) * 100;
      const cls = deltaClass(periodPct);

      els.chartStatsStrip.innerHTML = `
        <div class="stat-box">
          <span>Mínimo (${state.range})</span>
          <strong>${formatPrice(minVal)}</strong>
        </div>
        <div class="stat-box">
          <span>Máximo (${state.range})</span>
          <strong>${formatPrice(maxVal)}</strong>
        </div>
        <div class="stat-box">
          <span>Promedio Período</span>
          <strong>${formatPrice(avgVal)}</strong>
        </div>
        <div class="stat-box">
          <span>Variación (${state.range})</span>
          <strong style="color: var(--${cls}-fg)">${formatDeltaPct(periodPct)}</strong>
        </div>
      `;
    }
  }

  /* ---------------- Renderizado: Gráfico Comparativo de Barras ---------------- */

  function renderBarChart(filteredCountries) {
    els.barUnitBadge.textContent = formatUnitLabel();

    if (filteredCountries.length === 0) {
      els.barChartList.innerHTML = `<p style="color:var(--text-muted);font-size:0.85rem;">Sin datos para comparar con el filtro actual.</p>`;
      return;
    }

    const gasKey = state.fuelFilter === "diesel" ? "gas95" : state.fuelFilter;
    const maxVal = Math.max(
      ...filteredCountries.flatMap((c) => [
        getCountryPrice(c, gasKey),
        getCountryPrice(c, "diesel")
      ]),
      0.01
    );

    els.barChartList.innerHTML = filteredCountries
      .map((c) => {
        const gPrice = getCountryPrice(c, gasKey);
        const dPrice = getCountryPrice(c, "diesel");
        const gPct = Math.max(2, (gPrice / maxVal) * 100);
        const dPct = Math.max(2, (dPrice / maxVal) * 100);
        const selected = c.id === state.selectedCountryId;

        return `
          <div class="bar-item ${selected ? "selected" : ""}" data-select-country="${c.id}" title="Clic para ver fluctuación de ${c.name}">
            <div class="bar-item-head">
              <span class="bar-item-name">
                <span class="country-code">${c.id}</span>
                <span>${c.name}</span>
              </span>
              <span class="bar-item-values">${formatPrice(gPrice)} · ${formatPrice(dPrice)}</span>
            </div>
            <div class="bar-tracks">
              <div class="bar-track"><div class="bar-fill gas" style="width:${gPct.toFixed(1)}%"></div></div>
              <div class="bar-track"><div class="bar-fill diesel" style="width:${dPct.toFixed(1)}%"></div></div>
            </div>
          </div>
        `;
      })
      .join("");

    els.barChartList.querySelectorAll("[data-select-country]").forEach((el) => {
      el.addEventListener("click", () => {
        selectCountry(el.getAttribute("data-select-country"));
      });
    });
  }

  /* ---------------- Renderizado: Tabla de Países con Sparklines ---------------- */

  function buildSparklineSvg(values, deltaPct) {
    const slice = values.slice(-14); // últimos 6 meses
    const min = Math.min(...slice);
    const max = Math.max(...slice);
    const span = max - min || 1;
    const w = 84;
    const h = 26;
    const pad = 3;

    const pts = slice
      .map((v, i) => {
        const x = (i / (slice.length - 1)) * w;
        const y = h - pad - ((v - min) / span) * (h - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

    const color = deltaPct < -0.05 ? "var(--down-fg)" : deltaPct > 0.05 ? "var(--up-fg)" : "var(--accent-primary)";
    return `<svg class="sparkline-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="${pts}" /></svg>`;
  }

  function renderTable(filteredCountries) {
    els.filteredCount.textContent = `${filteredCountries.length} ${filteredCountries.length === 1 ? "país" : "países"}`;

    if (filteredCountries.length === 0) {
      els.countriesTableBody.innerHTML = "";
      els.emptyState.classList.remove("hidden");
      return;
    }

    els.emptyState.classList.add("hidden");

    els.countriesTableBody.innerHTML = filteredCountries
      .map((c) => {
        const p93 = formatPrice(getCountryPrice(c, "gas93"));
        const p95 = formatPrice(getCountryPrice(c, "gas95"));
        const p97 = formatPrice(getCountryPrice(c, "gas97"));
        const pDiesel = formatPrice(getCountryPrice(c, "diesel"));
        const dCls = deltaClass(c.weeklyDeltaPct);
        const spark = buildSparklineSvg(getCountrySeries(c, state.fuelFilter), c.weeklyDeltaPct);
        const isSel = c.id === state.selectedCountryId;

        return `
          <tr class="${isSel ? "is-selected" : ""}" data-row-country="${c.id}">
            <td>
              <div class="country-cell">
                <span class="country-code">${c.id}</span>
                <div>
                  <span class="country-title">${c.name}</span>
                  <span class="country-note">${c.note}</span>
                </div>
              </div>
            </td>
            <td><span class="region-chip">${c.region}</span></td>
            <td class="num">${p93}</td>
            <td class="num"><strong>${p95}</strong></td>
            <td class="num">${p97}</td>
            <td class="num">${pDiesel}</td>
            <td class="num"><span class="delta-pill ${dCls}">${formatDeltaPct(c.weeklyDeltaPct)}</span></td>
            <td>${spark}</td>
            <td class="action-col">
              <button type="button" class="btn-inspect" data-inspect="${c.id}">
                ${isSel ? "Activo" : "Ver gráfico"}
              </button>
            </td>
          </tr>
        `;
      })
      .join("");

    els.countriesTableBody.querySelectorAll("[data-row-country]").forEach((row) => {
      row.addEventListener("click", () => {
        const id = row.getAttribute("data-row-country");
        selectCountry(id, true);
      });
    });
  }

  /* ---------------- Selección de País y Render Global ---------------- */

  function selectCountry(countryId, scrollToChart = false) {
    state.selectedCountryId = countryId;
    els.countrySelect.value = countryId;

    // Si el usuario selecciona otro país distinto a Chile, habilitar opción comparar con Chile
    const isChile = countryId === "CL";
    els.compareChileToggle.disabled = isChile;
    if (isChile) {
      els.compareChileToggle.checked = false;
      state.compareChile = false;
    }

    renderAll();

    if (scrollToChart && window.innerWidth < 1024) {
      document.getElementById("mainChartTitle").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function renderAll() {
    const filtered = getFilteredCountries();
    renderMacroStrip();
    renderChileSpotlight();
    renderMainChart();
    renderBarChart(filtered);
    renderTable(filtered);
  }

  /* ---------------- Sincronización de Tipo de Cambio en Vivo ---------------- */

  async function fetchWithTimeout(url, ms = 3500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      const res = await fetch(url, { method: "GET", mode: "cors", signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function syncLiveRates() {
    els.refreshIcon.classList.add("spinning");
    els.syncText.textContent = "Sincronizando...";

    let updatedClp = false;
    let updatedEur = false;

    try {
      const mindicador = await fetchWithTimeout("https://mindicador.cl/api/dolar");
      if (mindicador && Array.isArray(mindicador.serie) && mindicador.serie[0]?.valor) {
        state.fx.USD_CLP = Number(mindicador.serie[0].valor);
        state.fx.source = "En vivo · mindicador.cl";
        updatedClp = true;
      }
    } catch (_) {
      // Fallback silencioso
    }

    try {
      const erData = await fetchWithTimeout("https://open.er-api.com/v6/latest/USD");
      if (erData && erData.rates) {
        if (erData.rates.EUR) {
          state.fx.USD_EUR = Number(erData.rates.EUR);
          updatedEur = true;
        }
        if (!updatedClp && erData.rates.CLP) {
          state.fx.USD_CLP = Number(erData.rates.CLP);
          state.fx.source = "En vivo · open.er-api";
          updatedClp = true;
        }
      }
    } catch (_) {
      // Fallback silencioso
    }

    state.isLiveFx = updatedClp || updatedEur;
    const now = new Date();
    const timeStr = now.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });

    els.syncText.textContent = state.isLiveFx ? `En vivo · ${timeStr}` : "Base Dic 2026";
    els.lastUpdatedNote.textContent = state.isLiveFx
      ? `Última sincronización FX: ${now.toLocaleDateString("es-CL")} ${timeStr} · Índices combustibles Dic 2026`
      : "Última actualización referencial: 05/12/2026 (modo local)";

    els.refreshIcon.classList.remove("spinning");
    renderAll();
  }

  /* ---------------- Tema Claro / Oscuro ---------------- */

  function initTheme() {
    let saved = "dark";
    try {
      saved = localStorage.getItem("petromonitor_theme") || "dark";
    } catch (_) {}
    applyTheme(saved);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    if (theme === "light") {
      els.themeIconSun.classList.add("hidden");
      els.themeIconMoon.classList.remove("hidden");
    } else {
      els.themeIconSun.classList.remove("hidden");
      els.themeIconMoon.classList.add("hidden");
    }
    try {
      localStorage.setItem("petromonitor_theme", theme);
    } catch (_) {}
  }

  /* ---------------- Listeners de Eventos ---------------- */

  function bindEvents() {
    // Moneda
    els.currencyBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.currency = btn.getAttribute("data-currency");
        els.currencyBtns.forEach((b) => b.classList.toggle("active", b === btn));
        renderAll();
      });
    });

    // Botón actualizar
    els.refreshBtn.addEventListener("click", syncLiveRates);

    // Tema
    els.themeToggle.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      applyTheme(current === "dark" ? "light" : "dark");
    });

    // Región de Chile
    els.chileRegionSelect.addEventListener("change", (e) => {
      state.chileRegionId = e.target.value;
      renderAll();
    });

    // Búsqueda por país
    els.countrySearch.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      const filtered = getFilteredCountries();
      renderBarChart(filtered);
      renderTable(filtered);
    });

    // Selector de país en gráfico
    els.countrySelect.addEventListener("change", (e) => {
      selectCountry(e.target.value);
    });

    // Filtro combustible principal
    els.fuelFilter.addEventListener("change", (e) => {
      state.fuelFilter = e.target.value;
      renderAll();
    });

    // Ordenamiento tabla
    els.sortFilter.addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      const filtered = getFilteredCountries();
      renderBarChart(filtered);
      renderTable(filtered);
    });

    // Pills de región geográfica
    els.regionPills.querySelectorAll("[data-region]").forEach((pill) => {
      pill.addEventListener("click", () => {
        state.regionFilter = pill.getAttribute("data-region");
        els.regionPills.querySelectorAll(".pill").forEach((p) => p.classList.toggle("active", p === pill));
        const filtered = getFilteredCountries();
        renderBarChart(filtered);
        renderTable(filtered);
      });
    });

    // Período de tiempo gráfico (1M, 3M, 6M, 1A)
    els.timeframeControl.querySelectorAll("[data-range]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.range = btn.getAttribute("data-range");
        els.timeframeControl.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderMainChart();
      });
    });

    // Toggles de comparación
    els.compareChileToggle.addEventListener("change", (e) => {
      state.compareChile = e.target.checked;
      renderMainChart();
    });

    els.compareGlobalToggle.addEventListener("change", (e) => {
      state.compareGlobal = e.target.checked;
      renderMainChart();
    });

    // Restablecer filtros
    els.resetFiltersBtn.addEventListener("click", () => {
      state.searchQuery = "";
      state.regionFilter = "all";
      els.countrySearch.value = "";
      els.regionPills.querySelectorAll(".pill").forEach((p) => {
        p.classList.toggle("active", p.getAttribute("data-region") === "all");
      });
      renderAll();
    });
  }

  /* ---------------- Arranque ---------------- */

  function init() {
    initTheme();
    populateSelects();
    renderSeriesToggles();
    els.compareChileToggle.disabled = state.selectedCountryId === "CL";
    bindEvents();
    renderAll();
    // Intento no bloqueante de sincronización de divisas en vivo
    syncLiveRates();
  }

  init();
})();
