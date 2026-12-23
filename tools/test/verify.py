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

            # Assert removed chrome elements do not exist on main screen
            assert page.locator(".top-bar").count() == 0, ".top-bar should be removed!"
            assert page.locator("#table-props").count() == 0, "#table-props should be removed!"
            assert page.locator("#trap-status-bar").count() == 0, "#trap-status-bar should be removed!"
            assert page.locator(".stage-toolbar").count() == 0, ".stage-toolbar should be removed!"
            assert page.locator("#assist-bar").count() == 0, "#assist-bar should be removed!"

            # Assert .retro-dialog sits BELOW #stage-canvas
            canvas_box = page.locator("#stage-canvas").bounding_box()
            dialog_box = page.locator(".retro-dialog").bounding_box()
            assert canvas_box and dialog_box, "Missing canvas or dialog box!"
            assert dialog_box["y"] >= canvas_box["y"] + canvas_box["height"] - 2, (
                f"Dialog overlaps canvas: dialog.y={dialog_box['y']} canvas.bottom={canvas_box['y'] + canvas_box['height']}"
            )

            # Assert #board-area (history) sits BELOW #breaker-dock
            dock_box = page.locator("#breaker-dock").bounding_box()
            board_box = page.locator("#board-area").bounding_box()
            assert dock_box and board_box, "Missing dock or board box!"
            assert board_box["y"] >= dock_box["y"] + dock_box["height"] - 2, (
                f"History board is not below breaker dock: board.y={board_box['y']} dock.bottom={dock_box['y'] + dock_box['height']}"
            )

            # Initial calm (Palette A)
            init_dealer = page.evaluate("window.__mastermind.dealer()")
            assert init_dealer["mood"] == "calm", f"Expected calm, got {init_dealer['mood']}"
            assert page.locator("#secret-row").is_hidden(), "#secret-row should be hidden during active play!"
            coin_btn_text = (page.locator("#color-palette").text_content() or "").strip()
            assert coin_btn_text == "", f"Medal buttons should have no text labels, got: {coin_btn_text!r}"
            page.screenshot(path=os.path.join(SHOTS, "v7_pc_clean_A.png"))

            # Verify no raw emojis or removed assist labels in main UI
            body_text = page.locator("#app").text_content() or ""
            for em in ["💣", "🌫", "💨", "🔒"]:
                assert em not in body_text, f"Found raw emoji {em} in UI!"
            for removed_txt in ["候補数", "残り候補", "おすすめ手", "1桁開示"]:
                assert removed_txt not in body_text, f"Found removed assist text {removed_txt} in UI!"

            # Trigger trap -> expect trap banner + antique brass chip stack + perspective trap cards + J2
            traps = page.evaluate("window.__mastermind.traps()")
            secret = page.evaluate("window.__mastermind.secret()")
            assert len(traps) == 2
            target_trap = traps[0]
            trap_guess = [
                target_trap["colorId"] if idx == target_trap["slotIndex"] else (secret[idx] + 1) % 6
                for idx in range(len(secret))
            ]
            page.evaluate("g => window.__mastermind.submit(g)", trap_guess)
            page.wait_for_timeout(280)
            assert not page.locator("#trap-alert-banner").is_hidden()
            page.screenshot(path=os.path.join(SHOTS, "v7_pc_play_J2.png"))
            # Capture crisp close-up of the stage canvas alone for pixel-art quality inspection
            page.locator("#stage-canvas").screenshot(path=os.path.join(SHOTS, "v7_stage_play_J2.png"))

            # High-tension near-solve in Palette A to inspect pixel glass ripples + CPS-2 aura + chips + cards
            locked = page.evaluate("window.__mastermind.state().lockedColors")
            if len(locked) > 0:
                uc = next(c for c in range(6) if c not in locked)
                page.evaluate("g => window.__mastermind.submit(g)", [uc] * len(secret))
                page.wait_for_timeout(120)
            near_guess = list(secret)
            near_guess[0] = (secret[0] + 1) % 6
            page.evaluate("g => window.__mastermind.submit(g)", near_guess)
            page.evaluate("window.__mastermind.setPalette('A')")
            page.wait_for_timeout(320)
            page.locator("#stage-canvas").screenshot(path=os.path.join(SHOTS, "v7_stage_tension3_A.png"))

            page.evaluate("window.__mastermind.setPalette('auto')")
            page.evaluate("window.__mastermind.previewMood(null)")

            # Open consolidated Settings modal via stage corner button
            page.locator("#btn-open-settings").click()
            page.wait_for_timeout(220)
            assert not page.locator("#modal-settings").is_hidden()
            assert page.locator("#modal-settings .pal-mini-btn").count() == 8
            assert page.locator("#modal-settings #btn-role-breaker").is_visible()
            assert page.locator("#modal-settings #btn-role-maker").is_visible()
            assert page.locator("#modal-settings #btn-give-up").is_visible()
            assert page.locator("#modal-settings #btn-new-game").is_visible()
            assert page.locator("#modal-settings #btn-open-stats").is_visible()
            assert page.locator("#modal-settings #btn-open-gallery").is_visible()
            assert page.locator("#modal-settings #toggle-crt").is_visible()
            page.screenshot(path=os.path.join(SHOTS, "v6_pc_settings.png"))

            # Open Gallery via Settings -> verify 11 expression cards
            page.locator("#btn-open-gallery").click()
            page.wait_for_timeout(220)
            assert page.locator("#modal-settings").is_hidden()
            assert not page.locator("#modal-gallery").is_hidden()
            assert page.locator(".gal-mood-card").count() == 11, (
                f"Expected 11 gallery cards, got {page.locator('.gal-mood-card').count()}"
            )
            page.locator("#btn-gallery-done").click()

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
            mpage.wait_for_timeout(280)

            m_canvas_box = mpage.locator("#stage-canvas").bounding_box()
            m_dialog_box = mpage.locator(".retro-dialog").bounding_box()
            assert m_canvas_box and m_dialog_box
            assert m_dialog_box["y"] >= m_canvas_box["y"] + m_canvas_box["height"] - 2
            m_dock_box = mpage.locator("#breaker-dock").bounding_box()
            m_board_box = mpage.locator("#board-area").bounding_box()
            assert m_dock_box and m_board_box
            assert m_board_box["y"] >= m_dock_box["y"] + m_dock_box["height"] - 2

            sw, iw = mpage.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            assert sw <= iw, f"Mobile clean overflow: {sw} > {iw}"
            mpage.screenshot(path=os.path.join(SHOTS, "v7_mob_clean_A.png"), full_page=True)

            # Mobile active high-tension play in J3 (with chips depleted + near solve)
            m_secret = mpage.evaluate("window.__mastermind.secret()")
            m_near = list(m_secret)
            m_near[0] = (m_secret[0] + 1) % 6
            mpage.evaluate("g => window.__mastermind.submit(g)", m_near)
            mpage.evaluate("window.__mastermind.setPalette('J3')")
            mpage.wait_for_timeout(320)
            sw2, iw2 = mpage.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            assert sw2 <= iw2, f"Mobile play overflow: {sw2} > {iw2}"
            mpage.screenshot(path=os.path.join(SHOTS, "v7_mob_play_J3.png"), full_page=True)

            # Mobile Settings modal
            mpage.locator("#btn-open-settings").click()
            mpage.wait_for_timeout(240)
            mpage.screenshot(path=os.path.join(SHOTS, "v7_mob_settings.png"))

            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)

    if errors:
        print("ERRORS FOUND:")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    print("ALL V7 VERIFY CHECKS PASSED! Screenshots saved to", SHOTS)


if __name__ == "__main__":
    main()
