# Project brain (prototype)

A construction administration tool for architects. Drawings, specs, RFIs, ASIs, submittals, and field notes are linked, so opening any one shows the others that matter.

All project content here is made up. Do not commit real project documents to this repo.

## Run it

    python3 -m http.server 8000

Then open http://localhost:8000. Opening `index.html` directly also works for the sample project, but browsers block the PDF reader that way.

    node --test test/*.test.js

## Add your own PDFs

Choose **Project files**, then add drawings, specs, RFIs, ASIs, or addenda. PDFs are read and stored in your browser. They are not uploaded.

- **Sheets:** the number and title come from the title block.
- **Details:** found by their number, title, and scale line. Anything missed can be outlined by hand.
- **Specs:** split into sections, articles, and lettered paragraphs.
- **Later files:** an ASI or addendum replaces the sheets and sections it contains, and the text differences are recorded as changes.
- **Things to check:** pages with no readable text, callouts that point to a missing detail, and section numbers that disagree.

## Files

- `js/parse.js`: turns positioned PDF text into sheets, details, rooms, and spec paragraphs
- `js/project.js`: combines files into one project and works out what later files changed
- `js/engine.js`: finds citations and suggests links
- `js/files.js`: opens, stores, and draws PDFs with pdf.js (`vendor/pdfjs`, version 6.4.299, Apache 2.0)
- `js/app.js`: the interface
- `js/data.js`, `js/sheets.js`: the made-up sample project

## How links are made

- **Named:** the text or a drawing callout cites the item.
- **Suggested:** both items use the same construction terms. The shared terms are shown as the reason.
- **Confirmed:** a person confirmed or added the link. "Not related" hides a link.

## Not built yet

- Scanned pages and text saved as line work (needs text recognition)
- Claude for suggestions; today they come from a fixed phrase list in `js/engine.js`
- Email or Procore intake
- Accounts and shared storage; everything saves in one browser only
