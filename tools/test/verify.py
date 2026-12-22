import os
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = os.path.join(ROOT, "tools", "test", "shots")
os.makedirs(SHOTS, exist_ok=True)


def wait_for_stage_preload(page):
    page.wait_for_function(
        "window.__mastermind && window.__mastermind.dealerPreloaded().length === 13 && window.__mastermind.dealerPreloaded().every(i => i.complete && i.naturalWidth > 0)",
        timeout=10000,
    )


def main():
    server = subprocess.Popen(
        ["npx", "vite", "preview", "--port", "4186", "--strictPort"],
        cwd=ROOT,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    time.sleep(1.5)
    errors = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()

            # 1. Desktop (1280x800)
            page = browser.new_page(viewport={"width": 1280, "height": 800})
            page.on("pageerror", lambda e: errors.append(f"pc pageerror: {e}"))
            page.on(
                "console",
                lambda m: errors.append(f"pc console.{m.type}: {m.text}")
                if m.type == "error"
                else None,
            )

            page.goto("http://localhost:4186/", wait_until="networkidle")
            wait_for_stage_preload(page)
            page.wait_for_timeout(300)

            # Check zoom prevention meta & touch-action CSS
            vp_content = page.evaluate(
                "document.querySelector('meta[name=\"viewport\"]')?.getAttribute('content') || ''"
            )
            assert "maximum-scale=1.0" in vp_content and "user-scalable=no" in vp_content, (
                f"Viewport meta missing zoom prevention: {vp_content}"
            )
            touch_action = page.evaluate("getComputedStyle(document.body).touchAction")
            assert touch_action == "manipulation", (
                f"Expected touch-action: manipulation, got {touch_action}"
            )

            overflow_pc = page.evaluate(
                "document.documentElement.scrollWidth > document.documentElement.clientWidth"
            )
            assert not overflow_pc, "Desktop layout has horizontal overflow!"

            # Initial calm (Palette A)
            init_dealer = page.evaluate("window.__mastermind.dealer()")
            assert init_dealer["mood"] == "calm", f"Expected calm, got {init_dealer['mood']}"

            # Verify no raw emojis in UI chrome
            body_text = page.locator("#app").text_content() or ""
            for em in ["💣", "🌫", "💨", "🔒"]:
                assert em not in body_text, f"Found raw emoji {em} in UI!"

            # Trigger trap -> expect smug / J2 auto shift
            traps = page.evaluate("window.__mastermind.traps()")
            secret = page.evaluate("window.__mastermind.secret()")
            assert len(traps) == 2
            target_trap = traps[0]
            trap_guess = [
                target_trap["colorId"] if idx == target_trap["slotIndex"] else (secret[idx] + 1) % 6
                for idx in range(len(secret))
            ]
            page.evaluate("g => window.__mastermind.submit(g)", trap_guess)
            page.wait_for_timeout(250)
            assert not page.locator("#trap-alert-banner").is_hidden()

            # Preview the 4 upgraded/new extreme expressions across JoJo palettes
            page.evaluate("window.__mastermind.setPalette('J3')")
            page.evaluate("window.__mastermind.previewMood('unhinged')")
            page.wait_for_timeout(320)
            page.screenshot(path=os.path.join(SHOTS, "v5_pc_unhinged_J3.png"))

            page.evaluate("window.__mastermind.setPalette('J2')")
            page.evaluate("window.__mastermind.previewMood('meltdown')")
            page.wait_for_timeout(320)
            page.screenshot(path=os.path.join(SHOTS, "v5_pc_meltdown_J2.png"))

            page.evaluate("window.__mastermind.setPalette('A')")
            page.evaluate("window.__mastermind.previewMood('soul_drain')")
            page.wait_for_timeout(360)
            page.screenshot(path=os.path.join(SHOTS, "v5_pc_souldrain_A.png"))

            page.evaluate("window.__mastermind.setPalette('J6')")
            page.evaluate("window.__mastermind.previewMood('utter_defeat')")
            page.wait_for_timeout(360)
            page.screenshot(path=os.path.join(SHOTS, "v5_pc_utterdefeat_J6.png"))

            page.evaluate("window.__mastermind.setPalette('auto')")
            page.evaluate("window.__mastermind.previewMood(null)")

            # Win game to verify 3-beat defeat cut-in trigger (meltdown -> soul_drain -> utter_defeat)
            locked2 = page.evaluate("window.__mastermind.state().lockedColors")
            if len(locked2) > 0:
                uc2 = next(c for c in range(6) if c not in locked2)
                page.evaluate("g => window.__mastermind.submit(g)", [uc2] * len(secret))
                page.wait_for_timeout(120)
            page.evaluate("g => window.__mastermind.submit(g)", secret)
            page.wait_for_timeout(220)
            assert page.evaluate("window.__mastermind.state().status") == "won"
            win_dealer = page.evaluate("window.__mastermind.dealer()")
            assert win_dealer["mood"] == "utter_defeat"
            assert win_dealer["defeatCutIn"] == ["meltdown", "soul_drain", "utter_defeat"], (
                f"Unexpected defeatCutIn: {win_dealer.get('defeatCutIn')}"
            )

            # Open Gallery Modal & verify 11 expression cards render
            page.locator("#btn-open-gallery").click()
            page.wait_for_timeout(250)
            assert page.locator(".gal-mood-card").count() == 11, (
                f"Expected 11 gallery cards, got {page.locator('.gal-mood-card').count()}"
            )
            page.screenshot(path=os.path.join(SHOTS, "v5_pc_gallery.png"))
            page.locator("#btn-gallery-done").click()

            # 2. Mobile Portrait (390x844)
            mctx = browser.new_context(viewport={"width": 390, "height": 844})
            mpage = mctx.new_page()
            mpage.on("pageerror", lambda e: errors.append(f"mobile pageerror: {e}"))
            mpage.on(
                "console",
                lambda m: errors.append(f"mobile console.{m.type}: {m.text}")
                if m.type == "error"
                else None,
            )
            mpage.goto("http://localhost:4186/", wait_until="networkidle")
            wait_for_stage_preload(mpage)
            mpage.wait_for_timeout(260)

            mpage.evaluate("window.__mastermind.setPalette('J6')")
            mpage.evaluate("window.__mastermind.previewMood('utter_defeat')")
            mpage.wait_for_timeout(320)
            sw, iw = mpage.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            assert sw <= iw, f"Mobile defeat overflow: {sw} > {iw}"
            mpage.screenshot(path=os.path.join(SHOTS, "v5_mob_defeat_J6.png"), full_page=True)

            mpage.evaluate("window.__mastermind.setPalette('J3')")
            mpage.evaluate("window.__mastermind.previewMood('meltdown')")
            mpage.wait_for_timeout(320)
            sw2, iw2 = mpage.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            assert sw2 <= iw2, f"Mobile meltdown overflow: {sw2} > {iw2}"
            mpage.screenshot(path=os.path.join(SHOTS, "v5_mob_meltdown_J3.png"), full_page=True)

            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)

    if errors:
        print("ERRORS FOUND:")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    print("ALL V5 VERIFY CHECKS PASSED! Screenshots saved to", SHOTS)


if __name__ == "__main__":
    main()
