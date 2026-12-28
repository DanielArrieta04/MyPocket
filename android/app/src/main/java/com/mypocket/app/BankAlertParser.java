package com.mypocket.app;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class BankAlertParser {
    private static final String MONEY = "((?:[0-9]{1,3}(?:\\.[0-9]{3})+|[0-9]+)(?:,[0-9]{2})?)";
    private static final Pattern DIRECT = Pattern.compile("^.+? te envió \\$?\\s*" + MONEY + ",\\s*¡lo mejor!$", Pattern.CASE_INSENSITIVE);
    private static final Pattern BREB = Pattern.compile("^Te enviaron \\$\\s*" + MONEY + "(?:\\.\\s+Entra a tu app y revisa tu saldo)?\\.?$", Pattern.CASE_INSENSITIVE);
    private static final Pattern SENT = Pattern.compile("^Te contamos que el envío de plata por \\$\\s*" + MONEY + " fue exitoso\\..*$", Pattern.CASE_INSENSITIVE);

    private static final Pattern NEQUI_SENT_TITLE = Pattern.compile("^Tu plata llegó con éxito(?:\\s+💜)?$", Pattern.CASE_INSENSITIVE);
    private static final Pattern NEQUI_SENT_BODY = Pattern.compile("^Envío exitoso, la plata ya está en el Nequi destino\\..*$", Pattern.CASE_INSENSITIVE);
    private static final Pattern NU_RECEIVED = Pattern.compile("^Recibiste \\$?\\s*" + MONEY + " en tu cuenta$", Pattern.CASE_INSENSITIVE);
    private static final Pattern NEQUI_PURCHASE = Pattern.compile(
        "^(?:NEQUI:\\s*)?Pagaste \\$?\\s*" + MONEY + " en (.{1,120})$", Pattern.CASE_INSENSITIVE
    );
    private static final Pattern DAVIVIENDA_TRANSFER = Pattern.compile(
        "^DAVIVIENDA Descuento Transferencia a una llave \\$\\s*"
            + "([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)\\s*,\\s*Cta de Ahorros\\b.*$",
        Pattern.CASE_INSENSITIVE
    );

    record Draft(String direction, Number amount) {}
    record Purchase(Number amount, String merchant) {}

    static Purchase parseNequiPurchase(String text) {
        Matcher match = NEQUI_PURCHASE.matcher(text.replaceAll("[\\s\\u00a0\\u202f]+", " ").trim());
        if (!match.matches()) return null;
        Draft draft = withAmount("expense", match.group(1));
        return draft == null ? null : new Purchase(draft.amount(), match.group(2));
    }

    static Draft parseDaviviendaTransfer(String text) {
        Matcher match = DAVIVIENDA_TRANSFER.matcher(text.replaceAll("[\\s\\u00a0\\u202f]+", " ").trim());
        return match.matches() ? withAmount("expense", match.group(1).replace(",", "")) : null;
    }

    static Draft parseNu(String title, String message) {
        title = normalize(title);
        Matcher match = NU_RECEIVED.matcher(title);
        if (!match.matches() || !normalize(message).regionMatches(true, 0, "Te llegó dinero de ", 0, "Te llegó dinero de ".length())) return null;
        return withAmount("income", match.group(1));
    }

    static Draft parse(String title, String message) {
        title = normalize(title);
        String body = message.replaceAll("[\\s\\u00a0\\u202f]+", " ").trim();
        if (NEQUI_SENT_TITLE.matcher(title).matches() && NEQUI_SENT_BODY.matcher(body).matches()) {
            return new Draft("expense", null);
        }
        Pattern pattern;
        String direction = "income";
        if (title.equalsIgnoreCase("Envío")) {
            pattern = DIRECT;
        } else if (isBrebReceipt(title)) {
            pattern = BREB;
        } else if (title.equalsIgnoreCase("Envío de plata exitoso")) {
            pattern = SENT;
            direction = "expense";
        } else {
            return null;
        }
        Matcher match = pattern.matcher(body);
        if (!match.matches()) return null;
        return withAmount(direction, match.group(1));
    }

    static boolean isBrebReceipt(String title) {
        return normalize(title).replace('–', '-').replace('‑', '-')
            .replace("Bre B", "Bre-B").equalsIgnoreCase("Te enviaron plata por Bre-B");
    }

    private static String normalize(String text) {
        return text.replaceAll("[\\s\\u00a0\\u202f]+", " ").trim();
    }

    private static Draft withAmount(String direction, String value) {
        String[] parts = value.replace(".", "").split(",");
        try {
            long amount = Long.parseLong(parts[0]);
            int cents = parts.length == 2 ? Integer.parseInt(parts[1]) : 0;
            if ((amount == 0 && cents == 0) || amount > 90_071_992_547_408L) return null;
            if (cents == 0) return new Draft(direction, amount);
            return new Draft(direction, amount + cents / 100.0);
        } catch (NumberFormatException invalid) {
            return null;
        }
    }
}
