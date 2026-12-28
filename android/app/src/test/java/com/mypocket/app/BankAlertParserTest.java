package com.mypocket.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class BankAlertParserTest {
    @Test
    public void daviviendaSmsParsesConfirmedBreBWithdrawals() {
        assertEquals(new BankAlertParser.Draft("expense", 100000L),
            BankAlertParser.parseDaviviendaTransfer("DAVIVIENDA   Descuento   Transferencia a una llave $100,000, Cta de Ahorros *0000,Hora 14:16,Lugar App Davivienda."));
        assertEquals(new BankAlertParser.Draft("expense", 80000L),
            BankAlertParser.parseDaviviendaTransfer("DAVIVIENDA Descuento Transferencia a una llave $80,000, Cta de Ahorros *0000,Hora 18:50,Lugar App Davivienda."));
        assertNull(BankAlertParser.parseDaviviendaTransfer("Ingreso exitoso a la App Davivienda a las 19:11:12."));
        assertNull(BankAlertParser.parseDaviviendaTransfer("DAVIVIENDA Descuento Transferencia a una llave $100,00, Cta de Ahorros *0000"));
    }

    @Test
    public void nequiPurchaseRequiresConfirmedPaymentAndKeepsMerchantAndCents() {
        assertEquals(new BankAlertParser.Purchase(50939.66, "HIGGSFIELD INC."),
            BankAlertParser.parseNequiPurchase("NEQUI: Pagaste 50.939,66 en HIGGSFIELD INC."));
        assertNull(BankAlertParser.parseNequiPurchase("NEQUI: No te alcanzo para pagar 19.000,00 en DLO*Didi"));
        assertNull(BankAlertParser.parseNequiPurchase("NEQUI: Pagaste 19.000,00"));
        assertNull(BankAlertParser.parseNequiPurchase("Te contamos que el envío de plata por $100 fue exitoso."));
    }

    @Test
    public void nequiOutgoingWithAmountBecomesAnExpense() {
        assertEquals(new BankAlertParser.Draft("expense", 100L),
            BankAlertParser.parse("Envío de plata exitoso",
                "Te contamos que el envío de plata por $100 fue exitoso. Puedes revisar tus movimientos."));
    }

    @Test
    public void nequiOutgoingWithoutAmountRemainsIncomplete() {
        assertEquals(new BankAlertParser.Draft("expense", null),
            BankAlertParser.parse("Tu plata llegó con éxito 💜",
                "Envío exitoso, la plata ya está en el Nequi destino."));
    }

    @Test
    public void nequiBreBAndNuIncomingIncludeAmounts() {
        assertEquals(new BankAlertParser.Draft("income", 1000L),
            BankAlertParser.parse("Te enviaron plata por Bre-B", "Te enviaron $1.000. Entra a tu app y revisa tu saldo."));
        assertEquals(new BankAlertParser.Draft("income", 11000L),
            BankAlertParser.parseNu("Recibiste 11.000,00 en tu cuenta", "Te llegó dinero de Persona de prueba con tu llave."));
    }

    @Test
    public void acceptsBreBTypographyAndShortBodyWithoutGuessingAmounts() {
        assertEquals(new BankAlertParser.Draft("income", 1234.56),
            BankAlertParser.parse("Te enviaron plata por Bre‑B", "Te enviaron $ 1.234,56"));
        assertNull(BankAlertParser.parse("Te enviaron plata por Bre-B", "Revisa tu saldo."));
        assertNull(BankAlertParser.parseNu("Recibiste 100 en tu cuenta", "Movimiento pendiente."));
    }

    @Test
    public void loginDoesNotParseAsMoney() {
        assertNull(BankAlertParser.parse("¡Inició sesión!", "Ingreso exitoso a la App Davivienda a las 19:11:12."));
    }

    @Test
    public void nuIncomingKeepsCentavos() {
        assertEquals(new BankAlertParser.Draft("income", 11773.75),
            BankAlertParser.parseNu("Recibiste 11.773,75 en tu cuenta", "Te llegó dinero de Persona de prueba."));
    }
}
