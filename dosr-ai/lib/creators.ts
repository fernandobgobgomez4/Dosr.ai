// Community creator directory — kept as an empty array until a real friend /
// directory backend lands. The web build also shipped this empty
// (SAMPLE_CREATORS = []) and the social UI is designed to render proper
// empty-states in Discover and Messages when there are no creators. Type is
// preserved so future-Claude can populate it from a backend without touching
// downstream code.

export type Creator = {
  id: string;
  name: string;
  initials: string;
  color: string;
  handle: string;
  bio: string;
  followers: number; // raw count — displayed as followers/1000 "k"
  protocols: number;
  featured: string[]; // COMMUNITY_TEMPLATES ids
};

export const SAMPLE_CREATORS: Creator[] = [];

// Built-in test contact — always present in Messages so DM UX (send, replies,
// reactions, images, typing indicator) can be exercised end-to-end before the
// real friend backend exists. It replies locally after a short typing delay.
export const DOSR_BOT: Creator = {
  id: 'dosr-bot',
  name: 'DOSR Bot',
  initials: 'DB',
  color: '#10b981',
  handle: '@dosrbot',
  bio: 'Built-in test buddy. Message me anything — I reply in a couple seconds so you can feel out the chat.',
  followers: 0,
  protocols: 0,
  featured: [],
};
