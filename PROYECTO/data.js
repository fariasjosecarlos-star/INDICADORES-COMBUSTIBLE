/* =========================================================
   PetroMonitor — Base de Datos Referencial (Dic 2026)
   Fuentes referenciales: ENAP / CNE Chile, GlobalPetrolPrices,
   TradingEconomics, Banco Central de Chile.
   ========================================================= */

window.PETRO_DATA = (() => {
  // 24 puntos temporales quincenales/semanales (últimos 12 meses hasta 03 Dic 2026)
  const TIMELINE_LABELS = [
    "15 Dic 25", "02 Ene 26", "16 Ene 26", "30 Ene 26",
    "13 Feb 26", "27 Feb 26", "13 Mar 26", "27 Mar 26",
    "10 Abr 26", "24 Abr 26", "08 May 26", "22 May 26",
    "05 Jun 26", "19 Jun 26", "03 Jul 26", "17 Jul 26",
    "31 Jul 26", "14 Ago 26", "28 Ago 26", "11 Sep 26",
    "25 Sep 26", "09 Oct 26", "23 Oct 26", "06 Nov 26",
    "19 Nov 26", "26 Nov 26", "03 Dic 26"
  ];

  // Regiones de Chile: diferencia promedio en CLP/L respecto al promedio RM
  const CHILE_REGIONS = [
    { id: "rm", name: "Región Metropolitana (Promedio Nacional)", offset93: 0, offset95: 0, offset97: 0, offsetDiesel: 0 },
    { id: "valpo", name: "Valparaíso", offset93: 12, offset95: 14, offset97: 15, offsetDiesel: 11 },
    { id: "antof", name: "Antofagasta", offset93: 48, offset95: 50, offset97: 54, offsetDiesel: 42 },
    { id: "coq", name: "Coquimbo", offset93: 32, offset95: 34, offset97: 36, offsetDiesel: 28 },
    { id: "ohiggins", name: "O'Higgins", offset93: 8, offset95: 9, offset97: 11, offsetDiesel: 7 },
    { id: "biobio", name: "Biobío", offset93: 15, offset95: 17, offset97: 18, offsetDiesel: 14 },
    { id: "araucania", name: "La Araucanía", offset93: 29, offset95: 31, offset97: 33, offsetDiesel: 26 },
    { id: "loslagos", name: "Los Lagos", offset93: 38, offset95: 40, offset97: 42, offsetDiesel: 34 },
    { id: "aysen", name: "Aysén", offset93: 112, offset95: 115, offset97: 120, offsetDiesel: 98 },
    { id: "magallanes", name: "Magallanes", offset93: 54, offset95: 58, offset97: 62, offsetDiesel: 48 }
  ];

  // Serie histórica exacta de Chile en CLP/L (27 puntos alineados a TIMELINE_LABELS)
  // Refleja la estabilización y la baja reciente ENAP del 03 Dic 2026 (-$33,5 en gasolinas, $0 en diésel)
  const CHILE_CLP_HISTORY = {
    gas93: [
      1385, 1392, 1404, 1418, 1430, 1445, 1462, 1478,
      1495, 1510, 1528, 1544, 1556, 1568, 1575, 1589,
      1602, 1615, 1622, 1630, 1624, 1618, 1612, 1605,
      1596, 1587.5, 1554
    ],
    gas95: [
      1422, 1430, 1441, 1456, 1469, 1484, 1501, 1516,
      1534, 1548, 1566, 1582, 1595, 1606, 1614, 1627,
      1641, 1653, 1660, 1668, 1662, 1655, 1649, 1642,
      1634, 1625.5, 1592
    ],
    gas97: [
      1464, 1472, 1484, 1499, 1513, 1528, 1545, 1561,
      1578, 1592, 1610, 1627, 1639, 1651, 1659, 1672,
      1686, 1698, 1705, 1712, 1706, 1699, 1693, 1686,
      1678, 1669.5, 1636
    ],
    diesel: [
      1270, 1278, 1292, 1308, 1324, 1340, 1358, 1375,
      1392, 1410, 1428, 1446, 1462, 1478, 1495, 1512,
      1530, 1546, 1558, 1565, 1552, 1538, 1520, 1508,
      1496, 1496, 1496
    ]
  };

  // Generador determinístico de curvas históricas suaves en USD/L para países globales
  // Manteniendo coherencia con el precio actual (Dic 2026) y tendencia de mercado
  function buildSeries(endValue, volatility, trendFactor, seed) {
    const len = TIMELINE_LABELS.length;
    const arr = new Array(len);
    arr[len - 1] = Number(endValue.toFixed(3));
    let current = endValue;

    for (let i = len - 2; i >= 0; i--) {
      const wave = Math.sin((i + seed) * 0.65) * volatility + Math.cos((i * 0.4) + seed) * (volatility * 0.45);
      const drift = trendFactor * volatility * 0.35;
      current = Math.max(0.015, current - drift + wave);
      arr[i] = Number(current.toFixed(3));
    }
    return arr;
  }

  // Países del mundo (valores base en USD/L a diciembre 2026)
  // Para Chile, las series en USD se recalculan dinámicamente desde CHILE_CLP_HISTORY / fx.USD_CLP
  const COUNTRIES = [
    {
      id: "CL",
      name: "Chile",
      region: "Sudamérica",
      note: "ENAP / Estabilización MEPCO",
      isChile: true,
      weeklyDeltaPct: -2.06,
      enapDeltaClp: { gas93: -33.5, gas95: -33.5, gas97: -33.5, diesel: 0 },
      usd: {
        gas93: 1.512,
        gas95: 1.549,
        gas97: 1.591,
        diesel: 1.455
      }
    },
    {
      id: "AR",
      name: "Argentina",
      region: "Sudamérica",
      note: "Ajuste gradual de paridad",
      weeklyDeltaPct: 1.15,
      usd: { gas93: 1.31, gas95: 1.38, gas97: 1.54, diesel: 1.37 },
      seed: 2
    },
    {
      id: "BR",
      name: "Brasil",
      region: "Sudamérica",
      note: "Referencia Petrobras",
      weeklyDeltaPct: -0.82,
      usd: { gas93: 1.14, gas95: 1.21, gas97: 1.39, diesel: 1.21 },
      seed: 4
    },
    {
      id: "CO",
      name: "Colombia",
      region: "Sudamérica",
      note: "Gasolina corriente y ACPM",
      weeklyDeltaPct: 0.45,
      usd: { gas93: 1.22, gas95: 1.28, gas97: 1.46, diesel: 1.18 },
      seed: 6
    },
    {
      id: "PE",
      name: "Perú",
      region: "Sudamérica",
      note: "Mercado libre / Osinergmin",
      weeklyDeltaPct: -0.60,
      usd: { gas93: 1.64, gas95: 1.73, gas97: 1.88, diesel: 1.68 },
      seed: 8
    },
    {
      id: "UY",
      name: "Uruguay",
      region: "Sudamérica",
      note: "Precio máximo ANCAP",
      weeklyDeltaPct: 0.00,
      usd: { gas93: 1.84, gas95: 1.92, gas97: 2.04, diesel: 1.69 },
      seed: 10
    },
    {
      id: "MX",
      name: "México",
      region: "Norteamérica",
      note: "Magna, Premium y Diésel",
      weeklyDeltaPct: 0.35,
      usd: { gas93: 1.29, gas95: 1.44, gas97: 1.52, diesel: 1.27 },
      seed: 12
    },
    {
      id: "US",
      name: "Estados Unidos",
      region: "Norteamérica",
      note: "Promedio nacional EIA",
      weeklyDeltaPct: -1.40,
      usd: { gas93: 0.96, gas95: 1.09, gas97: 1.26, diesel: 1.14 },
      seed: 14
    },
    {
      id: "CA",
      name: "Canadá",
      region: "Norteamérica",
      note: "Impuesto federal carbono",
      weeklyDeltaPct: -0.95,
      usd: { gas93: 1.21, gas95: 1.32, gas97: 1.48, diesel: 1.39 },
      seed: 16
    },
    {
      id: "ES",
      name: "España",
      region: "Europa",
      note: "Gasolina 95 E5 / Gasóleo A",
      weeklyDeltaPct: -0.75,
      usd: { gas93: 1.72, gas95: 1.78, gas97: 1.93, diesel: 2.04 },
      seed: 18
    },
    {
      id: "DE",
      name: "Alemania",
      region: "Europa",
      note: "Super E10 / Super Plus",
      weeklyDeltaPct: -1.10,
      usd: { gas93: 2.01, gas95: 2.07, gas97: 2.22, diesel: 2.36 },
      seed: 20
    },
    {
      id: "FR",
      name: "Francia",
      region: "Europa",
      note: "SP95-E10 / Gazole",
      weeklyDeltaPct: -0.50,
      usd: { gas93: 2.18, gas95: 2.25, gas97: 2.39, diesel: 2.45 },
      seed: 22
    },
    {
      id: "GB",
      name: "Reino Unido",
      region: "Europa",
      note: "Unleaded / Diesel",
      weeklyDeltaPct: -0.65,
      usd: { gas93: 2.00, gas95: 2.06, gas97: 2.21, diesel: 2.31 },
      seed: 24
    },
    {
      id: "NO",
      name: "Noruega",
      region: "Europa",
      note: "Alta carga tributaria verde",
      weeklyDeltaPct: 0.40,
      usd: { gas93: 2.48, gas95: 2.56, gas97: 2.71, diesel: 2.51 },
      seed: 26
    },
    {
      id: "JP",
      name: "Japón",
      region: "Asia-Pacífico",
      note: "Regular / High-Octane",
      weeklyDeltaPct: -0.45,
      usd: { gas93: 1.03, gas95: 1.07, gas97: 1.18, diesel: 1.08 },
      seed: 28
    },
    {
      id: "SG",
      name: "Singapur",
      region: "Asia-Pacífico",
      note: "Octanaje 92 / 95 / 98",
      weeklyDeltaPct: 0.25,
      usd: { gas93: 2.36, gas95: 2.45, gas97: 2.72, diesel: 2.28 },
      seed: 30
    },
    {
      id: "HK",
      name: "Hong Kong",
      region: "Asia-Pacífico",
      note: "Mayor precio mundial",
      weeklyDeltaPct: 0.55,
      usd: { gas93: 4.30, gas95: 4.43, gas97: 4.68, diesel: 4.87 },
      seed: 32
    },
    {
      id: "MY",
      name: "Malasia",
      region: "Asia-Pacífico",
      note: "Tope regulado doméstico",
      weeklyDeltaPct: 0.00,
      usd: { gas93: 1.02, gas95: 1.12, gas97: 1.28, diesel: 1.06 },
      seed: 34
    },
    {
      id: "AU",
      name: "Australia",
      region: "Asia-Pacífico",
      note: "ULP 91 / 95 / 98",
      weeklyDeltaPct: -1.20,
      usd: { gas93: 1.32, gas95: 1.44, gas97: 1.56, diesel: 1.49 },
      seed: 36
    },
    {
      id: "AE",
      name: "Emiratos Árabes",
      region: "Medio Oriente y África",
      note: "Indexado a mercado global",
      weeklyDeltaPct: -1.50,
      usd: { gas93: 0.96, gas95: 1.01, gas97: 1.10, diesel: 1.04 },
      seed: 38
    },
    {
      id: "SA",
      name: "Arabia Saudita",
      region: "Medio Oriente y África",
      note: "Regulado productor OPEP",
      weeklyDeltaPct: 0.00,
      usd: { gas93: 0.58, gas95: 0.62, gas97: 0.71, diesel: 0.44 },
      seed: 40
    },
    {
      id: "NG",
      name: "Nigeria",
      region: "Medio Oriente y África",
      note: "Post-reforma de subsidios",
      weeklyDeltaPct: 0.85,
      usd: { gas93: 0.96, gas95: 1.00, gas97: 1.08, diesel: 1.12 },
      seed: 42
    },
    {
      id: "IL",
      name: "Israel",
      region: "Medio Oriente y África",
      note: "Control mensual impuestos",
      weeklyDeltaPct: 0.30,
      usd: { gas93: 2.34, gas95: 2.42, gas97: 2.58, diesel: 2.46 },
      seed: 44
    },
    {
      id: "LY",
      name: "Libia",
      region: "Medio Oriente y África",
      note: "Subsidio estatal extremo",
      weeklyDeltaPct: 0.00,
      usd: { gas93: 0.021, gas95: 0.023, gas97: 0.028, diesel: 0.022 },
      seed: 46
    }
  ];

  // Generar series históricas para cada país no-Chile
  COUNTRIES.forEach((c) => {
    if (!c.isChile) {
      const vol = Math.max(0.002, c.usd.gas95 * 0.028);
      const dVol = Math.max(0.002, c.usd.diesel * 0.03);
      const trend = c.weeklyDeltaPct >= 0 ? 0.35 : -0.25;
      c.historyUsd = {
        gas93: buildSeries(c.usd.gas93, vol * 0.95, trend, c.seed),
        gas95: buildSeries(c.usd.gas95, vol, trend, c.seed + 1),
        gas97: buildSeries(c.usd.gas97, vol * 1.05, trend, c.seed + 2),
        diesel: buildSeries(c.usd.diesel, dVol, trend + 0.1, c.seed + 3)
      };
    }
  });

  // Serie histórica Promedio Mundial en USD/L
  const GLOBAL_AVG_USD_HISTORY = {
    gas95: buildSeries(1.47, 0.022, 0.15, 99),
    diesel: buildSeries(1.58, 0.026, 0.25, 105)
  };

  return {
    TIMELINE_LABELS,
    CHILE_REGIONS,
    CHILE_CLP_HISTORY,
    COUNTRIES,
    GLOBAL_AVG_USD_HISTORY,
    DEFAULT_FX: {
      USD_CLP: 1028.0,
      USD_EUR: 0.945,
      source: "Ref. BCCh (Dic 2026)"
    }
  };
})();
