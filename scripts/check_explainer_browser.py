"""Exercise the /how-it-works#citizen-lab explainer across viewports using optional Playwright."""

from __future__ import annotations

import argparse
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright


def check_explainer(page, base: str) -> None:
    errors: list[str] = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    url = urljoin(base.rstrip("/") + "/", "how-it-works")
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_selector("#citizen-lab .cl-pill", timeout=15000)

    def click(selector: str, index: int = 0) -> None:
        page.locator(selector).nth(index).evaluate("el => el.click()")

    def set_value(selector: str, value: int) -> None:
        page.locator(selector).evaluate(
            """(el, v) => {
                el.value = String(v);
                el.dispatchEvent(new Event('input', { bubbles: true }));
            }""",
            value,
        )

    for width in (320, 390, 768, 1280):
        page.set_viewport_size({"width": width, "height": 950})
        assert page.locator("#citizen-lab .cl-pill").count() == 8, f"Expected 8 chapter pills at {width}px"
        for idx in range(8):
            click("#citizen-lab .cl-pill", idx)
            set_value("#clScrubber", 63)
            if idx == 6:
                # Wait for live /api/docket preview or offline fallback badge
                page.wait_for_function(
                    """() => {
                        const el = document.querySelector('#citizen-lab .cl-outcome');
                        if (!el) return false;
                        const txt = el.innerText || '';
                        return txt.includes('Live preview') && !txt.includes('Checking with')
                            || txt.includes('Offline keyword demo');
                    }""",
                    timeout=6000,
                )
            assert not errors, (width, idx, errors)

            outcome_txt = page.locator("#citizen-lab .cl-outcome").inner_text().strip()
            assert outcome_txt, f"Empty .cl-outcome at width={width}px chapter={idx + 1}"
            if idx == 6:
                assert (
                    "Live preview" in outcome_txt
                    or "Offline keyword demo — live parser unreachable" in outcome_txt
                ), f"Chapter 7 missing live verdict or offline badge: {outcome_txt!r}"

            wide = page.evaluate(
                """() => {
                    const vw = window.innerWidth;
                    const root = document.getElementById('citizen-lab');
                    const bad = [];
                    for (const el of [root, ...root.querySelectorAll('*')]) {
                        const style = getComputedStyle(el);
                        if (style.display === 'none' || style.visibility === 'hidden') continue;
                        const r = el.getBoundingClientRect();
                        if (r.width === 0 && r.height === 0) continue;
                        if (r.width > vw + 1.5 || r.right > vw + 1.5) {
                            bad.push({ tag: el.tagName, cls: el.className, w: Math.round(r.width), right: Math.round(r.right), vw });
                        }
                    }
                    return bad.slice(0, 6);
                }"""
            )
            assert not wide, f"Overflow in #citizen-lab at {width}px chapter {idx + 1}: {wide}"
        print(f"Checked all 8 chapters at {width}px (zero overflow, zero pageerrors).")

    # Exercise Chapter 7 presets (Bridge, Hospital, Party request, 5,000 copies)
    click("#citizen-lab .cl-pill", 6)
    for preset_idx in range(4):
        click("#citizen-lab .cl-options button", preset_idx)
        page.wait_for_function(
            """() => {
                const el = document.querySelector('#citizen-lab .cl-outcome');
                if (!el) return false;
                const txt = el.innerText || '';
                return (txt.includes('Live preview') && !txt.includes('Checking with'))
                    || txt.includes('Offline keyword demo');
            }""",
            timeout=6000,
        )
    assert not errors, errors
    print("Chapter 7 presets passed.")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:8765/", help="Base URL of running server")
    parser.add_argument("--chromium", help="Path to an existing Chromium / headless shell executable")
    parser.add_argument("--no-webgl", action="store_true", help="Exercise the 2D valley fallback without WebGL")
    args = parser.parse_args()

    launch_args = ["--no-sandbox"]
    if args.no_webgl:
        launch_args.append("--disable-webgl")
    else:
        launch_args.append("--enable-unsafe-swiftshader")

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium, args=launch_args)
        page = browser.new_page(viewport={"width": 1280, "height": 950}, reduced_motion="reduce")
        check_explainer(page, args.base)
        browser.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
