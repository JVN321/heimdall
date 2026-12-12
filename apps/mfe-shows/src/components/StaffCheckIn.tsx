import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Card, Pill, border, color, font, radius, shadow, space } from "@resort/ui";

import { checkInReservation, queryKeys, type CheckInResult } from "../lib/api.js";
import { GraphQLRequestError, describeError, isUnauthorizedError } from "../lib/graphql.js";
import { formatDateTime, formatPoints, shortId } from "../lib/format.js";
import { decodeQrFromDataUrl, parsePassPayload } from "../lib/qr.js";
import { glassSurface, inputStyle } from "../lib/theme.js";

type BarcodeDetectorLike = {
  detect(source: CanvasImageSource): Promise<unknown>;
};

type BarcodeDetectorFactory = new (options?: { formats?: readonly string[] }) => BarcodeDetectorLike;

type MediaDevicesWithCamera = {
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
};

type NativeScanOptions = { quality?: number; targetWidth?: number };

type NativeScanQr = (options?: NativeScanOptions) => Promise<string | null>;

/** Which fallback the panel is currently offering. */
type ScanPanel = "closed" | "live" | "capture";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * `BarcodeDetector` is not in lib.dom yet; the guard proves a callable exists
 * and construction is wrapped in try/catch because support varies by platform.
 */
function isBarcodeDetectorFactory(value: unknown): value is BarcodeDetectorFactory {
  return typeof value === "function";
}

function resolveBarcodeDetectorFactory(): BarcodeDetectorFactory | null {
  if (typeof window === "undefined") return null;
  const candidate: unknown = Reflect.get(globalThis, "BarcodeDetector");
  return isBarcodeDetectorFactory(candidate) ? candidate : null;
}

function cameraApi(): MediaDevicesWithCamera | null {
  if (typeof navigator === "undefined") return null;
  const media: MediaDevices | undefined = navigator.mediaDevices;
  if (!media || typeof media.getUserMedia !== "function") return null;
  return media;
}

function liveScannerSupported(): boolean {
  return resolveBarcodeDetectorFactory() !== null && cameraApi() !== null;
}

/**
 * The Capacitor wrapper may install `window.HeimdallNative` (see
 * `apps/mobile-capacitor/src/native/bridge.ts`). It is optional: a plain browser
 * has no bridge, and the component then falls back to live detection or a still
 * capture, so a missing bridge must never be an error path.
 */
function nativeScanQr(): NativeScanQr | null {
  if (typeof window === "undefined") return null;
  const candidate: unknown = Reflect.get(window, "HeimdallNative");
  if (!isRecord(candidate)) return null;
  const scanQr = candidate.scanQr;
  if (typeof scanQr !== "function") return null;
  return async (options) => {
    const result: unknown = await (scanQr as NativeScanQr).call(candidate, options);
    return typeof result === "string" && result.length > 0 ? result : null;
  };
}

function firstBarcodeValue(result: unknown): string | null {
  if (!Array.isArray(result)) return null;
  const entries: readonly unknown[] = result;
  for (const entry of entries) {
    if (isRecord(entry) && typeof entry.rawValue === "string") {
      const value = entry.rawValue.trim();
      if (value.length > 0) return value;
    }
  }
  return null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("The captured photo was empty"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the captured photo"));
    reader.readAsDataURL(file);
  });
}

