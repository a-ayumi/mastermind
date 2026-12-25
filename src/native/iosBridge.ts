/**
 * Native iOS Bridge (Capacitor Haptics, AdMob Banner, App Tracking Transparency, StoreKit hook).
 * Safely no-ops on Web / GitHub Pages so desktop and mobile browsers remain 100% error-free.
 */

import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import {
  AdMob,
  BannerAdPosition,
  BannerAdSize,
} from '@capacitor-community/admob'

/**
 * Official Google AdMob iOS Test Banner Ad Unit ID.
 * Replace with your production iOS Banner Ad Unit ID before App Store submission.
 */
export const IOS_BANNER_AD_UNIT_ID = 'ca-app-pub-3940256099942544/2934735716'
export const ADMOB_TESTING_MODE = true

let adsInitialized = false
let bannerShowing = false

export function isNativeIos(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios'
  } catch {
    return false
  }
}

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export async function hapticCoinTap(): Promise<void> {
  if (!isNativePlatform()) return
  try {
    await Haptics.impact({ style: ImpactStyle.Light })
  } catch {
    // Ignore haptic unavailability
  }
}

export async function hapticButton(): Promise<void> {
  if (!isNativePlatform()) return
  try {
    await Haptics.impact({ style: ImpactStyle.Light })
  } catch {
    // Ignore
  }
}

export async function hapticSubmit(): Promise<void> {
  if (!isNativePlatform()) return
  try {
    await Haptics.impact({ style: ImpactStyle.Medium })
  } catch {
    // Ignore
  }
}

export async function hapticTrap(): Promise<void> {
  if (!isNativePlatform()) return
  try {
    await Haptics.notification({ type: NotificationType.Warning })
  } catch {
    // Ignore
  }
}

export async function hapticRelic(): Promise<void> {
  if (!isNativePlatform()) return
  try {
    await Haptics.impact({ style: ImpactStyle.Heavy })
  } catch {
    // Ignore
  }
}

export async function hapticVictory(): Promise<void> {
  if (!isNativePlatform()) return
  try {
    await Haptics.notification({ type: NotificationType.Success })
  } catch {
    // Ignore
  }
}

export async function hapticDefeat(): Promise<void> {
  if (!isNativePlatform()) return
  try {
    await Haptics.notification({ type: NotificationType.Error })
  } catch {
    // Ignore
  }
}

/**
 * Initializes App Tracking Transparency (ATT) prompt and Google AdMob SDK on iOS.
 * Automatically shows or hides the bottom banner according to `adFreeOwned`.
 */
export async function initNativeAds(adFreeOwned: boolean): Promise<void> {
  if (!isNativePlatform()) return
  try {
    if (isNativeIos()) {
      const status = await AdMob.trackingAuthorizationStatus()
      if (status.status === 'notDetermined') {
        await AdMob.requestTrackingAuthorization()
      }
    }
    if (!adsInitialized) {
      await AdMob.initialize({
        initializeForTesting: ADMOB_TESTING_MODE,
      })
      adsInitialized = true
    }
    await syncAdBannerVisibility(adFreeOwned)
  } catch {
    // Fail gracefully if AdMob plugin is not configured yet
  }
}

export async function syncAdBannerVisibility(adFreeOwned: boolean): Promise<void> {
  if (!isNativePlatform() || !adsInitialized) return
  try {
    if (adFreeOwned) {
      if (bannerShowing) {
        await AdMob.removeBanner()
        bannerShowing = false
      }
      return
    }
    if (!bannerShowing) {
      await AdMob.showBanner({
        adId: IOS_BANNER_AD_UNIT_ID,
        adSize: BannerAdSize.BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: ADMOB_TESTING_MODE,
      })
      bannerShowing = true
    }
  } catch {
    // Ignore banner errors in offline/simulator environments
  }
}

export interface NativePurchaseResult {
  readonly ok: boolean
  readonly mode: 'native' | 'web_preview'
  readonly restoredProductIds?: readonly string[]
  readonly error?: string
}

interface NativeIapAdapter {
  purchase?: (productId: string) => Promise<{ ok: boolean; error?: string }>
  restore?: () => Promise<{ ok: boolean; productIds: string[]; error?: string }>
}

function getNativeIapAdapter(): NativeIapAdapter | null {
  const w = window as unknown as { __codeGambitIap?: NativeIapAdapter }
  return w.__codeGambitIap ?? null
}

/**
 * Executes an In-App Purchase via native StoreKit/RevenueCat adapter when present on iOS,
 * or falls back cleanly to Web preview mode on browser / TestFlight sandbox without IAP plugin.
 */
export async function purchaseNativeProduct(iosProductId: string): Promise<NativePurchaseResult> {
  if (isNativePlatform()) {
    const adapter = getNativeIapAdapter()
    if (adapter?.purchase) {
      try {
        const res = await adapter.purchase(iosProductId)
        return { ok: res.ok, mode: 'native', error: res.error }
      } catch (err) {
        return { ok: false, mode: 'native', error: String(err) }
      }
    }
  }
  return { ok: true, mode: 'web_preview' }
}

/**
 * Restores previous non-consumable App Store purchases (required by Apple App Review 3.1.1).
 */
export async function restoreNativePurchases(): Promise<NativePurchaseResult> {
  if (isNativePlatform()) {
    const adapter = getNativeIapAdapter()
    if (adapter?.restore) {
      try {
        const res = await adapter.restore()
        return {
          ok: res.ok,
          mode: 'native',
          restoredProductIds: res.productIds,
          error: res.error,
        }
      } catch (err) {
        return { ok: false, mode: 'native', error: String(err) }
      }
    }
  }
  return { ok: true, mode: 'web_preview', restoredProductIds: [] }
}
