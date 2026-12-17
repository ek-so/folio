// Respect the browser's privacy settings for both direct and third-party icon requests.
// Reuse the same URL and referrer policy so the browser can share cached images.
export function allowSiteIcons(browser = globalThis.navigator) {
  return !browser?.globalPrivacyControl && browser?.doNotTrack !== '1'
}
