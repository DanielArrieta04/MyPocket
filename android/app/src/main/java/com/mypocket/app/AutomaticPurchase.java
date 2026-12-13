package com.mypocket.app;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteException;
import android.net.Uri;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

public class AutomaticPurchase extends BroadcastReceiver {
    static final String LEDGER_CHANGE = "automatic-purchase-change";
    private static final long DUPLICATE_WINDOW = 120_000;
    private static final int NOTIFICATION_ID = 2;

    static boolean save(Context context, String id, BankAlertParser.Purchase purchase, long postedAt) {
        String date = isoDate(postedAt);
        long cents = Math.round(purchase.amount().doubleValue() * 100);
        try (SQLiteDatabase db = open(context);
             var insert = db.compileStatement("""
                 INSERT INTO transactions
                     (id, account_id, type, amount, date, description, source, external_id, created_at)
                 SELECT ?, a.id, 'expense', ?, ?, ?, 'bank', ?, ?
                 FROM accounts a WHERE lower(trim(a.name)) = 'nequi'
                   AND (SELECT COUNT(*) FROM accounts WHERE lower(trim(name)) = 'nequi') = 1
                   AND NOT EXISTS (
                     SELECT 1 FROM transactions t WHERE t.account_id = a.id AND t.type = 'expense'
                       AND ROUND(t.amount * 100) = ? AND t.date BETWEEN ? AND ?
                   )
                 """)) {
            insert.bindString(1, id);
            insert.bindDouble(2, purchase.amount().doubleValue());
            insert.bindString(3, date);
            insert.bindString(4, purchase.merchant());
            insert.bindString(5, id);
            insert.bindString(6, date);
            insert.bindLong(7, cents);
            insert.bindString(8, isoDate(postedAt - DUPLICATE_WINDOW));
            insert.bindString(9, isoDate(postedAt + DUPLICATE_WINDOW));
            if (insert.executeInsert() == -1) return false;
        } catch (SQLiteException error) {
            Log.w("AutomaticPurchase", "Purchase left for manual review", error);
            return false;
        }

        signalChange(context);
        showUndo(context, id, purchase, date);
        return true;
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        Uri data = intent.getData();
        String id = data == null ? null : data.getLastPathSegment();
        String date = intent.getStringExtra("date");
        String merchant = intent.getStringExtra("merchant");
        if (id == null || date == null || merchant == null) return;
        long cents = intent.getLongExtra("cents", 0);
        try (SQLiteDatabase db = open(context);
             var delete = db.compileStatement("""
                 DELETE FROM transactions WHERE id = ? AND external_id = id
                   AND source = 'bank' AND type = 'expense' AND date = ? AND created_at = date
                   AND description = ? AND ROUND(amount * 100) = ? AND category_id IS NULL
                   AND transfer_id IS NULL AND account_id IN (
                     SELECT id FROM accounts WHERE lower(trim(name)) = 'nequi'
                   )
                 """)) {
            delete.bindString(1, id);
            delete.bindString(2, date);
            delete.bindString(3, merchant);
            delete.bindLong(4, cents);
            if (delete.executeUpdateDelete() != 0) signalChange(context);
        } catch (SQLiteException error) {
            Log.w("AutomaticPurchase", "Could not undo purchase", error);
            return;
        }
        context.getSystemService(NotificationManager.class).cancel(id, NOTIFICATION_ID);
    }

    private static SQLiteDatabase open(Context context) {
        return SQLiteDatabase.openDatabase(
            context.getDatabasePath("mypocketSQLite.db").getPath(), null, SQLiteDatabase.OPEN_READWRITE
        );
    }

    private static void signalChange(Context context) {
        BankAlertListener.prefs(context).edit().putString(LEDGER_CHANGE, java.util.UUID.randomUUID().toString()).apply();
    }

    private static String isoDate(long millis) {
        SimpleDateFormat formatter = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT);
        formatter.setTimeZone(TimeZone.getTimeZone("UTC"));
        return formatter.format(new Date(millis));
    }

    private static void showUndo(Context context, String id, BankAlertParser.Purchase purchase, String date) {
        Intent intent = new Intent(context, AutomaticPurchase.class)
            .setData(new Uri.Builder().scheme("mypocket").authority("undo-purchase").appendPath(id).build())
            .putExtra("date", date)
            .putExtra("merchant", purchase.merchant())
            .putExtra("cents", Math.round(purchase.amount().doubleValue() * 100));
        PendingIntent undo = PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
        NumberFormat formatter = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-CO"));
        if (purchase.amount() instanceof Long) formatter.setMinimumFractionDigits(0);
        NotificationCompat.Builder notification = new NotificationCompat.Builder(context, "automatic-purchases")
            .setSmallIcon(R.drawable.ic_register_movement)
            .setContentTitle(context.getString(R.string.automatic_purchase_title, formatter.format(purchase.amount())))
            .setContentText(purchase.merchant())
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .addAction(R.drawable.ic_register_movement, context.getString(R.string.automatic_purchase_undo), undo);
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                manager.createNotificationChannel(new android.app.NotificationChannel(
                    "automatic-purchases", context.getString(R.string.automatic_purchase_channel),
                    NotificationManager.IMPORTANCE_DEFAULT
                ));
            }
            manager.notify(id, NOTIFICATION_ID, notification.build());
        } catch (SecurityException ignored) {
            // The saved purchase is available in Historial without notification permission.
        }
    }
}
