const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');

const script = readFileSync(path.join(__dirname, '../tools/seanpixel_sheets/Code.gs'), 'utf8');

function createFixture(capacity = 2) {
  const rows = [];
  const properties = new Map();
  let sheetExists = false;
  let locked = false;
  let pending = false;
  const fixture = {rows, properties};
  const sheet = {
    getLastRow: () => rows.length,
    getMaxRows: () => capacity,
    insertRowsAfter(index, count) {
      assert.equal(index, capacity);
      assert.ok(locked);
      capacity += count;
    },
    setFrozenRows: () => {},
    getRange(start, col, count, width) {
      assert.equal(col, 1);
      assert.equal(width, 4);
      assert.ok(start + count - 1 <= capacity);
      return {
        getValues() {
          return Array.from({length: count}, (_, i) => rows[start + i - 1] || ['', '', '', '']);
        },
        setValues(values) {
          assert.ok(locked);
          assert.equal(start, 1);
          rows[0] = Array.from(values[0]);
          pending = true;
        },
        setRichTextValues(values) {
          assert.ok(locked);
          assert.equal(count, 1);
          fixture.atWrite?.();
          rows[start - 1] = Array.from(values[0], value => value.literal);
          pending = true;
        }
      };
    }
  };
  const book = {
    getId: () => 'test-id',
    getSheetByName: name => sheetExists && name === 'Adoptions' ? sheet : null,
    insertSheet(name) {
      assert.equal(name, 'Adoptions');
      sheetExists = true;
      return sheet;
    }
  };
  const env = vm.createContext({
    SpreadsheetApp: {
      openById(id) {
        assert.equal(id, 'test-id');
        return book;
      },
      getActiveSpreadsheet: () => book,
      flush() {
        assert.ok(locked);
        pending = false;
        if (fixture.failAfterCommit) {
          fixture.failAfterCommit = false;
          throw new Error('Lost acknowledgment');
        }
      },
      newRichTextValue() {
        return {setText: literal => ({build: () => ({literal})})};
      }
    },
    LockService: {
      getScriptLock() {
        return {
          waitLock() {
            if (locked) throw new Error('Timed out waiting for first writer');
            locked = true;
          },
          releaseLock() {
            assert.ok(locked && !pending, 'Rows must be flushed before releasing the script lock');
            locked = false;
          }
        };
      }
    },
    Utilities: {
      DigestAlgorithm: {SHA_256: 'sha256'}, Charset: {UTF_8: 'utf8'},
      computeDigest: (algorithm, input, charset) => Array.from(createHash(algorithm).update(input, charset).digest(), b => b > 127 ? b - 256 : b)
    },
    ContentService: {MimeType: {JSON: 'JSON'}, createTextOutput: text => ({setMimeType() { return text; }})},
    PropertiesService: {getScriptProperties: () => ({getProperty: key => properties.get(key), setProperty: (k,v) => properties.set(k,v)})}
  });
  vm.runInContext(script, env);
  fixture.setup = () => env.setupSeanPixel();
  fixture.post = body => JSON.parse(env.doPost({postData: {contents: JSON.stringify(body)}}));
  fixture.get = (query = {}, parameters) => JSON.parse(env.doGet({parameter: {action: 'status', ...query}, parameters}));
  fixture.init = () => { fixture.setup(); return fixture; };
  return fixture;
}

const request = {action: 'adopt', name: '=SUM(1,2)', email: '  TeSt@Example.ORG '};

test('Sheets pins the workbook, records literal names and private normalized keys, and returns the original certificate', () => {
  const db = createFixture();
  assert.deepEqual(db.get(), {error: 'unavailable'});
  db.init();
  assert.equal(db.properties.get('SEANPIXEL_SPREADSHEET_ID'), 'test-id');
  assert.deepEqual(db.rows[0], ['email_key','name','pixel','date']);
  const first = db.post(request);
  const {pixel, date} = first.record;
  assert.deepEqual(first, {created: true, record: {name: request.name, pixel, date}});
  assert.deepEqual(db.rows[1], [createHash('sha256').update('test@example.org').digest('hex'), request.name, String(pixel), date]);
  db.setup();
  const again = {created: false, record: first.record};
  assert.deepEqual(db.post({...request, email: 'test@example.org'}), again);
  assert.deepEqual(db.post({...request, action: 'recover'}), again);
  assert.deepEqual(db.post({...request, name: 'Other'}), {error: 'email_used'});
  assert.deepEqual(db.post({...request, name: 'Other', action: 'recover'}), {error: 'not_found'});
  assert.deepEqual(db.get({pixel}), {adopted: 1, total: 411, available: false});
  assert.equal(db.rows.length, 2);
  assert.equal(db.post({action:'adopt', name:'L', email:'Straße@example.org'}).created, true);
  assert.equal(db.post({action:'adopt', name:'l', email:'STRASSE@example.org'}).created, false);
});

