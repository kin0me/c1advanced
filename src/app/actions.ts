'use server';
import { signOut } from '@logto/next/server-actions';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { TEACHABLE, TOPIC_IDS } from '@/lib/topics';
import type { SessionState } from '@/lib/session';
import { appUrl, logtoConfig, requireUser } from '@/server/auth';
import { createWriting, requestTargeted, retryFailed } from '@/server/ai';
import { recomputeResult, saveExam, startExam, submitExam } from '@/server/exam';
import { answerInSession, createPractice, finishPractice, markGuessed, overrideAnswer } from '@/server/practice';
import { deleteRecording, saveSelfMarks } from '@/server/speaking';
import { addWord, deleteWord, gradeWord } from '@/server/vocab';

const uuid = z.uuid(), id = z.string().min(1).max(80);
const request = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('part'), id }), z.object({ kind: z.literal('topic'), topic: z.enum(TOPIC_IDS) }), z.object({ kind: z.literal('review') }), z.object({ kind: z.literal('daily') }),
]);
const paper = z.enum(['rue', 'writing', 'listening']);
const text = z.string().max(20_000);
const stateSchema = z.object({
  values: z.record(id, z.string().max(500)), guessed: z.record(id, z.boolean()).optional(), times: z.record(id, z.number()).optional(), first: z.record(id, z.string().max(500)).optional(),
  highlights: z.array(z.object({ id, block: z.string().max(100), start: z.number().int(), end: z.number().int(), text: z.string().max(3000), note: z.string().max(3000).optional() })).max(300).optional(),
  writing: z.object({ part1: text, part2: text, choice: z.string().max(5) }).optional(), track: z.number().int().optional(), at: z.number().optional(),
});

export async function signOutAction() { await signOut(logtoConfig(), appUrl()); }

export async function startPracticeAction(form: FormData) {
  await requireUser();
  const session = await createPractice(request.parse(Object.fromEntries(form)));
  redirect(session ? `/practice/${session}` : '/practice?empty=1');
}
export async function answerAction(session: string, question: string, value: string, timeMs: number) {
  await requireUser();
  return answerInSession(uuid.parse(session), id.parse(question), z.string().max(500).parse(value), false, z.number().parse(timeMs));
}
export async function overrideAction(session: string, question: string) {
  await requireUser();
  const result = await overrideAnswer(uuid.parse(session), id.parse(question));
  await recomputeResult(session);
  return result;
}
export async function guessedAction(session: string, question: string) { await requireUser(); await markGuessed(uuid.parse(session), id.parse(question)); }
export async function finishPracticeAction(session: string) { await requireUser(); await finishPractice(uuid.parse(session)); revalidatePath('/', 'layout'); }

export async function startExamAction(form: FormData) {
  await requireUser();
  const group = form.get('group');
  redirect(`/exam/${await startExam(id.parse(form.get('test')), paper.parse(form.get('paper')), group ? uuid.parse(group) : undefined)}`);
}
export async function saveExamAction(session: string, state: SessionState) { await requireUser(); return saveExam(uuid.parse(session), stateSchema.parse(state)); }
export async function submitExamAction(session: string, state: SessionState) {
  await requireUser();
  await submitExam(uuid.parse(session), stateSchema.parse(state));
  redirect(`/results/${session}`);
}

const word = z.object({ word: z.string().trim().min(1).max(120), sentence: z.string().trim().max(600), source: z.string().max(200), note: z.string().trim().max(600).default('') });
export async function addWordAction(input: z.input<typeof word>) { await requireUser(); await addWord(word.parse(input)); revalidatePath('/vocabulary'); }
export async function gradeWordAction(wordId: string, known: boolean) { await requireUser(); await gradeWord(uuid.parse(wordId), z.boolean().parse(known)); }
export async function deleteWordAction(form: FormData) { await requireUser(); await deleteWord(uuid.parse(form.get('id'))); revalidatePath('/vocabulary'); }

const writing = z.object({ testId: id, taskN: z.string().max(5), genre: z.string().max(20), prompt: z.string().max(5000), text: z.string().trim().min(1).max(20_000) });
export async function submitWritingAction(input: z.input<typeof writing>) { await requireUser(); const created = await createWriting(writing.parse(input)); revalidatePath('/writing'); redirect(`/writing/${created}`); }
export async function targetedAction(form: FormData) { await requireUser(); await requestTargeted(z.enum(TEACHABLE).parse(form.get('topic'))); revalidatePath('/stats'); }
export async function retryAction() { await requireUser(); await retryFailed(); revalidatePath('/', 'layout'); }
export async function selfMarkAction(recording: string, marks: { pronunciation?: number; interaction?: number }) {
  await requireUser();
  const mark = z.number().min(0).max(5).optional();
  await saveSelfMarks(uuid.parse(recording), z.object({ pronunciation: mark, interaction: mark }).parse(marks));
}
export async function deleteRecordingAction(form: FormData) { await requireUser(); await deleteRecording(uuid.parse(form.get('id'))); revalidatePath('/speaking'); }
