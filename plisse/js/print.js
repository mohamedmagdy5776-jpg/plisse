// PDF / طباعة: بيفتح صفحة طباعة مرتبة؛ من شاشة الطباعة اختار "حفظ كـ PDF"
export function printSheets(html, title, shop = {}) {
  const box = document.getElementById('printArea');
  const hd = shop.shop || shop.logo ? `<div class="ph">${shop.logo ? `<img src="${shop.logo}" alt="">` : ''}<b>${shop.shop || ''}</b></div>` : '';
  box.innerHTML = `${hd}<h1>${title}</h1>${html}`;
  document.body.classList.add('printing');
  setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('printing'), 500); }, 50);
}