test('overlapping requests and a failed acknowledgment can only commit one claim per mailbox', () => {
  const db = createFixture().init();
  let racingResult;
  db.atWrite = () => { racingResult = db.post(request); };
  db.failAfterCommit = true;
  assert.deepEqual(db.post(request), {error: 'unavailable'});
  assert.deepEqual(racingResult, {error: 'unavailable'});
  const retry = db.post(request);
  assert.equal(retry.created, false);
  assert.equal(retry.record.pixel, Number(db.rows[1][2]));
  assert.equal(db.rows.length, 2);
});

test('validates requests, preserves old off-center certificates and refuses allocation from a corrupt sheet', () => {
  const db = createFixture(4).init();
  assert.deepEqual(db.post({action: 'adopt', name: '', email: 'a@b.c'}), {error:'invalid_name'});
  assert.deepEqual(db.post({...request, email:'a\0b@x.co'}), {error:'invalid_email'});
  assert.deepEqual(db.get({pixel:'1'}, {pixel:['1','2']}), {error:'invalid_pixel'});
  assert.deepEqual(db.get({pixel:'1.5'}), {error:'invalid_pixel'});
  assert.deepEqual(db.get({action:'recover'}), {error:'not_found'});
  assert.deepEqual(db.post(['status']), {error:'invalid_json'});
  const legacyEmail = 'legacy@example.org';
  const legacyKey = createHash('sha256').update(legacyEmail).digest('hex');
  db.rows.push([legacyKey, 'Legacy', 1, '2026-12-01'], ['f'.repeat(64), 'Other', 2, '2026-12-01']);
  assert.deepEqual(db.post({action:'recover', name:'Legacy', email:legacyEmail}), {
    created:false, record:{name:'Legacy', pixel:1, date:'2026-12-01'}
  });
  assert.deepEqual(db.get({pixel:'3'}), {adopted:1, total:411, available:false});
  assert.deepEqual(db.get({pixel:'756480'}), {adopted:1, total:411, available:true});
  db.rows[1][0] = db.rows[2][0];
  assert.deepEqual(db.get(), {error:'unavailable'});
  assert.deepEqual(db.post({...request,email:'next@example.org'}), {error:'unavailable'});
});

test('allocates every native photo tile exactly once and allows only recovery and retries once full', () => {
  const db = createFixture().init();
  const website = {window:{}};
  vm.runInNewContext(readFileSync(path.join(__dirname, '../SeanPixel/grains.js'), 'utf8'), website);
  const grains = website.window.SeanGrains;
  assert.equal(grains.count, 411);
  const centers = new Set();
  let coveredArea = 0;
  let first;
  for (let i = 0; i < grains.count; i++) {
    const result = db.post({...request, email:'owner-' + i + '@example.org'});
    assert.equal(result.created, true);
    if (i === 0) first = result.record;
    const pixel = result.record.pixel;
    const patch = grains.cellAt((pixel - 1) % grains.width, Math.floor((pixel - 1) / grains.width));
    assert.equal(pixel, patch.pixel, 'Google and the website must agree on the pixel at the center of the crop');
    assert.ok(!centers.has(pixel));
    centers.add(pixel);
    coveredArea += patch.width * patch.height;
    const lastPixel = (patch.top + patch.height - 1) * grains.width + patch.left + patch.width;
    assert.deepEqual(db.get({pixel:lastPixel}), {total:411, adopted:i + 1, available:false});
  }
  assert.equal(coveredArea, grains.width * grains.height);
  assert.equal(centers.size, 411);
  assert.deepEqual(db.get({pixel:'756480'}), {total:411, adopted:411, available:false});
  assert.deepEqual(db.post({...request, email:'owner-411@example.org'}), {error:'full'});
  for (const action of ['adopt', 'recover']) {
    assert.deepEqual(db.post({...request, action, email:'OWNER-0@example.org'}), {record:first, created:false});
  }
  assert.equal(db.rows.length, 412); // The header and 411 registrations.
});
