package com.mypocket.app;

import android.app.Notification;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public class BankAlertListener extends NotificationListenerService {
    private static final String NEQUI = "com.nequi.MobileApp";
    private static final long SEEN_RETENTION = 30L * 24 * 60 * 60 * 1000;

    @Override
    public void onNotificationPosted(StatusBarNotification posted) {
        if (!NEQUI.equals(posted.getPackageName())) return;
        Notification notification = posted.getNotification();
        if ((notification.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
        Bundle extras = notification.extras;
        if (extras == null) return;
        CharSequence title = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence body = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (body == null) body = extras.getCharSequence(Notification.EXTRA_TEXT);
        if (title == null || body == null) return;
        BankAlertParser.Draft draft = BankAlertParser.parse(title.toString().trim(), body.toString());
        if (draft == null) return;

        long postedAt = posted.getPostTime();
        // Keep Android's delivery identifier out of the UI and cached draft payload.
        String event = "seen:" + posted.getKey() + ":" + postedAt;
        SharedPreferences prefs = prefs(this);
        if (prefs.contains(event)) return;
        try {
            String id = java.util.UUID.randomUUID().toString();
            JSONObject item = new JSONObject();
            item.put("id", id);
            item.put("amount", draft.amount() == null ? JSONObject.NULL : draft.amount());
            item.put("direction", draft.direction());
            item.put("postedAt", postedAt);
            SharedPreferences.Editor editor = prefs.edit();
            long cutoff = System.currentTimeMillis() - SEEN_RETENTION;
            for (var entry : prefs.getAll().entrySet()) {
                if (entry.getKey().startsWith("seen:") && entry.getValue() instanceof Long seen && seen < cutoff) {
                    editor.remove(entry.getKey());
                }
            }
            editor.putLong(event, postedAt).putString("draft:" + id, item.toString()).apply();
        } catch (JSONException invalid) {
            Log.w("BankAlertListener", "Could not store bank draft");
        }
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
        return prefs(context).edit().remove("draft:" + id).commit();
    }

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("bank_alerts", Context.MODE_PRIVATE);
    }
}
