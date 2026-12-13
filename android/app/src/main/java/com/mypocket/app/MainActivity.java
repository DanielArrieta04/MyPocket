package com.mypocket.app;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SharedReceiptPlugin.class);
        registerPlugin(BankAlertsPlugin.class);
        registerPlugin(QuickMovementPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
