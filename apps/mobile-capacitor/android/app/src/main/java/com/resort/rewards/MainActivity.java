package com.resort.rewards;

import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final int LOCAL_NETWORK_REQUEST = 4101;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Custom plugins must be registered before the bridge is created by
        // super.onCreate(); the biometric prompt backs the wallet step-up.
        registerPlugin(BiometricPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        requestLocalNetwork();
    }

    /**
     * Android 17 blocks LAN traffic for apps targeting API 37 until the user
     * grants ACCESS_LOCAL_NETWORK. The demo BFF runs on the host (10.0.2.2 on
     * the emulator, a LAN address on a device), so ask once at launch instead
     * of failing every fetch with a timeout.
     */
    private void requestLocalNetwork() {
        if (Build.VERSION.SDK_INT < 37) return;
        String permission = "android.permission.ACCESS_LOCAL_NETWORK";
        if (ContextCompat.checkSelfPermission(this, permission) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    this,
                    new String[] { permission },
                    LOCAL_NETWORK_REQUEST
            );
        }
    }
}
