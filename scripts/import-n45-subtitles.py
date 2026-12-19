"""Import bilingual, per-recording timestamps from an N4/N5 exam export directory."""
import argparse
import html
import json
from pathlib import Path
import re

DATA = Path(__file__).resolve().parents[1] / "src/data"
SECTIONS = {41: 1, 42: 2, 44: 3, 45: 4}
ROLE = re.compile(r"^(男|女|先生|学生|母|息子)[：:]\s*")
TRANSLATED_ROLE = re.compile(r"^(男|女|母亲|儿子)[：:]\s*")


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def ms(value):
    match = re.fullmatch(r"(\d{2}):([0-5]\d):([0-5]\d)[,.](\d{3})", value)
    if not match:
        raise ValueError(f"Invalid subtitle timestamp {value!r}")
    h, m, s, fraction = map(int, match.groups())
    return ((h * 60 + m) * 60 + s) * 1000 + fraction


def paragraphs(source):
    return [(attrs, html.unescape(re.sub(r"<[^>]+>", "", text)).strip())
            for attrs, text in re.findall(r"<p\b([^>]*)>(.*?)</p>", source, re.S)]


def speaker_name(role, translation):
    if role == "先生":
        return "女教师" if translation.startswith("女") else "教师"
    return {"男": "男说话人", "女": "女说话人", "母": "母亲", "息子": "儿子",
            "学生": "男学生" if translation.startswith("男") else "学生"}[role]


def recording(parent, file, section):
    japanese = paragraphs(parent["subtitle"])
    chinese = paragraphs(parent["translation"])
    times = [re.findall(r'data-(?:start|end)time="([^"]*)"', attrs) for attrs, _ in japanese]
    if not times or all(t == ["", ""] for t in times):
        return []  # No timing source, e.g. December 2013 N4 question 95.
    if len(japanese) != len(chinese) or any(len(t) != 2 for t in times):
        raise ValueError(f"Unpaired subtitles for {file}")
    cues = []
    speaker = None
    untagged = not any(ROLE.match(text) for _, text in japanese)
    for i, ((_, ja), (_, zh), (start, end)) in enumerate(zip(japanese, chinese, times)):
        start, end = ms(start), ms(end)
        previous = cues[-1]["end_ms"] if cues else 0
        if not previous <= start < end:
            raise ValueError(f"Invalid cue order for {file} at {start}")
        role = ROLE.match(ja)
        if role:
            speaker = speaker_name(role[1], zh)
            ja = ja[role.end():]
        zh = TRANSLATED_ROLE.sub("", zh)
        choice = i - len(japanese) + 4
        if i == 0 and re.fullmatch(r"[一二三四五六七八九十\d]+番。", ja):
            kind, name = "question_number", "报题员"
        elif section >= 3 and choice > 0:
            # These sources time the number and its answer as one line. Remove
            # only that number, keeping literal numbers like 3時 and 16人.
            marker = rf"^[（(]?[{choice}{chr(0xFF10 + choice)}][)）.．、。]?\s*"
            ja, matched = re.subn(marker, "", ja)
            if not matched:
                raise ValueError(f"Missing choice {choice} in {file}")
            zh = re.sub(marker, "", zh)
            kind, name = "option", "回应者" if section == 4 else "选项朗读者"
        elif section == 4:
            kind, name = "prompt", speaker or "说话人"
        elif section <= 2 and i == len(japanese) - 1:
            kind, name = "question_repeat", "提问员"
        else:
            # Untagged monologues begin after the preparation pause. Other
            # untagged dialogues follow the question repeated at the end.
            if untagged and section <= 2 and not speaker and i and (
                    start - previous > 10000 or
                    (cues[0]["type"] == "question_number" and japanese[i - 1][1] == japanese[-1][1])):
                speaker = "说话人"
            kind, name = ("speech", speaker) if speaker else ("context", "旁白")
        if not ja or not zh:
            raise ValueError(f"Empty text in {file} at {start}")
        voice = {"母亲": "女", "儿子": "男"}.get(name, name[0] if name[0] in "男女" else "未知")
        cues.append(dict(audio_file=file, start_ms=start, end_ms=end, speaker=name, voice=voice,
                         type=kind, text=ja, text_zh=zh))
    return cues


def convert(exam):
    level = exam["exam"]["tag"]
    year, month = re.fullmatch(r"(\d{4})年(7|12)月", exam["exam"]["title"]).groups()
    period = f"{year}{int(month):02d}"
    paper = period + level.lower()
    tracks, cues, index = [], [], {}
    parents = {}
    for parent in exam["items"]:
        if parent["questionType"] not in SECTIONS:
            continue
        child, = parent["items"]
        identity, = child["identity"]
        match = re.fullmatch(rf"{period}{level}\d*?(\d{{3}})\*(\d+)\*.*", identity)
        if not match:
            raise ValueError(f"Unexpected listening question {identity}")
        number, local = map(int, match.groups())
        if number in parents:
            raise ValueError(f"Duplicate listening number {number} in {paper}")
        parents[number] = (local, parent)
    # Match the bank importer even when source records are shuffled. Tracks
    # without timings still occupy their position in the audio directory.
    for position, (number, (local, parent)) in enumerate(sorted(parents.items()), 1):
        section = SECTIONS[parent["questionType"]]
        file = f"{position}.mp3"
        rows = recording(parent, file, section)
        if not rows:
            print(f"No timestamps for {paper}/{file}, question {number}")
            continue
        index[str(position)] = [number]
        tracks.append(dict(audio_file=file, section_no=section, subquestion_no=local))
        cues.extend(rows)
    if not tracks:
        raise ValueError(f"No timed recordings in {paper}")
    header = dict(exam_id=paper, session=f"{year}-{int(month):02d}", level=level, status="bilingual")
    content = (compact(header)[:-1] + ',"questions":[\n' + ",\n".join(map(compact, tracks))
               + '\n],"subtitles":[\n' + ",\n".join(map(compact, cues)) + "\n]}\n")
    return paper, index, content, len(cues)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    path = DATA / "listening-subtitle-index.json"
    catalog = json.loads(path.read_text(encoding="utf-8"))
    outputs = {}
    count = 0
    for source in sorted(args.directory.glob("N[45]_*.json")):
        exam = json.loads(source.read_text(encoding="utf-8-sig"))
        if exam["exam"]["tag"] not in ("N4", "N5"):
            raise ValueError(f"Unexpected level for {source}")
        paper, index, content, size = convert(exam)
        if paper in outputs:
            raise ValueError(f"Duplicate paper {paper}")
        outputs[paper] = content
        catalog[paper] = index
        count += size
    if not outputs:
        parser.error("No N4/N5 exports found")
    for paper, content in outputs.items():
        (DATA / "listening-subtitles" / f"{paper}.json").write_text(content, encoding="utf-8")
    path.write_text("{\n" + ",\n".join(f'  "{p}": {compact(catalog[p])}' for p in sorted(catalog))
                    + "\n}\n", encoding="utf-8")
    print(f"{len(outputs)} papers, {sum(len(catalog[p]) for p in outputs)} recordings, {count} cues")


if __name__ == "__main__":
    main()
