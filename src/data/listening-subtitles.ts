import type { PracticeQuestion } from "./practice-question";
import recordingIndex from "./listening-subtitle-index.json";
import { listeningLines } from "./listening-options.mjs";

// Only this small file-to-question map is needed before an answer is revealed.
const papers: Record<string, Record<string, number[]>> = recordingIndex;

interface SubtitlePaper {
  exam_id: string;
  level: string;
  status?: string;
  questions: {
    audio_file: string;
    section_no: number;
    subquestion_no: number;
    duration_ms?: number;
    review?: "revised";
    monologue_speakers?: string[];
    incomplete?: boolean;
  }[];
  subtitles: {
    audio_file: string;
    start_ms: number;
    end_ms: number;
    text: string;
    text_zh: string;
    text_en?: string;
    type: string;
    speaker: string;
    voice: string;
    ask_no?: number;
  }[];
}

export interface ListeningCue {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly zh: string;
  readonly en?: string;
  readonly speaker: string;
  /** Q for exam narration, a voice for dialogue, or a role for a solo speaker. */
  readonly speakerLabel: string;
  readonly ask?: number;
  readonly optionNumber?: number;
}

export interface ListeningTrack {
  readonly cues: readonly ListeningCue[];
  readonly section: number;
  readonly number: number;
  readonly duration: number;
  readonly ask?: number;
  readonly draft: boolean;
  readonly incomplete: boolean;
}

export interface ListeningSource {
  readonly reference: string;
  readonly file: string;
  readonly ask?: number;
}

function recordingFor(reference: string) {
  const match = /^audio\/(\d{6}n[1-5])\/([1-9]\d*)\.mp3$/.exec(reference);
  if (!match) return null;
  const [, paper, track] = match;
  const numbers = papers[paper]?.[track];
  return numbers ? { paper, file: track + ".mp3", numbers } : null;
}

export function listeningSource(question: PracticeQuestion): ListeningSource | null {
  const reference = question.media?.audio;
  if (question.category !== "听力" || !reference) return null;
  const recording = recordingFor(reference);
  const id = /^imported:(\d{6}):(N[1-5]):4:\d+:(\d+)$/.exec(question.id);
  if (!recording || !id || id[2] !== question.level || id[1] + id[2].toLowerCase() !== recording.paper) return null;
  // Review sets and shuffled practice can contain only the second half of a shared recording.
  const original = Number(id[3]);
  const index = recording.numbers.indexOf(original);
  if (index < 0 || original !== question.sourceQuestionNumber) return null;
  return { reference, file: recording.file, ask: recording.numbers.length > 1 ? index + 1 : undefined };
}

function speakerRole(speaker: string): string {
  // Speaker metadata may include a voice prefix and a name in parentheses.
  const role = speaker.replace(/^[男女]/u, "").replace(/（.*$/u, "").trim();
  if (/(教师|老师)$/.test(role)) return "教师";
  if (/(播音员|播报员|广播员|主持人)$/.test(role)) return "播音员";
  if (role.endsWith("专家")) return "专家";
  return ["导游", "营养师", "店员"].includes(role) ? role : "讲者";
}

export async function loadListeningTrack(source: ListeningSource): Promise<ListeningTrack> {
  const match = recordingFor(source.reference);
  if (!match || source.file !== match.file) throw new Error("Unknown listening source");
  const { default: exam }: { default: SubtitlePaper } = await import(`./listening-subtitles/${match.paper}.json`);
  if (exam.exam_id !== match.paper) throw new Error("Mismatched listening paper");
  const recording = exam.questions.find(row => row.audio_file === source.file);
  if (!recording) throw new Error("Missing listening recording");
  const rows = exam.subtitles.filter(row => row.audio_file === source.file);
  // In 即時応答 the prompt and candidate replies are spoken in character.
  // In the other sections, the options are read out by the exam narrator.
  const responseSection = recording.section_no === (match.paper.endsWith("n3") ? 5 : 4);
  const inCharacter = (row: typeof rows[number]) => !row.ask_no && (row.type === "speech"
    || (responseSection && (row.type === "prompt" || row.type === "option")));
  // A recording may begin with a separate lecture before the dialogue.
  const monologues = new Set(recording.monologue_speakers);
  const participants = new Map(rows
    .filter(row => inCharacter(row) && row.voice !== "未知" && !monologues.has(row.speaker))
    .map(row => [row.speaker, row.voice]));
  const labels = new Map<string, string>();
  if (participants.size > 1) {
    for (const voice of ["男", "女"]) {
      const speakers = [...participants].filter(([, gender]) => gender === voice);
      speakers.forEach(([speaker], i) => labels.set(speaker, speakers.length > 1 ? `${voice}${i + 1}` : voice));
    }
  }
  const cues = listeningLines(rows, recording.section_no, exam.level).map(row => ({
    start: row.start_ms / 1000,
    end: row.end_ms / 1000,
    text: row.text,
    zh: row.text_zh,
    en: row.text_en,
    speaker: row.speaker,
    speakerLabel: inCharacter(row) ? labels.get(row.speaker) ?? speakerRole(row.speaker) : "Q",
    ask: row.ask_no,
    optionNumber: row.optionNumber,
  }));
  if (!cues.length) throw new Error("Missing listening subtitles");
  return { cues, section: recording.section_no, number: recording.subquestion_no,
    // Bilingual exports end at the last subtitle, with no MP3 metadata.
    // The player uses the actual media duration as soon as it is available.
    duration: recording.duration_ms == null ? cues[cues.length - 1].end : recording.duration_ms / 1000,
    ask: source.ask,
    draft: exam.status === "machine_draft" && recording.review !== "revised", incomplete: Boolean(recording.incomplete) };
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
