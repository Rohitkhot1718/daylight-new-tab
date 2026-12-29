import { chime } from '@/lib/chime';

/** A hidden page that rings for a meeting; the background worker can't play sound itself. */
chime();
setTimeout(chime, 1500);
setTimeout(() => window.close(), 4000);
