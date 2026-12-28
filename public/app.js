const dialog = document.querySelector('#welcomeDialog');
document.querySelector('#demoButton').addEventListener('click', () => dialog.showModal());
document.querySelector('#closeDialog').addEventListener('click', () => dialog.close());
document.querySelector('#okDialog').addEventListener('click', () => dialog.close());

fetch('/api/health')
  .then((response) => {
    if (!response.ok) throw new Error('Backend no disponible');
    return response.json();
  })
  .then((data) => {
    document.querySelector('#status').textContent = data.ok ? 'Conectado con el backend' : 'Conexión pendiente';
  })
  .catch(() => {
    document.querySelector('#status').textContent = 'Backend pendiente de configurar';
  });
