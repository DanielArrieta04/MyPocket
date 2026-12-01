package com.mypocket.app;

import android.content.Intent;
import android.net.Uri;
import androidx.core.content.IntentCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.IOException;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "SharedReceipt")
public class SharedReceiptPlugin extends Plugin {
    private final java.util.concurrent.ExecutorService executor = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        receive(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        receive(intent);
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
    }

    private void receive(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction()) ||
            intent.getType() == null || !intent.getType().startsWith("image/")) return;

        Uri uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
        intent.setAction(null);
        if (uri == null || !"content".equals(uri.getScheme())) {
            publish("");
            return;
        }

        executor.execute(() -> {
            try {
                var image = InputImage.fromFilePath(getContext(), uri);
                var recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
                recognizer.process(image)
                    .addOnSuccessListener(result -> publish(result.getText()))
                    .addOnFailureListener(error -> publish(""))
                    .addOnCompleteListener(task -> recognizer.close());
            } catch (IOException | RuntimeException error) {
                getActivity().runOnUiThread(() -> publish(""));
            }
        });
    }

    private void publish(String text) {
        JSObject result = new JSObject();
        result.put("text", text);
        notifyListeners("receipt", result, true);
    }
}
