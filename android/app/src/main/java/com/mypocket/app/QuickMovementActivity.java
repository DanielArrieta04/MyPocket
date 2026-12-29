package com.mypocket.app;

import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class QuickMovementActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(QuickMovementPlugin.class);
        registerPlugin(BankAlertsPlugin.class);
        registerPlugin(DeviceAuthPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() == null) {
            openFullForm();
            return;
        }
        getWindow().setFormat(PixelFormat.TRANSLUCENT);
        getBridge().getWebView().setBackgroundColor(Color.TRANSPARENT);
        getWindow().getDecorView().setBackgroundColor(Color.TRANSPARENT);
    }

    @Override
    protected void load() {
        // BridgeActivity applies its full-screen theme before loading the plugins.
        setTheme(R.style.AppTheme_QuickMovement);
        super.load();
    }

    void openFullForm() {
        Intent intent = QuickMovementTile.formIntent(this, MainActivity.class);
        intent.putExtra(QuickMovementPlugin.EXTRA_DRAFT_ID,
            getIntent().getStringExtra(QuickMovementPlugin.EXTRA_DRAFT_ID));
        startActivity(intent);
        finish();
    }
}
