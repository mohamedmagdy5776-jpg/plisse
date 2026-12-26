// PDF / طباعة: بيفتح صفحة طباعة مرتبة؛ من شاشة الطباعة اختار "حفظ كـ PDF"
export function printSheets(html, title) {
  const box = document.getElementById('printArea');
  box.innerHTML = `<h1>${title}</h1>${html}`;
  document.body.classList.add('printing');
  setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('printing'), 500); }, 50);
}
