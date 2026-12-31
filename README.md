# C1 Advanced trainer

A web app to prepare for the digital **Cambridge C1 Advanced** exam. It has a practice mode, a realistic exam mode, statistics on what goes wrong most often, and exercises written automatically from repeated mistakes.

![The exam screen: text on the left, questions on the right, question bar at the bottom](docs/images/exam.png)

I built it for my own exam, so it has exactly one user. The code is public; the exam material is not (see [Content](#content)).

## Features

**Practice**
- By exam part, by topic, or as a 15-minute session a day: what is due for review, then at least two different exercises, chosen to fit your own pace
- Instant marking with an explanation for every question; the multiple matching exercises are checked as a whole, with a button at the end
- Missed questions come back after 1, 3, 7 and 16 days
- "I guessed" counts a lucky answer as something to review

**Mock exams**
- Modelled on the digital test: question bar, highlighting, notes, side-by-side panes, text sizes and contrast modes
- The server keeps the time limit; a reload or a lost connection does not lose work
- Listening plays once through, without pause; Writing has a word count and no spell checker
- The answers stay on the server until the paper is handed in
- Results with an estimate on the Cambridge English Scale

**Statistics**
- Topics most often wrong, results by exam part, progress by week, time per question
- Three mistakes in the last ten answers on a topic make it a *repeated mistake*. The app then writes new exercises on it, overnight or on request

**Writing and speaking**
- Writing is marked on the four official criteria, with each error quoted, corrected and explained. These errors feed the same statistics
- Speaking uses the timing of the exam: record, get a transcript, then feedback on grammar, vocabulary and organisation

| Practice | Statistics |
|---|---|
| ![A wrong answer with its explanation](docs/images/practice.png) | ![Statistics by topic and repeated mistakes](docs/images/stats.png) |

## Try it

Needs Node 24 or later. No account and no database: the demo uses an embedded Postgres and a short original test.

```bash
git clone https://github.com/kin0me/c1advanced.git
cd c1advanced
npm install
npm run demo
```

Then open http://127.0.0.1:3000. The AI features need the worker, so their jobs simply wait in the demo.

## How it works

```mermaid
flowchart LR
  B[Browser] --> V[Next.js on Vercel]
  V --> N[(Neon Postgres)]
  V --> S[(Vercel Blob, private)]
  W[Worker at home] --> N
  W --> S
  W --> C[Claude, through a local relay]
  W --> T[faster-whisper, local]
```

The web app never calls the AI itself. It writes a job to the database, and a small [worker](worker/README.md) on a home network picks it up, asks Claude and saves the result. The worker only makes outgoing connections, so nothing at home is exposed. When it is off, everything else keeps working and jobs wait.

Some choices that may be of interest:

- **Generated questions are checked blind.** A second request solves each question without seeing the answer. If the two disagree, or another option also fits, the question is dropped.
- **The AI marker is measured.** It marks scripts that Cambridge examiners have already marked, and the app shows the average gap. On the 12 official sample scripts it was 0.5 points out of 5 for three of the criteria and 0.9 for content, slightly stricter than the examiners.
- **Browser data goes through an allow-list.** Only named fields of a question are sent, so a new field cannot leak an answer by accident.
- **Access is tested.** A test fails if a page, server action or API route does not check the user first.

| Folder | What is in it |
|---|---|
| `src/lib/` | marking, Cambridge scale, repeated mistakes, spaced review |
| `src/server/`, `src/app/` | data access, pages, server actions |
| `src/components/exam/` | the exam screen |
| `worker/` | AI jobs, prompts, speech to text |
| `scripts/` | content checks and import, migrations, demo |
| `examples/` | the demo test |

Built with Next.js 16, React 19, TypeScript, Tailwind CSS 4, Drizzle, Neon, Logto and Zod.

## Content

This repository holds **no Cambridge tests, recordings or photos**. The tests I practise with come from books and sample papers that are protected by copyright, so they stay out of Git. What you find here is original: a demo test in `examples/`, and in `content/` three sets of writing and speaking tasks and eight sets of Reading and Use of English exercises. Only the standard task instructions and short wording from the public assessment scales follow Cambridge.

To use your own material, write it as JSON in the format of [`src/lib/content-schema.ts`](src/lib/content-schema.ts), with [`examples/demo.json`](examples/demo.json) as a model:

```bash
npm run content:check    # schema, marks, answer keys, quotes, media
npm run content:import   # can be repeated: ids are stable, statistics are kept
```

[`.claude/skills/add-material`](.claude/skills/add-material/SKILL.md) describes the same steps for Claude Code, starting from a PDF or an MP3.

## Run your own

1. `npm install`, then copy `.env.example` to `.env.local` and fill it in: [Neon](https://neon.com), [Logto](https://logto.io) and a **private** [Vercel Blob](https://vercel.com/docs/vercel-blob) store.
2. In Logto, add the redirect URI `<APP_URL>/callback` and the post sign-out URI `<APP_URL>`.
3. `npm run db:migrate`, then `npm run content:import`.
4. Set `ALLOWED_USER_ID` to your Logto user id. Everybody else is refused, and until it is set nobody has access.
5. Change the exam date, the time zone and the mock exam calendar in [`src/lib/plan.ts`](src/lib/plan.ts).
6. Set the same variables in Vercel, without `RELAY_*`, and deploy with `npx vercel deploy --prod`. If the project is connected to your Git repository, every push to `main` deploys the site. Migrations and content are never run by a deployment: repeat step 3 when they change.
7. For AI feedback, start the [worker](worker/README.md).

## Checks

```bash
npm run typecheck
npm test
npm run content:check
npm run build
```

## Limits

- The score is an estimate. Cambridge publishes only a few points of each conversion table, and the values between them are interpolated.
- Pronunciation and interaction cannot be judged from a transcript, so you mark them yourself.
- One user only, by design.

## License

[GNU Affero General Public License v3.0](LICENSE). You may use, change and share this code. If you distribute it, or let others use a changed version over a network, you must offer them its source code under the same license.

## Disclaimer

This is a personal project. It is not affiliated with, endorsed by or connected to Cambridge University Press & Assessment. "Cambridge English" and "C1 Advanced" are used only to say which exam the app prepares for.
