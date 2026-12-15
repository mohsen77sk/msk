export const SALE_RECEIPT_PRINT_STYLES = `
  @page {
    size: 80mm auto;
    margin: 0;
  }

  html,
  body {
    width: 80mm;
    margin: 0;
    padding: 0;
    color: #000;
    background: #fff;
    font-family: system-ui;
    font-size: 11px;
    line-height: 1.45;
  }

  * {
    box-sizing: border-box;
  }

  .sale-receipt-print {
    width: 80mm;
    padding: 2mm 4mm 4mm 10mm;
    color: #000;
    background: #fff;
    font-family: system-ui;
  }

  .sale-receipt-print--rtl {
    direction: rtl;
    text-align: right;
  }

  .sale-receipt-print__header {
    text-align: center;
  }

  .sale-receipt-print__logo {
    display: block;
    max-width: 38mm;
    max-height: 20mm;
    margin: 0 auto 2.5mm;
    object-fit: contain;
  }

  .sale-receipt-print__store {
    font-size: 15px;
    font-weight: 700;
  }

  .sale-receipt-print__separator {
    border-top: 1px dashed #000;
    margin: 3mm 0;
  }

  .sale-receipt-print__section {
    display: grid;
    gap: 1mm;
  }

  .sale-receipt-print__section-title {
    font-weight: 700;
  }

  .sale-receipt-print__row {
    display: flex;
    justify-content: space-between;
    gap: 3mm;
    margin: 1mm 0;
  }

  .sale-receipt-print__label {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .sale-receipt-print__value {
    flex: none;
    max-width: 48mm;
    text-align: left;
    overflow-wrap: anywhere;
  }

  .sale-receipt-print__items {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }

  .sale-receipt-print__items th,
  .sale-receipt-print__items td {
    padding: 1.4mm 0.8mm;
    border-bottom: 1px dashed #999;
    vertical-align: top;
  }

  .sale-receipt-print__items tbody tr:last-child td {
    border-bottom: 0;
  }

  .sale-receipt-print__items th {
    font-weight: 700;
    text-align: right;
  }

  .sale-receipt-print__items th:first-child,
  .sale-receipt-print__items td:first-child {
    width: 40%;
  }

  .sale-receipt-print__items th:nth-child(2),
  .sale-receipt-print__items td:nth-child(2) {
    width: 22%;
  }

  .sale-receipt-print__items th:nth-child(3),
  .sale-receipt-print__items td:nth-child(3) {
    width: 16%;
  }

  .sale-receipt-print__items th:nth-child(4),
  .sale-receipt-print__items td:nth-child(4) {
    width: 22%;
  }

  .sale-receipt-print__items th:not(:first-child),
  .sale-receipt-print__items td:not(:first-child) {
    text-align: left;
  }

  .sale-receipt-print__product {
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .sale-receipt-print__note {
    font-size: 10px;
    font-weight: 400;
  }

  .sale-receipt-print__totals {
    display: grid;
    gap: 0.5mm;
  }

  .sale-receipt-print__total {
    padding-top: 1mm;
    font-size: 13px;
    font-weight: 700;
  }

  .sale-receipt-print__footer {
    margin-top: 4mm;
    white-space: pre-line;
    unicode-bidi: plaintext;
    text-align: right;
    overflow-wrap: anywhere;
    max-width: 100%;
  }

  @media print {
    html,
    body {
      width: 80mm;
      margin: 0;
      padding: 0;
    }

    body * {
      visibility: hidden;
    }

    .sale-receipt-print,
    .sale-receipt-print * {
      visibility: visible;
    }

    .sale-receipt-print {
      position: absolute;
      inset-block-start: 0;
      inset-inline-start: 0;
      width: 80mm;
    }
  }
`;
