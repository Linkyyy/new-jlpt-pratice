"""Match timed Japanese cues to the corresponding bank transcript, per recording."""

import json
import re
import unicodedata as uni
from difflib import SequenceMatcher
from html import unescape
from itertools import pairwise
from pathlib import Path

# Corrections use local offsets so that renumbered global cue IDs are harmless.
REPAIRS = json.loads(
    Path(__file__).with_name("listening-transcript-repairs.json").read_text(encoding="utf-8")
)
MARKERS = {"option_number", "question_number", "ask_number"}
ROLE = re.compile(
    r"^(?:[^:：]{1,12}[:：]|(?:[男女][１２12]?|息子|母親|質問[一二1２１2]?)[\s　]+|[男女](?=「))\s*"
)
OPTION = re.compile(r"^[1-4１-４①-④][.．、。]?\s*")
SUFFIX = "」』】）》”’。、・.，,？！?!…―〜～"


def norm(s):
    return "".join(c for c in uni.normalize("NFKC", s).lower() if c.isalnum())


def paragraphs(q):
    raw = next((v for v in q["explanation"] if "听力原文" in v), "")
    ja, _, zh = raw.partition("听力原文")[-1].partition("听力译文")

    def lines(raw):
        raw = re.sub(r"<(?:/?p|br|/?div)\b[^>]*>", "\n", raw, flags=re.IGNORECASE)
        text = unescape(re.sub(r"<[^>]*>", "", raw))
        return [v.strip() for v in text.splitlines() if v.strip() and v.strip() != "翻译"]

    return lines(ja), lines(zh.split("听力原文")[0])


def reference(questions, key):
    jp, zh = paragraphs(questions[0])
    if len(questions) > 1:
        other, translation = paragraphs(questions[1])
        if jp != other:
            if jp[:-1] != other[:-1] or not jp or not other:
                raise ValueError("Conflicting transcripts: " + key)
            jp.append(other[-1])
            zh.extend(translation[-1:])
    if len(zh) > len(jp) and any(re.search("[ぁ-ヿ]", s) for s in zh[len(jp) :]):
        zh = zh[: len(jp)]
    if len(zh) != len(jp):
        zh = [""] * len(jp)
    result = []
    for original, translation in zip(jp, zh):
        line = ROLE.sub("", original).strip()
        if line.startswith("「") and line.endswith("」"):
            line = line[1:-1].strip()
        result.append((line, translation))
    return result


def pieces(s):
    # Store the original punctuation and width while comparing compact characters.
    start = 0
    for m in re.finditer(r"[\w々]", s):
        token = norm(m[0])
        if not token:
            continue
        end = m.end()
        while end < len(s) and (s[end] in SUFFIX or s[end].isspace()):
            end += 1
        for ch in token:
            yield ch, s[start:end]
            start = end


def spans(lines):
    letters, raw, translated = [], [], {}
    for original, translation in lines:
        start = len(raw)
        for letter, part in pieces(original):
            letters.append(letter)
            raw.append(part)
        if translation and len(raw) > start:
            translated[start, len(raw)] = translation
    breaks = {end for _, end in translated} | {
        i + 1 for i, s in enumerate(raw) if re.search("[。?!？！…]", s)
    }
    return "".join(letters), raw, translated, breaks


def align(texts, target, breaks):
    """Map each timed row to a range, leaving substantial gaps unassigned."""
    source = "".join(texts)
    left, right = {}, {}
    for op, i, j, a, b in SequenceMatcher(None, source, target, autojunk=False).get_opcodes():
        if op == "insert":
            # Preserve the side of a cut when a whole untimed phrase is missing.
            if b - a < 6 and i and i < len(source):
                pos = next((n for n in range(a, b + 1) if n in breaks), b)
                left[i] = pos
                right[i] = pos
            continue
        right.setdefault(i, a)
        left[j] = b
        if op == "equal" or max(b - a, j - i) < 14:
            for x in range(i + 1, j):
                left[x] = right[x] = a + round((x - i) * (b - a) / (j - i))
    ends = [0]
    for text in texts:
        ends.append(ends[-1] + len(text))
    for i, x in enumerate(ends[1:-1], 1):
        # A recognition error at a cue boundary can put the first syllable of
        # another sentence on the wrong line. Respect the printed sentence end.
        p = right.get(x)
        if p is None or p != left.get(x) or p in breaks:
            continue
        for other in (p - 1, p + 1, p - 2, p + 2):
            if other not in breaks or not 0 < other < len(target):
                continue
            if other <= right.get(ends[i - 1], p - 1) or other >= left.get(ends[i + 1], p + 1):
                continue
            if other < p and source[x - p + other : x] == target[other:p]:
                continue
            if other > p and source[x : x + other - p] == target[p:other]:
                continue
            left[x] = right[x] = other
            break
    return [(right.get(i), left.get(j)) for i, j in pairwise(ends)]


