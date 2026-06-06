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
