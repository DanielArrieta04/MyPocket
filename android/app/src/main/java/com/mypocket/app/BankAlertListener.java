package com.mypocket.app;

import android.app.Notification;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Telephony;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;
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
    static volatile boolean connected;

    @Override
    public void onListenerConnected() {
        connected = true;
        long cutoff = System.currentTimeMillis() - RECOVERY_WINDOW;
        StatusBarNotification[] active = getActiveNotifications();
        if (active == null) return;
        for (StatusBarNotification notification : active) {
            if (notification.getPostTime() >= cutoff) receive(notification, false);
        }
    }

    @Override
    public void onListenerDisconnected() {
        connected = false;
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
        if (title == null || body == null) return;
        String heading = title.toString().trim();
        boolean daviviendaSms = sms && heading.equals("87188");
        boolean nequiSms = sms && heading.equals("890806");
        if (sms && !daviviendaSms && !nequiSms) return;
        long postedAt = posted.getPostTime();
        SharedPreferences prefs = prefs(this);
        if (DAVIVIENDA.equals(source)) {
            if (heading.startsWith("¡Inició sesión!") &&
                body.toString().trim().startsWith("Ingreso exitoso a la App Davivienda a las ") &&
                postedAt > prefs.getLong(DAVIVIENDA_LOGIN, 0)) {
                prefs.edit().putLong(DAVIVIENDA_LOGIN, postedAt).apply();
            }
            return;
        }
        BankAlertParser.Purchase purchase = (NEQUI.equals(source) || nequiSms && body.toString().trim().startsWith("NEQUI:"))
            ? BankAlertParser.parseNequiPurchase(body.toString()) : null;
        BankAlertParser.Draft draft = purchase != null ? new BankAlertParser.Draft("expense", purchase.amount())
            : daviviendaSms ? BankAlertParser.parseDaviviendaTransfer(body.toString())
            : NU.equals(source) ? BankAlertParser.parseNu(heading, body.toString())
            : sms ? null : BankAlertParser.parse(heading, body.toString());
        if (draft == null) return;

        // Keep Android's delivery identifier out of the UI and cached draft payload.
        String event = "seen:" + posted.getKey() + ":" + postedAt;
        if (prefs.contains(event)) return;
        try {
            String id = java.util.UUID.randomUUID().toString();
            JSONObject item = new JSONObject();
            item.put("id", id);
            item.put("amount", draft.amount() == null ? JSONObject.NULL : draft.amount());
            item.put("direction", draft.direction());
            item.put("bank", daviviendaSms ? "Davivienda" : NU.equals(source) ? "Nu" : "Nequi");
            if (daviviendaSms) item.put("description", "Envío a una llave Bre-B");
            if (purchase != null) item.put("description", purchase.merchant());
            if (NEQUI.equals(source) && heading.equalsIgnoreCase("Te enviaron plata por Bre-B")) {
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
