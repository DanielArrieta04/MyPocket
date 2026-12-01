package com.mypocket.app;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class BankAlertParser {
    private static final String MONEY = "((?:[0-9]{1,3}(?:\\.[0-9]{3})+|[0-9]+)(?:,[0-9]{2})?)";
    private static final Pattern DIRECT = Pattern.compile("^.+? te envió \\$?\\s*" + MONEY + ",\\s*¡lo mejor!$", Pattern.CASE_INSENSITIVE);
    private static final Pattern BREB = Pattern.compile("^Te enviaron \\$\\s*" + MONEY + "\\.\\s+Entra a tu app y revisa tu saldo\\.?$", Pattern.CASE_INSENSITIVE);
    private static final Pattern SENT = Pattern.compile("^Te contamos que el envío de plata por \\$\\s*" + MONEY + " fue exitoso\\..*$", Pattern.CASE_INSENSITIVE);

    private static final Pattern NEQUI_SENT_TITLE = Pattern.compile("^Tu plata llegó con éxito(?:\\s+💜)?$", Pattern.CASE_INSENSITIVE);
    private static final Pattern NEQUI_SENT_BODY = Pattern.compile("^Envío exitoso, la plata ya está en el Nequi destino\\..*$", Pattern.CASE_INSENSITIVE);

    record Draft(String direction, Long amount) {}

    static Draft parse(String title, String message) {
        String body = message.replaceAll("[\\s\\u00a0\\u202f]+", " ").trim();
        if (NEQUI_SENT_TITLE.matcher(title).matches() && NEQUI_SENT_BODY.matcher(body).matches()) {
            return new Draft("expense", null);
        }
        Pattern pattern;
        String direction = "income";
        if (title.equalsIgnoreCase("Envío")) {
            pattern = DIRECT;
        } else if (title.equalsIgnoreCase("Te enviaron plata por Bre-B")) {
            pattern = BREB;
        } else if (title.equalsIgnoreCase("Envío de plata exitoso")) {
            pattern = SENT;
            direction = "expense";
        } else {
            return null;
        }
        Matcher match = pattern.matcher(body);
        if (!match.matches()) return null;
        String[] parts = match.group(1).replace(".", "").split(",");
        if (parts.length == 2 && !parts[1].equals("00")) return null;
        try {
            long amount = Long.parseLong(parts[0]);
            return amount > 0 && amount <= 9_007_199_254_740_991L ? new Draft(direction, amount) : null;
        } catch (NumberFormatException invalid) {
            return null;
        }
    }
}
