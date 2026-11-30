// Set TENNIS_SPREADSHEET_ID in Script Properties and create a sheet named Tennis.
function doPost(event) {
  const response = () => ContentService.createTextOutput('Received');
  if (!event || !event.postData || Number(event.postData.length) > 1200) return response();

  let score;
  try {
    score = JSON.parse(event.postData.contents);
  } catch {
    return response();
  }

  const venues = [
    'Tropical Tennis Resort', 'Sunset Beach Club', 'Jungle Tennis Adventure',
    'Sky Tennis Arena', 'Grand Tennis Championship',
  ];
  const modes = ['Learning Rally', 'Arcade Rally', 'Championship'];
  const numbers = ['score', 'accuracy', 'correct', 'incorrect', 'misses', 'longest', 'smashes', 'time'];
  if (!score || !venues.includes(score.venue) || !modes.includes(score.mode)) return response();
  if (!numbers.every(key => Number.isSafeInteger(score[key]) && score[key] >= 0 && score[key] <= 100000)) return response();
  const questions = score.mode === 'Championship' ? 6 : 4;
  if (score.correct + score.incorrect !== questions || score.accuracy !== Math.round(score.correct / questions * 100)) return response();
  if (score.smashes > score.correct || score.score > score.correct * 156) return response();

  const id = PropertiesService.getScriptProperties().getProperty('TENNIS_SPREADSHEET_ID');
  if (id) {
    const sheet = SpreadsheetApp.openById(id).getSheetByName('Tennis');
    if (sheet) sheet.appendRow([new Date(), score.venue, score.mode, ...numbers.map(key => score[key])]);
  }
  return response();
}
