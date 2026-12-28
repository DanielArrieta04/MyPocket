import { parseReceipt } from './shared-receipt.service';

describe('parseReceipt', () => {
  it('reads a received Nequi transfer when OCR interleaves the QR caption and screen heading', () => {
    const text = [
      '10:03 9 .',
      'De',
      'Detalle del movimiento',
      'Envío Recibido',
      'Persona de prueba',
      '¿Cuánto?',
      '¡Escanea este QR con Nequi para verificar tu',
      'envío al',
      'instante!',
      '$40.000,00',
      'Fecha',
      'Referencia',
      '00',
    ].join('\n');

    expect(parseReceipt(text)).toMatchObject({
      amount: 40000,
      date: '',
      description: 'Persona de prueba',
      type: 'income',
    });
  });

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

  it.each([
    ['Nequi QR', 'Pago realizado\nValor\nde\nventa\n$ 374 . 555 ,\n00\nReferencia\nM123', 374555],
    ['Nequi envío recibido', 'Envío recibido\n¿Cuánto?\n$ 35.000,00\nFecha\n30/11/2026', 35000],
    ['Nu compra', 'Nu\nPagaste $10 . 100 , 25 en Spotify\n4xMil\n$ 40,40', 10100.25],
    ['Nu abono', 'Nu\nRecibiste 11 000,75 en tu cuenta\nBre-B', 11000.75],
    ['Davivienda', 'Davivienda\nTransferencia exitosa\nUsted envió\n$100,00\na la llave Nequi S.A.', 100],
    ['Bancolombia', 'Bancolombia\nTransferiste\nCOP\n120 . 000\nCuenta destino\n123456', 120000],
    ['Bre-B', 'Bre-B\nValor de la transferencia\n$ 45.000', 45000],
    ['COP sin etiqueta', 'Comprobante\nCOP 120.000', 120000],
  ] as const)('normalizes %s to a numeric COP value', (_bank, text, amount) => {
    expect(parseReceipt(text).amount).toBe(amount);
  });

  it('does not turn account data, unknown totals, or zero into an amount', () => {
    expect(parseReceipt('Comprobante\nSaldo disponible\n$45.000').amount).toBeNull();
    expect(parseReceipt('Total\nReferencia\n$45.000').amount).toBeNull();
    expect(parseReceipt('Total $0,00').amount).toBeNull();
  });

  it('leaves ambiguous totals and impossible dates blank and never rounds centavos', () => {
    expect(parseReceipt('Pago QR\n$35.000\n$40.000\nFecha 31/11/2026')).toMatchObject({ amount: null, date: '' });
    expect(parseReceipt('Pago Tarjeta Nequi\n¿Cuánto? $50.939,66')).toMatchObject({
      amount: 50939.66,
      fractional: true,
    });
  });
});
