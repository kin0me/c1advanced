/** Every question carries one or more topics. Statistics and targeted practice are built on them. */
export const TOPICS = {
  // Grammar
  passive: { label: 'Passive', group: 'Grammar' },
  tenses: { label: 'Verb tenses', group: 'Grammar' },
  conditionals: { label: 'Conditionals', group: 'Grammar' },
  modals: { label: 'Modal verbs', group: 'Grammar' },
  inversion: { label: 'Inversion', group: 'Grammar' },
  articles: { label: 'Articles', group: 'Grammar' },
  determiners: { label: 'Determiners and quantifiers', group: 'Grammar' },
  pronouns: { label: 'Pronouns', group: 'Grammar' },
  relatives: { label: 'Relative clauses', group: 'Grammar' },
  comparison: { label: 'Comparison', group: 'Grammar' },
  linkers: { label: 'Linking words', group: 'Grammar' },
  reporting: { label: 'Reported speech and reporting verbs', group: 'Grammar' },
  'gerund-infinitive': { label: 'Gerund and infinitive', group: 'Grammar' },
  'wish-unreal': { label: 'Wish and unreal past', group: 'Grammar' },
  causative: { label: 'Causative have/get', group: 'Grammar' },
  emphasis: { label: 'Emphasis and cleft sentences', group: 'Grammar' },
  auxiliaries: { label: 'Auxiliaries', group: 'Grammar' },
  // Vocabulary
  prepositions: { label: 'Prepositions', group: 'Vocabulary' },
  collocations: { label: 'Collocations', group: 'Vocabulary' },
  'phrasal-verbs': { label: 'Phrasal verbs', group: 'Vocabulary' },
  'fixed-phrases': { label: 'Fixed phrases and idioms', group: 'Vocabulary' },
  'word-choice': { label: 'Words with similar meanings', group: 'Vocabulary' },
  register: { label: 'Register and style', group: 'Vocabulary' },
  spelling: { label: 'Spelling', group: 'Vocabulary' },
  // Word formation
  'wf-noun': { label: 'Forming nouns', group: 'Word formation' },
  'wf-adjective': { label: 'Forming adjectives', group: 'Word formation' },
  'wf-adverb': { label: 'Forming adverbs', group: 'Word formation' },
  'wf-verb': { label: 'Forming verbs', group: 'Word formation' },
  'wf-prefix': { label: 'Prefixes and negatives', group: 'Word formation' },
  // Reading
  'r-detail': { label: 'Reading for detail', group: 'Reading' },
  'r-attitude': { label: 'Opinion and attitude', group: 'Reading' },
  'r-inference': { label: 'Inference', group: 'Reading' },
  'r-reference': { label: 'Reference words', group: 'Reading' },
  'r-vocabulary': { label: 'Vocabulary in context', group: 'Reading' },
  'r-purpose': { label: 'Purpose and main idea', group: 'Reading' },
  'r-compare': { label: 'Comparing opinions across texts', group: 'Reading' },
  'r-cohesion': { label: 'Text structure and cohesion', group: 'Reading' },
  'r-paraphrase': { label: 'Recognising paraphrase', group: 'Reading' },
  // Listening
  'l-detail': { label: 'Listening for detail', group: 'Listening' },
  'l-attitude': { label: 'Attitude and opinion', group: 'Listening' },
  'l-gist': { label: 'Gist and purpose', group: 'Listening' },
  'l-agreement': { label: 'Agreement between speakers', group: 'Listening' },
  'l-specific': { label: 'Catching exact words', group: 'Listening' },
  // Writing and speaking feedback
  organisation: { label: 'Organisation and paragraphing', group: 'Writing' },
  'task-completion': { label: 'Task completion', group: 'Writing' },
  agreement: { label: 'Subject–verb agreement', group: 'Grammar' },
  'word-order': { label: 'Word order', group: 'Grammar' },
  punctuation: { label: 'Punctuation', group: 'Writing' },
} as const satisfies Record<string, { label: string; group: string }>;

export type Topic = keyof typeof TOPICS;
export const TOPIC_IDS = Object.keys(TOPICS) as [Topic, ...Topic[]];
export const topicLabel = (id: string) => (TOPICS as Record<string, { label: string }>)[id]?.label ?? id;

/** Topics on which the AI can write exercises: the skills of reading and listening need whole texts. */
export const TEACHABLE = TOPIC_IDS.filter((t) => ['Grammar', 'Vocabulary', 'Word formation'].includes(TOPICS[t].group));
