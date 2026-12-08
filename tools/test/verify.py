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

            # Check zoom prevention meta & touch-action CSS
            vp_content = page.evaluate(
                "document.querySelector('meta[name=\"viewport\"]')?.getAttribute('content') || ''"
            )
            assert "maximum-scale=1.0" in vp_content and "user-scalable=no" in vp_content, (
                f"Viewport meta missing zoom prevention: {vp_content}"
            )
            touch_action = page.evaluate(
                "getComputedStyle(document.body).touchAction"
            )
            assert touch_action == "manipulation", (
                f"Expected touch-action: manipulation, got {touch_action}"
            )

            # Breaker mode: trigger a CPU trap intentionally
            traps = page.evaluate("window.__mastermind.traps()")
            secret = page.evaluate("window.__mastermind.secret()")
            assert len(traps) == 2, f"Expected 2 CPU traps, got {len(traps)}"
            target_trap = traps[0]

            color_btns = page.locator("#color-palette .color-btn")
            for idx in range(len(secret)):
                c = target_trap["colorId"] if idx == target_trap["slotIndex"] else (secret[idx] + 1) % 6
                color_btns.nth(c).click()
            page.locator("#btn-submit").click()
            page.wait_for_timeout(150)

            assert not page.locator("#trap-alert-banner").is_hidden(), "Trap alert banner should be visible"
            assert page.locator(".history-row-traps .trap-chip").count() >= 1, (
                "History row trap badge should render"
            )
            page.screenshot(path=os.path.join(SHOTS, "pc_breaker_trap.png"))

            # Win Breaker game (avoid locked colors if any)
            locked = page.evaluate("window.__mastermind.state().lockedColors")
            if len(locked) > 0:
                # Submit a non-locked dummy turn to clear 1-turn lock
                unlocked_c = next(c for c in range(6) if c not in locked)
                for _ in range(len(secret)):
                    color_btns.nth(unlocked_c).click()
                page.locator("#btn-submit").click()
                page.wait_for_timeout(120)

            if page.evaluate("window.__mastermind.state().status") == "playing":
                for c in secret:
                    color_btns.nth(c).click()
                page.locator("#btn-submit").click()
                page.wait_for_timeout(120)

            assert page.evaluate("window.__mastermind.state().status") == "won"
            assert page.evaluate("window.__mastermind.stats().overall.won") >= 1

            # Switch to Maker mode
            page.locator("#btn-role-maker").click()
            page.wait_for_timeout(150)

            # Set secret [0, 1, 2, 3]
            maker_secret_btns = page.locator("#maker-secret-palette .color-btn")
            for c in [0, 1, 2, 3]:
                maker_secret_btns.nth(c).click()
            page.wait_for_timeout(100)

            # Verify answer color (0 at slot 0) is disabled in trap colors!
            trap_color_btns = page.locator("#maker-trap-colors .color-btn")
            assert trap_color_btns.nth(0).is_disabled(), (
                "Answer color button must be disabled in trap builder"
            )

            # Place 2 traps via UI
            page.locator("#maker-trap-types .trap-type-btn").nth(0).click()  # extra_cost
            trap_color_btns.nth(4).click()
            page.locator("#btn-maker-add-trap").click()
            page.locator("#maker-trap-slots .tab-btn").nth(1).click()
            page.locator("#maker-trap-types .trap-type-btn").nth(3).click()  # lock_color
            trap_color_btns.nth(5).click()
            page.locator("#btn-maker-add-trap").click()
            page.wait_for_timeout(100)
            assert page.locator("#maker-trap-list .maker-trap-item").count() == 2

            page.screenshot(path=os.path.join(SHOTS, "pc_maker_setup.png"))

            # Start Maker match and step AI
            page.locator("#btn-maker-start").click()
            page.wait_for_timeout(150)
            page.locator("#btn-ai-step").click()
            page.wait_for_timeout(150)
            page.screenshot(path=os.path.join(SHOTS, "pc_maker_play.png"))

            page.locator("#btn-ai-skip").click()
            page.wait_for_timeout(150)
            maker_final = page.evaluate("window.__mastermind.state()")
            assert maker_final["status"] in ("won", "lost")

            # Check Stats modal Maker tab + reload persistence
            page.locator("#btn-open-stats").click()
            page.wait_for_timeout(120)
            page.locator("#stats-tabs .tab-btn").last.click()
            page.wait_for_timeout(100)
            maker_stats = page.evaluate("window.__mastermind.stats().maker")
            assert maker_stats["played"] >= 1, "Maker stats did not record game"
            page.locator("#btn-stats-done").click()

            page.reload(wait_until="networkidle")
            page.wait_for_timeout(200)
            reloaded = page.evaluate("window.__mastermind.stats()")
            assert reloaded["overall"]["won"] >= 1 and reloaded["maker"]["played"] >= 1, (
                "Stats did not persist across reload"
            )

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

            overflow = mpage.evaluate(
                "document.documentElement.scrollWidth > document.documentElement.clientWidth"
            )
            assert not overflow, "Mobile Breaker layout has horizontal overflow!"

            # Trigger a trap on mobile Breaker view
            m_traps = mpage.evaluate("window.__mastermind.traps()")
            m_secret = mpage.evaluate("window.__mastermind.secret()")
            m_trap = m_traps[0]
            m_btns = mpage.locator("#color-palette .color-btn")
            for idx in range(len(m_secret)):
                c = m_trap["colorId"] if idx == m_trap["slotIndex"] else (m_secret[idx] + 1) % 6
                m_btns.nth(c).click()
            mpage.locator("#btn-submit").click()
            mpage.wait_for_timeout(150)
            mpage.screenshot(path=os.path.join(SHOTS, "mobile_breaker.png"))

            # Switch to Maker setup on mobile
            mpage.locator("#btn-role-maker").click()
            mpage.wait_for_timeout(150)
            overflow_setup = mpage.evaluate(
                "document.documentElement.scrollWidth > document.documentElement.clientWidth"
            )
            assert not overflow_setup, "Mobile Maker setup has horizontal overflow!"
            mpage.locator("#btn-maker-rand-secret").click()
            mpage.locator("#btn-maker-rand-traps").click()
            mpage.wait_for_timeout(120)
            mpage.screenshot(path=os.path.join(SHOTS, "mobile_maker_setup.png"))

            # Start Maker match on mobile
            mpage.locator("#btn-maker-start").click()
            mpage.wait_for_timeout(150)
            mpage.locator("#btn-ai-step").click()
            mpage.wait_for_timeout(120)
            mpage.locator("#btn-ai-step").click()
            mpage.wait_for_timeout(150)
            overflow_play = mpage.evaluate(
                "document.documentElement.scrollWidth > document.documentElement.clientWidth"
            )
            assert not overflow_play, "Mobile Maker play has horizontal overflow!"
            mpage.screenshot(path=os.path.join(SHOTS, "mobile_maker_play.png"))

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
