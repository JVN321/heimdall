package com.resort.rewards;

import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.Executor;

/**
 * Native step-up for the loyalty wallet.
 *
 * WebAuthn inside the Android WebView is bound to the app's local origin and
 * needs Digital Asset Links, so the APK uses the real OS prompt instead:
 * {@link BiometricPrompt} with a class-2 (weak) biometric and the device
 * PIN/pattern/password as fallback. The prompt never rejects the JS promise;
 * every outcome is reported in-band so the caller can keep the user on the page.
 *
 * JS shape: {@code authenticate({ reason }) ->
 * Promise<{ ok: boolean, method: string, reason?: string }>}
 * where {@code method} is one of {@code biometric | cancelled | unavailable | failed}.
 */
@CapacitorPlugin(name = "BiometricBridge")
public class BiometricPlugin extends Plugin {

    private static final String DEFAULT_REASON = "Confirm it's you to continue";

    /** Only one prompt may be on screen at a time; a newer call supersedes the old one. */
    private PluginCall pendingCall;
    private BiometricPrompt currentPrompt;

    @PluginMethod
    public void authenticate(PluginCall call) {
        String requested = call.getString("reason", DEFAULT_REASON);
        final String reason = requested == null || requested.trim().isEmpty()
                ? DEFAULT_REASON
                : requested.trim();

        FragmentActivity activity = getActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            resolve(call, false, "unavailable", "No foreground activity to show the prompt");
            return;
        }

        // BiometricPrompt enforces the fragment host's main thread; Capacitor
        // invokes @PluginMethod on its bridge thread.
        final FragmentActivity host = activity;
        host.runOnUiThread(() -> showPrompt(call, reason, host));
    }

    private void showPrompt(final PluginCall call, final String reason, final FragmentActivity activity) {
        // BIOMETRIC_WEAK | DEVICE_CREDENTIAL is a supported combination on every
        // API level this app ships to (minSdk 26). On API < 30 the library maps
        // device credential to the keyguard; on 30+ it is a prompt button.
        final int allowedAuthenticators =
                BiometricManager.Authenticators.BIOMETRIC_WEAK
                        | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

        int status = BiometricManager.from(getContext()).canAuthenticate(allowedAuthenticators);
        if (status != BiometricManager.BIOMETRIC_SUCCESS) {
            resolve(call, false, "unavailable", describeStatus(status));
            return;
        }

        // Supersede an in-flight prompt: settle the old call first so its
        // callback (which arrives after cancelAuthentication) cannot resolve
        // the new one.
        if (pendingCall != null) {
            PluginCall previous = pendingCall;
            pendingCall = null;
            cancelPrompt();
            resolve(previous, false, "cancelled", "Superseded by a newer authentication request");
        }

        pendingCall = call;

        final Executor executor = ContextCompat.getMainExecutor(activity);
        final BiometricPrompt prompt = new BiometricPrompt(
                activity,
                executor,
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(
                            @NonNull BiometricPrompt.AuthenticationResult result) {
                        resolveIfPending(call, true, "biometric", null);
                    }

                    @Override
                    public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                        String message = errString == null ? null : errString.toString();
                        switch (errorCode) {
                            case BiometricPrompt.ERROR_USER_CANCELED:
                            case BiometricPrompt.ERROR_CANCELED:
                            case BiometricPrompt.ERROR_NEGATIVE_BUTTON:
                                resolveIfPending(call, false, "cancelled", message);
                                break;
                            case BiometricPrompt.ERROR_NO_BIOMETRICS:
                            case BiometricPrompt.ERROR_NO_DEVICE_CREDENTIAL:
                            case BiometricPrompt.ERROR_HW_NOT_PRESENT:
                            case BiometricPrompt.ERROR_HW_UNAVAILABLE:
                            case BiometricPrompt.ERROR_SECURITY_UPDATE_REQUIRED:
                                resolveIfPending(call, false, "unavailable", message);
                                break;
                            default:
                                resolveIfPending(call, false, "failed", message);
                                break;
                        }
                    }

                    @Override
                    public void onAuthenticationFailed() {
                        // One non-matching attempt; the OS prompt stays open and
                        // the user can retry. Deliberately do not resolve.
                    }
                });

        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(reason)
                .setSubtitle("Use your fingerprint, face, or screen lock")
                .setConfirmationRequired(false)
                .setAllowedAuthenticators(allowedAuthenticators)
                .build();

        currentPrompt = prompt;
        try {
            prompt.authenticate(info);
        } catch (RuntimeException error) {
            // e.g. the activity was torn down between the check and the call.
            resolveIfPending(call, false, "failed", safeMessage(error));
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (pendingCall != null) {
            PluginCall call = pendingCall;
            pendingCall = null;
            cancelPrompt();
            resolve(call, false, "cancelled", "Authentication was interrupted");
        }
    }

    private void resolveIfPending(PluginCall call, boolean ok, String method, String reason) {
        if (pendingCall != call) return; // Stale callback from a superseded prompt.
        pendingCall = null;
        currentPrompt = null;
        resolve(call, ok, method, reason);
    }

    private void resolve(PluginCall call, boolean ok, String method, String reason) {
        JSObject result = new JSObject();
        result.put("ok", ok);
        result.put("method", method);
        if (reason != null && !reason.isEmpty()) {
            result.put("reason", reason);
        }
        call.resolve(result);
    }

    private void cancelPrompt() {
        BiometricPrompt prompt = currentPrompt;
        currentPrompt = null;
        if (prompt == null) return;
        try {
            prompt.cancelAuthentication();
        } catch (RuntimeException ignored) {
            // The activity may already be gone; nothing else to do.
        }
    }

    private static String describeStatus(int status) {
        switch (status) {
            case BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED:
                return "No fingerprint, face, or screen lock is set up on this device";
            case BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE:
                return "This device has no biometric hardware and no screen lock";
            case BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE:
                return "Biometric hardware is temporarily unavailable";
            case BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED:
                return "A security update is required before biometrics can be used";
            case BiometricManager.BIOMETRIC_ERROR_UNSUPPORTED:
                return "This device does not support biometric authentication";
            default:
                return "Biometric authentication is unavailable (status " + status + ")";
        }
    }

    private static String safeMessage(Throwable error) {
        String message = error.getMessage();
        return message == null || message.isEmpty() ? error.getClass().getSimpleName() : message;
    }
}
