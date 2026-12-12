/*
 * Capacitor bridge, injected into the APK web root by assemble-www.
 *
 * Plain ES5 on purpose: it runs before the app bundle, it must not depend on
 * the shell's modules, and `window.Capacitor.Plugins` is provided by the native
 * runtime. The browser never sees this script (it is copied into www/ only).
 *
 * Exposes:
 *   scanQr(options)   -> Promise<dataUrl | null>   native camera capture
 *   authenticate()    -> Promise<{ ok, method, reason? }>  BiometricBridge prompt
 *   getApiBase()      -> string | null             localStorage "heimdall.apiBase"
 *   setApiBase(base)  -> string | null
 *   platform, version
 *
 * It also resolves a foreground `resume` from the App plugin into a
 * `heimdall:resume` DOM event (deduped to one per 1.5 s) so the shell can
 * refresh whatever is stale without importing Capacitor itself.
 */
(function () {
  var capacitor = window.Capacitor;
  if (!capacitor || typeof capacitor.isNativePlatform !== "function") return;
  if (!capacitor.isNativePlatform()) return;
  if (window.HeimdallNative) return;

  var plugins = capacitor.Plugins || {};
  var Camera = plugins.Camera;
  var Biometric = plugins.BiometricBridge;
  var App = plugins.App;

  var API_BASE_KEY = "heimdall.apiBase";
  var RESUME_DEDUPE_MS = 1500;

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error("FileReader returned a non-string result"));
      };
      reader.onerror = function () {
        reject(reader.error || new Error("FileReader failed"));
      };
      reader.readAsDataURL(blob);
    });
  }

  function mediaToDataUrl(media) {
    if (media && typeof media.webPath === "string" && media.webPath.length > 0) {
      return fetch(media.webPath)
        .then(function (response) {
          return response.ok ? response.blob() : null;
        })
        .then(function (blob) {
          return blob ? blobToDataUrl(blob) : null;
        })
        .catch(function () {
          return null;
        });
    }
    if (media && typeof media.base64String === "string" && media.base64String.length > 0) {
      return Promise.resolve("data:image/jpeg;base64," + media.base64String);
    }
    return Promise.resolve(null);
  }

  // Normalize whatever the native plugin returned into the documented shape;
  // a malformed reply must still resolve, never reject.
  function normalizeAuthentication(result) {
    if (!result || typeof result !== "object") {
      return { ok: false, method: "failed", reason: "Malformed biometric response" };
    }
    var ok = result.ok === true;
    var method =
      typeof result.method === "string" && result.method.length > 0
        ? result.method
        : ok
          ? "biometric"
          : "failed";
    var normalized = { ok: ok, method: method };
    if (typeof result.reason === "string" && result.reason.length > 0) {
      normalized.reason = result.reason;
    }
    return normalized;
  }

  function authenticate(reason) {
    var label =
      typeof reason === "string" && reason.trim().length > 0
        ? reason.trim()
        : "Confirm it's you to continue";
    if (!Biometric || typeof Biometric.authenticate !== "function") {
      return Promise.resolve({
        ok: false,
        method: "unavailable",
        reason: "The native biometric plugin is not installed in this build",
      });
    }
    return Biometric.authenticate({ reason: label })
      .then(normalizeAuthentication)
      .catch(function (error) {
        return {
          ok: false,
          method: "failed",
          reason:
            error && typeof error.message === "string"
              ? error.message
              : "Biometric authentication failed",
        };
      });
  }

  function getApiBase() {
    try {
      var value = window.localStorage.getItem(API_BASE_KEY);
      return value && value.length > 0 ? value : null;
    } catch {
      return null;
    }
  }

  function setApiBase(base) {
    try {
      if (typeof base !== "string" || base.trim().length === 0) {
        window.localStorage.removeItem(API_BASE_KEY);
        return null;
      }
      var value = base.trim();
      window.localStorage.setItem(API_BASE_KEY, value);
      return value;
    } catch {
      return null;
    }
  }

  var lastResumeAt = 0;
  function dispatchResume() {
    var now = Date.now();
    if (now - lastResumeAt < RESUME_DEDUPE_MS) return;
    lastResumeAt = now;
    try {
      window.dispatchEvent(new Event("heimdall:resume"));
    } catch {
      // Very old WebViews lack the Event constructor; the visibility fallback
      // in the shell still refreshes on resume.
    }
  }

  if (App && typeof App.addListener === "function") {
    try {
      var handle = App.addListener("resume", dispatchResume);
      if (handle && typeof handle.catch === "function") {
        handle.catch(function () {
          // Missing App plugin listener support is non-fatal.
        });
      }
    } catch {
      // Keep the rest of the bridge usable even if the listener throws.
    }
  }

  window.HeimdallNative = {
    scanQr: function (options) {
      if (!Camera || typeof Camera.takePhoto !== "function") return Promise.resolve(null);
      var opts = options || {};
      return Camera.takePhoto({
        quality: opts.quality || 85,
        targetWidth: opts.targetWidth || 1280,
        correctOrientation: true,
        editable: "no",
        saveToGallery: false,
      })
        .then(mediaToDataUrl)
        .catch(function () {
          // Cancellation and denied permission are normal outcomes.
          return null;
        });
    },
    authenticate: authenticate,
    getApiBase: getApiBase,
    setApiBase: setApiBase,
    platform:
      typeof capacitor.getPlatform === "function" ? capacitor.getPlatform() : "unknown",
    version: "1.1.0",
  };
})();
