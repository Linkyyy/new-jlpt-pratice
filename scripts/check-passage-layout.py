"""Check the running app with Python Playwright and Chromium.

Run `python scripts/check-passage-layout.py [http://localhost:3000]`.
"""

import shutil
import sys
from urllib.parse import urlencode

from playwright.sync_api import expect, sync_playwright


def swipe_up(touch, x, y, height):
    def move(kind, points):
        touch.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})

    move("touchStart", [{"x": x, "y": y}])
    for step in range(1, 7):
        move("touchMove", [{"x": x, "y": y - height * step / 10}])
    move("touchEnd", [])


def scroll_to_end(page, touch):
    pane = page.locator(".session-content" if touch else "html")
    article = page.locator(".reading-article").bounding_box()
    x = article["x"] + article["width"] / 2
    top = pane.bounding_box()["y"] if touch else 0
    height = page.locator(".reading-sheet").bounding_box()["y"] - top
    y = top + height * 0.8
    at_end = "e => e.scrollHeight - e.clientHeight - e.scrollTop < 2"
    for _ in range(60):
        if pane.evaluate(at_end):
            return
        if touch:
            swipe_up(touch, x, y, height)
        else:
            page.mouse.move(x, y)
            page.mouse.wheel(0, height * 2)
        page.wait_for_timeout(80)
    assert pane.evaluate(at_end), "Scrolling over the passage did not reach its end"


def assert_ending_visible(page):
    page.wait_for_function("""() => {
        const text = document.querySelector(".question-passage");
        const walker = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
        let last;
        while (walker.nextNode()) if (walker.currentNode.data.trim()) last = walker.currentNode;
        const end = last.data.trimEnd().length;
        const range = document.createRange();
        range.setStart(last, end - 1);
        range.setEnd(last, end);
        const glyph = range.getBoundingClientRect();
        const sheet = document.querySelector(".reading-sheet").getBoundingClientRect();
        return glyph.bottom <= sheet.top && text.contains(document.elementFromPoint(
            glyph.x + glyph.width / 2, glyph.y + glyph.height / 2));
    }""", timeout=2500)


def open_pen_setting(page, mobile):
    if mobile:
        page.locator(".answer-card-panel > .panel-trigger").click()
    page.get_by_role("button", name="练习设置", exact=True).click()
    return page.get_by_role("checkbox", name="显示画笔")


def check_drawer_header(sheet, handle):
    toolbar = sheet.locator(".reading-sheet-toolbar")
    nav = toolbar.locator(".reading-subquestions")
    assert "本篇" not in toolbar.inner_text()
    assert "收起题目" in handle.inner_text()

    other_number = nav.locator("button:not([aria-current])").first.inner_text()
    other = nav.get_by_text(other_number, exact=True)
    other.click()
    expect(other).to_have_attribute("aria-current", "step")
    assert other.evaluate("""button => {
        const nav = button.parentElement.getBoundingClientRect();
        const bounds = button.getBoundingClientRect();
        const style = getComputedStyle(button);
        const outline = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
        return bounds.top - outline >= nav.top && bounds.bottom + outline <= nav.bottom
            && bounds.left - outline >= nav.left && bounds.right + outline <= nav.right;
    }""")
    nav_box, handle_box = nav.bounding_box(), handle.bounding_box()
    assert nav_box["x"] + nav_box["width"] <= handle_box["x"]
    assert abs(nav_box["y"] + nav_box["height"] / 2 - handle_box["y"] - handle_box["height"] / 2) < 1


