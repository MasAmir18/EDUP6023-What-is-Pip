// Spreadsheet-bound Google Apps Script. Create an "Archery" tab before deploying.
function doPost(event) {
  const reply = () => ContentService.createTextOutput('Received');
  if (!event || !event.postData || event.postData.length > 1500) return reply();

  let data;
  try {
    data = JSON.parse(event.postData.contents);
  } catch (error) {
    return reply();
  }

  const courses = ['Training Grounds', 'Whispering Forest', 'Waterfall Valley', 'Mountain Summit', 'Grand Championship'];
  const keys = ['score', 'stars', 'correct', 'wrong', 'misses', 'shots', 'bestCombo', 'seconds'];
  if (!data || !courses.includes(data.course)) return reply();
  if (!keys.every(key => Number.isSafeInteger(data[key]) && data[key] >= 0 && data[key] <= 86400)) return reply();
  if (data.correct + data.wrong !== 4 || data.shots !== 4 + data.misses || data.stars < 1 || data.stars > 3) return reply();

  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet && spreadsheet.getSheetByName('Archery');
  if (sheet) sheet.appendRow([new Date(), data.course, ...keys.map(key => data[key])]);
  return reply();
}
