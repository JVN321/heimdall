import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  ShadcnButton,
  Input,
  Label,
  ShadcnCard,
  Skeleton,
  color,
  font,
  radius,
} from "@resort/ui";

import {
  checkInReservation,
  fetchPropertyReservations,
  queryKeys,
  type CheckInResult,
  type PropertyReservation,
} from "../lib/api.js";
import { GraphQLRequestError, describeError, isUnauthorizedError } from "../lib/graphql.js";
import { formatDateTime, formatPoints, formatSeats, isToday, shortId } from "../lib/format.js";
import { decodeQrFromDataUrl, parsePassPayload } from "../lib/qr.js";
import {
  eyebrowStyle,
  mutedTextStyle,
  noticeSurface,
  sectionHeadingStyle,
  srOnlyStyle,
} from "../lib/theme.js";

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
        marginTop: 12,
        display: "grid",
        gap: 8,
        padding: 12,
        borderRadius: radius.soft,
        border: `1px solid ${color.lineSoft}`,
        background: color.surface2,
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
          Hold the guest&apos;s QR pass inside the frame.
        </p>
      )}
      <div>
        <ShadcnButton type="button" variant="ghost" size="sm" onClick={onClose}>
          Close camera
        </ShadcnButton>
      </div>
    </div>
  );
}

function VerdictCard({ result, onNext }: { result: CheckInResult; onNext: () => void }) {
  const already = result.alreadyCheckedIn;
  return (
    <Alert
      role="status"
      style={{
        ...noticeSurface(already ? color.yellow : color.green),
        marginTop: 12,
        alignItems: "center",
        flexWrap: "wrap",
      }}
    >
      <div className="hd-ui-alert-body" style={{ flex: 1, minWidth: 0 }}>
        <AlertTitle>
          {already ? "Already checked in" : `Checked in · +${formatPoints(result.credited)} pts`}
        </AlertTitle>
        <AlertDescription>
          {shortId(result.reservation.id)} · {formatSeats(result.reservation.seats)}
          {result.reservation.checkedInAt
            ? ` · ${formatDateTime(result.reservation.checkedInAt)}`
            : ""}
        </AlertDescription>
      </div>
      <Badge variant={already ? "yellow" : "success"}>{already ? "No new credit" : "Credited"}</Badge>
      <ShadcnButton type="button" variant="ghost" size="sm" onClick={onNext}>
        Next guest
      </ShadcnButton>
    </Alert>
  );
}

