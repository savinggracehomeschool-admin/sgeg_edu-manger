# SGEG Report Generator

Bulk PDF report card generator for Saving Grace Homeschool.

Upload a CSV → map columns → download a ZIP of A4 PDF report cards, one per student.

## Setup

```bash
npm install
npm start
```

Then open **http://localhost:3001** in your browser.

## How to use

1. **Upload CSV** — Drop in a Canvas gradebook export or any student CSV (one row per student, columns per subject)
2. **Map Columns** — Tell the app which columns are Student Name, Grade, DOB, Curriculum, and which are subjects
3. **Preview** — Review the parsed student list before generating
4. **Generate** — Click Generate and a ZIP of PDFs downloads automatically

## CSV format

The app expects a **wide** CSV: one row per student, with columns for each subject mark.

```
Student Name,Grade,Date of Birth,Curriculum,Mathematics,English,Science
John Smith,10,2010-05-14,CAPS,78,82,91
Jane Doe,10,2011-03-22,CAPS,65,70,88
```

If you export from Canvas (which is one-row-per-submission), convert it first with the included Python script or Google Sheets.

## Tech stack

- **Server**: Node.js + Express
- **PDF rendering**: Puppeteer (headless Chrome)
- **ZIP bundling**: Archiver
- **Frontend**: Vanilla HTML/JS + Tailwind CDN (no build step)
- **CSV parsing**: PapaParse CDN

## Requirements

- Node.js 18+
- Chrome/Chromium installed (Puppeteer downloads its own)
