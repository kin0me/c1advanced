import { TOPIC_IDS, type Topic } from './topics.ts';

/** One answered question (or one mistake found in a piece of writing). */
export interface TopicEvent { topics: Topic[]; correct: boolean; at: Date }
export interface TopicStat { topic: Topic; total: number; wrong: number; recentTotal: number; recentWrong: number; weak: boolean; accuracy: number; recentAccuracy: number }

export const RECENT = 10;
export const REPEATED = 3;

/** A mistake is "repeated" when a topic has at least 3 errors in its last 10 answers. */
export function topicStats(events: TopicEvent[]): TopicStat[] {
  const byTopic = new Map<Topic, TopicEvent[]>();
  for (const e of [...events].sort((a, b) => b.at.getTime() - a.at.getTime())) for (const t of e.topics) {
    if (!TOPIC_IDS.includes(t)) continue;
    const list = byTopic.get(t);
    if (list) list.push(e); else byTopic.set(t, [e]);
  }
  return [...byTopic].map(([topic, list]) => {
    const recent = list.slice(0, RECENT);
    const wrong = list.filter((e) => !e.correct).length, recentWrong = recent.filter((e) => !e.correct).length;
    return {
      topic, total: list.length, wrong, recentTotal: recent.length, recentWrong, weak: recentWrong >= REPEATED,
      accuracy: 1 - wrong / list.length, recentAccuracy: 1 - recentWrong / recent.length,
    };
  }).sort((a, b) => Number(b.weak) - Number(a.weak) || b.recentWrong / b.recentTotal - a.recentWrong / a.recentTotal || b.wrong - a.wrong);
}
