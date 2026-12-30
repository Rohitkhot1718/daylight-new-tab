<p align="center"><img src="public/icon/128.png" width="96" alt="Daylight icon"></p>

<h1 align="center">Daylight: New Tab</h1>

<p align="center"><b>A calm new tab for Chrome, with an AI assistant that knows your day.</b></p>

<p align="center">Made by <a href="https://github.com/Rohitkhot1718">Rohit Khot</a></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3fb950" alt="license MIT"></a>
  <img src="https://img.shields.io/badge/Chrome-Manifest_V3-4285F4?logo=googlechrome&logoColor=white" alt="Chrome Manifest_V3">
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-ff9f0a" alt="PRs welcome"></a>
</p>

<p align="center">
  <a href="https://github.com/Rohitkhot1718/daylight-new-tab/releases/latest/download/daylight.zip"><b>Download</b></a> ·
  <a href="#features">Features</a> ·
  <a href="#install">Install</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#contribute">Contribute</a>
</p>

<p align="center"><img src="assets/work.jpg" width="100%" alt="A Work page with a large clock, tasks, calendar, weather, focus timer and notes over a mountain at night"></p>

You open a new tab many times a day. It should help you for a second, then get out of the way.

Daylight starts with a big clock, a search bar and a few useful widgets. Keep what helps you and remove the rest. It's free and open source, with no account and no tracking.

## Features

### An assistant that gets things done

Press `I` and ask in your own words.

| You say                                    | Daylight does                                 |
| ------------------------------------------ | --------------------------------------------- |
| "What do I have today?"                    | Reads your events, meetings, tasks and habits |
| "Remind me to call the bank tomorrow at 4" | Sets a reminder that rings                    |
| "Add milk and bread to my tasks"           | Adds both                                     |
| "Move my dentist visit to Friday"          | Finds it and changes the date                 |

It asks before it deletes anything. You choose the AI provider and use your own key.

### 20 widgets

|                             |                                                                           |
| --------------------------- | ------------------------------------------------------------------------- |
| **Plan your day**     | Tasks, Calendar, Meetings, Habits, Daily Progress, Focus timer, Countdown |
| **Write things down** | Notes with Markdown and checklists, Sticky notes                          |
| **Get back to work**  | Tab Groups, Jump Back In, Recent Docs, Bookmarks                          |
| **GitHub**            | Pull requests, reviews, issues and your activity                          |
| **At a glance**       | Clock, Weather, World Clock, Now Playing, Photos                          |

- **Reminders ring** even when no new tab is open, as long as Chrome is running. Meetings ring 10 minutes before and again when they start, with a **Join** button.
- **Meetings** come from your Google or Outlook calendar, with a button to join the call.
- **Now Playing** controls music or video from another tab.
- **The focus timer** has rain, wind and brown noise.

### A page for each part of your day

Daylight comes with two moods, **Work** and **Chill**. Each has its own widgets, apps and wallpaper, and you can add more. Press `1` or `2` to switch. Use a new photo every day, a live space scene or your own picture, then change the clock, colours and glass look.

<p align="center"><img src="assets/chill.jpg" width="100%" alt="A Chill page with a large clock, music, notes and weather over a misty forest"></p>

## Install

No coding needed. You only need Chrome on a computer.

