const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const rs = (n) => Number(n || 0).toFixed(2);
const now = () => new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' });
const row = (a, b, cls = '') => `<tr class="${cls}"><td>${a}</td><td class="r">${b}</td></tr>`;

// Prints only the slip, from a hidden frame, so the app screen never gets into the paper
function print(body) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentWindow.document;
  doc.open();
  doc.write(`<!DOCTYPE html><meta charset="utf-8"><style>
    @page { size: 80mm auto; margin: 0 }
    body { width: 72mm; margin: 0 auto; padding: 3mm 0 8mm; font: 12px/1.35 Arial, sans-serif; color: #000 }
    h1 { font-size: 17px; margin: 0 } .c { text-align: center } .r { text-align: right; white-space: nowrap }
    hr { border: 0; border-top: 1px dashed #000; margin: 6px 0 }
    table { width: 100%; border-collapse: collapse } td { padding: 2px 0; vertical-align: top }
    .big { font-size: 22px; font-weight: bold } .b td { font-weight: bold; font-size: 16px }
    .kot td { font-size: 16px; font-weight: bold; padding: 5px 0; border-bottom: 1px dotted #000 }
    .kot small { display: block; font-size: 12px; font-weight: normal }
    .note { display: block; border: 1px solid #000; padding: 2px 4px; font-size: 13px }
  </style>${body}`);
  doc.close();
  setTimeout(() => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 60000);
  }, 200);
}

export function printKot(order, station = 'ALL') {
  const items = (order.items || []).filter((i) => (station === 'ALL' || i.station === station) && !['CANCELLED', 'REJECTED'].includes(i.status));
  if (!items.length) return false;
  const rows = items.map((i) => {
    const extra = [i.variant?.name, ...(i.addons || []).map((a) => `+ ${a.name}`)].filter(Boolean).join(', ');
    return `<tr><td style="width:12mm">${esc(i.qty)} ×</td><td>${esc(i.name)}${extra ? `<small>${esc(extra)}</small>` : ''}${i.note ? `<span class="note">NOTE: ${esc(i.note)}</span>` : ''}</td></tr>`;
  }).join('');
  print(`<div class="c"><b>KITCHEN ORDER (KOT)</b><div class="big">TABLE ${esc(order.tableId?.name || '-')}</div>
    Order ${esc(order.orderNo)} · ${esc(station)}<br>${now()}</div><hr><table class="kot">${rows}</table>
    <p class="c"><b>Total plates: ${items.reduce((s, i) => s + i.qty, 0)}</b></p>`);
  return true;
}

export function printBill(b) {
  const items = b.items.map((i) => row(`${esc(i.name)}<br>${i.qty} × ${rs(i.price)}`, rs(i.qty * i.price))).join('');
  print(`<div class="c"><h1>${esc(b.hotel.name)}</h1>${b.duplicate ? '<b>DUPLICATE COPY</b><br>' : ''}${esc(b.hotel.address)}${b.hotel.gstin ? `<br>GSTIN: ${esc(b.hotel.gstin)}` : ''}</div><hr>
    <table>${row(`Bill: ${esc(b.invoiceNo)}`, `Table ${esc(b.table)}`)}${row(now(), '')}</table><hr>
    <table>${items}</table><hr><table>
    ${row('Subtotal', rs(b.subtotal))}${row('CGST', rs(b.cgst))}${row('SGST', rs(b.sgst))}
    ${b.serviceCharge ? row('Service charge', rs(b.serviceCharge)) : ''}${b.discount ? row('Discount', `-${rs(b.discount)}`) : ''}
    ${row('TOTAL ₹', rs(b.total), 'b')}${b.paid ? row('Paid', rs(b.paid)) + row('Balance ₹', rs(b.due), 'b') : ''}
    </table><hr><p class="c">${esc(b.hotel.footer)}</p>`);
}

export const billText = (b) => [
  `*${b.hotel.name}*`, `Bill ${b.invoiceNo} · Table ${b.table}`, '',
  ...b.items.map((i) => `${i.qty} × ${i.name} = ₹${rs(i.qty * i.price)}`), '',
  `Subtotal: ₹${rs(b.subtotal)}`, `CGST + SGST: ₹${rs(b.cgst + b.sgst)}`,
  ...(b.serviceCharge ? [`Service charge: ₹${rs(b.serviceCharge)}`] : []),
  ...(b.discount ? [`Discount: -₹${rs(b.discount)}`] : []),
  `*Total: ₹${rs(b.total)}*`, '', b.hotel.footer,
].join('\n');
