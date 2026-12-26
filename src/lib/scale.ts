/**
 * Practice test score → Cambridge English Scale, from "The Cambridge English Scale explained" (C1 Advanced tables).
 * Cambridge only publishes these anchor points: values in between are interpolated.
 */
export type ScalePaper = 'reading' | 'useOfEnglish' | 'writing' | 'listening' | 'speaking';
const TABLES: Record<ScalePaper, { max: number; anchors: [score: number, scale: number][] }> = {
  reading: { max: 50, anchors: [[17, 142], [23, 160], [32, 180], [43, 200]] },
  useOfEnglish: { max: 28, anchors: [[8, 142], [11, 160], [16, 180], [23, 200]] },
  writing: { max: 40, anchors: [[10, 142], [16, 160], [24, 180], [34, 200]] },
  listening: { max: 30, anchors: [[11, 142], [13, 160], [18, 180], [26, 200]] },
  speaking: { max: 75, anchors: [[17, 142], [30, 160], [45, 180], [66, 200]] },
};
export const PAPER_MAX = Object.fromEntries(Object.entries(TABLES).map(([k, t]) => [k, t.max])) as Record<ScalePaper, number>;
export const PAPER_LABEL: Record<ScalePaper, string> = {
  reading: 'Reading', useOfEnglish: 'Use of English', writing: 'Writing', listening: 'Listening', speaking: 'Speaking',
};

/** 142 is the lowest score that Cambridge reports for C1 Advanced: lower results are shown as 142. */
export function toScale(paper: ScalePaper, score: number): number {
  const { max, anchors } = TABLES[paper];
  const points: [number, number][] = [...anchors, [max, 210]];
  if (score <= points[0]![0]) return 142;
  for (let i = 1; i < points.length; i++) {
    const [s0, v0] = points[i - 1]!, [s1, v1] = points[i]!;
    if (score <= s1) return Math.round(v0 + ((score - s0) / (s1 - s0)) * (v1 - v0));
  }
  return 210;
}

export const overall = (scores: number[]) => Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);

export function grade(scale: number): { grade: string; level: string; pass: boolean } {
  if (scale >= 200) return { grade: 'A', level: 'C2', pass: true };
  if (scale >= 193) return { grade: 'B', level: 'C1', pass: true };
  if (scale >= 180) return { grade: 'C', level: 'C1', pass: true };
  if (scale >= 160) return { grade: 'Level B2', level: 'B2', pass: false };
  return { grade: 'No grade', level: 'Below B2', pass: false };
}