def check_mobile_question_content(page, sheet, touch, short_viewport):
    pane = sheet.locator(".reading-sheet-content")
    client, content = pane.evaluate("e => [e.clientHeight, e.scrollHeight]")
    if not short_viewport:
        assert content <= client + 1, "The sample reading question and all its options should fit on a portrait phone"
        return

    # A short landscape viewport should still leave room to scroll through the full question.
    assert client >= 100, "The landscape drawer leaves too little room for the question"
    box = pane.bounding_box()
    for _ in range(12):
        if pane.evaluate("e => e.scrollHeight - e.clientHeight - e.scrollTop < 2"):
            break
        swipe_up(touch, box["x"] + box["width"] / 2, box["y"] + box["height"] - 8, box["height"])
        page.wait_for_timeout(80)
    else:
        raise AssertionError("Touch scrolling did not reach the end of the question")
    last_option = pane.locator(".answer-option").last
    option_box = last_option.bounding_box()
    assert box["y"] <= option_box["y"] and option_box["y"] + option_box["height"] <= box["y"] + box["height"]
    last_option.tap()
    expect(last_option.locator("input")).to_be_checked()


def check_clear_ink(page, touch, pen):
    article = page.locator(".reading-article")
    toolbar = page.locator(".passage-pen-tools")
    clear = toolbar.get_by_role("button", name="清除本篇全部笔迹")
    ink = article.locator(".passage-ink g polyline")
    pen.tap()
    assert clear.is_disabled()
    assert not toolbar.inner_text().strip()
    assert toolbar.bounding_box()["width"] <= 140
    assert toolbar.locator("button svg").count() == 3

    surface = article.locator(".passage-pen-surface").bounding_box()
    top = max(surface["y"], page.locator(".session-content").bounding_box()["y"])
    bottom = min(surface["y"] + surface["height"], toolbar.bounding_box()["y"])
    for offset in (24, 60, 96):
        swipe_up(touch, surface["x"] + offset, (top + bottom) / 2, 60)
    expect(ink).to_have_count(3)
    # Give Chromium's synthetic touch sequence time to settle before tapping a control.
    page.wait_for_timeout(500)
    toolbar.get_by_role("button", name="撤销上一笔").tap()
    expect(ink).to_have_count(2)

    pen.tap()
    assert pen.get_attribute("aria-pressed") == "false"
    clear.tap()
    expect(ink).to_have_count(0)
    expect(clear).to_have_count(0)
    page.reload(wait_until="domcontentloaded")
    pen.wait_for()
    expect(ink).to_have_count(0)


