import type { PracticeQuestion } from "./practice-question";

export interface ListeningCue {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly zh: string;
  readonly en: string;
  readonly speaker: string;
  readonly speakerLabel: string;
  readonly ask?: number;
}

export interface ListeningTrack {
  readonly cues: readonly ListeningCue[];
  readonly section: number;
  readonly number: number;
  readonly duration: number;
  readonly ask?: number;
}

export interface ListeningSource {
  readonly reference: string;
  readonly file: string;
  readonly ask?: number;
}

export function listeningSource(question: PracticeQuestion): ListeningSource | null {
  if (question.category !== "听力" || !question.id.startsWith("imported:202607:N1:4:")) return null;
  const reference = question.media?.audio;
  const file = reference?.match(/^audio\/202607n1\/((?:[1-9]|[12]\d)\.mp3)$/)?.[1];
  if (!reference || !file) return null;
  // The two questions on the last recording keep their original identities in shuffled practice.
  const number = question.sourceQuestionNumber;
  const ask = number === 95 ? 1 : number === 96 ? 2 : undefined;
  return { reference, file, ask };
}

export async function loadListeningTrack(source: ListeningSource): Promise<ListeningTrack> {
  const { default: exam } = await import("./listening-subtitles/202607n1.json");
  const recording = exam.questions.find(row => row.audio_file === source.file);
  if (!recording) throw new Error("Missing listening recording");
  const rows = exam.subtitles.filter(row => row.audio_file === source.file);
  // Only number participants in the dialogue, never the narrator or exam prompts.
  const labels = new Map<string, string>();
  for (const voice of ["男", "女"]) {
    const speakers = new Set(rows.filter(row => row.type === "speech" && row.voice === voice).map(row => row.speaker));
    if (speakers.size > 1) {
      [...speakers].forEach((speaker, i) => labels.set(speaker, `${voice}${i + 1}`));
    }
  }
  const cues = rows.map(row => ({
    start: row.start_ms / 1000,
    end: row.end_ms / 1000,
    text: row.text,
    zh: row.text_zh,
    en: row.text_en,
    speaker: row.speaker,
    speakerLabel: labels.get(row.speaker) ?? row.voice,
    ask: row.ask_no,
  }));
  if (!cues.length) throw new Error("Missing listening subtitles");
  return { cues, section: recording.section_no, number: recording.subquestion_no,
    duration: recording.duration_ms / 1000, ask: source.ask };
}

/** Keep the last line selected through pauses in the recording. */
export function cueIndexAt(cues: readonly ListeningCue[], seconds: number) {
  for (let i = cues.length - 1; i > 0; i--) {
    if (seconds >= cues[i].start) return i;
  }
  return 0;
}

/** Single-sentence seeking in a silent interval should lead into the next line. */
export function sentenceSeek(cues: readonly ListeningCue[], seconds: number) {
  const index = cues.findIndex(cue => seconds < cue.end);
  if (index < 0) return { index: cues.length - 1, time: cues[cues.length - 1].end };
  return { index, time: Math.max(seconds, cues[index].start) };
}
