import { localAvatar } from "./avatar.js";

export const profileKey = "crazywords.profile";

function cleanProfile({ name, avatar }) {
  return {
    name: typeof name === "string" && name.length <= 18 ? name.trim() : "",
    avatar: localAvatar(avatar),
  };
}

// Only the tab that joined the room should remember its access token.
export function roomToken(code, token, browser = window) {
  if (!/^[A-Z]{5}$/.test(code)) return "";
  try {
    if (token === undefined) return browser.sessionStorage.getItem(code) || "";
    if (token) browser.sessionStorage.setItem(code, token);
    else browser.sessionStorage.removeItem(code);
  } catch {
    // The game can still run in memory when browser storage is blocked.
  }
  return "";
}

export function loadProfile(browser = window) {
  try {
    const saved = JSON.parse(browser.localStorage.getItem(profileKey));
    if (saved) return cleanProfile(saved);
  } catch {}

  // v1.3.0 saved the name in this tab and the animal in this browser.
  let name, avatar;
  try {
    name = browser.sessionStorage.getItem("nick");
  } catch {}
  try {
    avatar = JSON.parse(browser.localStorage.getItem("cw-avatar"));
  } catch {}
  const profile = cleanProfile({ name, avatar });
  if (profile.name || profile.avatar) saveProfile(profile, browser);
  return profile;
}

// Retire both old keys so a deleted profile won't return on the next visit.
function clearLegacy(browser) {
  browser.localStorage.removeItem("cw-avatar");
  try {
    browser.sessionStorage.removeItem("nick");
  } catch {}
}

export function saveProfile(profile, browser = window) {
  try {
    browser.localStorage.setItem(
      profileKey,
      JSON.stringify(cleanProfile(profile)),
    );
    clearLegacy(browser);
    return true;
  } catch {
    return false;
  }
}

export function clearProfile(browser = window) {
  try {
    browser.localStorage.removeItem(profileKey);
    clearLegacy(browser);
    return true;
  } catch {
    return false;
  }
}
