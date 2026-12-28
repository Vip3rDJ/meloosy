const dialog = document.querySelector('#authDialog');
const views = ['registerView','verifyView','loginView','accountView'].map(id => document.getElementById(id));
const message = document.querySelector('#formMessage');
let pendingEmail = '';
function showView(id) { views.forEach(v => v.hidden = v.id !== id); message.textContent = ''; message.classList.remove('error'); }
function showMessage(text, error = false) { message.textContent = text; message.classList.toggle('error', error); }
async function api(path, body) {
  const response = await fetch(path, { method: body ? 'POST' : 'GET', headers: body ? { 'Content-Type': 'application/json' } : {}, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se ha podido completar la operación.');
  return data;
}
function openAuth(view) { showView(view); dialog.showModal(); }
document.querySelector('#openRegister').addEventListener('click', () => openAuth('registerView'));
document.querySelector('#openLogin').addEventListener('click', () => openAuth('loginView'));
document.querySelector('#closeDialog').addEventListener('click', () => dialog.close());
document.querySelector('#toLogin').addEventListener('click', () => showView('loginView'));
document.querySelector('#toRegister').addEventListener('click', () => showView('registerView'));
document.querySelector('#registerForm').addEventListener('submit', async e => {
  e.preventDefault(); const f = new FormData(e.currentTarget); const data = Object.fromEntries(f.entries());
  try { showMessage('Creando tu cuenta y enviando el código…'); await api('/api/auth/register', data); pendingEmail = data.email; document.querySelector('#verifyForm [name=email]').value = pendingEmail; showView('verifyView'); showMessage('Código enviado. Revisa tu correo.'); }
  catch (err) { showMessage(err.message, true); }
});
document.querySelector('#verifyForm').addEventListener('submit', async e => {
  e.preventDefault(); const f = new FormData(e.currentTarget); const data = Object.fromEntries(f.entries());
  try { showMessage('Verificando…'); await api('/api/auth/verify', data); await loadAccount(); showMessage('Correo verificado correctamente.'); }
  catch (err) { showMessage(err.message, true); }
});
document.querySelector('#loginForm').addEventListener('submit', async e => {
  e.preventDefault(); const f = new FormData(e.currentTarget); const data = Object.fromEntries(f.entries());
  try { showMessage('Iniciando sesión…'); await api('/api/auth/login', data); await loadAccount(); showMessage('Sesión iniciada.'); }
  catch (err) { showMessage(err.message, true); }
});
async function loadAccount() {
  const data = await api('/api/auth/me');
  if (data.authenticated) { document.querySelector('#accountAlias').textContent = data.user.alias || 'músico'; showView('accountView'); }
  else showView('loginView');
}
document.querySelector('#logoutButton').addEventListener('click', async () => { try { await api('/api/auth/logout', {}); showView('loginView'); showMessage('Has cerrado sesión.'); } catch (err) { showMessage(err.message, true); } });
fetch('/api/health').then(r => r.json()).then(d => { document.querySelector('#status').textContent = d.database === 'connected' ? 'Backend y base de datos conectados' : 'Conexión pendiente'; }).catch(() => { document.querySelector('#status').textContent = 'Backend pendiente'; });
api('/api/auth/me').then(data => { if (data.authenticated) { showView('accountView'); document.querySelector('#accountAlias').textContent = data.user.alias || 'músico'; } }).catch(() => {});
