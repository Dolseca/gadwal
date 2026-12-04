# Gadwal: setup guide

Gadwal organizes a student's day with an AI coach. It runs as a website you host for free on Cloudflare, plus
an Android app, and it uses **your** Claude API key, so your friends need no account and no code.

How the plan works: each day gets a **to-do list** of what to study, with no clock times and no durations. Only
real appointments (private lessons, school, one-off events) have times, shown in 12-hour format. The app opens
in Arabic by default, and when it's in Arabic the coach, plans, tips and study help all answer in Egyptian Arabic.
The **first exam day** for 1st, 2nd and 3rd secondary is found on the web automatically (marked official or
expected) and shared by everyone, re-checked every 3 days while it's only expected and every 2 weeks once official.

**Current facts:** every 4 days the server also looks up, for each stage in use, how the school year works
(subjects and marks per track, the exam format, special rules), the key dates (registration form deadline,
mid-year break, exams) and the newest Ministry of Education news. Each lookup starts from what the last one found,
so facts aren't lost. The coach, the planner and study help all get these facts. Students see them in Study →
"Your guide", and Today shows the next key date when it's less than 30 days away. Each lookup costs about
$0.40 (10 web searches), so 3rd secondary alone is about $3 a month. To look up again right now:

```powershell
node tools/refresh-knowledge.mjs g12 --show
```

| Part | Model | Effort | Why |
|---|---|---|---|
| Coach chat, interview, urge tips | Claude Sonnet 5.5 | low | Smart enough to read your real week, change your to-do list and spot patterns |
| Proof-photo check | Claude Sonnet 5.5 | low | Looks at the photo and says if it shows the task |
| Daily to-do plans | Claude Sonnet 5.5 | medium | Balancing lessons, topics, reviews and deadlines needs careful thinking |
| Study help (with photos) | Claude Sonnet 5.5 | medium | Explaining and checking work needs a stronger model |
| Exam-date web search | Claude Sonnet 5.5 + web search | low | One search per stage every few days, shared by everyone |
| Current facts (system, dates, news) | Claude Sonnet 5.5 + web search | medium | Every 4 days per stage in use, shared by everyone |

You can change any of these in `wrangler.jsonc` (see "Changing settings" below).

---

## 1. Try it on your PC first (free, no API key)

In this folder, in a terminal:

```powershell
npm install
```
```powershell
npm run db:init:local
```
```powershell
npm run dev
```

Open http://127.0.0.1:8787 and sign in with the `ADMIN_CODE` written in `.dev.vars`.
`.dev.vars` sets `MOCK_AI=1`, so the AI replies are stand-ins marked "Test mode". Nothing is sent to Claude and it
costs nothing. `npm test` (with `npm run dev` running) checks the whole server: 40 checks (run `npx.cmd wrangler dev --test-scheduled` first).

> **PowerShell says "running scripts is disabled on this system"?** Type `npm.cmd` instead of `npm` and
> `npx.cmd` instead of `npx`. That works without changing any Windows security setting.

## 2. Accounts you need

1. **Cloudflare** (free): already set up, and wrangler is signed in to it.
2. **Anthropic (Claude Platform)**, pay as you go: sign in at https://platform.claude.com (console.anthropic.com
   goes there too), add a small amount of prepaid credit under Billing, and **set a monthly spend limit** under
   Limits, so the bill can never surprise you. Then create an API key under API keys. Keep the key secret:
   don't paste it into chats, screenshots or code.

## 3. Put it online

Already done for this copy:

- The online database `gadwal` exists and has its tables (its id is in `wrangler.jsonc`).
- The app is published at **https://gadwal.dot-wars-cloudflare.workers.dev**.
- Your owner code is stored on Cloudflare and saved in `OWNER-CODE.txt` in this folder. Move it to a password
  manager or a safe note, then delete the file. To make a new owner code later: `node tools/set-owner-code.mjs --new`.

Still to do once: store your Anthropic API key. Paste it when wrangler asks (the typing stays hidden):

```powershell
npx.cmd wrangler secret put ANTHROPIC_API_KEY
```

After you change any code, publish again:

```powershell
npm.cmd run deploy
```

**Auto-update:** every open copy of the app checks which version is live (when it opens, when you come back to
it, and every 5 minutes). After a deploy it shows "A new version of Gadwal is ready · Update now", and updates by
itself the next time you switch away and back, after saving everything first. Nobody has to reinstall.

## 4. First use

No accounts and no codes:

1. Send your friends the link (or use Me → **Share the link**). Each phone that opens it gets its own private
   account automatically, and the app opens straight away.
2. On phones the app shows an **Install** bar. Android (Chrome) installs it with one tap; on iPhone (Safari) it
   says to tap Share → *Add to Home Screen*.
