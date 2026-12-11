// Run setupSeanPixel once in the editor before deploying this project as a web app.
const SPREADSHEET_ID_PROPERTY = 'SEANPIXEL_SPREADSHEET_ID';
const ADOPTIONS_TAB = 'Adoptions';
const HEADERS = ['email_key', 'name', 'pixel', 'date'];
const WIDTH = 591;
const HEIGHT = 1280;
const TOTAL = 411;
const ROWS = 30;

function setupSeanPixel() {
  withRegistryLock_(function () {
    const properties = PropertiesService.getScriptProperties();
    const id = properties.getProperty(SPREADSHEET_ID_PROPERTY);
    const book = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
    if (!book) throw new Error('Set SEANPIXEL_SPREADSHEET_ID in Script properties and run setupSeanPixel again.');
    const sheet = book.getSheetByName(ADOPTIONS_TAB) || book.insertSheet(ADOPTIONS_TAB);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
      sheet.setFrozenRows(1);
    }
    readRegistry_(sheet);
    properties.setProperty(SPREADSHEET_ID_PROPERTY, book.getId());
  });
}

function withRegistryLock_(callback) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    return callback();
  } finally {
    try {
      // Flush even after a write reports an error, while other requests still wait for us.
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }
  }
}

function registrySheet_() {
  const id = PropertiesService.getScriptProperties().getProperty(SPREADSHEET_ID_PROPERTY);
  if (!id) throw new Error('Setup required');
  const sheet = SpreadsheetApp.openById(id).getSheetByName(ADOPTIONS_TAB);
  if (!sheet) throw new Error('Missing registry sheet');
  return sheet;
}

class RegistryError extends Error {}

function validName_(value) {
  return typeof value === 'string' && value.trim() !== ''
    && Array.from(value).length <= 100 && !/[\p{Cc}\p{Cs}]/u.test(value);
}

// Match the original registry's Unicode case-folded UTF-8 email keys.
function caseFold_(value) {
  return Array.from(value, function (letter) {
    if (letter === 'ı') return letter;
    if (/\p{Script=Cherokee}/u.test(letter)) return letter.toUpperCase();
    return letter.toLowerCase().toUpperCase().toLowerCase();
  }).join('');
}

function identity_(body) {
  const name = typeof body.name === 'string' ? body.name.trim().normalize('NFC') : '';
  if (!validName_(name)) throw new RegistryError('invalid_name');
  const email = typeof body.email === 'string' ? caseFold_(body.email.trim()).normalize('NFC') : '';
  if (Array.from(email).length > 254 || /\p{C}/u.test(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new RegistryError('invalid_email');
  }
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, email, Utilities.Charset.UTF_8);
  const emailKey = digest.map(byte => (byte & 255).toString(16).padStart(2, '0')).join('');
  return {name, emailKey};
}

function validPixel_(pixel) {
  return Number.isInteger(pixel) && pixel >= 1 && pixel <= WIDTH * HEIGHT;
}

// Spread 411 near-square crops over 30 rows, with 13 or 14 columns per row.
function rowStart_(row) {
  return Math.floor(row * TOTAL / ROWS);
}

function tileOf_(pixel) {
  const x = (pixel - 1) % WIDTH;
  const y = Math.floor((pixel - 1) / WIDTH);
  const row = Math.floor(y * ROWS / HEIGHT);
  const start = rowStart_(row);
  const columns = rowStart_(row + 1) - start;
  return start + Math.floor(x * columns / WIDTH);
}

function choosePixel_(occupied) {
  if (occupied.size >= TOTAL) throw new RegistryError('full');
  const free = [];
  for (let tile = 0; tile < TOTAL; tile++) {
    if (!occupied.has(tile)) free.push(tile);
  }
  const chosen = free[Math.floor(Math.random() * free.length)];
  const row = Math.ceil((chosen + 1) * ROWS / TOTAL) - 1;
  const column = chosen - rowStart_(row);
  const columns = rowStart_(row + 1) - rowStart_(row);
  const left = Math.ceil(column * WIDTH / columns);
  const right = Math.ceil((column + 1) * WIDTH / columns);
  const top = Math.ceil(row * HEIGHT / ROWS);
  const bottom = Math.ceil((row + 1) * HEIGHT / ROWS);
  const x = Math.floor((left + right) / 2);
  const y = Math.floor((top + bottom) / 2);
  return y * WIDTH + x + 1;
}

