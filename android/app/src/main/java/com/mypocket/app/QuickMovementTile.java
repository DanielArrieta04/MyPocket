package com.mypocket.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.TileService;

public class QuickMovementTile extends TileService {
    static final String ACTION_REGISTER_MOVEMENT = "com.mypocket.app.REGISTER_MOVEMENT";

    @Override
    public void onClick() {
        super.onClick();
        unlockAndRun(this::openMovement);
    }

    private void openMovement() {
        try {
            launchForm(QuickMovementActivity.class);
        } catch (SecurityException | IllegalStateException error) {
            launchForm(MainActivity.class);
        }
    }

    private void launchForm(Class<?> activity) {
        Intent intent = formIntent(this, activity);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE));
        } else {
            startActivityAndCollapse(intent);
        }
    }

    static Intent formIntent(Context context, Class<?> activity) {
        return new Intent(context, activity)
            .setAction(ACTION_REGISTER_MOVEMENT)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }
}
