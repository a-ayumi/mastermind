import os
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = os.path.join(ROOT, "tools", "test", "shots")
os.makedirs(SHOTS, exist_ok=True)


def wait_for_stage_preload(page):
    # 3 (bg, table, table_kain_showcase) + 3 (dealer stage/overlay layers) + 7 (Cairo NPCs) + 9 (Toon Monsters) + 20 (dealers) = 42 sprites
    page.wait_for_function(
        "window.__mastermind && window.__mastermind.dealerPreloaded().length === 42 && window.__mastermind.dealerPreloaded().every(i => i.complete && i.naturalWidth > 0)",
        timeout=12000,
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

            # Verify PWA manifest & antique-coin icon links and HTTP 200 responses
            assert page.locator('link[rel="manifest"]').count() == 1, "Missing manifest link!"
            assert page.locator('link[rel="icon"]').count() == 1, "Missing favicon link!"
            assert page.locator('link[rel="apple-touch-icon"]').count() == 1, "Missing apple-touch-icon link!"
            for asset_path in [
                "/manifest.webmanifest",
                "/icons/icon-192.png",
                "/icons/icon-512.png",
                "/icons/apple-touch-icon.png",
                "/icons/favicon-32.png",
            ]:
                resp = page.request.get(f"http://localhost:4186{asset_path}")
                assert resp.status == 200, f"Expected HTTP 200 for {asset_path}, got {resp.status}"

            # Zoom prevention meta & touch-action CSS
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
            assert page.locator(".top-bar").count() == 0
            assert page.locator("#table-props").count() == 0
            assert page.locator("#trap-status-bar").count() == 0
            assert page.locator("#trap-alert-banner").count() == 0, "#trap-alert-banner should be removed (stage-contained)!"
            assert page.locator(".stage-toolbar").count() == 0
            assert page.locator("#assist-bar").count() == 0

            # Assert .retro-dialog sits BELOW #stage-canvas
            canvas_box = page.locator("#stage-canvas").bounding_box()
            dialog_box = page.locator(".retro-dialog").bounding_box()
            assert canvas_box and dialog_box
            assert dialog_box["y"] >= canvas_box["y"] + canvas_box["height"] - 2

            # Assert #breaker-dock and #secret-row are hidden in Breaker mode (100% tabletop play)
            assert page.locator("#breaker-dock").is_hidden(), "#breaker-dock should be hidden in tabletop play!"
            assert page.locator("#secret-row").is_hidden(), "#secret-row should be hidden in tabletop play!"

            # Initial calm (Palette A) + telegraphed trapHints
            init_dealer = page.evaluate("window.__mastermind.dealer()")
            assert init_dealer["mood"] == "calm"
            assert init_dealer["dealerId"] == "valenti"
            assert page.locator("#dealer-name-label").text_content() == "VALENTI"

            trap_hints = page.evaluate("window.__mastermind.state().trapHints")
            assert len(trap_hints) == 2, f"Expected 2 telegraphed trap hints, got {len(trap_hints)}"

            # Tap indoor NPC (npc_cheat_kid at canvas 78, 175) to trigger reaction speech bubble
            kid_x = canvas_box["x"] + (78.0 / 480.0) * canvas_box["width"]
            kid_y = canvas_box["y"] + (175.0 / 448.0) * canvas_box["height"]
            page.mouse.click(kid_x, kid_y)
            page.wait_for_timeout(120)
            page.screenshot(path=os.path.join(SHOTS, "v9_pc_tabletop_init.png"))

            # Verify direct tabletop play: click 4 coins on the marble medallion bank + click tabletop [決定]
            layout = page.evaluate("window.__mastermind.stageLayout()")
            assert len(layout["bank"]) == 6, f"Expected 6 bank medallions, got {len(layout['bank'])}"
            assert len(layout["slots"]) == 4
            assert len(layout["actions"]) == 4

            # Click coins 1, 2, 3, 4 via real canvas pointer click (480x448 stage)
            cbox = page.locator("#stage-canvas").bounding_box()
            assert cbox
            for coin_idx in [0, 1, 2, 3]:
                spot = layout["bank"][coin_idx]
                px = cbox["x"] + (spot["cx"] / 480.0) * cbox["width"]
                py = cbox["y"] + (spot["topY"] / 448.0) * cbox["height"]
                page.mouse.click(px, py)
                page.wait_for_timeout(60)

            placed = page.evaluate("window.__mastermind.state().currentGuess")
            assert placed == [0, 1, 2, 3], f"Expected [0,1,2,3] from tabletop clicks, got {placed}"

            # Verify 1-tap removal of any placed coin (click slot #1 once while slot #3 is selected)
            slot1 = layout["slots"][1]
            s1x = cbox["x"] + (slot1["cx"] / 480.0) * cbox["width"]
            s1y = cbox["y"] + (slot1["cy"] / 448.0) * cbox["height"]
            page.mouse.click(s1x, s1y)
            page.wait_for_timeout(80)
            after_remove = page.evaluate("window.__mastermind.state().currentGuess")
            assert after_remove == [0, None, 2, 3], f"Expected 1-tap remove [0,None,2,3], got {after_remove}"

            # Refill slot #1 with coin #2 and capture placed view
            spot1 = layout["bank"][1]
            page.mouse.click(
                cbox["x"] + (spot1["cx"] / 480.0) * cbox["width"],
                cbox["y"] + (spot1["topY"] / 448.0) * cbox["height"],
            )
            page.wait_for_timeout(80)
            page.screenshot(path=os.path.join(SHOTS, "v11_mob_like_placed.png"))

            # Click tabletop [決 定] button directly on canvas
            submit_btn = next(a for a in layout["actions"] if a["id"] == "submit")
            sx = cbox["x"] + ((submit_btn["x"] + submit_btn["w"] / 2) / 480.0) * cbox["width"]
            sy = cbox["y"] + ((submit_btn["y"] + submit_btn["h"] / 2) / 448.0) * cbox["height"]
            page.mouse.click(sx, sy)
            page.wait_for_timeout(160)
            assert len(page.evaluate("window.__mastermind.state().history")) == 1

            # Verify no raw emojis or removed assist labels in main UI
            body_text = page.locator("#app").text_content() or ""
            for em in ["💣", "🌫", "💨", "🔒"]:
                assert em not in body_text, f"Found raw emoji {em} in UI!"
            for removed_txt in ["候補数", "残り候補", "おすすめ手", "1桁開示"]:
                assert removed_txt not in body_text, f"Found removed assist text {removed_txt} in UI!"

            # Trigger trap on Turn #2 -> verify newest-first history order (#2 on top, #1 below) + stage trap FX
            traps = page.evaluate("window.__mastermind.traps()")
            secret = page.evaluate("window.__mastermind.secret()")
            assert len(traps) == 2
            target_trap = next((t for t in traps if not t["triggered"]), traps[0])
            locked_now = set(page.evaluate("window.__mastermind.state().lockedColors"))
            safe_fill = next(c for c in range(6) if c not in locked_now)
            trap_guess = [
                target_trap["colorId"] if (idx == target_trap["slotIndex"] and target_trap["colorId"] not in locked_now) else safe_fill
                for idx in range(len(secret))
            ]
            page.evaluate("g => window.__mastermind.submit(g)", trap_guess)
            page.wait_for_timeout(320)

            turn_labels = page.locator("#history-list .turn-num").all_text_contents()
            assert turn_labels == ["#2", "#1"], f"Expected newest-first ['#2', '#1'], got {turn_labels}"
            page.screenshot(path=os.path.join(SHOTS, "v9_pc_tabletop_history.png"))
            page.locator("#stage-canvas").screenshot(path=os.path.join(SHOTS, "v9_stage_tabletop_fx.png"))

            # Switch to Dealer 2: AURELIUS (Pegasus archetype) -> verify VHS Toon World, tap Toon Monster, panic + J3
            page.evaluate("window.__mastermind.setDealer('aurelius')")
            page.evaluate("window.__mastermind.setPalette('A')")
            page.evaluate("window.__mastermind.previewMood(null)")
            page.wait_for_timeout(200)
            assert page.locator("#dealer-name-label").text_content() == "AURELIUS"
            cbox2 = page.locator("#stage-canvas").bounding_box()
            assert cbox2
            page.mouse.click(
                cbox2["x"] + (90.0 / 480.0) * cbox2["width"],
                cbox2["y"] + (165.0 / 448.0) * cbox2["height"],
            )
            page.wait_for_timeout(120)
            page.locator("#stage-canvas").screenshot(path=os.path.join(SHOTS, "v8_stage_aurelius_A.png"))

            page.evaluate("window.__mastermind.previewMood('panic')")
            page.evaluate("window.__mastermind.setPalette('J3')")
            page.wait_for_timeout(200)
            page.locator("#stage-canvas").screenshot(path=os.path.join(SHOTS, "v8_stage_aurelius_panic_J3.png"))

            # Switch to Dealer 3: KAIN (Bakura archetype) -> verify name, smug & utter_defeat
            page.evaluate("window.__mastermind.setDealer('kain')")
            page.evaluate("window.__mastermind.previewMood('smug')")
            page.evaluate("window.__mastermind.setPalette('A')")
            page.wait_for_timeout(200)
            assert page.locator("#dealer-name-label").text_content() == "KAIN"
            page.locator("#stage-canvas").screenshot(path=os.path.join(SHOTS, "v8_stage_kain_smug_A.png"))

            page.evaluate("window.__mastermind.previewMood('utter_defeat')")
            page.evaluate("window.__mastermind.setPalette('J6')")
            page.wait_for_timeout(200)
            page.locator("#stage-canvas").screenshot(path=os.path.join(SHOTS, "v8_stage_kain_defeat_J6.png"))

            # Reset to auto palette & calm gameplay
            page.evaluate("window.__mastermind.setPalette('auto')")
            page.evaluate("window.__mastermind.previewMood(null)")

            # Verify mobile 320x50 ad banner slot is present with fixed CLS-safe height
            ad_box = page.locator("#ad-banner-slot").bounding_box()
            assert ad_box and ad_box["height"] >= 50, f"Ad banner slot missing or too small: {ad_box}"

            # Verify 4 antique coin face styles (soul / mark / pattern / number)
            assert page.evaluate("window.__mastermind.getCoinStyle()") == "soul"
            page.locator("#stage-canvas").screenshot(path=os.path.join(SHOTS, "v10_stage_coins_soul.png"))
            page.evaluate("window.__mastermind.setCoinStyle('mark')")
            page.wait_for_timeout(120)
            page.locator("#stage-canvas").screenshot(path=os.path.join(SHOTS, "v10_stage_coins_mark.png"))
            page.evaluate("window.__mastermind.setCoinStyle('pattern')")
            page.wait_for_timeout(120)
            page.locator("#stage-canvas").screenshot(path=os.path.join(SHOTS, "v10_stage_coins_pattern.png"))
            page.evaluate("window.__mastermind.setCoinStyle('soul')")
            page.wait_for_timeout(100)

            # Open consolidated Settings modal -> verify 3 dealer buttons + 4 coin style buttons
            page.locator("#btn-open-settings").click()
            page.wait_for_timeout(220)
            assert not page.locator("#modal-settings").is_hidden()
            assert page.locator("#dealer-selector .dealer-pick-btn").count() == 3
            assert page.locator("#coin-style-strip .coin-style-btn").count() == 4, (
                f"Expected 4 coin style buttons, got {page.locator('#coin-style-strip .coin-style-btn').count()}"
            )
            assert page.locator("#modal-settings .pal-mini-btn").count() == 8
            page.screenshot(path=os.path.join(SHOTS, "v10_settings.png"))

            # Open Gallery via Settings for KAIN -> verify 3 v2 expression cards
            page.locator("#btn-open-gallery").click()
            page.wait_for_timeout(200)
            assert not page.locator("#modal-gallery").is_hidden()
            assert page.locator(".gal-mood-card").count() == 3, (
                f"Expected 3 gallery cards for Kain v2, got {page.locator('.gal-mood-card').count()}"
            )
            page.locator("#btn-gallery-done").click()

            # Switch back to VALENTI and win game to verify 3-beat defeat cut-in
            page.evaluate("window.__mastermind.setDealer('valenti')")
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
            assert win_dealer["defeatCutIn"] == ["meltdown", "soul_drain", "utter_defeat"]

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

            sw, iw = mpage.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            assert sw <= iw, f"Mobile overflow: {sw} > {iw}"
            mpage.evaluate("window.__mastermind.setPalette('A')")
            mpage.evaluate("window.__mastermind.submit([0, 1, 2, 3])")
            mpage.evaluate("window.__mastermind.submit([3, 2, 1, 0])")
            mpage.wait_for_timeout(140)
            assert mpage.evaluate("document.body.dataset.dealer") == "valenti"
            mpage.screenshot(path=os.path.join(SHOTS, "v13_mob_valenti_A.png"), full_page=True)

            mpage.evaluate("window.__mastermind.setDealer('aurelius')")
            mpage.wait_for_timeout(220)
            assert mpage.evaluate("document.body.dataset.dealer") == "aurelius"
            mpage.screenshot(path=os.path.join(SHOTS, "v8_mob_aurelius_A.png"), full_page=True)

            mpage.evaluate("window.__mastermind.setDealer('kain')")
            mpage.wait_for_timeout(220)
            assert mpage.evaluate("document.body.dataset.dealer") == "kain"
            mpage.screenshot(path=os.path.join(SHOTS, "v8_mob_kain_A.png"), full_page=True)

            # Place 3 coins on Kain's glass showcase checkout counter to verify mobile readability & spacing
            mlayout = mpage.evaluate("window.__mastermind.stageLayout()")
            mcbox = mpage.locator("#stage-canvas").bounding_box()
            assert mcbox
            for c_idx in [0, 2, 4]:
                mspot = mlayout["bank"][c_idx]
                mpage.mouse.click(
                    mcbox["x"] + (mspot["cx"] / 480.0) * mcbox["width"],
                    mcbox["y"] + (mspot["topY"] / 448.0) * mcbox["height"],
                )
                mpage.wait_for_timeout(70)
            mpage.wait_for_timeout(120)
            mpage.screenshot(path=os.path.join(SHOTS, "v12_mob_kain_daytime_showcase.png"), full_page=True)

            # Mobile Settings modal showing 3-dealer picker
            mpage.locator("#btn-open-settings").click()
            mpage.wait_for_timeout(240)
            mpage.screenshot(path=os.path.join(SHOTS, "v8_mob_settings.png"))

            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)

    if errors:
        print("ERRORS FOUND:")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    print("ALL V8 VERIFY CHECKS PASSED! Screenshots saved to", SHOTS)


if __name__ == "__main__":
    main()
