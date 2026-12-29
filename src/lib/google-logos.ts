/** Google apps whose site icon is only a plain "G": address → the name of its official logo. */
const LOGOS: Record<string, string> = {
  'www.google.com': 'googleg',
  'myaccount.google.com': 'googleg',
  'chat.google.com': 'chat_2023q4',
  'contacts.google.com': 'contacts_2022',
  'tasks.google.com': 'tasks',
  'docs.google.com/forms': 'forms_2020q4',
  'messages.google.com': 'messages_2022',
  'classroom.google.com': 'classroom',
  'www.google.com/finance': 'finance',
  'www.google.com/travel': 'travel',
  'shopping.google.com': 'shopping',
  'play.google.com': 'play_store',
  'wallet.google.com': 'wallet',
  'passwords.google.com': 'password_manager',
  'one.google.com': 'one',
};

/** The official logo for a Google app, or ''. */
export function googleLogo(url: URL): string {
  const path = url.pathname.split('/').filter(Boolean);
  // The most exact address first: /maps/d, then /maps, then the site itself.
  for (let n = Math.min(2, path.length); n >= 0; n--) {
    const name = LOGOS[[url.hostname, ...path.slice(0, n)].join('/')];
    if (name) return `https://www.gstatic.com/images/branding/product/2x/${name}_64dp.png`;
  }
  return '';
}