function CameraScanner({
  onDetect,
  onClose,
}: {
  onDetect: (value: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onDetectRef = useRef(onDetect);

  useEffect(() => {
    onDetectRef.current = onDetect;
  }, [onDetect]);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: number | null = null;
    let busy = false;

    const stopStream = (): void => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
    };

    void (async () => {
      const factory = resolveBarcodeDetectorFactory();
      const media = cameraApi();
      if (!factory || !media) {
        setError("Live scanning is not available here. Capture a photo or type the reservation id.");
        return;
      }
      try {
        stream = await media.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (cancelled) {
          stopStream();
          return;
        }
        const video = videoRef.current;
        if (!video) {
          stopStream();
          return;
        }
        video.srcObject = stream;
        await video.play();

        const detector = new factory();
        timer = window.setInterval(() => {
          if (cancelled || busy) return;
          const current = videoRef.current;
          if (!current || current.readyState < 2) return;
          busy = true;
          void detector
            .detect(current)
            .then(firstBarcodeValue)
            .then((value) => {
              if (value && !cancelled) {
                onDetectRef.current(value);
                stopStream();
              }
            })
            .catch(() => {
              // Transient detector failures keep the preview running.
            })
            .finally(() => {
              busy = false;
            });
        }, 350);
      } catch {
        // A denied permission is a normal outcome: show the manual fallback,
        // never re-throw into the render tree.
        if (!cancelled) {
          setError("Camera permission was denied. Capture a photo or type the reservation id.");
        }
      }
    })();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, []);

  return (
    <div
      style={{
        marginTop: space.md,
        display: "grid",
        gap: space.sm,
        padding: space.md,
        borderRadius: radius.soft,
        border: border.glass,
        background: "rgba(255, 255, 255, 0.035)",
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        aria-label="Camera preview for pass check-in"
        style={{
          width: "100%",
          maxHeight: 260,
          borderRadius: radius.soft,
          background: "#000000",
          objectFit: "cover",
        }}
      />
      {error ? (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: color.red }}>
          {error}
        </p>
      ) : (
        <p style={{ margin: 0, fontSize: 12, color: color.ink600 }}>
          Hold the guest&apos;s QR pass inside the frame. The verdict appears here.
        </p>
      )}
      <div>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Close camera
        </Button>
      </div>
    </div>
  );
}