def groups(key, questions, rows):
    ref = reference(questions, key)
    lines = [r for r in rows if r["type"] not in MARKERS]
    if not ref:
        return
    choices = [r for r in lines if r["type"] == "option"]
    main = [r for r in lines if r["type"] != "option"]
    if len(questions) > 1:
        # The two prompts are handled explicitly; the body occurs only once.
        yield lines, ref
        return
    if choices:
        n = len(questions[0]["options"])
        if key == "201612n3/20":  # Both the first and second replies span two paragraphs.
            ref[-3:-1] = [(ref[-3][0] + ref[-2][0], "")]
            ref[-4:-2] = [(ref[-4][0] + ref[-3][0], "")]
        if key == "201307n1/33":  # The source stops before the four spoken options.
            yield main, ref
            return
        options, ref = ref[-n:], ref[:-n]
        if len(choices) == n:
            tracks = [[r] for r in choices]
        else:
            tracks = []
            marker = True
            for r in rows:
                if r["type"] == "option_number":
                    marker = True
                if r["type"] == "option":
                    if marker:
                        tracks.append([])
                    tracks[-1].append(r)
                    marker = False
        if len(tracks) != n:
            raise ValueError(key)
        for i, ((text, zh), track) in enumerate(zip(options, tracks), 1):
            if not norm(text).startswith(str(i)):
                raise ValueError((key, i, text))
            yield track, [(OPTION.sub("", text).removesuffix("解析").strip(), OPTION.sub("", zh))]
    yield main, ref


def zh_line(value):
    line = re.sub(r"^(?:[男女][1-3一二三]?|[^，。？！:：、]{1,6})[：:]\s*", "", value).strip()
    if not re.search("[\u4e00-\u9fff]", line) or re.search("[ぁ-ヿ]|翻译|解析|正确答案|原文", line):
        return ""
    return line


def join_split_words(rows, target, raw, translations, breaks, manual):
    """Restore a sentence break when e.g. スーパー was split as 。ス / ーパー."""
    for first, second in pairwise(rows):
        if any(row.get("ask_no") or str(row["start_ms"]) in manual for row in (first, second)):
            continue
        a, b = norm(first["text"]), norm(second["text"])
        start = target.find(a + b)
        if start < 0 or not a or not b:
            continue
        mid, end = start + len(a), start + len(a + b)
        if mid in breaks:
            continue
        for cut in (mid - 1, mid + 1, mid - 2, mid + 2):
            if cut not in breaks or not start < cut < end:
                continue
            for row, i, j in ((first, start, cut), (second, cut, end)):
                row["text"] = "".join(raw[i:j]).strip()
                translation = zh_line(translations.get((i, j), ""))
                if translation:
                    row["text_zh"] = translation
            break


def reconcile_group(rows, ref, shared, manual):
    """Align the entire recording before making changes to any of its cues."""
    target, raw, translations, breaks = spans(ref)
    texts = [norm(row["text"]) for row in rows]
    bounds = align(texts, target, breaks)
    for row, source, (a, b) in zip(rows, texts, bounds):
        if row.get("ask_no") or not source:
            continue  # Shared question prompts have separate reviewed corrections.
        # A single spoken option with an explicit reference number has a known
        # boundary even if recognition failed on the entire answer.
        whole_option = not shared and row["type"] == "option" and len(rows) == 1
        if whole_option:
            a, b = 0, len(target)
        if a is None or b is None or a >= b:
            continue
        match = target[a:b]
        if source == match:
            # Recognition may be right even when the translation is unrelated.
            translation = zh_line(translations.get((a, b), ""))
            if translation:
                row["text_zh"] = translation
            continue
        if not whole_option:
            # Do not squeeze a missing passage into a neighbouring timestamp.
            # Short interjections and poor matches need an explicit review.
            if min(len(match), len(source)) < 3:
                continue
            if abs(len(match) - len(source)) > max(4, len(source) * 0.22):
                continue
            if SequenceMatcher(None, source, match, autojunk=False).ratio() < 0.5:
                continue
        text = "".join(raw[a:b]).strip()
        if not norm(text) or re.search("解析|翻译|听力原文|听力译文", text):
            raise ValueError(f"Invalid reference line: {text}")
        row["text"] = text
        # Only reuse a Chinese paragraph when the entire paragraph maps to
        # this exact cue. Never assign a paragraph to each of its fragments.
        translation = zh_line(translations.get((a, b), ""))
        if translation:
            row["text_zh"] = translation
    join_split_words(rows, target, raw, translations, breaks, manual)


def reconcile(key, questions, rows):
    """Correct text after timing repairs. No seeking offsets are synthesized."""
    shared = len(questions) > 1
    manual = REPAIRS.get(key, {})
    for track, ref in groups(key, questions, rows):
        reconcile_group(track, ref, shared, manual)
    if manual.keys() - {str(row["start_ms"]) for row in rows}:
        raise ValueError(f"Recheck transcript corrections for {key}")
    result = []
    for row in rows:
        start = str(row["start_ms"])
        if start in manual:
            correction = manual[start]
            if correction is None:  # Duplicate or isolated recognition noise.
                continue
            if not correction.keys() <= {"text", "text_en", "text_zh"} or not all(
                value.strip() for value in correction.values()
            ):
                raise ValueError(f"Invalid correction for {key} at {start}")
            row.update(correction)
        if row.get("ask_no"):
            row["type"] = "ask_number" if re.fullmatch("質問[12]", row["text"]) else "question"
        elif shared and row["text"] == "これで、聴解試験を終わります。":
            row["type"] = "narration"
        result.append(row)
    return result
