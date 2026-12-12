import { useCallback, useEffect, useState } from "react";

import {
  OFFLINE_PASS_STORAGE_KEY,
  readOfflinePasses,
  removeOfflinePass,
  upsertOfflinePass,
  writeOfflinePasses,
  type OfflinePass,
} from "./passes.js";

export type OfflinePassStore = {
  passes: OfflinePass[];
  savePass: (pass: OfflinePass) => void;
  removePass: (reservationId: string) => void;
};

/**
 * localStorage is the source of truth: booking writes a pass, and the list
 * renders even when every network query fails (dead-zone basement demo).
 */
export function useOfflinePasses(): OfflinePassStore {
  const [passes, setPasses] = useState<OfflinePass[]>(() => readOfflinePasses());

  const savePass = useCallback((pass: OfflinePass) => {
    setPasses((current) => {
      const next = upsertOfflinePass(current, pass);
      writeOfflinePasses(next);
      return next;
    });
  }, []);

  const removePass = useCallback((reservationId: string) => {
    setPasses((current) => {
      const next = removeOfflinePass(current, reservationId);
      writeOfflinePasses(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key === OFFLINE_PASS_STORAGE_KEY) setPasses(readOfflinePasses());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return { passes, savePass, removePass };
}
