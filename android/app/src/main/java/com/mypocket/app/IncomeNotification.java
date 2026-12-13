package com.mypocket.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.text.NumberFormat;
import java.util.Locale;

final class IncomeNotification {
    private static final String CHANNEL = "bank-income";
    private static final int NOTIFICATION_ID = 1;

    private IncomeNotification() {}

    static void show(Context context, String draftId, String bank, Number amount, long postedAt) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(new NotificationChannel(
                CHANNEL, context.getString(R.string.bank_income_channel), NotificationManager.IMPORTANCE_HIGH
            ));
        }

        Intent intent = QuickMovementTile.formIntent(context, QuickMovementActivity.class)
            .setData(new Uri.Builder().scheme("mypocket").authority("bank-draft").appendPath(draftId).build())
            .putExtra(QuickMovementPlugin.EXTRA_DRAFT_ID, draftId);
        PendingIntent review = PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
        NumberFormat formatter = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-CO"));
        if (amount instanceof Long) formatter.setMinimumFractionDigits(0);
        String title = context.getString(R.string.bank_income_title, formatter.format(amount), bank);
        Notification publicVersion = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_register_movement)
            .setContentTitle(context.getString(R.string.bank_income_private))
            .build();
        Notification notification = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_register_movement)
            .setContentTitle(title)
            .setContentText(context.getString(R.string.bank_income_message))
            .setContentIntent(review)
            .addAction(R.drawable.ic_register_movement, context.getString(R.string.bank_income_review), review)
            .setWhen(postedAt)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(publicVersion)
            .setOnlyAlertOnce(true)
            .build();
        try {
            manager.notify(draftId, NOTIFICATION_ID, notification);
        } catch (SecurityException ignored) {
            // The draft remains available if notification permission was revoked.
        }
    }

    static void cancel(Context context, String draftId) {
        context.getSystemService(NotificationManager.class).cancel(draftId, NOTIFICATION_ID);
    }
}
