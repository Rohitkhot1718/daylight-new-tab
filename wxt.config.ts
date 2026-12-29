import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';
import { MEDIA_MATCHES } from './src/lib/media-sites';

// See https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  zip: { artifactTemplate: 'daylight.zip' },
  manifest: {
    name: 'Daylight: New Tab',
    short_name: 'Daylight',
    description:
      'A calm new tab with a big clock, the widgets you choose and an AI assistant that helps with your day.',
    // Keeps the extension ID, and so the Google redirect link, the same everywhere.
    key: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAozSQ8dmOkzsG+dCI3usKAXfY6GuVNl2zPPC2TAZMVzeVvRnDJgb52DLXr5UDYQNSYmEsDUCVikday5WWAXgF60sXmnebBq6PCkjdCQwp2IWULKxAGJEbf4w8t4VlEhondEWkyDcnD/BelOKncDJlYStuJXk00vHsGXrlXPGkN3vsKNPdUiaNhbeAcWQmNiKLJ7yJ8hjH7COvyar+P/XjxTj2tQDLLXCLx81UFj3xxOgqH40RpsG9W85EGl1j7f4DKIQLQFrG0lgCKCiJyTeHRVeuIYyjlNNBO0xdsXXeMdFE+J7nhOri3/VJBriL7KCBSU14rZggL6OgyLBCAbHKdQIDAQAB',
    permissions: [
      'storage',
      'favicon', // site icons from Chrome's own cache
      'history', // Jump Back In, Recent Docs (read locally, never sent anywhere)
      'topSites', // most visited sites in the dock
      'sessions', // reopen closed tabs
      'bookmarks', // Bookmarks widget: browse your Chrome bookmark folders
      'tabs', // Now Playing: find tabs that are playing, open your morning tabs
      'scripting', // inject the Now Playing reader into tabs that were open before install
      'geolocation', // Weather: your city, without a prompt
      'alarms', // Calendar reminders and the focus timer: rings even with no new tab open
      'notifications', // Calendar reminders and the focus timer: the pop-up that tells you
      'tabGroups', // Tab Groups: name and colour the group a saved set opens in
      'identity', // Google Calendar: the sign-in window
      'offscreen', // Meeting reminders: play the ring sound
    ],
    host_permissions: [
      ...MEDIA_MATCHES,
      // Feeds without CORS headers (extension pages need host access to read them).
      'https://www.bing.com/*', // photo of the day
      'https://api.github.com/*', // GitHub widgets: your PRs, issues and contributions (read with your token)
      // Wallpapers: keep a copy of a pasted Pinterest picture on this device.
      'https://i.pinimg.com/*',
    ],
    // Any other site's picture: Chrome asks for that one site when you paste its link.
    optional_host_permissions: ['https://*/*', 'http://*/*'],
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});
