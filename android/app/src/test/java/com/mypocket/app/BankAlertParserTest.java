package com.mypocket.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class BankAlertParserTest {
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
    public void loginDoesNotParseAsMoney() {
        assertNull(BankAlertParser.parse("¡Inició sesión!", "Ingreso exitoso a la App Davivienda a las 19:11:12."));
    }
}
