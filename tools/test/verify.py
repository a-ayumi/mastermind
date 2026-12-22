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
        "window.__mastermind && window.__mastermind.dealerPreloaded().length === 12 && window.__mastermind.dealerPreloaded().every(i => i.complete && i.naturalWidth > 0)",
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

            # Shot 1: PC Initial calm (Palette A)
            init_dealer = page.evaluate("window.__mastermind.dealer()")
            assert init_dealer["mood"] == "calm", f"Expected calm, got {init_dealer['mood']}"
            page.screenshot(path=os.path.join(SHOTS, "v4_pc_calm_A.png"))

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
            page.wait_for_timeout(300)
            assert not page.locator("#trap-alert-banner").is_hidden()
            trap_dealer = page.evaluate("window.__mastermind.dealer()")
            trap_pal = page.evaluate("window.__mastermind.getPalette()")
            print(f"After trap: mood={trap_dealer['mood']} pal={trap_pal['active']}")
            page.screenshot(path=os.path.join(SHOTS, "v4_pc_trap_J2.png"))

            # Clear lock if needed, submit near-solve (3 hits) -> panic / sweat_freeze / unhinged + J3
            locked = page.evaluate("window.__mastermind.state().lockedColors")
            if len(locked) > 0:
                uc = next(c for c in range(6) if c not in locked)
                page.evaluate("g => window.__mastermind.submit(g)", [uc] * len(secret))
                page.wait_for_timeout(120)
            near_guess = list(secret)
            near_guess[0] = (secret[0] + 1) % 6
            page.evaluate("g => window.__mastermind.submit(g)", near_guess)
            page.wait_for_timeout(320)
            near_dealer = page.evaluate("window.__mastermind.dealer()")
            near_pal = page.evaluate("window.__mastermind.getPalette()")
            print(f"After near-solve: mood={near_dealer['mood']} pal={near_pal['active']}")
            page.screenshot(path=os.path.join(SHOTS, "v4_pc_near_J3.png"))

            # Preview the 4 new extreme faces & capture utter_defeat in J6
            page.evaluate("window.__mastermind.setPalette('J6')")
            page.evaluate("window.__mastermind.previewMood('utter_defeat')")
            page.wait_for_timeout(280)
            page.screenshot(path=os.path.join(SHOTS, "v4_pc_defeat_J6.png"))

            page.evaluate("window.__mastermind.setPalette('J3')")
            page.evaluate("window.__mastermind.previewMood('unhinged')")
            page.wait_for_timeout(280)
            page.screenshot(path=os.path.join(SHOTS, "v4_pc_unhinged_J3.png"))

            page.evaluate("window.__mastermind.setPalette('J4')")
            page.evaluate("window.__mastermind.previewMood('soul_drain')")
            page.wait_for_timeout(280)
            page.screenshot(path=os.path.join(SHOTS, "v4_pc_souldrain_J4.png"))

            page.evaluate("window.__mastermind.setPalette('auto')")
            page.evaluate("window.__mastermind.previewMood(null)")

            # Win game to verify defeat cut-in trigger
            locked2 = page.evaluate("window.__mastermind.state().lockedColors")
            if len(locked2) > 0:
                uc2 = next(c for c in range(6) if c not in locked2)
                page.evaluate("g => window.__mastermind.submit(g)", [uc2] * len(secret))
                page.wait_for_timeout(120)
            page.evaluate("g => window.__mastermind.submit(g)", secret)
            page.wait_for_timeout(220)
            assert page.evaluate("window.__mastermind.state().status") == "won"
            assert page.evaluate("window.__mastermind.dealer().mood") == "utter_defeat"

            # Open Gallery Modal & verify 10 expression cards render
            page.locator("#btn-open-gallery").click()
            page.wait_for_timeout(250)
            assert page.locator(".gal-mood-card").count() == 10
            page.screenshot(path=os.path.join(SHOTS, "v4_pc_gallery.png"))
            page.locator("#btn-gallery-done").click()

            # Test 10-color custom rule to confirm full medallion bank handles 10 colors cleanly
            page.evaluate("window.__mastermind.newGame({ presetId: 'custom', codeLength: 4, colorCount: 10, allowDuplicates: true, maxAttempts: 10, trapCount: 2 }, 77)")
            page.wait_for_timeout(250)
            page.screenshot(path=os.path.join(SHOTS, "v4_pc_10colors.png"))

            # Maker mode
            page.locator("#btn-role-maker").click()
            page.wait_for_timeout(150)
            page.locator("#btn-maker-rand-secret").click()
            page.locator("#btn-maker-rand-traps").click()
            page.wait_for_timeout(200)
            page.screenshot(path=os.path.join(SHOTS, "v4_pc_maker.png"))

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
            mpage.wait_for_timeout(300)

            sw, iw = mpage.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            assert sw <= iw, f"Mobile overflow: {sw} > {iw}"
            mpage.screenshot(path=os.path.join(SHOTS, "v4_mob_calm_A.png"), full_page=True)

            # Mobile active play with coins entered + J1 palette
            mpage.evaluate("window.__mastermind.setPalette('J1')")
            mpage.locator(".color-btn").nth(0).click()
            mpage.locator(".color-btn").nth(1).click()
            mpage.locator(".color-btn").nth(2).click()
            mpage.locator(".color-btn").nth(3).click()
            mpage.locator("#btn-submit").click()
            mpage.wait_for_timeout(300)
            sw2, iw2 = mpage.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            assert sw2 <= iw2, f"Mobile play overflow: {sw2} > {iw2}"
            mpage.screenshot(path=os.path.join(SHOTS, "v4_mob_play_J1.png"), full_page=True)

            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)

    if errors:
        print("ERRORS FOUND:")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    print("ALL V4 VERIFY CHECKS PASSED! Screenshots saved to", SHOTS)


if __name__ == "__main__":
    main()
