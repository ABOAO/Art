const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');

const script = readFileSync(resolve(__dirname, '../SeanPixel/registry.js'), 'utf8');
const appsScriptUrl = 'https://script.google.com/macros/s/example-id/exec';
const person = { name: '測試', email: ' Test@example.com ' };
const certificate = { name: person.name, pixel: 4737, date: '2026-12-11T10:00:00Z' };
const legacyKey = 'seanpixel.local-adoptions.v1';
const sharedKey = 'seanpixel.shared-collection.v1';

function browser(fetch, { url = '', storage = new Map() } = {}) {
  const window = {
    SEANPIXEL_SHEETS_URL: url, SeanGrains: { width: 591, height: 1280, count: 411 },
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }
  };
  vm.runInNewContext(script, { window, document: { baseURI: 'https://gallery.example/Art/SeanPixel/' },
    navigator: {}, fetch, URL, AbortController, setTimeout, clearTimeout });
  return window.SeanRegistry;
}

function response(data, ok = true) {
  return { ok, json: async () => data };
}

test('static clients post simple requests to the same Apps Script deployment and honor its duplicate result', async () => {
  const calls = [];
  const emails = new Map();
  const fetch = async (url, options) => {
    assert.equal(url.origin + url.pathname, appsScriptUrl);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'follow');
    if (!options.body) {
      assert.equal(url.searchParams.get('action'), 'status');
      assert.equal(url.searchParams.get('pixel'), String(certificate.pixel));
      return response({ total: 411, adopted: emails.size, available: false });
    }
    assert.equal(options.headers['Content-Type'], 'text/plain;charset=UTF-8');
    assert.equal(url.search, '');
    const request = JSON.parse(options.body);
    calls.push(request);
    const prior = emails.get(request.email);
    if (prior && prior.name !== request.name) return response({ error: 'email_used' });
    if (!prior && request.action === 'recover') return response({ error: 'not_found' });
    const record = prior || { ...certificate, name: request.name, pixel: certificate.pixel + emails.size * 16 };
    emails.set(request.email, record);
    return response({ record, created: !prior });
  };
  const firstStorage = new Map();
  const first = browser(fetch, { url: appsScriptUrl, storage: firstStorage });
  const other = browser(fetch, { url: appsScriptUrl });
  const issued = await first.submit('adopt', person);
  assert.equal(issued.created, true);
  assert.deepEqual(JSON.parse(firstStorage.get(sharedKey)), [certificate]);
  const duplicate = await other.submit('adopt', { name: person.name, email: 'TEST@EXAMPLE.COM' });
  assert.equal(duplicate.created, false);
  assert.equal(duplicate.record.pixel, issued.record.pixel);
  assert.equal((await other.submit('recover', person)).record.pixel, issued.record.pixel);
  await assert.rejects(other.submit('adopt', { ...person, name: '另一位' }), /email_used/);
  const second = await other.submit('adopt', { ...person, email: 'next@example.com' });
  assert.equal(second.created, true);
  assert.notEqual(issued.record.pixel, second.record.pixel);
  assert.equal((await first.status(certificate.pixel)).adopted, 2);
  assert.deepEqual(calls[0], { action: 'adopt', name: person.name, email: 'test@example.com' });
});

test('same-origin proxy is used without a direct URL; unavailable servers cannot create offline claims', async () => {
  const storage = new Map([[legacyKey, JSON.stringify([{ ...certificate, email: 'old@example.com' }])]]);
  let online = false;
  const client = browser(async (url, options) => {
    assert.equal(url.href, 'https://gallery.example/Art/api/seanpixel/adopt');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(JSON.parse(options.body), { name: person.name, email: 'test@example.com' });
    if (!online) return response({ error: 'unavailable' }, false);
    return response({ record: certificate, created: true });
  }, { storage });

  await assert.rejects(client.submit('adopt', person), /unavailable/);
  assert.equal(storage.has(sharedKey), false);
  assert.deepEqual(JSON.parse(JSON.stringify(client.collection())), [certificate]);
  online = true;
  assert.equal((await client.submit('adopt', person)).created, true);
  assert.equal(client.collection().length, 1);
  const invalid = browser(() => assert.fail('untrusted host must never receive identity data'), { url: 'https://example.org/exec' });
  await assert.rejects(invalid.submit('adopt', person), /unavailable/);
});
