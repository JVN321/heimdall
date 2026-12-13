/**
 * Step-up authentication lives in `@resort/domain` so the shell and the MFEs
 * share one implementation (native BiometricBridge in the APK → honest
 * `unsupported` on the web, which proceeds without a prompt). Re-export only.
 */
export {
  getNativeBridge,
  isStepUpAvailable,
  stepUp,
  type NativeBridge,
  type StepUpResult,
} from "@resort/domain";
