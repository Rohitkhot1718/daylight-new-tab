# Contributing to Daylight

Thanks for helping. Bug reports, ideas, design feedback and code are all welcome.

## Report a bug or share an idea

[Open an issue](https://github.com/Rohitkhot1718/daylight-new-tab/issues). For a bug, tell us:

- what you did, what happened and what you expected
- your Chrome version and computer (Windows, Mac or Linux)
- a screenshot, if it's something you can see

Remove private details, such as calendar links and API keys, before you post.

## Run the project

You need Chrome and [Node.js](https://nodejs.org) 22.12 or newer (20.19 or newer in version 20 also works). Fork the project, clone your fork, then run:

```bash
npm install
npm run dev
```

This opens Chrome with Daylight loaded. The page updates when you save a file.

| Command | What it does |
|---|---|
| `npm run dev` | Opens Chrome with live reload |
| `npm run compile` | Checks types |
| `npm run build` | Builds to `.output/chrome-mv3` |
| `npm run zip` | Makes `.output/daylight.zip` |

## Add a widget

1. Create `src/components/widgets/YourWidget.tsx`. Export a component that takes `{ tile, w, h }`. `w` and `h` are its size in pixels, so lay it out to fit.
2. Add its type to `WidgetType` in `src/lib/types.ts`.
3. Add its name, icon and sizes to `WIDGETS` in `src/lib/widgets.ts`.
4. Add it to `LOADERS` and `WIDGET_COMPONENTS` in `src/components/widgets/registry.ts`.

If it saves data, also add a field to `AppState` and `defaultState()`, then handle older saved data in `src/lib/migrate.ts`.

`Countdown.tsx` is a good small example to copy from.

## What fits Daylight

- **Calm first.** Nothing blinks or asks for attention.
- **Private.** No accounts, tracking or server of our own.
- **Light.** Think twice before adding a package.
- **Real data.** If something can't load, say so. Never show made-up numbers.

## Send a pull request

1. For anything bigger than a small fix, open an issue first so we can agree on it.
2. Keep each pull request to one change.
3. Run `npm run compile` and `npm run build`. Both should finish without errors.
4. Try it in a real new tab, with small and large widget sizes.
5. Add a screenshot if you changed how something looks.

Keep code comments to one short line, and only where they're needed.

By contributing, you agree that your work is shared under the [MIT license](LICENSE).
