package com.mypocket.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class BankAlertUpdateReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            BankAlertListener.requestRebindIfNeeded(context);
        }
    }
}
