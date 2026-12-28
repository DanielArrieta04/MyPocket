package com.mypocket.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Telephony;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public class BankAlertListener extends NotificationListenerService {
    private static final String NEQUI = "com.nequi.MobileApp";
    private static final String NU = "com.nu.production";
    private static final String DAVIVIENDA = "com.davivienda.daviviendaapp";
    static final String DAVIVIENDA_LOGIN = "davivienda-login";
    private static final long SEEN_RETENTION = 30L * 24 * 60 * 60 * 1000;
    private static final long RECOVERY_WINDOW = 60L * 60 * 1000;
    static final String STATE = "listener-state";
    static final String UNKNOWN = "unrecognized";
    static volatile boolean connected;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final long[] REBIND_DELAYS_MS = { 1_000, 5_000, 20_000 };
    private static boolean rebindScheduled;

    static boolean hasAccess(Context context) {
        if (Build.VERSION.SDK_INT >= 27) {
            return context.getSystemService(NotificationManager.class)
                .isNotificationListenerAccessGranted(new ComponentName(context, BankAlertListener.class));
        }
        return NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.getPackageName());
    }

    static void reconnectIfNeeded(Context context) {
        if (connected || rebindScheduled || !hasAccess(context)) return;
        scheduleRebind(context.getApplicationContext(), 0);
    }

    static boolean requestRebindIfNeeded(Context context) {
        if (connected || !hasAccess(context)) return false;
        try {
            requestRebind(new ComponentName(context, BankAlertListener.class));
            return true;
        } catch (SecurityException permissionChanged) {
            return false;
        }
    }

    private static void scheduleRebind(Context context, int attempt) {
        rebindScheduled = true;
        MAIN.postDelayed(() -> {
            rebindScheduled = false;
            if (!requestRebindIfNeeded(context)) return;
            if (attempt + 1 < REBIND_DELAYS_MS.length) scheduleRebind(context, attempt + 1);
        }, REBIND_DELAYS_MS[attempt]);
    }

    static SharedPreferences diagnostics(Context context) {
        return context.getSharedPreferences("bank_alert_diagnostics", MODE_PRIVATE);
    }

    private void updateConnection(boolean value) {
        connected = value;
        prefs(this).edit().putLong(STATE, android.os.SystemClock.elapsedRealtimeNanos()).apply();
    }

    @Override
    public void onListenerConnected() {
        updateConnection(true);
        long cutoff = System.currentTimeMillis() - RECOVERY_WINDOW;
        StatusBarNotification[] active = getActiveNotifications();
        if (active == null) return;
        for (StatusBarNotification notification : active) {
            if (notification.getPostTime() >= cutoff) receive(notification, false);
        }
    }

    @Override
    public void onListenerDisconnected() {
        updateConnection(false);
        reconnectIfNeeded(this);
    }

    @Override
    public void onDestroy() {
        updateConnection(false);
        reconnectIfNeeded(this);
        super.onDestroy();
    }

    @Override
    public void onNotificationPosted(StatusBarNotification posted) {
        receive(posted, true);
    }

    private void receive(StatusBarNotification posted, boolean live) {
        String source = posted.getPackageName();
        boolean sms = !NEQUI.equals(source) && !NU.equals(source) && !DAVIVIENDA.equals(source)
            && source.equals(smsPackage(this));
        if (!NEQUI.equals(source) && !NU.equals(source) && !DAVIVIENDA.equals(source) && !sms) return;
        Notification notification = posted.getNotification();
        if ((notification.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle extras = notification.extras;
        if (extras == null) return;
        CharSequence title = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence body = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (body == null) body = extras.getCharSequence(Notification.EXTRA_TEXT);
        String heading = title == null ? "" : title.toString().trim();
        String sender = heading;
        if (sms && Build.VERSION.SDK_INT >= 30) {
            var messages = Notification.MessagingStyle.Message.getMessagesFromBundleArray(
                extras.getParcelableArray(Notification.EXTRA_MESSAGES));
            if (!messages.isEmpty()) {
                var latest = messages.get(messages.size() - 1);
                var person = latest.getSenderPerson();
                if (person != null && person.getName() != null) sender = person.getName().toString().trim();
                if (latest.getText() != null) body = latest.getText();
            }
        }
        boolean daviviendaSms = sms && (heading.equals("87188") || sender.equals("87188"));
        boolean nequiSms = sms && (heading.equals("890806") || sender.equals("890806"));
        if (sms && !daviviendaSms && !nequiSms) return;
        long postedAt = posted.getPostTime();
        SharedPreferences prefs = prefs(this);
        String message = body == null ? "" : body.toString();
        boolean davivienda = DAVIVIENDA.equals(source) || daviviendaSms;
        if (DAVIVIENDA.equals(source) && heading.startsWith("¡Inició sesión!") &&
            message.trim().startsWith("Ingreso exitoso a la App Davivienda a las ")) {
            if (postedAt > prefs.getLong(DAVIVIENDA_LOGIN, 0)) {
                prefs.edit().putLong(DAVIVIENDA_LOGIN, postedAt).apply();
            }
            return;
        }
        BankAlertParser.Purchase purchase = (NEQUI.equals(source) || nequiSms && message.trim().startsWith("NEQUI:"))
            ? BankAlertParser.parseNequiPurchase(message) : null;
        BankAlertParser.Draft draft = purchase != null ? new BankAlertParser.Draft("expense", purchase.amount())
            : davivienda ? BankAlertParser.parseDaviviendaTransfer(message)
            : NU.equals(source) ? BankAlertParser.parseNu(heading, message)
            : sms ? null : BankAlertParser.parse(heading, message);

        // Keep Android's delivery identifier out of the UI and cached draft payload.
        String event = "seen:" + posted.getKey() + ":" + postedAt;
        if (prefs.contains(event)) return;
        String bank = davivienda ? "Davivienda" : NU.equals(source) ? "Nu" : "Nequi";
        if (draft == null) {
            rememberUnrecognized(event, bank, heading, message, postedAt);
            return;
        }
        try {
            String id = java.util.UUID.randomUUID().toString();
            JSONObject item = new JSONObject();
            item.put("id", id);
            item.put("amount", draft.amount() == null ? JSONObject.NULL : draft.amount());
            item.put("direction", draft.direction());
            item.put("bank", bank);
            if (davivienda) item.put("description", "Envío a una llave Bre-B");
            if (purchase != null) item.put("description", purchase.merchant());
            if (NEQUI.equals(source) && BankAlertParser.isBrebReceipt(heading)) {
                item.put("breb", true);
            }
            item.put("postedAt", postedAt);
            SharedPreferences.Editor editor = prefs.edit();
            long cutoff = System.currentTimeMillis() - SEEN_RETENTION;
            for (var entry : prefs.getAll().entrySet()) {
                if (entry.getKey().startsWith("seen:") && entry.getValue() instanceof Long seen && seen < cutoff) {
                    editor.remove(entry.getKey());
                }
            }
            editor.putLong(event, postedAt).putString("draft:" + id, item.toString()).apply();
            if (purchase != null && live && System.currentTimeMillis() - postedAt <= 120_000 &&
                AutomaticPurchase.save(this, id, purchase, postedAt)) {
                dismiss(this, id);
            }
            if ("income".equals(draft.direction()) && draft.amount() != null) {
                IncomeNotification.show(this, id, item.getString("bank"), draft.amount(), postedAt);
            }
        } catch (JSONException invalid) {
            Log.w("BankAlertListener", "Could not store bank draft");
        }
    }

    private synchronized void rememberUnrecognized(String id, String bank, String title, String body, long postedAt) {
        SharedPreferences store = diagnostics(this);
        try {
            JSONArray old = new JSONArray(store.getString(UNKNOWN, "[]"));
            JSONArray queue = new JSONArray();
            JSONObject item = new JSONObject();
            item.put("id", id);
            item.put("bank", bank);
            item.put("title", title.substring(0, Math.min(title.length(), 256)));
            item.put("body", body.substring(0, Math.min(body.length(), 1024)));
            item.put("postedAt", postedAt);
            queue.put(item);
            for (int i = 0; i < old.length(); i++) {
                JSONObject previous = old.getJSONObject(i);
                if (id.equals(previous.optString("id"))) return;
                if (queue.length() < 30) queue.put(previous);
            }
            store.edit().putString(UNKNOWN, queue.toString()).apply();
        } catch (JSONException invalid) {
            Log.w("BankAlertListener", "Could not store notification diagnostics");
        }
    }

    static String smsPackage(Context context) {
        String sms = Telephony.Sms.getDefaultSmsPackage(context);
        if (sms != null) return sms;
        var resolved = context.getPackageManager().resolveActivity(
            new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:")), PackageManager.MATCH_DEFAULT_ONLY
        );
        return resolved == null ? null : resolved.activityInfo.packageName;
    }

    static JSONArray pending(Context context) throws JSONException {
        JSONArray items = new JSONArray();
        for (var entry : prefs(context).getAll().entrySet()) {
            if (entry.getKey().startsWith("draft:") && entry.getValue() instanceof String draft) {
                items.put(new JSONObject(draft));
            }
        }
        return items;
    }

    static boolean dismiss(Context context, String id) {
        boolean removed = prefs(context).edit().remove("draft:" + id).commit();
        if (removed) IncomeNotification.cancel(context, id);
        return removed;
    }

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("bank_alerts", Context.MODE_PRIVATE);
    }
}
