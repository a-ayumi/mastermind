import os
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = os.path.join(ROOT, "tools", "test", "shots")
os.makedirs(SHOTS, exist_ok=True)


def main():
    server = subprocess.Popen(
        ["npx", "vite", "preview", "--port", "4185", "--strictPort"],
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

            page.goto("http://localhost:4185/", wait_until="networkidle")
            page.wait_for_timeout(200)

            # Verify initial state
            initial_cand = page.locator("#candidate-readout").inner_text()
            assert "1,296" in initial_cand, f"Expected 1,296 initially, got {initial_cand}"

            # Submit 1st guess via color buttons + submit button
            color_btns = page.locator("#color-palette .color-btn")
            color_btns.nth(0).click()
            color_btns.nth(0).click()
            color_btns.nth(1).click()
            color_btns.nth(1).click()
            page.locator("#btn-submit").click()
            page.wait_for_timeout(120)

            after_g1 = page.evaluate("window.__mastermind.state()")
            assert len(after_g1["history"]) == 1, "Guess 1 not recorded"
            rem1 = after_g1["candidateStats"]["remaining"]
            assert rem1 is not None and rem1 < 1296, f"Expected candidates < 1296, got {rem1}"

            # Test optimal hint + apply hint if still playing
            if after_g1["status"] == "playing":
                page.locator("#btn-hint-optimal").click()
                page.wait_for_timeout(120)
                assert not page.locator("#hint-card").is_hidden(), "Hint card should be visible"
                page.locator("#btn-apply-hint").click()
                page.locator("#btn-submit").click()
                page.wait_for_timeout(120)

            # Take mid-game PC screenshot
            if page.evaluate("window.__mastermind.state().status") == "playing":
                page.locator("#btn-hint-optimal").click()
                page.wait_for_timeout(120)
            page.screenshot(path=os.path.join(SHOTS, "pc_play.png"))

            # Win current game cleanly if still playing
            if page.evaluate("window.__mastermind.state().status") == "playing":
                secret = page.evaluate("window.__mastermind.secret()")
                for c in secret:
                    color_btns.nth(c).click()
                page.locator("#btn-submit").click()
                page.wait_for_timeout(120)

            win_state = page.evaluate("window.__mastermind.state()")
            assert win_state["status"] == "won", f"Expected won, got {win_state['status']}"

            # Open Stats modal and verify won >= 1 & currentStreak >= 1
            page.locator("#btn-open-stats").click()
            page.wait_for_timeout(150)
            stats_now = page.evaluate("window.__mastermind.stats()")
            assert stats_now["overall"]["won"] >= 1, "Expected won >= 1"
            assert stats_now["overall"]["currentStreak"] >= 1, "Expected currentStreak >= 1"
            page.screenshot(path=os.path.join(SHOTS, "pc_stats.png"))

            # Close stats modal and test localStorage persistence across reload
            page.locator("#btn-stats-done").click()
            page.reload(wait_until="networkidle")
            page.wait_for_timeout(200)
            reloaded_stats = page.evaluate("window.__mastermind.stats()")
            assert reloaded_stats["overall"]["won"] >= 1, "Stats did not persist after reload"
            assert reloaded_stats["overall"]["currentStreak"] >= 1, "Streak did not persist after reload"

            # Toggle assist options OFF and ON
            page.locator("#toggle-candidates").uncheck()
            page.locator("#toggle-hints").uncheck()
            page.wait_for_timeout(100)
            assert "非表示" in page.locator("#candidate-readout").inner_text()
            assert page.locator("#hint-controls").is_hidden()

            page.locator("#toggle-candidates").check()
            page.locator("#toggle-hints").check()
            page.wait_for_timeout(100)
            assert "残り候補" in page.locator("#candidate-readout").inner_text()
            assert not page.locator("#hint-controls").is_hidden()

            # Open Settings modal and test preset + custom clamping with !allowDuplicates
            page.locator("#btn-open-settings").click()
            page.wait_for_timeout(150)
            page.locator("#preset-buttons .preset-btn").first.click()
            page.wait_for_timeout(100)

            # Set length=6, colors=4, then uncheck allowDuplicates -> colors must clamp to 6
            page.evaluate("""() => {
                const len = document.getElementById('cfg-length');
                const col = document.getElementById('cfg-colors');
                len.value = '6';
                len.dispatchEvent(new Event('input', { bubbles: true }));
                col.value = '4';
                col.dispatchEvent(new Event('input', { bubbles: true }));
            }""")
            page.locator("#cfg-duplicates").uncheck()
            page.wait_for_timeout(100)
            clamped_colors = page.locator("#cfg-colors-val").inner_text()
            assert clamped_colors == "6色", f"Expected colors clamped to 6色, got {clamped_colors}"
            page.screenshot(path=os.path.join(SHOTS, "pc_settings.png"))

            page.locator("#btn-settings-apply").click()
            page.wait_for_timeout(150)
            cfg_after = page.evaluate("window.__mastermind.state().config")
            assert cfg_after["codeLength"] == 6 and cfg_after["colorCount"] == 6 and not cfg_after["allowDuplicates"]

            # 2. Mobile Portrait (390x844)
            mcontext = browser.new_context(viewport={"width": 390, "height": 844})
            mpage = mcontext.new_page()
            mpage.on("pageerror", lambda e: errors.append(f"mobile pageerror: {e}"))
            mpage.on(
                "console",
                lambda m: errors.append(f"mobile console.{m.type}: {m.text}")
                if m.type == "error"
                else None,
            )

            mpage.goto("http://localhost:4185/", wait_until="networkidle")
            mpage.wait_for_timeout(200)

            # Verify no horizontal overflow on mobile
            overflow = mpage.evaluate(
                "document.documentElement.scrollWidth > document.documentElement.clientWidth"
            )
            assert not overflow, "Mobile layout has horizontal overflow!"

            m_btns = mpage.locator("#color-palette .color-btn")
            m_btns.nth(0).click()
            m_btns.nth(0).click()
            m_btns.nth(1).click()
            m_btns.nth(1).click()
            mpage.locator("#btn-submit").click()
            mpage.wait_for_timeout(120)

            if mpage.evaluate("window.__mastermind.state().status") == "playing":
                mpage.locator("#btn-hint-optimal").click()
                mpage.wait_for_timeout(120)
                mpage.locator("#btn-apply-hint").click()
                mpage.locator("#btn-submit").click()
                mpage.wait_for_timeout(120)

            if mpage.evaluate("window.__mastermind.state().status") == "playing":
                mpage.locator("#btn-hint-reveal").click()
                mpage.wait_for_timeout(120)
            mpage.screenshot(path=os.path.join(SHOTS, "mobile_play.png"))

            # Win on mobile and capture win state
            if mpage.evaluate("window.__mastermind.state().status") == "playing":
                m_secret = mpage.evaluate("window.__mastermind.secret()")
                for c in m_secret:
                    m_btns.nth(c).click()
                mpage.locator("#btn-submit").click()
                mpage.wait_for_timeout(150)

            assert mpage.locator("#btn-play-again").is_visible(), "Play again button not visible on mobile win"
            mpage.screenshot(path=os.path.join(SHOTS, "mobile_win.png"))

            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)

    if errors:
        print("ERRORS FOUND:")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    print("ALL VERIFY CHECKS PASSED! Screenshots saved to", SHOTS)


if __name__ == "__main__":
    main()
