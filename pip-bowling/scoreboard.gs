// Set BOWLING_SPREADSHEET_ID in Script Properties and create a "Bowling" sheet.
function doPost(event) {
  const reply = () => ContentService.createTextOutput('Received');
  if (!event || !event.postData || Number(event.postData.length) > 1600) return reply();

  let data;
  try {
    data = JSON.parse(event.postData.contents);
  } catch (error) {
    return reply();
  }

  const venues = [
    'Tropical Bowling Resort', 'Neon Bowling Club', 'Jungle Bowling Adventure',
    'Sky Bowling Arena', 'Grand Bowling Championship',
  ];
  const metrics = ['score', 'stars', 'correct', 'wrong', 'misses', 'pins', 'strikes', 'spares', 'bestStreak', 'rolls', 'seconds', 'unanswered'];
  if (!data || !venues.includes(data.venue)) return reply();
  if (data.unanswered === undefined) data.unanswered = 0;
  if (!metrics.every(key => Number.isSafeInteger(data[key]) && data[key] >= 0 && data[key] <= 100000)) return reply();
  if (data.stars < 1 || data.stars > 3 || data.correct + data.wrong + data.unanswered !== (data.bonus ? 5 : 4)) return reply();
  if (data.rolls < data.correct + data.wrong + data.misses) return reply();

  const id = PropertiesService.getScriptProperties().getProperty('BOWLING_SPREADSHEET_ID');
  if (!id) return reply();
  const sheet = SpreadsheetApp.openById(id).getSheetByName('Bowling');
  if (sheet) sheet.appendRow([new Date(), data.venue, ...metrics.map(key => data[key])]);
  return reply();
}