def check_passage(browser, base, question_id, width, height, exam=False):
    mobile = width < 1024
    short_mobile = mobile and height <= 480
    page = browser.new_page(viewport={"width": width, "height": height}, is_mobile=mobile, has_touch=mobile)
    try:
        _, year, level, kind, _, _ = question_id.split(":")
        query = urlencode(dict(source="imported", year=year, level=level, type={"2": "grammar", "3": "reading"}[kind],
                               mode="exam" if exam else "practice", question=question_id, fresh=1))
        page.goto(f"{base}/practice?{query}", wait_until="domcontentloaded")
        if exam:
            page.get_by_role("button", name="开始考试", exact=True).click()
        pen = page.get_by_role("button", name="画笔", exact=True)
        pen.wait_for()
        on_screen = """button => {
            const r = button.getBoundingClientRect();
            return button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }"""
        assert pen.evaluate(on_screen), "The pen must be visible before scrolling"
        handle = page.locator(".reading-sheet-handle")
        sheet = page.locator(".reading-sheet")
        assert sheet.evaluate("e => getComputedStyle(e).position") == "fixed"
        assert pen.evaluate("b => getComputedStyle(b.parentElement).position") == "fixed"
        article = page.locator(".reading-article")
        article_size = article.evaluate("e => [e.offsetWidth, e.offsetHeight]")
        handle.click()
        assert handle.get_attribute("aria-expanded") == "true"
        check_drawer_header(sheet, handle)
        expect(page.locator(".passage-pen-tools")).to_have_count(1)
        expect(sheet.locator("[data-pen-scope='question']")).to_be_visible()
        opened = sheet.bounding_box()
        touch = page.context.new_cdp_session(page) if mobile else None
        if touch:
            check_mobile_question_content(page, sheet, touch, short_mobile)
        else:
            assert opened["height"] <= 180, "The default desktop drawer is too tall"
        if short_mobile:
            handle.tap()
            expect(handle).to_have_attribute("aria-expanded", "false")
        scroll_to_end(page, touch)
        assert_ending_visible(page)
        if short_mobile:
            handle.tap()
            expect(handle).to_have_attribute("aria-expanded", "true")
            assert_ending_visible(page)
            opened = sheet.bounding_box()

        grip = handle.locator(".reading-grip").bounding_box()
        x, y = grip["x"] + grip["width"] / 2, grip["y"] + grip["height"] / 2
        at_maximum = touch and opened["height"] >= sheet.evaluate("e => parseFloat(getComputedStyle(e).maxHeight)") - 1
        if touch:
            swipe_up(touch, x, y, -100 if at_maximum else height)
        else:
            page.mouse.move(x, y)
            page.mouse.down()
            page.mouse.move(x, 12, steps=12)
            page.mouse.up()
        resized = sheet.bounding_box()
        if at_maximum:
            assert resized["height"] < opened["height"]
        else:
            assert resized["height"] > opened["height"]
        assert abs((resized["y"] + resized["height"]) - (opened["y"] + opened["height"])) < 1
        assert_ending_visible(page)  # Resizing the drawer must keep an already visible ending in view.
        scroll_to_end(page, touch)
        assert_ending_visible(page)
        assert pen.evaluate(on_screen)
        pen_box = pen.bounding_box()
        if short_mobile:
            assert pen_box["y"] >= resized["y"] + resized["height"]
        else:
            assert pen_box["y"] + pen_box["height"] <= resized["y"]
        assert article.evaluate("e => [e.offsetWidth, e.offsetHeight]") == article_size

        if mobile and not exam:
            pen.tap()
            expect(article.locator("[data-drawing]")).to_have_count(1)
            expect(sheet.locator("[data-drawing]")).to_have_count(1)
            pen.tap()
            option = sheet.locator(".answer-option").first
            option.evaluate("e => e.scrollIntoView({ block: 'center' })")
            pane_box = sheet.locator(".reading-sheet-content").bounding_box()
            option_box = option.bounding_box()
            assert option_box["y"] >= pane_box["y"]
            assert option_box["y"] + option_box["height"] <= pane_box["y"] + pane_box["height"]
            check_clear_ink(page, touch, pen)

        if not exam:
            pen.click()
            option = open_pen_setting(page, mobile)
            assert option.is_checked()
            option.uncheck()
            assert not page.locator(".passage-pen-tools, [data-drawing]").count()
            assert article.evaluate("e => [e.offsetWidth, e.offsetHeight]") == article_size
            page.reload(wait_until="domcontentloaded")
            article.wait_for()
            assert not pen.count()
            option = open_pen_setting(page, mobile)
            assert not option.is_checked()
            option.check()
            expect(pen).to_have_attribute("aria-pressed", "false")
    finally:
        page.close()


