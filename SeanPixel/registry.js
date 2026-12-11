(() => {
  'use strict';

  const grains = window.SeanGrains;
  const sharedKey = 'seanpixel.shared-collection.v1';
  const legacyKey = 'seanpixel.local-adoptions.v1';
  const sessionRecords = new Map();
  const directUrl = window.SEANPIXEL_SHEETS_URL?.trim();
  const proxyUrl = new URL('../api/seanpixel/', document.baseURI);
  const fail = code => { throw new Error(code); };
  const validPixel = pixel => Number.isInteger(pixel) && pixel >= 1 && pixel <= grains.width * grains.height;
  const publicRecord = ({ name, pixel, date }) => ({ name, pixel, date });
  const validRecord = row => row && validPixel(row.pixel) && typeof row.name === 'string'
    && row.name.trim() && typeof row.date === 'string' && Number.isFinite(Date.parse(row.date));

  function cached(key) {
    try {
      const saved = JSON.parse(window.localStorage.getItem(key));
      return Array.isArray(saved) ? saved.filter(validRecord).map(publicRecord) : [];
    } catch { return []; }
  }

  function sharedRecords() {
    const records = new Map(cached(sharedKey).map(row => [row.pixel, row]));
    for (const [pixel, row] of sessionRecords) records.set(pixel, row);
    return [...records.values()];
  }

  function collection() {
    // Old offline certificates remain viewable even if their pixel also has a shared certificate.
    const records = new Map();
    for (const row of [...sharedRecords(), ...cached(legacyKey)]) {
      records.set(JSON.stringify([row.pixel, row.name, row.date]), publicRecord(row));
    }
    return [...records.values()].sort((a, b) => b.date.localeCompare(a.date));
  }

  async function remember(record) {
    sessionRecords.set(record.pixel, record);
    const save = () => window.localStorage.setItem(sharedKey, JSON.stringify(sharedRecords()));
    try {
      if (navigator.locks) await navigator.locks.request(sharedKey, save);
      else save();
    } catch { /* The Sheets registry already committed the certificate. */ }
  }

  async function request(action, body, pixel) {
    if (directUrl && !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(directUrl)) {
      fail('unavailable');
    }
    const url = directUrl ? new URL(directUrl) : new URL(action, proxyUrl);
    if (!['https:', 'http:'].includes(url.protocol)) fail('unavailable');
    if (directUrl && !body) url.searchParams.set('action', action);
    if (pixel !== undefined) url.searchParams.set('pixel', pixel);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    const options = { signal: controller.signal, cache: 'no-store', credentials: 'omit', redirect: directUrl ? 'follow' : 'error' };
    if (body) {
      options.method = 'POST';
      // A simple POST can follow the Apps Script ContentService redirect without CORS preflight.
      options.headers = { 'Content-Type': directUrl ? 'text/plain;charset=UTF-8' : 'application/json' };
      options.body = JSON.stringify(directUrl ? { action, ...body } : body);
    }
    let response, data;
    try {
      response = await fetch(url, options);
      data = await response.json();
    } catch {
      fail('unavailable');
    } finally {
      clearTimeout(timer);
    }
    // Apps Script returns application errors in its JSON envelope with HTTP status 200.
    if (typeof data?.error === 'string') fail(data.error);
    if (!response.ok) fail('unavailable');
    return data;
  }

  async function status(pixel) {
    if (pixel !== undefined && !validPixel(pixel)) fail('invalid_pixel');
    const data = await request('status', undefined, pixel);
    if (!data || data.total !== grains.count || !Number.isInteger(data.adopted)
        || data.adopted < 0 || data.adopted > grains.count
        || (pixel !== undefined && typeof data.available !== 'boolean')) fail('unavailable');
    return data;
  }

  function validated(input) {
    if (typeof input?.name !== 'string') fail('invalid_name');
    const name = input.name.trim().normalize('NFC');
    if (!name || Array.from(name).length > 100 || /[\p{Cc}\p{Cs}]/u.test(name)) fail('invalid_name');
    if (typeof input.email !== 'string') fail('invalid_email');
    const email = input.email.trim().toLowerCase().normalize('NFC');
    if (email.length > 254 || /\p{C}/u.test(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      fail('invalid_email');
    }
    return { name, email };
  }

  async function submit(action, input) {
    if (action !== 'adopt' && action !== 'recover') fail('not_found');
    const result = await request(action, validated(input));
    if (!validRecord(result?.record) || typeof result.created !== 'boolean') fail('unavailable');
    const record = publicRecord(result.record);
    await remember(record);
    return { record, created: result.created };
  }

  window.SeanRegistry = { status, submit, collection };
})();
