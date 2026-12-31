# The Last Bequest — Outgunned Adventure

The front page (`index.html`) is a splash screen with one button per act. Act I leads to the office (`office.html`), Act II to the cabin (`cabin.html`). To open an act, edit `data/acts.json`: set `open` to `true` and add its `title`. Leave titles out while an act is sealed, because anything in the data files can be read from the page source.

## The Case Office

A 1930s office desk on screen: a newspaper holding the player's pack (notice, blank adventurer sheet, travel journal),
the invitation letter in its envelope, a stack of character dossiers (portrait, backstory, recruitment assessment,
photographs, documents and a fillable adventurer sheet), the rulebooks, and a card-index cabinet whose five drawers hold
the player handouts. Static site — works on GitHub Pages.

## The desk
The scene is a photo (`assets/scene/desk.jpg`, 16:9). Clickable areas are laid over the real objects in the `PHOTO SCENE`
and `handout drawers` blocks at the end of `css/style.css`. Phones show the same desk, smaller. Make sure you have the right
to publish whichever desk image you use.

## What to edit

| What | Where |
|---|---|
| Invitation letter (in the envelope) | `data/letter.txt` — `**bold**`, `*italic*`; an italic name line followed by the same name typed becomes a handwritten signature |
| Miss Marsh reading the letter aloud | `assets/audio/letter-eleanor-marsh.mp3`. Plays when the letter opens, stops when it closes, lowers the background music and stops the Spotify playlist while it plays |
| Miss Marsh handing over each folder (30-second spoken summary) | `assets/characters/<name>/recruitment.mp3` (or set `assessmentAudio` for that character in `data/characters.json`). Starts when the Recruitment Assessment page is shown; the "pause" / "hear again" button controls it. Same music ducking and playlist stop as the letter. No file, no button |
| The teaser trailer (act page) | `assets/video/teaser.mp4` and a still `assets/video/teaser-poster.jpg`. A "Watch the teaser" button appears under the acts only if the video file is there; it opens a pop-up player that plays at once and stops when closed |
| Notice on the newspaper | `data/messages.txt` |
| Player's pack PDFs (newspaper) | `pack` list in `data/site.json`, files in `assets/pdf/` |
| Handouts (cabinet drawers) | `data/handouts.json` — add `{ "title": "...", "src": "assets/handouts/<drawer>/file.jpg" }` to a drawer. Images, PDFs and `.txt` all work |
| Each character's role and short description | `data/characters.json` (`role`, `blurb`) |
| Backstory and recruitment assessment | `assets/characters/<name>/backstory.txt` and `recruitment.txt` (Markdown-style text is fine) |
| Handwritten margin notes | in those files, a line `*Handwritten in the margin*` followed by the note, or any line starting `> ` |
| Adventurer sheets | `assets/characters/<name>/sheet.pdf` (fillable PDF) |
| Rulebook PDFs | `assets/pdf/quickstart.pdf`, `assets/pdf/rulebook.pdf` |
| Site title / year | `data/site.json` |
| Casting book (left shelf) | `data/config.json`: leave `url` empty for a private on-device book, or paste the Google Apps Script web app URL (and table word) to share it. Setup steps are in `GM Notes/Casting book/SETUP.txt` |
| Next session date (hourglass) | `data/session.json`: `next` as `YYYY-MM-DDTHH:MM`, optional `note`. Blank hides it |
| Case files (green cabinets) | `data/casefiles.json`: tabs of items, same format as handouts. Files in `assets/casefiles/` |
| Strong Room door (act-by-act handouts) | Encrypted bundles in `data/door.json` and `assets/door/`, each opened by its own number. Ask Claude to build or replace them |
| Links on the front page (Alchemy, Archivist) | `data/links.json` (`label`, `url`; an empty `url` hides the link) |
| Act buttons on the front page | `data/acts.json` (`open`, `title`, `href` per act). Styling in `css/splash.css`, behaviour in `js/splash.js` |
| Spotify playlist (toolbar ♫ button) | the playlist id is in `office.html` and `cabin.html` (`data-src` of the iframe inside `#playlistPanel`). The playlist must be public on Spotify. `js/playlist.js` and the `.pl-panel` rules in `css/extras.css` |
| Table board (toolbar button) and the Director's screen | `director.html` (private, opens with the Director code; `js/director.js`, `css/director.css`) writes the Heat, chase counter and party status; `js/table.js` and `css/table.css` show them to players as the "board" button on the desk and cabin. Set up once with `GM Notes/Table board/SETUP.txt` and paste the web app URL into `data/config.json` -> `table.url`. Scene notes, the write token and the diary audio are encrypted in `data/table-key.json` and `assets/director/sound/*.bin`. To change them, re-run the build script with the Director code |
| Wide view of the table board (`wide.html`) | The same board spread over a big screen: the table, the player’s own page and their file (backstory, assessment, photographs, documents) side by side. `?view=table`, `?view=me` or `?view=dossier` (or a mix such as `?view=table,me`) shows only those columns, so each can sit in its own window on its own screen. Same code as the board: `js/table.js` (look for `WIDE`) and the "wide.html" block at the end of `css/table.css`. The chosen character is kept in the browser, so every window shows the same player |
| Table board browser add-on (download page) | `extension.html` explains and offers the download `assets/extension/table-board-extension.zip`. The add-on's source lives in `D:\\Outgunned\\Table board extension\\table-board-extension\\`; to publish a new version, re-zip that folder over the file in `assets/extension/`, bump `version` in its `manifest.json`, and update the version line in `extension.html`. `board.html` is the same board as a plain web page (phones, other browsers). The front-page card comes from `data/links.json` |

## Things to find
The dice (the pens on the desk), the casting book (red ledger on the shelf), the case files, the strong room door and the notebook
(toolbar) are labelled when you hover. Everything else is for players to discover.

## Preview locally
    python -m http.server 8000
then open http://localhost:8000 (opening a page directly will not load the data files).

## Publish on GitHub Pages
Repo → Settings → Pages → Deploy from a branch → `main` / `(root)`.
Files must be under 100 MB each. Pages sites are public.
