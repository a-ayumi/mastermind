import os
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHOTS = os.path.join(ROOT, "tools", "test", "shots")
os.makedirs(SHOTS, exist_ok=True)


def wait_for_dealer_preload(page):
    page.wait_for_function(
        "window.__mastermind && window.__mastermind.dealerPreloaded().every(i => i.complete && i.naturalWidth > 0)",
        timeout=8000,
    )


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
            wait_for_dealer_preload(page)
            page.wait_for_timeout(200)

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

            # Verify initial dealer mood is calm
            init_dealer = page.evaluate("window.__mastermind.dealer()")
            assert init_dealer["mood"] == "calm", f"Expected calm, got {init_dealer['mood']}"
            page.screenshot(path=os.path.join(SHOTS, "pc_ova_calm.png"))

            # Breaker mode: trigger a CPU trap -> expect smug mood!
            traps = page.evaluate("window.__mastermind.traps()")
            secret = page.evaluate("window.__mastermind.secret()")
            assert len(traps) == 2, f"Expected 2 CPU traps, got {len(traps)}"
            target_trap = traps[0]

            trap_guess = [
                target_trap["colorId"] if idx == target_trap["slotIndex"] else (secret[idx] + 1) % 6
                for idx in range(len(secret))
            ]
            page.evaluate("g => window.__mastermind.submit(g)", trap_guess)
            page.wait_for_timeout(150)

            assert not page.locator("#trap-alert-banner").is_hidden(), "Trap alert banner should be visible"
            smug_dealer = page.evaluate("window.__mastermind.dealer()")
            print(f"After trap mood: {smug_dealer['mood']} | line: {smug_dealer['line']}")
            assert smug_dealer["mood"] in ("smug", "nervous", "panic"), (
                f"Unexpected mood after trap: {smug_dealer['mood']}"
            )
            page.screenshot(path=os.path.join(SHOTS, "pc_ova_trap.png"))

            # Wait/clear lock if trap locked a color, then submit a 3-hit near-solve guess -> panic!
            locked = page.evaluate("window.__mastermind.state().lockedColors")
            if len(locked) > 0:
                unlocked_c = next(c for c in range(6) if c not in locked)
                page.evaluate("g => window.__mastermind.submit(g)", [unlocked_c] * len(secret))
                page.wait_for_timeout(100)

            near_guess = list(secret)
            near_guess[0] = (secret[0] + 1) % 6
            page.evaluate("g => window.__mastermind.submit(g)", near_guess)
            page.wait_for_timeout(200)

            panic_dealer = page.evaluate("window.__mastermind.dealer()")
            print(f"After 3-hit mood: {panic_dealer['mood']} | sweat: {panic_dealer['sweatLevel']}")
            assert panic_dealer["mood"] in ("panic", "nervous"), (
                f"Expected panic/nervous on near-solve, got {panic_dealer['mood']}"
            )
            assert page.locator("#dealer-sweat-layer svg").count() == 1, "Sweat SVG overlay should render"
            page.screenshot(path=os.path.join(SHOTS, "pc_ova_panic.png"))

            # Clear lock if near_guess happened to hit a lock trap, then win -> defeated!
            locked2 = page.evaluate("window.__mastermind.state().lockedColors")
            if len(locked2) > 0:
                unlocked_c2 = next(c for c in range(6) if c not in locked2)
                page.evaluate("g => window.__mastermind.submit(g)", [unlocked_c2] * len(secret))
                page.wait_for_timeout(100)

            page.evaluate("g => window.__mastermind.submit(g)", secret)
            page.wait_for_timeout(200)
            defeated_dealer = page.evaluate("window.__mastermind.dealer()")
            assert page.evaluate("window.__mastermind.state().status") == "won"
            assert defeated_dealer["mood"] == "defeated", (
                f"Expected defeated mood on win, got {defeated_dealer['mood']}"
            )
            page.screenshot(path=os.path.join(SHOTS, "pc_ova_defeated.png"))

            # Switch to Maker mode, setup secret + traps, start match
            page.locator("#btn-role-maker").click()
            page.wait_for_timeout(150)
            page.locator("#btn-maker-rand-secret").click()
            page.locator("#btn-maker-rand-traps").click()
            page.wait_for_timeout(120)
            page.locator("#btn-maker-start").click()
            page.wait_for_timeout(120)
            page.locator("#btn-ai-step").click()
            page.wait_for_timeout(120)
            page.locator("#btn-ai-step").click()
            page.wait_for_timeout(150)
            page.screenshot(path=os.path.join(SHOTS, "pc_ova_maker.png"))

            # Run AI to end & verify Maker stats persisted
            page.locator("#btn-ai-skip").click()
            page.wait_for_timeout(150)
            assert page.evaluate("window.__mastermind.stats().maker.played") >= 1

            # Check Stats modal visual styling
            page.locator("#btn-open-stats").click()
            page.wait_for_timeout(150)
            page.screenshot(path=os.path.join(SHOTS, "pc_ova_stats.png"))
            page.locator("#btn-stats-done").click()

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
            wait_for_dealer_preload(mpage)
            mpage.wait_for_timeout(200)

            overflow = mpage.evaluate(
                "document.documentElement.scrollWidth > document.documentElement.clientWidth"
            )
            assert not overflow, "Mobile layout has horizontal overflow!"

            m_secret = mpage.evaluate("window.__mastermind.secret()")
            m_traps = mpage.evaluate("window.__mastermind.traps()")
            m_trap = m_traps[0]
            m_trap_guess = [
                m_trap["colorId"] if idx == m_trap["slotIndex"] else (m_secret[idx] + 1) % 6
                for idx in range(len(m_secret))
            ]
            mpage.evaluate("g => window.__mastermind.submit(g)", m_trap_guess)
            mpage.wait_for_timeout(150)
            mpage.screenshot(path=os.path.join(SHOTS, "mobile_ova_play.png"))

            # Trigger 3-hit panic reaction on mobile
            m_locked = mpage.evaluate("window.__mastermind.state().lockedColors")
            if len(m_locked) > 0:
                uc = next(c for c in range(6) if c not in m_locked)
                mpage.evaluate("g => window.__mastermind.submit(g)", [uc] * len(m_secret))
                mpage.wait_for_timeout(100)

            m_near = list(m_secret)
            m_near[0] = (m_secret[0] + 1) % 6
            mpage.evaluate("g => window.__mastermind.submit(g)", m_near)
            mpage.wait_for_timeout(200)
            overflow_panic = mpage.evaluate(
                "document.documentElement.scrollWidth > document.documentElement.clientWidth"
            )
            assert not overflow_panic, "Mobile panic layout has horizontal overflow!"
            mpage.screenshot(path=os.path.join(SHOTS, "mobile_ova_panic.png"))

            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)

    if errors:
        print("ERRORS FOUND:")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    print("ALL OVA VERIFY CHECKS PASSED! Screenshots saved to", SHOTS)


if __name__ == "__main__":
    main()
