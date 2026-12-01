# CV Builder

Build several versions of your CV from one set of entries, preview the PDF as you work, and match it to a job.

## Features

- **Versions:** keep a software CV, a hardware CV and one per job, all from the same data.
- **Live preview:** the PDF updates as you choose, reorder and edit.
- **Design:** three templates, accent color, four spacings, and "Fit to one page".
- **Suggestions:** a score, spelling and wording checks, one-click fixes with undo, and a link checker.
- **Job match:** paste a job post to see covered and missing skills and the best projects for it.
- **Applications:** track each job and the CV you sent.
- **Downloads:** PDF, LaTeX, plain text and Markdown.
- **Safety:** automatic backups, import and export.

Press `Ctrl K` to search everything.

## Run it

You need Node.js 22.18 or newer, and `pdflatex` (TeX Live) with the lmodern, helvet, charter, titlesec and enumitem packages.

```bash
npm install
npm run dev
```

Then open http://127.0.0.1:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app and the API together |
| `npm start` | Builds the app and serves it with the API on port 3001 |
| `npm test` | Runs the tests |
| `npm run lint` | Runs ESLint |

## How it's organized

- `src/`: the interface (React and TypeScript)
- `shared/`: types, suggestions, job matching and text export
- `server/`: the API (Express and TypeScript), LaTeX and storage
- `server/db.json`: your CV entries
- `server/data/`: versions, applications, backups and PDFs. Not committed.

The API only accepts requests from this computer.
