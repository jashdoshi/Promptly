/**
 * Extension auth helpers.
 *
 * Background owns the auth session lifecycle. This module delegates auth
 * actions to the background worker and keeps popup-only storage helpers.
 */

export const STORAGE_KEYS = {
  LAST_SESSION_ID: 'lastSessionId',
  POPUP_STATE: 'popupState',
};

function assertChromeStorageApi() {
  if (!chrome?.storage) {
    throw new Error('Chrome storage API is unavailable.');
  }
}

function sendMessage(payload) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(payload, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(response);
    });
  });
}

function storageGet(area, keys) {
  return new Promise((resolve, reject) => {
    area.get(keys, (result) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve(result);
    });
  });
}

function storageSet(area, value) {
  return new Promise((resolve, reject) => {
    area.set(value, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
}

function storageRemove(area, keys) {
  return new Promise((resolve, reject) => {
    area.remove(keys, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
}

export async function readStorageValues(keys) {
  assertChromeStorageApi();

  let syncValues = {};
  try {
    syncValues = await storageGet(chrome.storage.sync, keys);
  } catch {
    syncValues = {};
  }

  const missingKeys = (Array.isArray(keys) ? keys : [keys]).filter((key) => syncValues[key] === undefined);
  if (missingKeys.length === 0) {
    return syncValues;
  }

  let localValues = {};
  try {
    localValues = await storageGet(chrome.storage.local, missingKeys);
  } catch {
    localValues = {};
  }

  return {
    ...localValues,
    ...syncValues,
  };
}

export async function readStorageValue(key) {
  const values = await readStorageValues([key]);
  return values[key];
}

export async function writeStorageValues(values) {
  assertChromeStorageApi();

  try {
    await storageSet(chrome.storage.sync, values);
  } catch {
    await storageSet(chrome.storage.local, values);
  }
}

export async function removeStorageKeys(keys) {
  assertChromeStorageApi();
  const keyList = Array.isArray(keys) ? keys : [keys];

  try {
    await storageRemove(chrome.storage.sync, keyList);
  } catch {
    // Best-effort cleanup.
  }

  await storageRemove(chrome.storage.local, keyList);
}

export async function getStoredToken() {
  const response = await sendMessage({ type: 'PROMPTLY_AUTH_GET_TOKEN' });
  if (!response?.ok || typeof response?.token !== 'string' || !response.token.trim()) {
    return null;
  }

  return response.token;
}

export async function loginWithGoogle() {
  const response = await sendMessage({ type: 'PROMPTLY_AUTH_LOGIN' });
  if (!response?.ok || typeof response?.token !== 'string' || !response.token.trim()) {
    throw new Error(response?.error?.message || 'Google OAuth could not be completed.');
  }

  return response.token;
}

export async function logout() {
  await sendMessage({ type: 'PROMPTLY_AUTH_LOGOUT' });
  await removeStorageKeys([STORAGE_KEYS.LAST_SESSION_ID, STORAGE_KEYS.POPUP_STATE]);
}
