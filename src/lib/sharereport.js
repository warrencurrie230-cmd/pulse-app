// Saving a session report: print it (your phone's print screen can save it as a PDF), or share it as a file.
import { Platform } from 'react-native';
import { reportHtml, reportParts } from './sessionreport';

const fileName = r => `Pulse report ${r.title.replace(/[^\w\d ]+/g, ' ').replace(/\s+/g, ' ').trim()}.html`;

// Print just the report: it's added to the page for printing only, then removed.
export function printReport(r, who) {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.print) return false;
  const { css, body } = reportParts(r, who);
  const style = document.createElement('style');
  style.textContent = `@media screen{#pulse-print{display:none}}@media print{body>*:not(#pulse-print){display:none!important}#pulse-print{display:block}html,body{height:auto!important;overflow:visible!important}}${css}`;
  const root = document.createElement('div');
  root.id = 'pulse-print'; root.innerHTML = body;
  document.head.appendChild(style); document.body.appendChild(root);
  const done = () => { root.remove(); style.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 50);
  setTimeout(done, 120000);
  return true;
}

// Share the report as a file (WhatsApp, email, Files…), or download it where sharing files isn't possible.
export async function shareReport(r, who) {
  if (Platform.OS !== 'web') return false;
  const html = reportHtml(r, who), name = fileName(r);
  const file = typeof File !== 'undefined' ? new File([html], name, { type: 'text/html' }) : null;
  if (file && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: r.title }); return true; } catch (e) { if (e?.name === 'AbortError') return true; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
