package com.mypocket.app;

import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import androidx.core.content.IntentCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.IOException;
import java.util.List;
import java.util.Collections;
import com.google.android.gms.tasks.Tasks;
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
        if (intent == null || intent.getType() == null) return;
        String type = intent.getType();
        if (!type.startsWith("image/") && !type.equals("application/pdf")) return;
        List<Uri> files;
        if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
            files = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
        } else if (Intent.ACTION_SEND.equals(intent.getAction())) {
            Uri uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            files = uri == null ? Collections.emptyList() : Collections.singletonList(uri);
        } else {
            return;
        }
        intent.setAction(null);
        if (files == null || files.isEmpty()) {
            publish("", type.equals("application/pdf"));
            return;
        }

        executor.execute(() -> {
            for (Uri uri : files) {
                String text = read(uri, type);
                getActivity().runOnUiThread(() -> publish(text, type.equals("application/pdf")));
            }
        });
    }

    private String read(Uri uri, String type) {
        if (!"content".equals(uri.getScheme())) return "";
        var recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        try {
            if (!type.equals("application/pdf")) {
                return Tasks.await(recognizer.process(InputImage.fromFilePath(getContext(), uri))).getText();
            }
            var descriptor = getContext().getContentResolver().openFileDescriptor(uri, "r");
            if (descriptor == null) return "";
            try (descriptor; var pdf = new PdfRenderer(descriptor)) {
                if (pdf.getPageCount() != 1) return "";
                try (var page = pdf.openPage(0)) {
                    double scale = 1800.0 / Math.max(page.getWidth(), page.getHeight());
                    var bitmap = Bitmap.createBitmap(Math.max(1, (int) (page.getWidth() * scale)),
                        Math.max(1, (int) (page.getHeight() * scale)), Bitmap.Config.ARGB_8888);
                    try {
                        bitmap.eraseColor(Color.WHITE);
                        page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                        return Tasks.await(recognizer.process(InputImage.fromBitmap(bitmap, 0))).getText();
                    } finally {
                        bitmap.recycle();
                    }
                }
            }
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            return "";
        } catch (IOException | java.util.concurrent.ExecutionException | RuntimeException error) {
            return "";
        } finally {
            recognizer.close();
        }
    }

    private void publish(String text, boolean pdf) {
        JSObject result = new JSObject();
        result.put("text", text);
        result.put("pdf", pdf);
        notifyListeners("receipt", result, true);
    }
}
