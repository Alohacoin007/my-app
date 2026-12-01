// Alpexa — 운영 알림 메일의 내용 (2026-12-01 사장님 "신규가입자 알림 출금 입금 알림을 … 으로 보내").
// 순수 함수만 · 외부 의존 0 — Edge(index.ts)와 테스트(tests/ops-notify.test.js)가 같이 쓴다.
// 손님에게 가는 메일이 아니다: 받는 사람은 운영자 한 명. 손님 화면·신청 흐름은 이 알림을 모른다.
// 넣지 않는 것: 출금 계좌/지갑 주소(은행 정보를 메일함에 남기지 않는다 — 백오피스에서 본다) · 잔고.

export const KINDS = ['signup', 'deposit', 'withdraw'];

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// 제목은 한 줄 — 줄바꿈·제어문자를 지워 메일 헤더에 끼어들 수 없게 한다.
export function oneLine(s, max) {
  return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 80);
}
export function money(v) {
  const n = Number(v);
  if (!isFinite(n)) return '—';
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
// 라스베가스 시간으로 적는다 (운영 기준 시간대).
export function vegas(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (isNaN(d)) return '';
  return d.toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) + ' (Las Vegas)';
}

// payload → { subject, html, key } · 모르는 kind 나 빈 id 는 null (보내지 않는다).
export function build(p) {
  const kind = String((p && p.kind) || '');
  if (!KINDS.includes(kind)) return null;
  const id = oneLine(p.id, 80);
  if (!id) return null;
  const who = oneLine(p.name, 60) || '(no name)', cust = oneLine(p.cust_id, 30);
  let subject, rows;
  if (kind === 'signup') {
    subject = `New signup · ${who}${cust ? ' · ' + cust : ''}`;
    rows = [['Name', who], ['Customer', cust], ['Email', oneLine(p.email, 120)], ['Country', oneLine(p.country, 60)], ['When', vegas(p.at)]];
  } else {
    const label = kind === 'deposit' ? 'Deposit request' : 'Withdrawal request';
    subject = `${label} · ${money(p.amount)} · ${who}${cust ? ' · ' + cust : ''}`;
    rows = [['Amount', money(p.amount) + (p.asset ? ' ' + oneLine(p.asset, 12) : '')], ['Name', who], ['Customer', cust], ['Account', oneLine(p.acct_no, 30) + (p.server ? ' · ' + oneLine(p.server, 12) : '')],
      ['Method', oneLine(p.network, 40)], ['Status', 'Pending — approve or reject in the back office'], ['When', vegas(p.at)]];
  }
  const body = rows.filter((r) => r[1]).map((r) => `<tr><td style="padding:8px 16px 8px 0;color:#6b7280;font-size:14px;white-space:nowrap;vertical-align:top">${esc(r[0])}</td><td style="padding:8px 0;font-size:15px;color:#111827">${esc(r[1])}</td></tr>`).join('');
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f3f4f6;font-family:-apple-system,Segoe UI,Roboto,sans-serif"><div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:24px">`
    + `<div style="font-size:12px;letter-spacing:1px;color:#6b7280;text-transform:uppercase">Alpexa-FX · internal</div>`
    + `<h1 style="margin:8px 0 16px;font-size:20px;color:#111827">${esc(subject)}</h1><table style="border-collapse:collapse">${body}</table>`
    + `<p style="margin:20px 0 0"><a href="https://alpexa-sports.com/manager-mobile.html" style="color:#2563eb;font-size:15px">Open the back office</a></p>`
    + `<p style="margin:16px 0 0;font-size:12px;color:#9ca3af">Internal notification. The customer is not copied.</p></div></body></html>`;
  return { subject: oneLine(subject, 150), html, key: 'ops-' + kind + '-' + id.replace(/[^A-Za-z0-9_.-]/g, '_') };
}
