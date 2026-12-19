"""Import a JLPT subtitle ZIP with optional per-exam JSON revisions."""
import argparse
import json
import re
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile

from reconcile_listening import REPAIRS, reconcile

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "src/data"
OUTPUT = DATA / "listening-subtitles"
FIXES = json.loads(Path(__file__).with_name("listening-subtitle-corrections.json").read_text(encoding="utf-8"))
# The archive's duplicate list and the original Japanese scripts agree on these mismatches.
WRONG_COPIES = {"201207n2/12.mp3": "201207n1/14.mp3", "201512n3/21.mp3": "201512n3/24.mp3"}
# Confirmed missing passages or individual lines, detailed in docs/listening-resource-issues.md.
INCOMPLETE = {
    "201012n1/13", "201112n1/16", "201112n2/6", "201112n3/5", "201212n1/6", "201212n1/8",
    "201212n1/9", "201212n2/9", "201312n1/6", "201412n1/10", "201807n1/7", "201812n1/6",
    "201907n3/5", "202107n1/5", "202107n3/4", "202307n2/29", "202307n3/12", "202407n1/28",
    "202412n1/14",
}
FIELDS = ("audio_file", "start_ms", "end_ms", "speaker", "voice", "type", "text", "text_zh", "text_en")


def check(condition, message):
    if not condition:
        raise ValueError(message)


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def normalize(key, rows, shared, duration):
    # Key corrections by original local milliseconds, never the archive's global subtitle ID.
    fixes = FIXES["cueRepairs"].get(key, {})
    starts = {row["start_ms"] for row in rows}
    ends = {row["end_ms"] for row in rows}
    check(all(int(ms) in starts for ms in fixes), f"Recheck text corrections for {key}")
    # A third boundary excludes the closing announcement. Missing times stay unmarked.
    boundaries = FIXES["sharedAskStartsMs"].get(key)
    if boundaries:
        check(shared and all(ms is None or ms in starts for ms in boundaries), f"Recheck asks for {key}")
    result = []
    for row in rows:
        ms = row["start_ms"]
        if result and ms < result[-1]["end_ms"]:  # merged, badly fragmented automatic transcript
            check(row["end_ms"] <= result[-1]["end_ms"], f"Partial merge in {key}")
            continue
        cue = {field: row[field] for field in FIELDS}
        if str(ms) in fixes:
            repair = fixes[str(ms)]
            if repair is None:
                continue
            # [speaker, type, ja, zh, en, optional end_ms of the final merged cue]
            cue["speaker"], cue["type"], cue["text"], cue["text_zh"], cue["text_en"], *end = repair
            cue["voice"] = cue["speaker"][0]
            if end:
                check(end[0] in ends and end[0] >= cue["end_ms"], f"Invalid merge in {key}")
                cue["end_ms"] = end[0]
        if shared:
            ask = row.get("ask_no")
            if boundaries:
                ask = next((i for i, start in reversed(list(enumerate(boundaries, 1)))
                            if start is not None and ms >= start), None)
            if ask in (1, 2):
                cue["ask_no"] = ask
        result.append(cue)
    if shared:
        expected = {2} if boundaries and boundaries[0] is None else {1, 2}
        check({c["ask_no"] for c in result if "ask_no" in c} == expected, f"Missing ask in {key}")
    # A few drafts omit whole answers. Replace only a known original interval,
    # with independently aligned timestamps relative to that MP3.
    block = FIXES["timedReplacements"].get(key)
    if block:
        first = next((i for i, c in enumerate(result) if c["start_ms"] == block["from"]), None)
        last = next((i for i, c in enumerate(result) if c["end_ms"] == block["through"]), None)
        check(not shared and first is not None and last is not None and first <= last,
              f"Recheck replacement interval for {key}")
        result[first:last + 1] = [
            dict(audio_file=rows[0]["audio_file"], start_ms=start, end_ms=end, speaker=speaker,
                 voice=speaker[0], type=kind, text=ja, text_zh=zh, text_en=en)
            for start, end, speaker, kind, ja, zh, en in block["cues"]
        ]
    previous_end = 0
    for cue in result:
        check(previous_end <= cue["start_ms"] < cue["end_ms"] <= duration, f"Invalid corrected times in {key}")
        previous_end = cue["end_ms"]
    return result