def check_question_pen(browser, base):
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    try:
        query = urlencode(dict(source="imported", year="202412", level="N2", type="vocabulary", fresh=1))
        page.goto(f"{base}/practice?{query}", wait_until="domcontentloaded")
        question = page.locator("[data-pen-scope='question']")
        toolbar = page.locator(".passage-pen-tools")
        pen = toolbar.get_by_role("button", name="画笔", exact=True)
        ink = question.locator(".passage-ink g polyline")
        option = question.locator(".answer-option").first
        radio = option.get_by_role("radio")
        title = page.locator("#question-title").inner_text()
        button = pen.bounding_box()
        card = page.locator(".answer-card-panel").bounding_box()
        assert 0 <= card["y"] - button["y"] - button["height"] <= 16
        assert 0 <= 390 - button["x"] - button["width"] <= 16
        pen.tap()
        option.scroll_into_view_if_needed()

        box = option.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        touch = page.context.new_cdp_session(page)
        touch.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        touch.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x - 100, "y": y}]})
        touch.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        expect(ink).to_have_count(1)
        expect(page.locator("#question-title")).to_have_text(title)
        expect(radio).not_to_be_checked()

        option.tap()
        expect(radio).to_be_checked()
        expect(ink).to_have_count(1)
        second_radio = question.locator(".answer-option").nth(1).get_by_role("radio")
        second_radio.tap()
        expect(second_radio).to_be_checked()
        expect(pen).to_have_attribute("aria-pressed", "true")
        question.locator(".question-prompt").tap()
        expect(ink).to_have_count(2)
        expect(second_radio).to_be_checked()
        toolbar.get_by_role("button", name="撤销上一笔").tap()
        expect(ink).to_have_count(1)
        pen.tap()
        option.tap()
        expect(radio).to_be_checked()
        page.get_by_role("button", name="提交答案", exact=True).tap()
        page.get_by_role("button", name="下一题 →", exact=True).tap()
        expect(ink).to_have_count(0)
        page.get_by_role("button", name="← 上一题", exact=True).tap()
        expect(ink).to_have_count(1)

        page.reload(wait_until="domcontentloaded")
        expect(ink).to_have_count(1)
        toolbar.get_by_role("button", name="清除本题全部笔迹").tap()
        expect(ink).to_have_count(0)
    finally:
        page.close()


def check_desktop_question_pen(browser, base, width, height):
    page = browser.new_page(viewport={"width": width, "height": height})
    try:
        query = urlencode(dict(source="imported", year="202412", level="N2", type="vocabulary", fresh=1))
        page.goto(f"{base}/practice?{query}", wait_until="domcontentloaded")
        toolbar = page.locator(".passage-pen-tools")
        pen = page.get_by_role("button", name="画笔", exact=True)
        expect(pen).to_have_count(1)
        expect(toolbar).to_have_css("position", "fixed")
        button = pen.bounding_box()
        card = page.locator(".question-card").bounding_box()
        assert card["x"] + card["width"] < button["x"]
        assert button["x"] + button["width"] <= width
        assert card["y"] <= button["y"] < card["y"] + card["height"]

        pen.click()
        expect(toolbar.locator("button")).to_have_count(3)
        expect(toolbar).to_have_css("flex-direction", "column")
        opened = toolbar.bounding_box()
        assert opened["width"] == button["width"]
        assert opened["y"] >= 0 and opened["y"] + opened["height"] <= height
        assert pen.bounding_box() == button

        option = page.locator(".question-card .answer-option").first
        option_radio = option.get_by_role("radio")
        ink = page.locator(".question-card .passage-ink g polyline")
        option.click()
        expect(option_radio).to_be_checked()
        expect(ink).to_have_count(0)

        second = page.locator(".question-card .answer-option").nth(1)
        second.scroll_into_view_if_needed()
        box = second.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x - 60, y, steps=6)
        page.mouse.up()
        expect(ink).to_have_count(1)
        expect(option_radio).to_be_checked()
        second_radio = second.get_by_role("radio")
        expect(second_radio).not_to_be_checked()
        second_radio.focus()
        page.keyboard.press("Space")
        expect(second_radio).to_be_checked()
        expect(ink).to_have_count(1)
        expect(pen).to_have_attribute("aria-pressed", "true")
        pen.click()
        option.click()
        expect(option_radio).to_be_checked()

        page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        assert pen.bounding_box() == button
    finally:
        page.close()


if __name__ == "__main__":
    base_url = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
    reading = "imported:201507:N1:3:5346:56"
    grammar = "imported:201607:N1:2:5119:43"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
        check_passage(browser, base_url, reading, 390, 844)
        check_passage(browser, base_url, grammar, 844, 390, exam=True)
        check_passage(browser, base_url, grammar, 1280, 800)
        check_question_pen(browser, base_url)
        check_desktop_question_pen(browser, base_url, 1024, 640)
        check_desktop_question_pen(browser, base_url, 1720, 900)
        browser.close()
