import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@resort/ui";

import { checkInReservation, queryKeys } from "../lib/api.js";
import { describeError, isUnauthorizedError } from "../lib/graphql.js";
import { formatDateTime, formatPoints, shortId } from "../lib/format.js";
import {
  cardStyle,
  eyebrowStyle,
  inputStyle,
  mutedTextStyle,
  sectionHeadingStyle,
  theme,
} from "../lib/theme.js";

type BarcodeDetectorLike = {
  detect(source: CanvasImageSource): Promise<unknown>;
};

type BarcodeDetectorFactory = new (options?: { formats?: readonly string[] }) => BarcodeDetectorLike;

type MediaDevicesWithCamera = {
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
};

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

function cameraCheckInSupported(): boolean {
  return resolveBarcodeDetectorFactory() !== null && cameraApi() !== null;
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
        setError(
          "Camera barcode scanning is not available in this browser. Type the reservation id instead.",
        );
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
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "Camera unavailable.");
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
        marginTop: 10,
        display: "grid",
        gap: 8,
        padding: 10,
        borderRadius: 10,
        border: `1px solid ${theme.borderStrong}`,
        background: theme.bg,
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        aria-label="Camera preview for QR check-in"
        style={{ width: "100%", maxHeight: 220, borderRadius: 8, background: "#000", objectFit: "cover" }}
      />
      {error ? (
        <p style={{ ...mutedTextStyle, color: theme.danger }} role="alert">
          {error}
        </p>
      ) : (
        <p style={mutedTextStyle}>Point the camera at a QR code carrying the reservation id.</p>
      )}
      <div>
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
          style={{ padding: "5px 10px", fontSize: 12, borderColor: theme.borderStrong }}
        >
          Stop camera
        </Button>
      </div>
    </div>
  );
}

export function StaffCheckIn({ propertyName }: { propertyName: string | null }) {
  const queryClient = useQueryClient();
  const [reservationId, setReservationId] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanSupported] = useState<boolean>(() => cameraCheckInSupported());

  const checkIn = useMutation({
    mutationFn: (id: string) => checkInReservation(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.reservations });
      void queryClient.invalidateQueries({ queryKey: queryKeys.wallet });
    },
  });

  const trimmedId = reservationId.trim();

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (trimmedId.length === 0 || checkIn.isPending) return;
    checkIn.mutate(trimmedId);
  };

  return (
    <section aria-labelledby="staff-check-in" style={cardStyle}>
      <p style={eyebrowStyle}>Staff · {propertyName ?? "Assigned property"}</p>
      <h2 id="staff-check-in" style={sectionHeadingStyle}>
        Reservation check-in
      </h2>
      <p style={{ ...mutedTextStyle, marginTop: 6 }}>
        Validate a pass and credit the frozen quote. Check-in is limited to your property.
      </p>

      {scanSupported ? (
        <div style={{ marginTop: 12 }}>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setScanning((current) => !current)}
            style={{ borderColor: theme.borderStrong, fontSize: 13 }}
          >
            {scanning ? "Hide camera" : "Scan QR pass"}
          </Button>
          {scanning ? (
            <CameraScanner
              onDetect={(value) => {
                setReservationId(value);
                setScanning(false);
              }}
              onClose={() => setScanning(false)}
            />
          ) : null}
        </div>
      ) : null}

      <form
        onSubmit={submit}
        style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "end" }}
      >
        <label
          htmlFor="check-in-reservation"
          style={{ display: "grid", gap: 5, flex: "1 1 220px", fontSize: 11, color: theme.faint }}
        >
          Reservation ID
          <input
            id="check-in-reservation"
            value={reservationId}
            onChange={(event) => setReservationId(event.target.value)}
            placeholder="Paste or scan the reservation id"
            autoComplete="off"
            spellCheck={false}
            style={inputStyle}
          />
        </label>
        <Button type="submit" disabled={trimmedId.length === 0 || checkIn.isPending}>
          {checkIn.isPending ? "Checking in…" : "Check in"}
        </Button>
      </form>

      {checkIn.isError ? (
        <p role="alert" style={{ margin: "10px 0 0", color: theme.danger, fontSize: 13 }}>
          {isUnauthorizedError(checkIn.error)
            ? "Your session expired — sign in again through the resort shell."
            : describeError(checkIn.error)}
        </p>
      ) : null}

      {checkIn.data ? (
        <div
          role="status"
          aria-live="polite"
          style={{
            marginTop: 12,
            padding: "10px 12px",
            borderRadius: 10,
            border: `1px solid ${checkIn.data.alreadyCheckedIn ? theme.borderStrong : "rgba(127, 191, 154, 0.4)"}`,
            background: checkIn.data.alreadyCheckedIn ? "transparent" : theme.successWash,
            display: "grid",
            gap: 4,
            fontSize: 13,
          }}
        >
          <strong>
            {checkIn.data.alreadyCheckedIn
              ? "Already checked in"
              : `Checked in · +${formatPoints(checkIn.data.credited)} pts credited`}
          </strong>
          <span style={{ color: theme.muted }}>
            {shortId(checkIn.data.reservation.id)} · {checkIn.data.reservation.status.toLowerCase()}
            {checkIn.data.reservation.checkedInAt
              ? ` · ${formatDateTime(checkIn.data.reservation.checkedInAt)}`
              : ""}
          </span>
        </div>
      ) : null}
    </section>
  );
}
