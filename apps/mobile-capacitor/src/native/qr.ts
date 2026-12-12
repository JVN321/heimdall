import { Capacitor } from "@capacitor/core";
import { Camera, MediaType } from "@capacitor/camera";

/**
 * Camera-backed QR capture. Scanning is done in JS (BarcodeDetector where
 * available, manual fallback elsewhere); this module only owns the native
 * shutter so the same component works inside the Android WebView.
 */
export interface QrCaptureOptions {
  /** JPEG quality for the captured frame (0-100). */
  quality?: number;
  /** Downscale width; a QR at 1024px stays readable while keeping the data URL small. */
  targetWidth?: number;
}

const FALLBACK_MEDIA_TYPE = "image/jpeg";

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === "string") resolve(result);
      else reject(new Error("FileReader returned a non-string result"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsDataURL(blob);
  });
}

async function mediaToDataUrl(media: {
  type: MediaType;
  webPath?: string;
  thumbnail?: string;
}): Promise<string | null> {
  // Web returns the full frame in `thumbnail`; native returns a JPEG base64
  // thumbnail plus a file URL. Prefer the full-resolution path when present.
  if (media.webPath !== undefined) {
    try {
      const response = await fetch(media.webPath);
      if (response.ok) return await blobToDataUrl(await response.blob());
    } catch {
      // Fall through to the thumbnail: a low-res frame can still decode.
    }
  }

  const thumbnail = media.thumbnail;
  if (thumbnail !== undefined && thumbnail.length > 0) {
    return thumbnail.startsWith("data:")
      ? thumbnail
      : `data:${FALLBACK_MEDIA_TYPE};base64,${thumbnail}`;
  }

  return null;
}

/**
 * Opens the native camera and returns the captured frame as a data URL.
 * Returns `null` when the plugin is unavailable or the user cancels — callers
 * fall back to `BarcodeDetector`/manual reservation-id entry, never throw.
 */
export async function captureQrDataUrl(options: QrCaptureOptions = {}): Promise<string | null> {
  if (!Capacitor.isPluginAvailable("Camera")) return null;

  try {
    const media = await Camera.takePhoto({
      quality: options.quality ?? 85,
      targetWidth: options.targetWidth ?? 1024,
      correctOrientation: true,
      editable: "no",
      saveToGallery: false,
    });
    if (media.type !== MediaType.Photo) return null;
    return await mediaToDataUrl(media);
  } catch {
    // Cancellation is a normal outcome; a denied permission is not an error
    // the scan UI needs to surface beyond its "manual entry" hint.
    return null;
  }
}

/** True when the native camera plugin is registered (false in a plain browser). */
export function isNativeCameraAvailable(): boolean {
  return Capacitor.isPluginAvailable("Camera");
}