3. To use the same plan on a second device (your PC, say), go to Me → **Send my private link** and open that
   link there. Keep it private: anyone with it can open your Gadwal.

The owner code in `OWNER-CODE.txt` is optional now. It only opens an owner view with everyone's daily usage.

**Phone reminders:** Week → *Add to calendar* saves the next 7 days as a calendar file with a reminder 5 minutes
before each block. Open it to add the events to your calendar. After a big replan, add the new file again;
some calendars add copies instead of updating, so delete the old Gadwal events first if you see doubles.

## 4b. The Android app

Gadwal is also a normal Android app (`app.gadwal.planner`, version 1.2): you install it from a file, it has its
own icon, and it opens without the browser. It shows the live Gadwal inside, and adds **reminders**: a
notification 5 minutes before each block and lesson, even when the app is closed (turn them on in Me → Reminders).

**Getting it to friends:** Android phones that open the Gadwal link see **Get the Gadwal Android app · Download**
(the file is `https://gadwal.dot-wars-cloudflare.workers.dev/gadwal.apk`). Android asks once to allow installs
from the browser, then installs it.

**Updating:** changes to the website reach the app by themselves. Only changes inside `android/` (the icon,
permissions, reminders code) need a new app file: raise `versionCode` in `android/app/build.gradle`, rebuild,
and publish (below). Phones install the new file over the old one because it's signed with the same key.

**Rebuilding** (in this folder, PowerShell):

```powershell
npx.cmd cap sync android
```
```powershell
$env:JAVA_HOME = "F:\Gadwal\.tools\jdk\jdk-21.0.13.1+2"; cd android; .\gradlew.bat assembleRelease; cd ..
```
```powershell
Copy-Item android\app\build\outputs\apk\release\app-release.apk public\gadwal.apk; npm.cmd run deploy
```

**Back up `android-signing/`** (a USB stick or cloud drive). Without that key, a new version can't be installed
over the old one, and everyone would have to uninstall and reinstall.

**Google Play (optional, later):** a developer account costs $25 once. New personal accounts must first run a
closed test with at least 12 testers for 14 days. Your friends can be the testers.

## 4c. Friends, study sessions, streaks and proof photos

- **صحابي (Friends):** each phone has a 6-character friend code. A friend enters it, you accept, and then you see each other: online or studying now (and what), today's progress, streak, and proof photos from the last 3 days. Nobody sees chats, notes or plan details, and anyone can hide their status.
- **Study sessions:** the ▶ button on a task starts a count-up timer (no fixed length). Friends see "studying" while it runs.
- **Streak:** days in a row with at least one finished task.
- **Proof photos:** after finishing a task you can snap a photo. The AI checks it, and it's kept 30 days, visible to you and your friends.
- **Getting to know you:** new users start with a short chat interview. Answers like "it depends" are saved as they are, and plans use them.
- **Reminders (Android app):** before each lesson, your to-dos in the morning, an evening check, habits, and a "streak at risk" note at 10 PM. Morning and evening times are set in Me → Reminders.

- **Study groups:** Friends → Study groups. Make a group (you get a 6-character group code to share) or join one. Each group has a chat, shows who is studying right now, and posts automatic lines when someone starts studying or finishes a task with a proof photo. Up to 30 people per group and 10 groups per person. Messages are kept 60 days.
- **The coach changes settings:** tell it things like "I wake up at 10" or "make it dark" and it updates your details, reminder times, language, look, sharing and more. Settings are saved in your account, so they follow you to every device.
- **Sync:** the app checks for changes every 20 seconds and whenever you come back to it. If two devices change things at the same time, both changes are merged instead of one overwriting the other.

- **Photos and voice notes in groups:** the camera and mic buttons in a group chat. Voice notes are up to 2 minutes, and photos and voice notes are kept 30 days. In the Android app, voice notes need app version 1.2 (it asks for the microphone). Older apps show a bar asking to install the new one.
- **The syllabus (المنهج):** about once a month the server looks up this year's official units and lessons for each track (3rd secondary science, math and literary always, plus any other stage or track people use), including removed parts. The coach, planner and study help all know it, so when you say "I finished physics up to chapter 3" the coach fills in what's left by itself. Me → Subjects → "Add my track's subjects" now adds every unit too. To look it up again now:

```powershell
node tools/refresh-curriculum.mjs g12 science --show
```

