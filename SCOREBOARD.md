# Connect the PIP Score Board to Google Apps Script

The Score Board accepts Archery results out of four questions and Bowling results out of four, or five when the bonus question is played. It uses correct preposition answers for these two games. The games still show their sporting points in their own results. The site's Score Board also supports the existing games, quizzes, certificates, and moderated reviews.

1. Open the Google Sheet currently used for PIP scores, and open **Extensions → Apps Script**. Save a copy of your current code before replacing its Score Board handlers.
2. Paste [apps-script-scores.gs](apps-script-scores.gs) into the Apps Script editor. Keep one active `doGet` and one active `doPost` in the project.
3. Under **Project Settings → Script properties**, add `PIP_SPREADSHEET_ID` with the ID of your current spreadsheet. The default tab names are `Scores` and `Reviews`. If your existing tabs have different names, set `PIP_SCORES_SHEET` and `PIP_REVIEWS_SHEET` to their exact names. Keep the existing data and column headers. The script matches columns by header, including common variants like `Timestamp`, `Class`, and `Approved`. Empty tabs get headers on their first submission.
4. Under **Deploy → Manage deployments**, edit the existing web app and choose **New version**. Keep its existing access settings if they already let students use the scoreboard. Editing the deployment keeps its current `/exec` URL. If you make a separate deployment, set `SCORE_ENDPOINT` in `index.html` to its new `/exec` URL and redeploy the site.
5. Open Scores on the PIP website. Check that the existing scores and reviews load, then finish an Archery or Bowling round and open **Scores** to save the result. For new reviews, set `status` (or `Approved`) to `Approved` in the spreadsheet to make them visible.

Required score headers are `time, name, game, score, max`, with optional `className`. Review headers are `time, name, rating, comment`, with `status` for moderation. The endpoint returns the score and review fields used by the website. Any class value is stored in the score sheet.
