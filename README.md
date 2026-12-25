# Project brain (prototype)

A construction administration tool for architects. Drawings, specs, RFIs, ASIs, submittals, and field notes are linked, so opening any one shows the others that matter.

All project content here is made up. Do not commit real project documents to this repo.

## Run it

Open `index.html` in a browser. There is nothing to install.

    node --test test/engine.test.js

## Files

- `js/data.js`: the sample project
- `js/engine.js`: finds citations, suggests links, layers changes over the original set
- `js/sheets.js`: draws the sample sheets
- `js/app.js`: the interface

## How links are made

- **Named:** the text cites the item, such as `4/A-501` or `07 62 00, 2.3.B`.
- **Suggested:** both items use the same distinctive construction terms. The shared terms are shown as the reason.
- **Confirmed:** a person confirmed or added the link. "Not related" hides a link.

A change document with before and after text shows both on each item it changes. One without them flags the items it cites.

## Not built yet

- Reading real PDFs (sheets, detail boundaries, spec paragraphs)
- Claude for suggestions; today they come from a fixed phrase list in `js/engine.js`
- Email or Procore intake; documents are pasted in
- Accounts and shared storage; everything saves in one browser only