function readRegistry_(sheet) {
  const lastRow = Math.max(1, sheet.getLastRow());
  const values = sheet.getRange(1, 1, lastRow, HEADERS.length).getValues();
  if (!HEADERS.every((heading, index) => heading === values[0][index])) throw new Error('Unexpected registry header');
  const records = new Map();
  const occupied = new Set();
  const ids = new Set();
  for (let index = 1; index < values.length; index++) {
    const [key, name, rawPixel, rawDate] = values[index];
    if (values[index].every(value => value === '')) continue;
    const pixel = typeof rawPixel === 'string' && /^\d{1,6}$/.test(rawPixel) ? Number(rawPixel) : rawPixel;
    const date = rawDate instanceof Date ? rawDate.toISOString() : rawDate;
    if (typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key) || !validName_(name) || !validPixel_(pixel)
        || typeof date !== 'string' || !Number.isFinite(Date.parse(date)) || records.has(key) || ids.has(pixel)) {
      throw new Error('Invalid registry row ' + (index + 1));
    }
    records.set(key, {name, pixel, date});
    ids.add(pixel);
    occupied.add(tileOf_(pixel)); // Older certificates can share a tile while retaining distinct pixel IDs.
  }
  return {records, occupied, lastRow};
}

function register_(action, body) {
  const {name, emailKey} = identity_(body);
  return withRegistryLock_(function () {
    const sheet = registrySheet_();
    const {records, occupied, lastRow} = readRegistry_(sheet);
    const previous = records.get(emailKey);
    if (previous && caseFold_(previous.name) === caseFold_(name)) return {record: previous, created: false};
    if (action === 'recover') throw new RegistryError('not_found');
    if (previous) throw new RegistryError('email_used');

    const pixel = choosePixel_(occupied);
    const date = new Date().toISOString();
    if (lastRow === sheet.getMaxRows()) sheet.insertRowsAfter(lastRow, 200);
    // A single literal-text write also preserves names beginning with "=" and leading apostrophes.
    const row = [emailKey, name, pixel, date].map(value => SpreadsheetApp.newRichTextValue().setText(String(value)).build());
    sheet.getRange(lastRow + 1, 1, 1, HEADERS.length).setRichTextValues([row]);
    return {record: {name, pixel, date}, created: true};
  });
}

function respond_(operation) {
  let response;
  try {
    response = operation();
  } catch (error) {
    response = {error: error instanceof RegistryError ? error.message : 'unavailable'};
  }
  return ContentService.createTextOutput(JSON.stringify(response)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  return respond_(function () {
    const query = e.parameter || {};
    if (query.action !== 'status') throw new RegistryError('not_found');
    let pixel;
    if (query.pixel !== undefined) {
      if (!/^\d{1,6}$/.test(query.pixel) || !validPixel_(Number(query.pixel))
          || (e.parameters && e.parameters.pixel && e.parameters.pixel.length !== 1)) {
        throw new RegistryError('invalid_pixel');
      }
      pixel = Number(query.pixel);
    }
    const {occupied} = readRegistry_(registrySheet_());
    const status = {total: TOTAL, adopted: occupied.size};
    if (pixel !== undefined) status.available = !occupied.has(tileOf_(pixel));
    return status;
  });
}

function doPost(e) {
  return respond_(function () {
    const raw = e.postData && e.postData.contents;
    if (typeof raw !== 'string' || raw.length > 8192) throw new RegistryError('invalid_json');
    let body;
    try { body = JSON.parse(raw); } catch (_) { throw new RegistryError('invalid_json'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RegistryError('invalid_json');
    if (body.action !== 'adopt' && body.action !== 'recover') throw new RegistryError('not_found');
    return register_(body.action, body);
  });
}
