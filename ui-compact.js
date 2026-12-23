// طي البطاقات الطويلة: الخريطة وأيام الأسبوع (عدا اليوم) والإعدادات
const unfolded = new Set();
const FOLDS = [['#juzMapContainer > .juz-card', 'fold2'], ['#scheduleList > .week-day-row:not(.today)', 'fold1'], ['#tab-tools > .card', 'fold1']];
function compactCards() {
  FOLDS.forEach(([sel, cls]) => document.querySelectorAll(sel).forEach((card) => {
    if (card.querySelector(':scope > .fold-btn')) return;
    const key = card.firstElementChild.textContent.trim().slice(0, 40);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'fold-btn';
    const paint = () => {
      const open = unfolded.has(key);
      card.classList.toggle(cls, !open);
      b.textContent = open ? 'إخفاء التفاصيل ▴' : 'عرض التفاصيل ▾';
      b.setAttribute('aria-expanded', open);
    };
    b.onclick = () => { if (!unfolded.delete(key)) unfolded.add(key); paint(); };
    card.appendChild(b); paint();
  }));
}
new MutationObserver(compactCards).observe(document.querySelector('#tab-dashboard').parentElement, { childList: true, subtree: true });
compactCards();