function VerdictCard({ result, onNext }: { result: CheckInResult; onNext: () => void }) {
  const already = result.alreadyCheckedIn;
  return (
    <Card
      tone={already ? "yellow" : "green"}
      raised={false}
      padding={space.md}
      role="status"
      aria-live="polite"
      style={{ marginTop: space.md, display: "grid", gap: 6 }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
        <strong style={{ fontFamily: font.display, fontSize: 17, color: color.ink900 }}>
          {already ? "Already checked in" : `Checked in · +${formatPoints(result.credited)} pts`}
        </strong>
        <Pill tone={already ? "yellow" : "green"}>{already ? "No new credit" : "Credited"}</Pill>
      </div>
      <p style={{ margin: 0, fontSize: 12, color: color.ink600 }}>
        {shortId(result.reservation.id)} · {result.reservation.status.toLowerCase()}
        {result.reservation.checkedInAt
          ? ` · ${formatDateTime(result.reservation.checkedInAt)}`
          : ""}
      </p>
      <div>
        <Button type="button" variant="ghost" size="sm" onClick={onNext}>
          Scan next guest
        </Button>
      </div>
    </Card>
  );
}

function errorVerdict(error: unknown): { title: string; detail: string } {
  if (error instanceof GraphQLRequestError) {
    if (error.code === "pass_invalid") {
      return {
        title: "Pass rejected",
        detail: "This pass is not valid for this reservation. Ask the guest to reopen the pass in Bookings.",
      };
    }
    if (error.code === "pass_expired") {
      return {
        title: "Pass expired",
        detail: "Passes last 24 hours. Ask the guest to refresh the pass in Bookings, then scan again.",
      };
    }
  }
  if (isUnauthorizedError(error)) {
    return {
      title: "Session expired",
      detail: "Sign in again through the resort shell, then scan the pass.",
    };
  }
  return { title: "Check-in failed", detail: describeError(error) };
}

export function StaffCheckIn({ propertyName }: { propertyName: string | null }) {
  const queryClient = useQueryClient();
  const [reservationId, setReservationId] = useState("");
  const [passToken, setPassToken] = useState<string | null>(null);
  const [panel, setPanel] = useState<ScanPanel>("closed");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [liveSupported] = useState<boolean>(() => liveScannerSupported());
  const [nativeSupported] = useState<boolean>(() => nativeScanQr() !== null);

  const checkIn = useMutation({
    mutationFn: (input: { id: string; passToken: string | null }) =>
      checkInReservation(input.id, input.passToken ?? undefined),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reservations });
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet });
    },
  });

  const trimmedId = reservationId.trim();

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (trimmedId.length === 0 || checkIn.isPending) return;
    checkIn.mutate({ id: trimmedId, passToken });
  };

  const usePayload = (raw: string): void => {
    const parsed = parsePassPayload(raw);
    if (!parsed) {
      setNotice("That code is not a Heimdall pass. Frame the whole QR code, or type the reservation id.");
      return;
    }
    setNotice(null);
    setPanel("closed");
    setReservationId(parsed.reservationId);
    setPassToken(parsed.passToken);
    checkIn.mutate({ id: parsed.reservationId, passToken: parsed.passToken });
  };

  const decodeStill = async (dataUrl: string): Promise<void> => {
    try {
      const value = await decodeQrFromDataUrl(dataUrl);
      if (!value) {
        setNotice("No QR code found in that photo. Move closer, keep the pass flat, and try again.");
        return;
      }
      usePayload(value);
    } catch {
      setNotice("That photo could not be read. Try again, or type the reservation id.");
    }
  };

  const scanWithBridge = async (scanQr: NativeScanQr): Promise<void> => {
    setNotice(null);
    setBusy(true);
    try {
      const dataUrl = await scanQr();
      if (!dataUrl) {
        // Cancelled or camera unavailable: keep the desk moving with capture.
        setNotice("The camera closed without a photo. Capture a still, or type the reservation id.");
        setPanel("capture");
        return;
      }
      await decodeStill(dataUrl);
    } catch {
      setNotice("The native camera could not open. Capture a still, or type the reservation id.");
      setPanel("capture");
    } finally {
      setBusy(false);
    }
  };

  const startScan = (): void => {
    if (busy || checkIn.isPending) return;
    setNotice(null);
    const scanQr = nativeScanQr();
    if (scanQr) {
      void scanWithBridge(scanQr);
      return;
    }
    setPanel(liveSupported ? "live" : "capture");
  };

  const captureStill = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setNotice(null);
    setBusy(true);
    try {
      await decodeStill(await readFileAsDataUrl(file));
    } catch {
      setNotice("That photo could not be read. Try again, or type the reservation id.");
    } finally {
      setBusy(false);
    }
  };

  const resetForNextGuest = (): void => {
    checkIn.reset();
    setReservationId("");
    setPassToken(null);
    setNotice(null);
    setPanel("closed");
  };

  const verdictError = checkIn.isError ? errorVerdict(checkIn.error) : null;

  return (
    <section
      aria-labelledby="staff-check-in"
      style={{
        ...glassSurface,
        border: border.glass,
        borderRadius: radius.card,
        boxShadow: shadow.raised,
        padding: space.xl,
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: color.ink400,
        }}
      >
        Desk · {propertyName ?? "Assigned property"}
      </p>
      <h2
        id="staff-check-in"
        style={{
          margin: `${space.xs}px 0 0`,
          fontFamily: font.display,
          fontSize: 22,
          letterSpacing: "-0.01em",
          color: color.ink900,
        }}
      >
        Scan a pass
      </h2>
      <p style={{ margin: `${space.xs}px 0 0`, fontSize: 13, color: color.ink600 }}>
        Validate the guest&apos;s signed QR pass and credit the frozen quote. Check-in is limited to
        your property.
      </p>

      <Button
        type="button"
        onClick={startScan}
        disabled={busy || checkIn.isPending}
        style={{ width: "100%", minHeight: 56, fontSize: 16, marginTop: space.lg }}
      >
        {busy ? "Reading pass…" : "Scan pass"}
      </Button>
      <p style={{ margin: `${space.xs}px 0 0`, fontSize: 11, color: color.ink400, textAlign: "center" }}>
        {nativeSupported
          ? "Opens the device camera."
          : liveSupported
            ? "Opens the live camera, or capture a still."
            : "Capture a photo of the pass, or type the id below."}
      </p>

      {notice ? (
        <p
          role="status"
          aria-live="polite"
          style={{
            margin: `${space.sm}px 0 0`,
            padding: `${space.sm}px ${space.md}px`,
            border: border.glass,
            borderRadius: radius.soft,
            background: `linear-gradient(158deg, ${color.yellowWash}, rgba(255, 255, 255, 0.02) 62%)`,
            boxShadow: `inset 3px 0 0 ${color.yellow}`,
            fontSize: 12,
            color: color.ink900,
          }}
        >
          {notice}
        </p>
      ) : null}

      {panel === "live" ? (
        <CameraScanner
          onDetect={(value) => {
            setPanel("closed");
            usePayload(value);
          }}
          onClose={() => setPanel("closed")}
        />
      ) : null}

      {panel === "capture" ? (
        <div
          style={{
            marginTop: space.md,
            display: "grid",
            gap: space.sm,
            padding: space.md,
            borderRadius: radius.soft,
            border: border.glass,
            background: "rgba(255, 255, 255, 0.035)",
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(event) => {
              void captureStill(event);
            }}
            aria-label="Capture a photo of the QR pass"
            style={{ display: "none" }}
          />
          <p style={{ margin: 0, fontSize: 12, color: color.ink600 }}>
            The device camera opens as a photo, then the QR is decoded on this screen.
          </p>
          <div style={{ display: "flex", gap: space.sm, flexWrap: "wrap" }}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
            >
              Capture photo
            </Button>
            <Button type="button" variant="quiet" size="sm" onClick={() => setPanel("closed")}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {verdictError ? (
        <Card
          tone="red"
          raised={false}
          padding={space.md}
          role="alert"
          style={{ marginTop: space.md, display: "grid", gap: 4 }}
        >
          <strong style={{ fontFamily: font.display, fontSize: 16, color: color.ink900 }}>
            {verdictError.title}
          </strong>
          <span style={{ fontSize: 12, color: color.ink600 }}>{verdictError.detail}</span>
        </Card>
      ) : null}

      {checkIn.data ? <VerdictCard result={checkIn.data} onNext={resetForNextGuest} /> : null}

      <details style={{ marginTop: space.lg }}>
        <summary
          style={{
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 700,
            color: color.ink600,
            minHeight: 44,
            display: "flex",
            alignItems: "center",
          }}
        >
          Enter the reservation id by hand
        </summary>
        <form
          onSubmit={submit}
          style={{ marginTop: space.sm, display: "flex", flexWrap: "wrap", gap: space.sm, alignItems: "end" }}
        >
          <label
            htmlFor="check-in-reservation"
            style={{ display: "grid", gap: 4, flex: "1 1 220px", fontSize: 11, color: color.ink400 }}
          >
            Reservation ID
            <input
              id="check-in-reservation"
              value={reservationId}
              onChange={(event) => {
                setReservationId(event.target.value);
                // A hand-typed id carries no signed token; never reuse a stale one.
                setPassToken(null);
              }}
              placeholder="Paste the reservation id"
              autoComplete="off"
              spellCheck={false}
              style={{
                ...inputStyle,
                minHeight: 48,
                padding: `0 ${space.md}px`,
                fontFamily: font.mono,
                fontSize: 13,
              }}
            />
          </label>
          <Button type="submit" variant="ghost" disabled={trimmedId.length === 0 || checkIn.isPending}>
            {checkIn.isPending ? "Checking in…" : "Check in"}
          </Button>
        </form>
      </details>
    </section>
  );
}