def import_paper(exam, questions):
    paper = exam["exam_id"]
    by_file = defaultdict(list)
    for question in questions:
        prefix = f"audio/{paper}/"
        path = question["media"]["audio"]
        check(path.startswith(prefix), f"Mismatched bank recording {path}")
        by_file[path[len(prefix):]].append(question)
    tracks = {track["audio_file"]: track for track in exam["questions"]}
    check(len(tracks) == len(exam["questions"]), f"Duplicate recording in {paper}")
    parts = defaultdict(list)
    for row in exam["subtitles"]:
        file = row["audio_file"]
        track = tracks[file]
        last = parts[file][-1]["end_ms"] if parts[file] else 0
        check(row["question_no"] == track["question_no"] and row["section_no"] == track["section_no"]
              and last <= row["start_ms"] < row["end_ms"] <= track["duration_ms"]
              and all(row[field].strip() for field in ("text", "text_zh", "text_en", "speaker")),
              f"Invalid subtitle {paper}/{file} at {row['start_ms']}")
        parts[file].append(row)
    check(set(parts) == set(tracks), f"Missing cues in {paper}")
    # An older ZIP may contain a duplicate MP3 where a later, reviewed track belongs.
    saved = OUTPUT / f"{paper}.json"
    reviewed = {}
    if saved.exists() and exam["status"] == "machine_draft":
        previous = json.loads(saved.read_text(encoding="utf-8"))
        reviewed = {t["audio_file"]: t for t in previous["questions"] if t.get("review") == "revised"}
    index, recordings, cues = {}, [], []
    for file, group in by_file.items():
        numbers = [question["sourceQuestionNumber"] for question in group]
        key = f"{paper}/{file}"
        check(re.fullmatch(r"[1-9]\d*\.mp3", file) and 1 <= len(numbers) <= 2, key)
        if file in reviewed and tracks.get(file, {}).get("review") != "revised":
            info = reviewed[file]
            check(numbers == [info["original_question_no"]], f"Recheck original question for {key}")
            recordings.append(info)
            cues.extend(row for row in previous["subtitles"] if row["audio_file"] == file)
            index[file[:-4]] = numbers
            continue
        if file not in tracks:
            print("Missing recording:", key, numbers)
            continue
        track = tracks[file]
        other = WRONG_COPIES.get(key)
        if other and (track.get("duplicate_of") == other or
                      tracks.get(other.split("/")[-1], {}).get("duplicate_of") == key):
            print("Unrelated recording:", key, numbers)
            continue
        index[file[:-4]] = sorted(numbers)
        info = {k: track[k] for k in ("audio_file", "section_no", "subquestion_no", "duration_ms")}
        if track.get("original_question_no") is not None:
            check(numbers == [track["original_question_no"]], f"Wrong original question for {key}")
            if track.get("review") == "revised":
                info.update(review="revised", original_question_no=numbers[0])
        normalized = normalize(key, parts[file], len(numbers) > 1, info["duration_ms"])
        recording = key.removesuffix(".mp3")
        normalized = reconcile(recording, group, normalized)
        if recording in INCOMPLETE:
            info["incomplete"] = True
        solo = FIXES["monologues"].get(key, track.get("monologue_speakers"))
        if solo:
            info["monologue_speakers"] = solo
        recordings.append(info)
        cues.extend(normalized)
    check(index, f"No matched recordings for {paper}")
    # Keep the previously edited N1 exam (including the corrected second manager).
    if paper == "202607n1":
        edited = json.loads((OUTPUT / f"{paper}.json").read_text(encoding="utf-8"))
        fields = ("audio_file", "start_ms", "end_ms")
        check([[c[k] for k in fields] for c in cues] == [[c[k] for k in fields] for c in edited["subtitles"]],
              "New 202607n1 content differs from the reviewed copy. Reconcile before importing.")
        source = {(c["audio_file"], c["start_ms"]): c for c in exam["subtitles"]}
        for original, corrected in zip(edited["subtitles"], cues):
            draft = source[(original["audio_file"], original["start_ms"])]
            for field in ("text", "text_zh", "text_en"):
                check(original[field] in (draft[field], corrected[field]),
                      f"Recheck 202607n1 {field} in {original['audio_file']} at {original['start_ms']}")
                original[field] = corrected[field]
        return index, json.dumps(edited, ensure_ascii=False, indent=2) + "\n", len(cues)
    # One line per cue keeps individual corrections reviewable.
    header = {k: exam[k] for k in ("exam_id", "session", "level", "status")}
    content = (compact(header)[:-1] + ',"questions":[\n'
               + ",\n".join(map(compact, recordings)) + '\n],"subtitles":[\n'
               + ",\n".join(map(compact, cues)) + "\n]}\n")
    return index, content, len(cues)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--paper", type=Path, action="append", default=[],
                        help="Replace a ZIP entry with a revised exam JSON of the same name. Repeatable.")
    args = parser.parse_args()
    updates = {path.name: path for path in args.paper}
    check(len(updates) == len(args.paper), "Duplicate paper update")
    banks = {}
    # N4/N5 timestamps come from the separate bilingual exam exports.
    for path in sorted((DATA / "imported-bank/questions").glob("*-N[1-3]-4.json")):
        bank = json.loads(path.read_text(encoding="utf-8"))
        if bank["questions"]:
            banks[bank["period"] + bank["level"].lower()] = bank["questions"]
    outputs, index, count = {}, {}, 0
    with ZipFile(args.archive) as archive:
        for item in archive.infolist():
            name = Path(item.filename).name
            if not re.fullmatch(r"\d{6}n[1-3]\.json", name):
                continue
            paper = name[:-5]
            check(paper in banks and paper not in index and item.file_size < 5_000_000, name)
            update = updates.pop(name, None)
            content = update.read_bytes() if update else archive.read(item)
            exam = json.loads(content.decode("utf-8-sig"))
            check(exam["exam_id"] == paper and exam["level"].lower() == paper[6:], name)
            index[paper], content, total = import_paper(exam, banks[paper])
            count += total
            if content:
                outputs[OUTPUT / name] = content
    check(not updates, f"Unknown paper updates: {list(updates)}")
    check(banks.keys() == index.keys(), f"Missing papers: {banks.keys() - index.keys()}")
    keys = {f"{paper}/{number}" for paper, tracks in index.items() for number in tracks}
    check(REPAIRS.keys() <= keys, f"Missing corrected recordings: {REPAIRS.keys() - keys}")
    index_file = DATA / "listening-subtitle-index.json"
    saved = json.loads(index_file.read_text(encoding="utf-8")) if index_file.exists() else {}
    catalog = {**{k: v for k, v in saved.items() if k.endswith(("n4", "n5"))}, **index}
    outputs[index_file] = "{\n" + ",\n".join(
        f'  "{paper}": {compact(catalog[paper])}' for paper in sorted(catalog)) + "\n}\n"
    for path, content in outputs.items():
        path.write_text(content, encoding="utf-8")
    print(f"{len(index)} papers, {sum(len(v) for p in index.values() for v in p.values())} questions, "
          f"{sum(map(len, index.values()))} recordings, {count} cues")


if __name__ == "__main__":
    main()
