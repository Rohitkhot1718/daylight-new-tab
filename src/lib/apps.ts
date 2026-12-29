/** The Apps launcher's catalog: well-known web apps by category. Logos come from SiteIcon. */
export interface CatalogApp {
  title: string;
  url: string;
  /** Extra words to match in search. */
  keys?: string;
}

export interface AppGroup {
  id: string;
  name: string;
  apps: CatalogApp[];
}

const a = (title: string, url: string, keys?: string): CatalogApp => ({ title, url, keys });

export function catalog(region: string): AppGroup[] {
  const india = region === 'in';
  return [
    {
      id: 'google',
      name: 'Google',
      apps: [
        a('Gmail', 'https://mail.google.com', 'email mail'),
        a('Calendar', 'https://calendar.google.com', 'events meetings'),
        a('Drive', 'https://drive.google.com', 'files'),
        a('Docs', 'https://docs.google.com/document', 'write'),
        a('Sheets', 'https://docs.google.com/spreadsheets', 'excel spreadsheet'),
        a('Slides', 'https://docs.google.com/presentation', 'powerpoint deck'),
        a('Meet', 'https://meet.google.com', 'video call'),
        a('Photos', 'https://photos.google.com'),
        a('Maps', 'https://maps.google.com', 'directions'),
        a('Keep', 'https://keep.google.com', 'notes'),
        a('Translate', 'https://translate.google.com'),
        a('YouTube', 'https://www.youtube.com', 'video'),
        a('Search', 'https://www.google.com'),
        a('Forms', 'https://docs.google.com/forms', 'survey quiz'),
        a('Chat', 'https://chat.google.com', 'messages hangouts'),
        a('Tasks', 'https://tasks.google.com', 'todo'),
        a('Contacts', 'https://contacts.google.com', 'people phone'),
        a('Gemini', 'https://gemini.google.com', 'google bard ai'),
        a('NotebookLM', 'https://notebooklm.google.com', 'google notes ai'),
        a('News', 'https://news.google.com', 'google headlines'),
        a('Classroom', 'https://classroom.google.com', 'school'),
        a('Messages', 'https://messages.google.com/web', 'sms text'),
        a('YouTube Music', 'https://music.youtube.com', 'songs'),
        a('Play Store', 'https://play.google.com/store', 'android apps games'),
        a('Flights', 'https://www.google.com/travel/flights', 'travel hotels trips'),
        a('Earth', 'https://earth.google.com/web', 'globe map'),
        a('Shopping', 'https://shopping.google.com', 'buy prices'),
        a('Finance', 'https://www.google.com/finance', 'stocks markets'),
        a('Wallet', 'https://wallet.google.com', 'google pay cards'),
        a('Account', 'https://myaccount.google.com', 'google profile security'),
        a('Passwords', 'https://passwords.google.com', 'password manager login'),
        a('Google One', 'https://one.google.com', 'storage backup'),
      ],
    },
    {
      id: 'ai',
      name: 'AI',
      apps: [
        a('ChatGPT', 'https://chatgpt.com', 'openai gpt'),
        a('Claude', 'https://claude.ai', 'anthropic'),
        a('Gemini', 'https://gemini.google.com', 'google bard'),
        a('Perplexity', 'https://www.perplexity.ai'),
        a('Copilot', 'https://copilot.microsoft.com', 'microsoft'),
        a('Grok', 'https://grok.com', 'xai'),
        a('DeepSeek', 'https://chat.deepseek.com'),
        a('Hugging Face', 'https://huggingface.co', 'models ml'),
        a('NotebookLM', 'https://notebooklm.google.com', 'google notes'),
      ],
    },
    {
      id: 'dev',
      name: 'Build',
      apps: [
        a('GitHub', 'https://github.com', 'git code'),
        a('GitLab', 'https://gitlab.com', 'git code'),
        a('Stack Overflow', 'https://stackoverflow.com', 'questions'),
        a('MDN', 'https://developer.mozilla.org', 'docs web'),
        a('Vercel', 'https://vercel.com', 'deploy'),
        a('Netlify', 'https://app.netlify.com', 'deploy'),
        a('npm', 'https://www.npmjs.com', 'packages'),
        a('CodeSandbox', 'https://codesandbox.io'),
        a('LeetCode', 'https://leetcode.com', 'interview dsa'),
        a('Figma', 'https://www.figma.com', 'design'),
        a('DEV', 'https://dev.to', 'articles'),
        a('Hacker News', 'https://news.ycombinator.com', 'hn'),
      ],
    },
    {
      id: 'work',
      name: 'Work',
      apps: [
        a('Notion', 'https://www.notion.so', 'notes docs'),
        a('Slack', 'https://app.slack.com', 'chat'),
        a('Linear', 'https://linear.app', 'issues'),
        a('Trello', 'https://trello.com', 'boards'),
        a('Asana', 'https://app.asana.com', 'tasks'),
        a('Zoom', 'https://zoom.us', 'video call'),
        a('Outlook', 'https://outlook.live.com', 'microsoft email mail'),
        a('Teams', 'https://teams.microsoft.com', 'microsoft chat'),
        a('Microsoft 365', 'https://www.office.com', 'office word excel powerpoint'),
        a('OneDrive', 'https://onedrive.live.com', 'microsoft files'),
        a('Canva', 'https://www.canva.com', 'design'),
        a('Miro', 'https://miro.com', 'whiteboard'),
        a('LinkedIn', 'https://www.linkedin.com', 'jobs'),
        a('Dropbox', 'https://www.dropbox.com', 'files'),
      ],
    },
    {
      id: 'watch',
      name: 'Watch',
      apps: [
        a('YouTube', 'https://www.youtube.com', 'video'),
        a('Netflix', 'https://www.netflix.com'),
        a('Prime Video', 'https://www.primevideo.com', 'amazon'),
        a('JioHotstar', 'https://www.hotstar.com', 'disney hotstar jiocinema'),
        a('SonyLIV', 'https://www.sonyliv.com'),
        a('ZEE5', 'https://www.zee5.com'),
        a('Apple TV', 'https://tv.apple.com'),
        a('Disney+', 'https://www.disneyplus.com'),
        a('Crunchyroll', 'https://www.crunchyroll.com', 'anime'),
        a('Twitch', 'https://www.twitch.tv', 'live stream'),
      ],
    },
    {
      id: 'music',
      name: 'Music',
      apps: [
        a('Spotify', 'https://open.spotify.com'),
        a('YouTube Music', 'https://music.youtube.com'),
        a('Apple Music', 'https://music.apple.com'),
        a('JioSaavn', 'https://www.jiosaavn.com', 'saavn'),
        a('Gaana', 'https://gaana.com'),
        a('SoundCloud', 'https://soundcloud.com'),
      ],
    },
    {
      id: 'social',
      name: 'Social',
      apps: [
        a('WhatsApp', 'https://web.whatsapp.com', 'chat messages'),
        a('Instagram', 'https://www.instagram.com', 'insta'),
        a('X', 'https://x.com', 'twitter'),
        a('Reddit', 'https://www.reddit.com'),
        a('Facebook', 'https://www.facebook.com'),
        a('Telegram', 'https://web.telegram.org', 'chat'),
        a('Discord', 'https://discord.com/app', 'chat'),
        a('Threads', 'https://www.threads.net'),
        a('Pinterest', 'https://www.pinterest.com'),
      ],
    },
    {
      id: 'shop',
      name: india ? 'Shop & Eat' : 'Shop',
      apps: india
        ? [
            a('Amazon', 'https://www.amazon.in'),
            a('Flipkart', 'https://www.flipkart.com'),
            a('Myntra', 'https://www.myntra.com', 'fashion'),
            a('Swiggy', 'https://www.swiggy.com', 'food'),
            a('Zomato', 'https://www.zomato.com', 'food'),
            a('Blinkit', 'https://blinkit.com', 'groceries'),
            a('Zepto', 'https://www.zeptonow.com', 'groceries'),
            a('BookMyShow', 'https://in.bookmyshow.com', 'movies tickets'),
          ]
        : [
            a('Amazon', 'https://www.amazon.com'),
            a('eBay', 'https://www.ebay.com'),
            a('Etsy', 'https://www.etsy.com'),
            a('Walmart', 'https://www.walmart.com'),
            a('Uber Eats', 'https://www.ubereats.com', 'food'),
            a('DoorDash', 'https://www.doordash.com', 'food'),
          ],
    },
    {
      id: 'news',
      name: 'News & Sport',
      apps: [
        a('ESPNcricinfo', 'https://www.espncricinfo.com', 'cricket scores'),
        a('Cricbuzz', 'https://www.cricbuzz.com', 'cricket scores'),
        a('Google News', 'https://news.google.com'),
        a('BBC', 'https://www.bbc.com', 'news'),
        ...(india ? [a('The Hindu', 'https://www.thehindu.com', 'news'), a('Times of India', 'https://timesofindia.indiatimes.com', 'news toi')] : [a('The New York Times', 'https://www.nytimes.com', 'news nyt')]),
        a('The Verge', 'https://www.theverge.com', 'tech'),
      ],
    }
  ];
}

/** Every catalog app once (some, like YouTube, sit in two groups). */
export function allApps(region: string): CatalogApp[] {
  const seen = new Set<string>();
  return catalog(region)
    .flatMap((g) => g.apps)
    .filter((x) => !seen.has(x.url) && (seen.add(x.url), true));
}

/** Matching apps, best first. */
export function matchApps<T extends { title: string; url: string; keys?: string }>(list: T[], q: string, limit = 6): T[] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const score = (x: T) => {
    const t = x.title.toLowerCase();
    if (t.startsWith(s)) return 0;
    if (t.split(/\s+/).some((w) => w.startsWith(s))) return 1;
    if (t.includes(s)) return 2;
    if ((x.keys ?? '').split(' ').some((k) => k.startsWith(s))) return 3;
    if (x.url.toLowerCase().includes(s.replace(/\s+/g, ''))) return 4;
    return 9;
  };
  return list
    .map((x) => [score(x), x] as const)
    .filter(([n]) => n < 9)
    .sort((p, q2) => p[0] - q2[0])
    .slice(0, limit)
    .map(([, x]) => x);
}
