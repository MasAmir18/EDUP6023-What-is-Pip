// Paste the Google Sheet link where you want to save scores.
const PIP_SHEET_URL = "";
// Optional properties PIP_SCORES_SHEET and PIP_REVIEWS_SHEET override Scores and Reviews.
const PIP_GAME_IDS = [
  'place',
  'time',
  'direction',
  'manner',
  'final',
  'manor',
  'dragon',
  'station',
  'skyfall',
  'nightfall',
  'archery',
  'bowling',
];
const PIP_TABLES = {
  scores: {
    property: 'PIP_SCORES_SHEET',
    name: 'Scores',
    columns: ['time', 'name', 'game', 'score', 'max', 'className'],
  },
  reviews: {
    property: 'PIP_REVIEWS_SHEET',
    name: 'Reviews',
    columns: ['time', 'name', 'rating', 'comment', 'status'],
  },
};

function doGet(event) {
  const action = event && event.parameter && event.parameter.action;
  if (action !== 'scores' && action !== 'reviews')
    return pipJson_({ ok: false, error: 'Unknown request.' });
  try {
    const table = pipTable_(action, false);
    if (!table) return pipJson_({ ok: true, rows: [] });
    const { sheet, columns } = table;
    const rows = sheet.getDataRange().getValues().slice(1).reverse();
    const output = [];
    for (const row of rows) {
      const time = row[columns.time];
      const name = row[columns.name];
      if (!time || !name) continue;
      if (action === 'scores') {
        output.push({
          time,
          name,
          game: row[columns.game],
          score: row[columns.score],
          max: row[columns.max],
        });
      } else if (
        ['approved', 'true', 'yes', '1', 'published'].includes(
          String(row[columns.status]).trim().toLowerCase(),
        )
      ) {
        output.push({ time, name, rating: row[columns.rating], comment: row[columns.comment] });
        if (output.length === 12) break;
      }
    }
    return pipJson_({ ok: true, rows: output });
  } catch (error) {
    console.error(error.message);
    return pipJson_({ ok: false, error: 'Could not read the Score Board.' });
  }
}

function doPost(event) {
  let request;
  try {
    const body = event && event.postData && event.postData.contents;
    if (typeof body !== 'string' || body.length > 2000) throw new Error('Invalid body');
    request = JSON.parse(body);
  } catch {
    return pipJson_({ ok: false, error: 'Invalid submission.' });
  }
  const entry = pipEntry_(request);
  if (!entry) return pipJson_({ ok: false, error: 'Check the submitted fields.' });
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(5000);
    const { sheet, columns, width } = pipTable_(entry.table, true);
    const row = Array(width).fill('');
    for (const [key, value] of Object.entries(entry.cells)) {
      if (key in columns) row[columns[key]] = typeof value === 'string' ? pipCellText_(value) : value;
    }
    sheet.appendRow(row);
    SpreadsheetApp.flush();
    return pipJson_({ ok: true });
  } catch (error) {
    console.error(error.message);
    return pipJson_({ ok: false, error: 'Could not save this submission.' });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function pipEntry_(request) {
  if (!request || typeof request !== 'object') return null;
  const name = typeof request.name === 'string' ? request.name.trim().replace(/\s+/g, ' ') : '';
  if (!name || name.length > 24) return null;
  if (request.type === 'score') {
    const { game, score, max } = request;
    if (name.length < 2 || !PIP_GAME_IDS.includes(game)) return null;
    if (
      !Number.isInteger(score) ||
      !Number.isInteger(max) ||
      max < 1 ||
      max > 5000 ||
      score < 0 ||
      score > max
    )
      return null;
    if (
      (game === 'nightfall' && max !== 15) ||
      (game === 'archery' && max !== 4) ||
      (game === 'bowling' && max !== 4 && max !== 5)
    )
      return null;
    const className = typeof request.className === 'string' ? request.className.trim().slice(0, 40) : '';
    return { table: 'scores', cells: { time: new Date(), name, game, score, max, className } };
  }
  if (request.type !== 'review') return null;
  const { rating } = request;
  const comment = typeof request.comment === 'string' ? request.comment.trim() : '';
  if (
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    comment.length < 5 ||
    comment.length > 160
  )
    return null;
  return { table: 'reviews', cells: { time: new Date(), name, rating, comment, status: 'Pending' } };
}

function pipTable_(action, create) {
  const properties = PropertiesService.getScriptProperties();
  const id = properties.getProperty('PIP_SPREADSHEET_ID');
  if (!PIP_SHEET_URL && !id) throw new Error('Paste your Google Sheet link into PIP_SHEET_URL.');
  const { property, name, columns: headers } = PIP_TABLES[action];
  const book = PIP_SHEET_URL ? SpreadsheetApp.openByUrl(PIP_SHEET_URL) : SpreadsheetApp.openById(id);
  const sheetName = properties.getProperty(property) || name;
  const sheet = book.getSheetByName(sheetName) || (create ? book.insertSheet(sheetName) : null);
  if (!sheet) return null;
  if (!sheet.getLastRow()) {
    if (!create) return null;
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  let width = sheet.getLastColumn();
  const columns = {};
  const aliases = {
    timestamp: 'time',
    date: 'time',
    createdat: 'time',
    studentname: 'name',
    gamename: 'game',
    gameid: 'game',
    maximum: 'max',
    maxscore: 'max',
    class: 'className',
    classname: 'className',
    approved: 'status',
    moderation: 'status',
  };
  const existingHeaders = sheet.getRange(1, 1, 1, width).getValues()[0];
  existingHeaders.forEach((header, i) => {
    const clean = String(header)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    const key = aliases[clean] || clean;
    if (headers.includes(key) && !(key in columns)) columns[key] = i;
  });
  const optional = action === 'scores' ? 'className' : 'status';
  if (headers.some((key) => key !== optional && !(key in columns))) {
    throw new Error('Missing required headers in ' + sheetName + '.');
  }
  if (create && !(optional in columns)) {
    sheet.getRange(1, width + 1).setValue(optional);
    columns[optional] = width++;
  }
  return { sheet, columns, width };
}

function pipCellText_(value) {
  return /^[=+\-@']/.test(value) ? "'" + value : value;
}

function pipJson_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
