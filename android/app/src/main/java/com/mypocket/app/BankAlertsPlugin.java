package com.mypocket.app;

import android.Manifest;
import org.json.JSONArray;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONException;

@CapacitorPlugin(name = "BankAlerts", permissions = {
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class BankAlertsPlugin extends Plugin {
    private final SharedPreferences.OnSharedPreferenceChangeListener changes = (prefs, key) -> {
        if (AutomaticPurchase.LEDGER_CHANGE.equals(key)) {
            notifyListeners("ledgerChanged", new JSObject());
        }
        if (key != null && (key.startsWith("draft:") || key.equals(BankAlertListener.DAVIVIENDA_LOGIN) ||
            key.equals(BankAlertListener.STATE) || key.equals(BankAlertListener.UNKNOWN))) {
            notifyListeners("changed", new JSObject());
        }
    };

    @Override
    public void load() {
        BankAlertListener.prefs(getContext()).registerOnSharedPreferenceChangeListener(changes);
        BankAlertListener.diagnostics(getContext()).registerOnSharedPreferenceChangeListener(changes);
    }

    @Override
    protected void handleOnResume() {
        BankAlertListener.reconnectIfNeeded(getContext());
        notifyListeners("changed", new JSObject());
        if (BankAlertListener.prefs(getContext()).contains(AutomaticPurchase.LEDGER_CHANGE)) {
            notifyListeners("ledgerChanged", new JSObject(), true);
        }
    }

    @Override
    protected void handleOnDestroy() {
        BankAlertListener.prefs(getContext()).unregisterOnSharedPreferenceChangeListener(changes);
        BankAlertListener.diagnostics(getContext()).unregisterOnSharedPreferenceChangeListener(changes);
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = listenerStatus();
        result.put("incomeNotifications", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        result.put("daviviendaLoginAt", BankAlertListener.prefs(getContext()).getLong(BankAlertListener.DAVIVIENDA_LOGIN, 0));
        try {
            result.put("drafts", BankAlertListener.pending(getContext()));
            call.resolve(result);
        } catch (JSONException error) {
            call.reject("No se pudieron leer los avisos.");
        }
    }

    @PluginMethod
    public void getListenerStatus(PluginCall call) {
        call.resolve(listenerStatus());
    }

    private JSObject listenerStatus() {
        boolean enabled = BankAlertListener.hasAccess(getContext());
        boolean connected = enabled && BankAlertListener.connected;
        JSObject result = new JSObject();
        result.put("enabled", enabled);
        result.put("connected", connected);
        result.put("state", !enabled ? "permission-required" : connected ? "active" : "disconnected");
        return result;
    }

    @PluginMethod
    public void getUnrecognized(PluginCall call) {
        try {
            var store = BankAlertListener.diagnostics(getContext());
            JSObject result = new JSObject();
            result.put("items", new JSONArray(store.getString(BankAlertListener.UNKNOWN, "[]")));
            call.resolve(result);
        } catch (JSONException error) {
            call.reject("No se pudo leer el diagnóstico.");
        }
    }

    @PluginMethod
    public void clearUnrecognized(PluginCall call) {
        BankAlertListener.diagnostics(getContext()).edit()
            .remove(BankAlertListener.UNKNOWN).apply();
        call.resolve();
    }

    @PluginMethod
    public void enableIncomeNotifications(PluginCall call) {
        PermissionState state = getPermissionState("notifications");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            (state == PermissionState.PROMPT || state == PermissionState.PROMPT_WITH_RATIONALE)) {
            requestPermissionForAlias("notifications", call, "incomePermissionResult");
            return;
        }
        if (!NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) {
            getActivity().startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()));
        }
        call.resolve();
    }

    @PermissionCallback
    private void incomePermissionResult(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
            call.resolve();
        } catch (android.content.ActivityNotFoundException error) {
            call.reject("No se pudo abrir el acceso a notificaciones.");
        }
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Uri app = Uri.fromParts("package", getContext().getPackageName(), null);
            getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app));
            call.resolve();
        } catch (android.content.ActivityNotFoundException error) {
            call.reject("No se pudo abrir la información de MyPocket.");
        }
    }

    @PluginMethod
    public void dismiss(PluginCall call) {
        String id = call.getString("id");
        if (id == null || !BankAlertListener.dismiss(getContext(), id)) {
            call.reject("No se pudo quitar el aviso.");
            return;
        }
        call.resolve();
    }
}
