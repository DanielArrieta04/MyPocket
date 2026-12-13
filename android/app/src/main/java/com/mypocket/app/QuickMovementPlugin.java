package com.mypocket.app;

import android.content.Intent;
import android.widget.Toast;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "QuickMovement")
public class QuickMovementPlugin extends Plugin {
    static final String EXTRA_DRAFT_ID = "bankDraftId";
    private static boolean refreshPending;
    private Intent deliveredIntent;

    @Override
    public void load() {
        receive(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        receive(intent);
    }

    @Override
    protected void handleOnResume() {
        if (!(getActivity() instanceof MainActivity) || !refreshPending) return;
        refreshPending = false;
        notifyListeners("refreshLedger", new JSObject(), true);
    }

    @PluginMethod
    public void finishWindow(PluginCall call) {
        if (!(getActivity() instanceof QuickMovementActivity)) {
            call.reject("El formulario flotante no está abierto.");
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (Boolean.TRUE.equals(call.getBoolean("saved"))) {
                refreshPending = true;
                Toast.makeText(getContext(), R.string.quick_movement_saved, Toast.LENGTH_SHORT).show();
            }
            call.resolve();
            getActivity().finish();
        });
    }

    @PluginMethod
    public void openFullForm(PluginCall call) {
        if (!(getActivity() instanceof QuickMovementActivity activity)) {
            call.reject("El formulario flotante no está abierto.");
            return;
        }
        activity.runOnUiThread(() -> {
            call.resolve();
            activity.openFullForm();
        });
    }

    private void receive(Intent intent) {
        if (intent == null || !QuickMovementTile.ACTION_REGISTER_MOVEMENT.equals(intent.getAction())) return;
        if (intent == deliveredIntent) return;
        deliveredIntent = intent;
        boolean floating = getActivity() instanceof QuickMovementActivity;
        if (floating) {
            getActivity().setIntent(intent);
        } else {
            intent.setAction(null);
        }
        JSObject data = new JSObject();
        data.put("floating", floating);
        data.put("draftId", intent.getStringExtra(EXTRA_DRAFT_ID));
        notifyListeners("openMovement", data, true);
    }
}