- **Set-up screens:** new users (or Me → About you → "Set up my lessons and progress") go through 4 short steps: about you, lessons (subject, days, start and end, or just write them), how far you got in each subject (picked from this year's syllabus), and your routine (focus time, phone, goal, other commitments).
- **Roadmap to the exams:** Week tab → "Your roadmap to the exams". Every unit you have left goes into a week, revision starts 4 weeks before the first exam, and the daily plans and the coach follow it. It shows if you're on track or how many units behind.

## 4d. GitHub and app updates (like Lock In)

The code is at https://github.com/Dolseca/gadwal and each Android version is a GitHub release with `Gadwal.apk`. The app checks the latest release and shows "Gadwal app X is out · Download" when there's a newer one (website changes still reach everyone by themselves). To publish a new Android version (only needed when `android/` changes):

```powershell
node tools/release-android.mjs "What's new"
```

It raises the version, builds and signs the APK, commits, pushes and creates the release. Then run `npm.cmd run deploy`.

## 5. Costs and limits

- Cloudflare's free plan is enough for you and your friends (100,000 requests a day).
- Claude usage is billed to your Anthropic account. The coach now runs on Sonnet: about $0.01-0.02 per message (it was about $0.001 on Haiku). Expect roughly **$4-8 per active friend per month**; check Usage in the Anthropic Console after the first week.
- Each phone has daily limits: 60 coach messages, 8 plans, 40 study questions 20 proof photos, 300 group messages and 40 photos or voice notes a day (Cairo time).
- Everyone together is capped too, so the bill stays small even if the link spreads beyond your friends:
  300 coach messages, 30 plans, 120 study questions and 300 proof photos a day, and at most 60 new phones a day (10 from one network).
  At those caps the worst case is roughly $4 a day; your monthly spend limit at Anthropic is the final stop.

## 6. Changing settings

Edit the `vars` in `wrangler.jsonc`, then run `npm run deploy` again:

- `CHAT_MODEL`, `PLAN_MODEL`, `STUDY_MODEL`: for example `claude-haiku-5-5`, `claude-sonnet-5-5`, `claude-opus-5-5`.
- `CHAT_EFFORT`, `PLAN_EFFORT`, `STUDY_EFFORT`: `low`, `medium` or `high`. Higher is slower and costs more.
- `DAILY_CHAT`, `DAILY_PLAN`, `DAILY_STUDY`, `MAX_FRIENDS`: the limits above.
- `SEARCH_MODEL` (optional): the model that looks up the exam date; it defaults to `claude-sonnet-5-5`.
  Web search must stay allowed for your organization in the Claude Console. If it's turned off, the lookup
  says "not announced yet" and students can set the date themselves in Me.
- `KNOWLEDGE_DAYS`: how often the current facts are looked up again (default 4). `7` halves the cost.
  The schedule itself is `triggers.crons` (every 3 hours; most runs only check the date and stop).

To change a secret later, run the same `npx wrangler secret put ...` command again.

## 7. If something goes wrong

| What you see | What to do |
|---|---|
| "The AI isn't switched on yet" | The `ANTHROPIC_API_KEY` secret is missing: run step 3's command, then `npm run deploy`. |
| "The AI is out of credit" | Add credit in the Anthropic Console. |
| "The AI key was rejected" | Make a new API key and store it again with `npx wrangler secret put ANTHROPIC_API_KEY`. |
| "You've reached today's limit" | It resets the next day, or raise the limit in `wrangler.jsonc`. |
| A friend lost their code | Remove them in Me → Friends and create a new invite. Their data stays. |
| You lost your owner code | Make a new one and store it with `npx wrangler secret put ADMIN_CODE`. |
| Errors mentioning CPU limits | Cloudflare's free plan allows little CPU per request; the $5/month Workers Paid plan removes that limit. |

Logs: `npx wrangler tail` shows the live server log while people use the app.

## 8. Privacy

- Each person's data (plan, habits, chats, the coach's memory notes) is stored under their own code in your
  Cloudflare database. The app doesn't show it to anyone else, including you. As the Cloudflare account owner
  you could technically open the database in the Cloudflare dashboard, so tell your friends that honestly.
- Messages, photos and plan data are sent to Anthropic's API to get AI answers. By default Anthropic doesn't
  train models on API data.
- Invite codes are stored only as fingerprints (hashes), never as the codes themselves.

## Files

| Path | What it is |
|---|---|
| `public/index.html` | The whole app (Arabic and English) |
| `public/sw.js`, `public/manifest.webmanifest`, icons | Install-as-app and offline support |
| `src/worker.js` | The server: invite codes, saved data, daily limits, calls to Claude |
| `src/prompts.js` | What the coach, planner and study helper are told, and the reply formats |
| `src/mock.js` | The free stand-in AI used when `MOCK_AI=1` |
| `schema.sql` | Database tables |
| `test/api-test.mjs` | End-to-end server test (`npm test`) |
| `tools/make-icons.mjs` | Redraws the app icons |
| `tools/set-owner-code.mjs` | Makes a new owner code, stores it on Cloudflare, saves it to `OWNER-CODE.txt` |
| `tools/refresh-knowledge.mjs` | Looks up a stage's current facts on the live app right now (uses `OWNER-CODE.txt`) |
