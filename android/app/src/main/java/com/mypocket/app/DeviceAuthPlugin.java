package com.mypocket.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "DeviceAuth")
public class DeviceAuthPlugin extends Plugin {
    @PluginMethod
    public void authenticate(PluginCall call) {
        getActivity().runOnUiThread(() -> authenticateOnUiThread(call));
    }

    private void authenticateOnUiThread(PluginCall call) {
        KeyguardManager keyguard = getContext().getSystemService(KeyguardManager.class);
        if (keyguard == null || !keyguard.isDeviceSecure()) {
            call.reject("Configura un PIN, patrón o contraseña en el dispositivo.", "DEVICE_NOT_SECURE");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            Intent credential = keyguard.createConfirmDeviceCredentialIntent("MyPocket", "Confirma el bloqueo del dispositivo");
            if (credential == null) {
                call.reject("Android no pudo abrir el bloqueo del dispositivo.");
                return;
            }
            startActivityForResult(call, credential, "credentialResult");
            return;
        }
        new BiometricPrompt.Builder(getActivity())
            .setTitle("Desbloquear MyPocket")
            .setSubtitle("Usa tu huella o el bloqueo del dispositivo")
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG |
                BiometricManager.Authenticators.DEVICE_CREDENTIAL)
            .build()
            .authenticate(new CancellationSignal(), getActivity().getMainExecutor(),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        call.resolve();
                    }

                    @Override
                    public void onAuthenticationError(int errorCode, CharSequence message) {
                        call.reject("No se confirmó tu identidad.", "AUTH_NOT_CONFIRMED");
                    }
                });
    }

    @ActivityCallback
    private void credentialResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_OK) call.resolve();
        else call.reject("No se confirmó tu identidad.", "AUTH_NOT_CONFIRMED");
    }
}
