async function loadAudit() {
  const rows = await api('/audit-logs?limit=150');
  $('#audit-content').innerHTML = rows.length
    ? `<table><thead><tr><th>Data</th><th>Administrador</th><th>Ação</th><th>Rota</th><th>Resultado</th><th>IP</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${new Date(r.created_at).toLocaleString('pt-BR')}</td><td>${esc(r.admin_email)}</td><td>${esc(r.action)}</td><td>${esc(r.route)}</td><td>${r.status_code}</td><td>${esc(r.ip_address || '—')}</td></tr>`).join('')}</tbody></table>`
    : '<p class="muted">Nenhuma ação registrada ainda.</p>';
}