1. [Download daylight.zip](https://github.com/Rohitkhot1718/daylight-new-tab/releases/latest/download/daylight.zip).
2. Unzip it into a folder you'll keep, such as Documents. Chrome runs Daylight from this folder, so don't move or delete it.
3. In Chrome, open `chrome://extensions`.
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked** and choose the unzipped folder, the one with `manifest.json` inside.
6. Open a new tab. If Chrome asks, choose to keep Daylight.

**To update:** download the new zip and unzip it into the same folder, replacing the old files. Then click the reload button on Daylight in `chrome://extensions`. Don't remove the extension, because that deletes your data.

### If something goes wrong

- **"Manifest file is missing":** you chose the wrong folder. Open the unzipped folder and choose the one that has `manifest.json` directly inside.
- **The new tab didn't change:** check that Daylight is turned on in `chrome://extensions`, and turn off any other new tab extension.
- **It stopped working after you moved the folder:** move the folder back to where it was, then reload Daylight.

## First steps

1. Press `1` for Work or `2` for Chill.
2. Press `W` to add a widget.
3. Drag a widget to move it. Right-click it to change its size or remove it.
4. Press `B` to change the wallpaper.
5. Press `,` for settings, where you can also save a backup.

**Set up the assistant:** open **Settings → AI** and enter your provider's address, key and model. Any service that supports the OpenAI chat format works. Then press `I` to chat.

**Show your meetings:** open **Settings → Calendars**. Connect Google Calendar, or paste an `.ics` link from Google, Outlook or Apple. Treat that link like a password.

<details>
<summary><b>Connect Google Calendar</b></summary>

Daylight has no server, so you use your own free Google client ID. You set it up once, and Daylight can only read your calendar.

1. [Create a Google Cloud project](https://console.cloud.google.com/projectcreate). You don't need to turn on billing.
2. [Open the Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) and click **Enable**.
3. [Set up the consent screen](https://console.cloud.google.com/auth/overview). For a work account, choose **Internal** if you can. Otherwise choose **External**, then click **Publish app** under **Audience**. If you leave it in Testing, Google asks you to connect again every 7 days.
4. [Create a client](https://console.cloud.google.com/auth/clients) of type **Web application**. Under **Authorized redirect URIs**, add this link exactly:
   ```
   https://dpofbiapceanjpaefmoeifkjilhhdbdd.chromiumapp.org/
   ```
5. Copy the client ID, paste it in **Settings → Calendars** and click **Connect**.

Google may say the app isn't verified. That's your own project, so you can continue. You never need the client secret. Your company may block new apps; if so, ask your IT team.

</details>

<details>
<summary><b>Keyboard shortcuts</b></summary>

| Key                 | Action                |
| ------------------- | --------------------- |
| `/` or `Ctrl K` | Search or open an app |
| `1` to `9`      | Switch mood           |
| `A`               | All apps              |
| `W`               | Add a widget          |
| `E`               | Edit layout           |
| `Ctrl Z`          | Undo a layout change  |
| `B`               | Wallpaper             |
| `O`               | Notes                 |
| `I`               | Assistant             |
| `H`               | Hide widgets          |
| `N`               | Night                 |
| `,`               | Settings              |
| `Esc`             | Close                 |

The full list is in **Settings → Shortcuts**.

</details>

## Privacy

- Your browsing history never leaves your device.
- Weather uses your approximate location.
- Google gets the site names of your apps and bookmarks to show their logos.
- The assistant sends your chat, and the items it needs, such as tasks or meetings, only to the AI provider you add.
- Google Calendar is read-only. Your meetings go straight from Google to your browser.
- Your GitHub token is sent only to GitHub.

Chrome asks for several permissions, such as history, tabs and bookmarks. Each one is explained in [wxt.config.ts](wxt.config.ts).

## How it works

There is no server. Everything runs in the extension.

- **Fast start:** your page is saved in two places, so the first frame can show without waiting for Chrome's storage. Widgets load only when you use them.
- **Reminders:** a background worker sets one alarm for the next reminder, then sleeps.
- **Google Calendar:** the extension talks to Google directly with your own client ID, and renews access by itself.
- **Calendar links:** a small `.ics` reader handles repeating events, changed dates and time zones without a library.
- **Assistant:** it works through five tools: `get_today`, `list`, `create`, `update` and `delete`. Every request is checked before your data changes.
- **Few packages:** only React, React DOM, Zustand and Lucide icons ship with it. The download is about 0.5 MB.

```
src/
  entrypoints/    the new tab page, background worker and media reader
  components/
    board/        the grid: drag, move and resize
    shell/        wallpaper and the bottom bar
    panels/       settings, assistant, notes and apps
    widgets/      one file per widget
  lib/            data, storage, calendar, reminders and the assistant's tools
  styles/         design tokens and CSS
```

Built with [WXT](https://wxt.dev), React, TypeScript, Tailwind CSS and Zustand.

## Contribute

Daylight is open to everyone, and a first pull request is welcome.

```bash
git clone https://github.com/Rohitkhot1718/daylight-new-tab.git
cd daylight-new-tab
npm install
npm run dev
```

Chrome opens with Daylight loaded and updates as you save. [CONTRIBUTING.md](CONTRIBUTING.md) shows how to add a widget and send a pull request.

**Good places to help:**

- **Easier AI setup:** pick a provider from a list and test the key
- **A short welcome** for people opening Daylight for the first time
- **Show the widget** when the assistant adds something you can't see on the page
- **Clearer text** on very bright wallpapers
- **A new widget** you'd use every day

Found a bug or have an idea? [Open an issue](https://github.com/Rohitkhot1718/daylight-new-tab/issues).

If you like Daylight, a star helps other people find it.

## License

[MIT](LICENSE) © 2026 [Rohit Khot](https://github.com/Rohitkhot1718). Use it, change it and share it.
