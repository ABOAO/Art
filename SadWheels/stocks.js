// stocks.js — stock catalog, optional live chart loading, and deterministic fallback.

(function (global) {
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(rnd) {
    let u = 0, v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function rows(items) {
    return items.map(([sym, name, base]) => ({ sym, name, base }));
  }

  const MARKETS = {
    TW: {
      label: "台股 TWSE",
      currency: "NT$",
      quoteSuffix: ".TW",
      tickers: rows([
        ["0050", "元大台灣50", 190], ["0056", "元大高股息", 38], ["006208", "富邦台50", 116],
        ["00878", "國泰永續高股息", 22], ["00919", "群益台灣精選高息", 24], ["00929", "復華台灣科技優息", 18],
        ["00940", "元大台灣價值高息", 10], ["1101", "台泥 Taiwan Cement", 34], ["1102", "亞泥 Asia Cement", 42],
        ["1216", "統一 Uni-President", 78], ["1301", "台塑 Formosa Plastics", 56], ["1303", "南亞 Nan Ya", 48],
        ["1326", "台化 Formosa Chemicals", 42], ["1402", "遠東新 Far Eastern New", 34], ["1476", "儒鴻 Eclat", 520],
        ["1590", "亞德客-KY Airtac", 950], ["1605", "華新 Walsin", 36], ["2002", "中鋼 China Steel", 24],
        ["2207", "和泰車 Hotai Motor", 640], ["2303", "聯電 UMC", 52], ["2308", "台達電 Delta", 390],
        ["2317", "鴻海 Hon Hai", 205], ["2327", "國巨 Yageo", 610], ["2330", "台積電 TSMC", 1010],
        ["2344", "華邦電 Winbond", 25], ["2353", "宏碁 Acer", 42], ["2357", "華碩 ASUS", 520],
        ["2379", "瑞昱 Realtek", 520], ["2382", "廣達 Quanta", 285], ["2395", "研華 Advantech", 365],
        ["2408", "南亞科 Nanya Tech", 74], ["2409", "友達 AUO", 18], ["2412", "中華電 Chunghwa Telecom", 125],
        ["2454", "聯發科 MediaTek", 1280], ["2474", "可成 Catcher", 220], ["2603", "長榮 Evergreen", 196],
        ["2609", "陽明 Yang Ming", 72], ["2615", "萬海 Wan Hai", 82], ["2618", "長榮航 EVA Air", 38],
        ["2633", "台灣高鐵 THSR", 30], ["2801", "彰銀 Chang Hwa Bank", 18], ["2880", "華南金 Hua Nan", 27],
        ["2881", "富邦金 Fubon", 86], ["2882", "國泰金 Cathay", 64], ["2883", "開發金 KGI", 16],
        ["2884", "玉山金 E.SUN", 29], ["2885", "元大金 Yuanta", 33], ["2886", "兆豐金 Mega", 41],
        ["2887", "台新金 Taishin", 19], ["2890", "永豐金 SinoPac", 25], ["2891", "中信金 CTBC", 38],
        ["2892", "第一金 First Financial", 29], ["2912", "統一超 President Chain", 275], ["3008", "大立光 Largan", 2400],
        ["3034", "聯詠 Novatek", 560], ["3037", "欣興 Unimicron", 185], ["3045", "台灣大 Taiwan Mobile", 112],
        ["3231", "緯創 Wistron", 115], ["3481", "群創 Innolux", 15], ["3661", "世芯-KY Alchip", 3000],
        ["3711", "日月光投控 ASE", 160], ["4904", "遠傳 Far EasTone", 86], ["4938", "和碩 Pegatron", 92],
        ["5871", "中租-KY Chailease", 150], ["5880", "合庫金 Taiwan Cooperative", 27], ["6505", "台塑化 FPCC", 68],
        ["6669", "緯穎 Wiwynn", 2600], ["6770", "力積電 PSMC", 24], ["6890", "來億-KY", 300],
        ["8046", "南電 Nan Ya PCB", 160], ["8069", "元太 E Ink", 265], ["8454", "富邦媒 momo", 420],
        ["9910", "豐泰 Feng Tay", 145], ["9945", "潤泰新 Ruentex Dev", 52],
      ]),
    },
    US: {
      label: "美股 US",
      currency: "$",
      quoteSuffix: "",
      tickers: rows([
        ["AAPL", "Apple", 212], ["MSFT", "Microsoft", 452], ["NVDA", "Nvidia", 138],
        ["AMZN", "Amazon", 197], ["GOOGL", "Alphabet A", 175], ["GOOG", "Alphabet C", 176],
        ["META", "Meta", 510], ["TSLA", "Tesla", 248], ["AVGO", "Broadcom", 180],
        ["BRK.B", "Berkshire Hathaway", 430], ["JPM", "JPMorgan Chase", 205], ["LLY", "Eli Lilly", 900],
        ["V", "Visa", 275], ["MA", "Mastercard", 450], ["UNH", "UnitedHealth", 510],
        ["XOM", "Exxon Mobil", 118], ["COST", "Costco", 880], ["HD", "Home Depot", 350],
        ["PG", "Procter & Gamble", 165], ["NFLX", "Netflix", 660], ["JNJ", "Johnson & Johnson", 155],
        ["BAC", "Bank of America", 40], ["CRM", "Salesforce", 255], ["AMD", "AMD", 160],
        ["ORCL", "Oracle", 140], ["ABBV", "AbbVie", 170], ["KO", "Coca-Cola", 64],
        ["PEP", "PepsiCo", 175], ["WMT", "Walmart", 68], ["MCD", "McDonald's", 260],
        ["DIS", "Disney", 105], ["NKE", "Nike", 92], ["INTC", "Intel", 31],
        ["CSCO", "Cisco", 48], ["QCOM", "Qualcomm", 205], ["TXN", "Texas Instruments", 195],
        ["IBM", "IBM", 185], ["GE", "GE Aerospace", 160], ["BA", "Boeing", 185],
        ["CAT", "Caterpillar", 335], ["GS", "Goldman Sachs", 470], ["MS", "Morgan Stanley", 105],
        ["C", "Citigroup", 62], ["WFC", "Wells Fargo", 60], ["PYPL", "PayPal", 64],
        ["SHOP", "Shopify", 65], ["UBER", "Uber", 70], ["ABNB", "Airbnb", 145],
        ["COIN", "Coinbase", 240], ["PLTR", "Palantir", 28], ["GME", "GameStop", 28],
        ["AMC", "AMC Entertainment", 5], ["SMCI", "Super Micro Computer", 820], ["TSM", "TSMC ADR", 170],
        ["ASML", "ASML", 980], ["NVO", "Novo Nordisk", 135], ["BABA", "Alibaba", 78],
        ["PDD", "PDD Holdings", 145], ["SONY", "Sony", 85], ["SPY", "SPDR S&P 500 ETF", 540],
        ["QQQ", "Invesco QQQ", 470], ["DIA", "SPDR Dow Jones ETF", 390], ["IWM", "iShares Russell 2000 ETF", 205],
        ["VOO", "Vanguard S&P 500 ETF", 500], ["ARKK", "ARK Innovation ETF", 48],
      ]),
    },
  };

  const TF = {
    D: { n: 96, vol: 0.006, drift: 0.0004, jumps: 1, label: "日 1D", range: "1d", interval: "5m" },
    M: { n: 130, vol: 0.013, drift: 0.0006, jumps: 2, label: "月 1M", range: "1mo", interval: "1d" },
    Y: { n: 170, vol: 0.020, drift: 0.0009, jumps: 3, label: "年 1Y", range: "1y", interval: "1d" },
  };

  function normalizeSymbol(market, raw) {
    const mk = MARKETS[market] || MARKETS.TW;
    let s = String(raw || "").trim().toUpperCase();
    s = s.replace(/\s+/g, "");
    if (market === "TW") s = s.replace(/\.(TW|TWO)$/i, "");
    if (market === "US") s = s.replace(/-/g, ".");
    return s || mk.tickers[0].sym;
  }
  function isValidSymbol(market, raw) {
    const symbol = normalizeSymbol(market, raw);
    return market === "TW" ? /^\d{4,6}$/.test(symbol) : /^[A-Z][A-Z0-9]{0,6}(?:\.[A-Z]{1,2})?$/.test(symbol);
  }
  function findTicker(market, sym) {
    const mk = MARKETS[market] || MARKETS.TW;
    const normalized = normalizeSymbol(market, sym);
    return mk.tickers.find((x) => x.sym === normalized) || null;
  }
  function estimateBase(market, sym) {
    const rnd = mulberry32(hashStr(market + sym + "base"));
    if (market === "TW") {
      if (/^00/.test(sym)) return 10 + rnd() * 140;
      return 20 + rnd() * 1200;
    }
    return 8 + rnd() * 540;
  }
  function tickerFor(market, sym) {
    const normalized = normalizeSymbol(market, sym);
    return findTicker(market, normalized) || {
      sym: normalized,
      name: market === "TW" ? `${normalized} 台股` : normalized,
      base: estimateBase(market, normalized),
      custom: true,
    };
  }
  function search(market, query, limit = 42) {
    const mk = MARKETS[market] || MARKETS.TW;
    const q = String(query || "").trim().toUpperCase();
    let list = mk.tickers;
    if (q) {
      list = mk.tickers.filter((t) => t.sym.includes(q) || t.name.toUpperCase().includes(q));
      const exact = normalizeSymbol(market, q);
      if (isValidSymbol(market, exact)) {
        const known = findTicker(market, exact);
        if (known) list = [known, ...list.filter(t => t.sym !== exact)];
        else list = [...list, tickerFor(market, exact)];
      }
    }
    return list.slice(0, limit);
  }
  function yahooSymbol(market, sym) {
    const normalized = normalizeSymbol(market, sym);
    if (market === "TW") return `${normalized}.TW`;
    return normalized.replace(/\./g, "-");
  }
  function resample(values, n) {
    if (values.length === n) return values.slice();
    if (values.length < 2) return values.slice();
    const out = [];
    for (let i = 0; i < n; i++) {
      const pos = (i / Math.max(1, n - 1)) * (values.length - 1);
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const a = values[idx], b = values[Math.min(values.length - 1, idx + 1)];
      out.push(a + (b - a) * frac);
    }
    return out;
  }

  function generate(market, sym, timeframe) {
    const mk = MARKETS[market] || MARKETS.TW;
    const t = tickerFor(market, sym);
    const p = TF[timeframe] || TF.M;
    const rnd = mulberry32(hashStr(market + t.sym + timeframe + "v4"));

    const prices = [];
    let price = t.base * (0.85 + rnd() * 0.3);
    const startTrend = (rnd() - 0.45) * p.drift * 3;
    const events = [];
    for (let i = 0; i < p.jumps + 1; i++) {
      events.push({
        at: Math.floor(p.n * (0.18 + 0.64 * rnd())),
        mag: (rnd() < 0.55 ? -1 : 1) * (0.06 + rnd() * 0.16),
        dur: 3 + Math.floor(rnd() * 5),
      });
    }

    let trend = startTrend;
    for (let i = 0; i < p.n; i++) {
      trend += gauss(rnd) * p.vol * 0.25;
      trend *= 0.96;
      let ret = trend + gauss(rnd) * p.vol;
      for (const e of events) {
        if (i >= e.at && i < e.at + e.dur) ret += e.mag / e.dur;
      }
      price *= 1 + ret;
      price = Math.max(price, t.base * 0.05);
      prices.push(price);
    }

    return {
      market,
      sym: t.sym,
      name: t.name,
      currency: mk.currency,
      timeframe,
      tfLabel: p.label,
      prices,
      source: "sim",
    };
  }

  async function fetchLive(market, sym, timeframe) {
    const mk = MARKETS[market] || MARKETS.TW;
    const t = tickerFor(market, sym);
    const p = TF[timeframe] || TF.M;
    const qs = yahooSymbol(market, t.sym);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(qs)}?range=${p.range}&interval=${p.interval}&includePrePost=false`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch(url, { cache: "no-store", signal: controller.signal });
      if (!res.ok) throw new Error(`quote ${res.status}`);
      const json = await res.json();
      const result = json && json.chart && json.chart.result && json.chart.result[0];
      const quote = result && result.indicators && result.indicators.quote && result.indicators.quote[0];
      const closes = quote && quote.close ? quote.close : [];
      const prices = closes.filter((v) => Number.isFinite(v) && v > 0);
      if (prices.length < 8) throw new Error("quote empty");
      return {
        market,
        sym: t.sym,
        name: t.name,
        currency: mk.currency,
        timeframe,
        tfLabel: p.label,
        prices: resample(prices, p.n),
        source: "live",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function load(market, sym, timeframe) {
    if (!isValidSymbol(market, sym)) throw new Error("請選擇搜尋結果，或輸入有效的股票代號");
    try {
      return await fetchLive(market, sym, timeframe);
    } catch (err) {
      const ds = generate(market, sym, timeframe);
      ds.error = err && err.message ? err.message : "quote unavailable";
      return ds;
    }
  }

  global.STOCKS = { MARKETS, TF, normalizeSymbol, isValidSymbol, search, generate, load };
})(window);
