# MogulMoulder

A job application desk that runs on your own computer. It searches job boards, checks which jobs really fit you, makes a tailored CV and email for each one, and waits for your yes before any email is sent.

![The Today page of the dashboard](docs/dashboard.png)

![Reviewing one application](docs/review.png)

It is built on the open-source job search engine [career-ops](https://github.com/career-ops-hq/career-ops). See [Credits](NOTICE.md).

## What it does

1. **Learns who you are.** Upload all your resumes, as many and as long as you like. The AI merges them, points out where they disagree, and asks you questions.
2. **Lets you decide what is true.** You mark each skill as "I have it", "Learning" or "No". You read and correct one master CV. Everything later is built from it.
3. **Finds jobs** for the roles, countries and cities you choose.
4. **Asks before it assumes.** If a job needs a skill that is not on your list, it asks you first.
5. **Prepares the application:** a black-and-white CV that applicant tracking systems can read, a cover letter and a short recruiter email.
6. **Finds a recruiter** with your own Apollo or Hunter account, if you connect one.
7. **Waits for you.** You read, edit and approve each email. Then you follow applications, interviews and offers in the dashboard.

## Try it in one minute

You need [Node.js](https://nodejs.org) 22.19 or newer and [Git](https://git-scm.com).

```bash
git clone https://github.com/prathamgulliya4240/mogul-molder.git
cd mogul-molder
npm install
npm run demo
```

Open http://localhost:4322. The demo uses an invented person and invented companies.

## Use it for real

```bash
npm install
npm run setup    # downloads career-ops and the browser that makes PDF files
npm start
```

Open http://localhost:4321 and follow the eight setup steps.

### Choose an AI

| Choice | What you need |
|---|---|
| Claude API | An API key from the [Claude Console](https://platform.claude.com) |
| Claude Code | [Claude Code](https://code.claude.com) installed and signed in on this computer. No API key |
| OpenAI-compatible | An address and model name. Works with OpenAI, or with [Ollama](https://ollama.com) so that your data stays on your computer |

Small local models can make more mistakes. The fact check still applies to them.

### Connect email and contacts (optional)

- **Email:** by default, approving an email makes a draft file that you open and send yourself. You can instead connect a mail account. Gmail needs an [app password](https://support.google.com/accounts/answer/185833).
- **Contacts:** add your own Apollo or Hunter API key. Only addresses that the service has verified are used, with a daily credit limit.

### Run it every day

Set a time in Settings, which works while MogulMoulder is open. To run it when the dashboard is closed:

```bash
npm run schedule -- 09:00
npm run schedule -- off
```

A scheduled run prepares applications. It never sends anything.

## What it does not do

- It does not submit application forms by itself. It gives you the CV and texts, and you submit. If you use an AI agent with a browser, such as Claude Code, the `/apply` command can fill in a form and stop before the submit button.
- It does not write for employers who forbid AI. It shows you their rule and leaves that job to you.
- It does not read your inbox. You update replies and interviews yourself.

## How it stays honest

A check without AI compares every generated CV with your master CV. A new employer, job title, date, degree, skill or number blocks the application until you fix it. It cannot judge the meaning of every sentence, so read each CV before you approve it.

## Your data

- Everything personal is in the `workspace/` folder. Git ignores it.
- Your resumes, answers and the job postings go to the AI you choose. A company's web address goes to the contact service you choose. Job boards see normal search requests.
- API keys are stored unencrypted in `workspace/secrets.json`. You can use environment variables instead: see [.env.example](.env.example).
- The dashboard only answers on your own computer.

More in [SECURITY.md](SECURITY.md).

## Use it responsibly

You are responsible for what you send. Write to few, well-chosen people. Follow the terms of the job boards and the email and privacy laws where you live. MogulMoulder limits emails per day and writes to the same person at most once a week.

## For developers

```bash
npm test                # no network or keys needed
npm run check:private   # looks for personal data before you publish
node src/cli.mjs help   # command line
```

| Path | What |
|---|---|
| `src/onboarding.mjs` | Merging resumes, questions, master CV |
| `src/pipeline.mjs` | Search, match, tailor, queue |
| `src/facts.mjs` | The fact check |
| `src/actions.mjs` | Everything the dashboard and command line can do |
| `src/server.mjs`, `public/` | The dashboard |
| `scripts/setup.mjs` | The pinned career-ops version |

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE). career-ops is also MIT: see [NOTICE.md](NOTICE.md).
