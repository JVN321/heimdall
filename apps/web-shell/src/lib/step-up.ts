/**
 * Step-up authentication lives in `@resort/domain` so the shell and the MFEs
 * share one implementation (native BiometricBridge → WebAuthn → honest
 * unsupported). This file is the shell-facing re-export.
 */
export {
  getNativeBridge,
  isStepUpAvailable,
  stepUp,
  type NativeBridge,
  type StepUpResult,
} from "@resort/domain";
