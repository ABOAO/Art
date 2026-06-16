// stocks.js — synthetic but plausible price series for terrain generation.
// No network calls (sandbox can't reach real APIs); deterministic per ticker+timeframe.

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

  // Markets and tickers
  const MARKETS = {
    TW: {
      label: "台股 TWSE",
      currency: "NT$",
      tickers: [
        { sym: "2330", name: "台積電 TSMC", base: 1010 },
        { sym: "2317", name: "鴻海 Hon Hai", base: 205 },
        { sym: "2454", name: "聯發科 MediaTek", base: 1280 },
        { sym: "2603", name: "長榮 Evergreen", base: 196 },
        { sym: "2882", name: "國泰金 Cathay", base: 64 },
        { sym: "3008", name: "大立光 Largan", base: 2400 },
      ],
    },
    US: {
      label: "美股 US",
      currency: "$",
      tickers: [
        { sym: "NVDA", name: "Nvidia", base: 138 },
        { sym: "AAPL", name: "Apple", base: 212 },
        { sym: "TSLA", name: "Tesla", base: 248 },
        { sym: "GME", name: "GameStop", base: 28 },
        { sym: "MSFT", name: "Microsoft", base: 452 },
        { sym: "AMZN", name: "Amazon", base: 197 },
      ],
    },
  };

  // timeframe -> generation params
  const TF = {
    D: { n: 90, vol: 0.006, drift: 0.0004, jumps: 1, label: "日 1D" },
    M: { n: 130, vol: 0.013, drift: 0.0006, jumps: 2, label: "月 1M" },
    Y: { n: 170, vol: 0.020, drift: 0.0009, jumps: 3, label: "年 1Y" },
  };

  function gauss(rnd) {
    // Box-Muller
    let u = 0, v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function generate(market, sym, timeframe) {
    const mk = MARKETS[market];
    const t = MARKETS[market].tickers.find((x) => x.sym === sym) || mk.tickers[0];
    const p = TF[timeframe] || TF.M;
    const rnd = mulberry32(hashStr(market + sym + timeframe + "v3"));

    const prices = [];
    let price = t.base * (0.85 + rnd() * 0.3);
    const startTrend = (rnd() - 0.45) * p.drift * 3;

    // schedule a few sharp moves (crash ramps / moon shots) for fun terrain
    const events = [];
    for (let i = 0; i < p.jumps + 1; i++) {
      events.push({
        at: Math.floor(p.n * (0.2 + 0.6 * rnd())),
        mag: (rnd() < 0.55 ? -1 : 1) * (0.06 + rnd() * 0.16), // mostly crashes
        dur: 2 + Math.floor(rnd() * 4),
      });
    }

    let trend = startTrend;
    for (let i = 0; i < p.n; i++) {
      trend += (gauss(rnd)) * p.vol * 0.25;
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
      sym,
      name: t.name,
      currency: mk.currency,
      timeframe,
      tfLabel: p.label,
      prices,
    };
  }

  global.STOCKS = { MARKETS, TF, generate };
})(window);