function errorVerdict(error: unknown): { title: string; detail: string } {
  if (error instanceof GraphQLRequestError) {
    if (error.code === "pass_invalid") {
      return {
        title: "Pass rejected",
        detail: "This pass is not valid for this reservation. Ask the guest to reopen it in Bookings.",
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

function RosterRow({
  reservation,
  pending,
  onCheckIn,
}: {
  reservation: PropertyReservation;
  pending: boolean;
  onCheckIn: (id: string) => void;
}) {
  const checkedIn = reservation.status === "CHECKED_IN";
  const today = isToday(reservation.startsAt);

  return (
    <li
      style={{
        listStyle: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 10,
        padding: "10px 0",
        borderBottom: `1px solid ${color.lineSoft}`,
      }}
    >
      <div style={{ display: "grid", gap: 2, minWidth: 0, flex: "1 1 200px" }}>
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexWrap: "wrap",
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          {reservation.guestName}
          {today ? (
            <Badge variant="yellow" className="hd-ui-pill">
              Today
            </Badge>
          ) : null}
        </span>
        <span
          className="hd-tabular"
          style={{ fontSize: 11.5, color: color.ink600, lineHeight: 1.4 }}
        >
          {reservation.showTitle} · {formatDateTime(reservation.startsAt)} ·{" "}
          {formatSeats(reservation.seats)}
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Badge variant={checkedIn ? "success" : "orange"}>
          {checkedIn ? "Checked in" : "Awaiting check-in"}
        </Badge>
        {checkedIn ? (
          <span style={{ fontSize: 11, color: color.ink400 }}>
            {reservation.checkedInAt ? formatDateTime(reservation.checkedInAt) : null}
          </span>
        ) : (
          <ShadcnButton
            type="button"
            size="sm"
            onClick={() => onCheckIn(reservation.id)}
            disabled={pending}
          >
            {pending ? "Checking in…" : "Check in"}
          </ShadcnButton>
        )}
      </div>
    </li>
  );
}

export function StaffCheckIn({
  propertyId,
  propertyName,
}: {
  propertyId: string | null;
  propertyName: string | null;
}) {
  const queryClient = useQueryClient();
  const [reservationId, setReservationId] = useState("");
  const [passToken, setPassToken] = useState<string | null>(null);
  const [panel, setPanel] = useState<ScanPanel>("closed");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [liveSupported] = useState<boolean>(() => liveScannerSupported());
  const [nativeSupported] = useState<boolean>(() => nativeScanQr() !== null);

  const invalidateDesk = (): void => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.staffReservationsRoot });
    void queryClient.invalidateQueries({ queryKey: queryKeys.reservations });
    void queryClient.invalidateQueries({ queryKey: queryKeys.wallet });
  };

  const checkIn = useMutation({
    mutationFn: (input: { id: string; passToken: string | null }) =>
      checkInReservation(input.id, input.passToken ?? undefined),
    onSuccess: invalidateDesk,
  });

  const rosterCheckIn = useMutation({
    mutationFn: (id: string) => checkInReservation(id),
    onSuccess: invalidateDesk,
  });

  const rosterQuery = useQuery({
    queryKey: queryKeys.propertyReservations(propertyId ?? "unscoped"),
    queryFn: () =>
      propertyId ? fetchPropertyReservations(propertyId) : Promise.resolve<PropertyReservation[]>([]),
    enabled: propertyId != null,
    staleTime: 10_000,
    refetchInterval: 20_000,
    retry: 1,
  });

  const rosterRows = useMemo(() => {
    const now = new Date();
    // Today's arrivals lead, upcoming events follow, past events close the list.
    const rank = (startsAt: string): number => {
      if (isToday(startsAt, now)) return 0;
      return new Date(startsAt).getTime() >= now.getTime() ? 1 : 2;
    };
    return (rosterQuery.data ?? [])
      .filter((row) => row.status !== "CANCELLED")
      .sort((left, right) => {
        const rankDiff = rank(left.startsAt) - rank(right.startsAt);
        if (rankDiff !== 0) return rankDiff;
        const timeDiff =
          new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime();
        if (timeDiff !== 0) return rank(left.startsAt) === 2 ? -timeDiff : timeDiff;
        return left.guestName.localeCompare(right.guestName);
      });
  }, [rosterQuery.data]);

  const pendingCount = rosterRows.filter((row) => row.status !== "CHECKED_IN").length;
  const checkedInCount = rosterRows.length - pendingCount;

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
    <div style={{ display: "grid", gap: 14, minWidth: 0 }}>
      <ShadcnCard aria-labelledby="staff-check-in" style={{ padding: 20 }}>
        <p style={eyebrowStyle}>Desk · {propertyName ?? "Assigned property"}</p>
        <h2 id="staff-check-in" style={{ ...sectionHeadingStyle, fontSize: 22 }}>
          Scan a pass
        </h2>
        <p style={{ ...mutedTextStyle, marginTop: 4 }}>
          Check a guest in with a QR pass, a photo of it, or the reservation id. Points credit at
          the quoted rate.
        </p>

        <ShadcnButton
          type="button"
          onClick={startScan}
          disabled={busy || checkIn.isPending}
          style={{ width: "100%", minHeight: 56, fontSize: 16, marginTop: 16 }}
        >
          {busy ? "Reading pass…" : "Scan pass"}
        </ShadcnButton>
        <p style={{ margin: "4px 0 0", fontSize: 11, color: color.ink400, textAlign: "center" }}>
          {nativeSupported
            ? "Device camera."
            : liveSupported
              ? "Live camera or still capture."
              : "Still capture."}
        </p>

        {notice ? (
          <Alert
            role="status"
            style={{
              ...noticeSurface(color.yellow),
              marginTop: 8,
            }}
          >
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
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
              marginTop: 12,
              display: "grid",
              gap: 8,
              padding: 12,
              borderRadius: radius.soft,
              border: `1px solid ${color.lineSoft}`,
              background: color.surface2,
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
              Take a photo of the pass.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <ShadcnButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
              >
                Capture photo
              </ShadcnButton>
              <ShadcnButton type="button" variant="quiet" size="sm" onClick={() => setPanel("closed")}>
                Cancel
              </ShadcnButton>
            </div>
          </div>
        ) : null}

        {verdictError ? (
          <Alert
            style={{
              ...noticeSurface(color.red),
              marginTop: 12,
            }}
          >
            <div className="hd-ui-alert-body" style={{ flex: 1 }}>
              <AlertTitle>{verdictError.title}</AlertTitle>
              <AlertDescription>{verdictError.detail}</AlertDescription>
            </div>
          </Alert>
        ) : null}

        {checkIn.data ? <VerdictCard result={checkIn.data} onNext={resetForNextGuest} /> : null}

        <form
          onSubmit={submit}
          style={{
            marginTop: 16,
            paddingTop: 14,
            borderTop: `1px solid ${color.lineSoft}`,
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "end",
          }}
        >
          <div style={{ display: "grid", gap: 4, flex: "1 1 220px" }}>
            <Label htmlFor="check-in-reservation">Reservation ID</Label>
            <Input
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
              style={{ fontFamily: font.mono, fontSize: 13 }}
            />
          </div>
          <ShadcnButton type="submit" variant="ghost" disabled={trimmedId.length === 0 || checkIn.isPending}>
            {checkIn.isPending ? "Checking in…" : "Check in"}
          </ShadcnButton>
        </form>
      </ShadcnCard>

      {propertyId ? (
        <ShadcnCard style={{ padding: 18 }}>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <div>
              <p style={eyebrowStyle}>Live roster</p>
              <h3 style={{ ...sectionHeadingStyle, fontSize: 17 }}>Reservations</h3>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <Badge variant="orange">{pendingCount} awaiting</Badge>
              <Badge variant="success">{checkedInCount} checked in</Badge>
            </div>
          </div>

          {rosterQuery.isError ? (
            <Alert
              style={{
                ...noticeSurface(color.red),
                marginTop: 10,
              }}
            >
              <div className="hd-ui-alert-body" style={{ flex: 1 }}>
                <AlertTitle>Reservations unavailable</AlertTitle>
                <AlertDescription>{describeError(rosterQuery.error)}</AlertDescription>
              </div>
              <ShadcnButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void rosterQuery.refetch()}
                disabled={rosterQuery.isFetching}
              >
                {rosterQuery.isFetching ? "Retrying…" : "Retry"}
              </ShadcnButton>
            </Alert>
          ) : rosterQuery.isPending ? (
            <div aria-busy="true" style={{ marginTop: 10, display: "grid", gap: 0 }}>
              <span role="status" style={srOnlyStyle}>
                Loading reservations…
              </span>
              {[0, 1, 2].map((index) => (
                <div
                  key={index}
                  aria-hidden="true"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "10px 0",
                    borderBottom: `1px solid ${color.lineSoft}`,
                  }}
                >
                  <div style={{ display: "grid", gap: 6, flex: "1 1 200px" }}>
                    <Skeleton width={`${42 + index * 8}%`} height={12} />
                    <Skeleton width="58%" height={8} />
                  </div>
                  <Skeleton width={104} height={22} radius={999} />
                </div>
              ))}
            </div>
          ) : rosterRows.length === 0 ? (
            <p style={{ ...mutedTextStyle, marginTop: 10 }}>No reservations for this property.</p>
          ) : (
            <ul style={{ margin: "8px 0 0", padding: 0 }}>
              {rosterRows.map((reservation) => (
                <RosterRow
                  key={reservation.id}
                  reservation={reservation}
                  pending={
                    rosterCheckIn.isPending && rosterCheckIn.variables === reservation.id
                  }
                  onCheckIn={(id) => rosterCheckIn.mutate(id)}
                />
              ))}
            </ul>
          )}

          {rosterCheckIn.isError && !isUnauthorizedError(rosterCheckIn.error) ? (
            <Alert
              style={{
                ...noticeSurface(color.red),
                marginTop: 10,
              }}
            >
              <div className="hd-ui-alert-body" style={{ flex: 1 }}>
                <AlertTitle>Check-in did not go through</AlertTitle>
                <AlertDescription>{describeError(rosterCheckIn.error)}</AlertDescription>
              </div>
              <ShadcnButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => rosterCheckIn.reset()}
              >
                Dismiss
              </ShadcnButton>
            </Alert>
          ) : null}
        </ShadcnCard>
      ) : (
        <Alert>
          <div className="hd-ui-alert-body">
            <AlertTitle>No property in scope</AlertTitle>
            <AlertDescription>
              Ask a group admin to assign you to a property to see its reservations.
            </AlertDescription>
          </div>
        </Alert>
      )}
    </div>
  );
}
