import { parseReceipt } from './shared-receipt.service';

describe('parseReceipt', () => {
  it('prefills the Davivienda outgoing receipt without assuming ownership of the receiving account', () => {
    expect(
      parseReceipt(
        'DAVIVIENDA\nMartes 1 diciembre, 2026 - 10:07 p. m.\nTransferencia exitosa\nUsted envió\n$100,00\na la llave Nequi S.A. CF 3000000000\nde Persona de prueba',
      ),
    ).toMatchObject({
      bank: 'Davivienda',
      destinationBank: 'Nequi',
      amount: 100,
      date: '2026-12-01',
      time: '22:07:00',
      description: 'Persona de prueba',
      type: 'expense',
    });
  });
  it('reads the time of a Nequi transfer from its receipt', () => {
    expect(
      parseReceipt(
        'Envío Realizado\nPara\nPersona de prueba\n¿Cuánto?\n$ 10,00\nFecha\n29 de noviembre de 2026 a las 12:22 a. m.',
      ),
    ).toMatchObject({
      amount: 10,
      date: '2026-11-29',
      time: '00:22:00',
      type: 'expense',
    });
  });
  it('recovers a decimal comma read as a dot without changing digits', () => {
    expect(parseReceipt('Envío recibido\n¿Cuánto?\n$ 35.000.00')).toMatchObject({
      amount: 35000,
      fractional: false,
      type: 'income',
    });
    expect(parseReceipt('Pago realizado\nValor de venta\n$ 35.000.66')).toMatchObject({
      amount: 35000.66,
      fractional: true,
    });
    expect(parseReceipt('Pago realizado\nValor de venta\n$ 35.00.000').amount).toBeNull();
  });

  it('reads a card receipt with a Colombian amount', () => {
    expect(
      parseReceipt(
        'Pago Tarjeta Nequi\n¿Cuánto?\n$ 35.000,00\n¿A dónde llegó la plata?\nComercio de prueba\nFecha\n30 de noviembre de 2026',
      ),
    ).toEqual({
      amount: 35000,
      fractional: false,
      date: '2026-11-30',
      description: 'Comercio de prueba',
      type: 'expense',
    });
  });

  it('uses the total on a QR payment that also lists a subtotal and tip', () => {
    expect(
      parseReceipt(
        'Pago por QR\nValor de la compra $35.000\nPropina $5.000\nTotal pagado: $40.000\nComercio: Tienda de prueba\nFecha: 30/11/2026',
      ),
    ).toEqual({
      amount: 40000,
      fractional: false,
      date: '2026-11-30',
      description: 'Tienda de prueba',
      type: 'expense',
    });
  });

  it('reads the sale amount and recipient on the Nequi QR receipt', () => {
    const qr =
      'Pago realizado\nPara\nComercio de prueba\nLlave\n0012345678\nBanco destino\nBancolombia\nFecha\n28 de noviembre de 2026 a las 01:34 p. m.\nValor de venta\n$ 374.555,00\nReferencia\nM12345678';
    expect(parseReceipt(qr)).toEqual({
      amount: 374555,
      fractional: false,
      date: '2026-11-28',
      time: '13:34:00',
      description: 'Comercio de prueba',
      type: 'expense',
    });
    expect(parseReceipt(qr + '\nPropina\n$ 5.000').amount).toBeNull();
  });

  it('reads a QR amount when recognition splits the label, currency, and cents', () => {
    expect(parseReceipt('Pago realizado\nValor de\nventa\n$\n374 555\n,00').amount).toBe(374555);
    expect(parseReceipt('Pago realizado\nValor de venta S 374.555\n,66')).toMatchObject({
      amount: 374555.66,
      fractional: true,
    });
  });

  it('reads the currency amount across one stray OCR line without crossing a reference', () => {
    expect(parseReceipt('Pago realizado\nValor de venta\nVIGILADO\n$374.555,00\nReferencia\nM123').amount).toBe(374555);
    expect(parseReceipt('Pago realizado\nValor de venta\nReferencia\n$374.555,00').amount).toBeNull();
  });

  it('reads a received transfer and tolerates amount spacing from OCR', () => {
    expect(
      parseReceipt('Envío recibido\nDe\nPersona de prueba\nMonto recibido COP $ 450 . 000 , 00\nFecha\n28-11-2026'),
    ).toEqual({
      amount: 450000,
      fractional: false,
      date: '2026-11-28',
      description: 'Persona de prueba',
      type: 'income',
    });
  });

  it('leaves ambiguous totals and impossible dates blank and never rounds centavos', () => {
    expect(parseReceipt('Pago QR\n$35.000\n$40.000\nFecha 31/11/2026')).toMatchObject({ amount: null, date: '' });
    expect(parseReceipt('Pago Tarjeta Nequi\n¿Cuánto? $50.939,66')).toMatchObject({
      amount: 50939.66,
      fractional: true,
    });
  });
});
