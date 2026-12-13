package com.mypocket.app;

import android.Manifest;
import android.content.Intent;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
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
        if (key != null && (key.startsWith("draft:") || key.equals(BankAlertListener.DAVIVIENDA_LOGIN))) {
            notifyListeners("changed", new JSObject());
        }
    };

    @Override
    public void load() {
        BankAlertListener.prefs(getContext()).registerOnSharedPreferenceChangeListener(changes);
    }

    @Override
    protected void handleOnResume() {
        if (listenerEnabled() && !BankAlertListener.connected) {
            NotificationListenerService.requestRebind(new ComponentName(getContext(), BankAlertListener.class));
        }
        notifyListeners("changed", new JSObject());
        if (BankAlertListener.prefs(getContext()).contains(AutomaticPurchase.LEDGER_CHANGE)) {
            notifyListeners("ledgerChanged", new JSObject(), true);
        }
    }

    @Override
    protected void handleOnDestroy() {
        BankAlertListener.prefs(getContext()).unregisterOnSharedPreferenceChangeListener(changes);
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = new JSObject();
        result.put("enabled", listenerEnabled());
        result.put("incomeNotifications", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        result.put("daviviendaLoginAt", BankAlertListener.prefs(getContext()).getLong(BankAlertListener.DAVIVIENDA_LOGIN, 0));
        try {
            result.put("drafts", BankAlertListener.pending(getContext()));
            call.resolve(result);
        } catch (JSONException error) {
            call.reject("No se pudieron leer los avisos.");
        }
    }

    private boolean listenerEnabled() {
        return NotificationManagerCompat.getEnabledListenerPackages(getContext()).contains(getContext().getPackageName());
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
    public void dismiss(PluginCall call) {
        String id = call.getString("id");
        if (id == null || !BankAlertListener.dismiss(getContext(), id)) {
            call.reject("No se pudo quitar el aviso.");
            return;
        }
        call.resolve();
    }
}
