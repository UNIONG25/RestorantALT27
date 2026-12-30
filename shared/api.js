// web/shared/api.js
(function () {
  const params = new URLSearchParams(location.search);
  const override = params.get('server');
  const cfg = window.MENUQR_CONFIG || {};
  const candidates = [];
  function add(u){ if(!u) return; u=String(u).replace(/\/$/,''); if(!candidates.includes(u)) candidates.push(u); }
  add(override);
  add(localStorage.getItem('menuqr_server_url'));
  add(cfg.SERVER_URL);
  add(cfg.LAN_URL);
  add(window.location.origin); // cuando se sirve desde el mismo servidor

  let SERVER = candidates[0] || window.location.origin;
  if (override) localStorage.setItem('menuqr_server_url', SERVER);

  function getPin() { return localStorage.getItem('menuqr_admin_pin') || ''; }
  function setPin(pin) { localStorage.setItem('menuqr_admin_pin', pin || ''); }
  function setServer(url) { localStorage.setItem('menuqr_server_url', (url||'').replace(/\/$/,'')); location.reload(); }

  async function req(path, opts = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (opts.admin) headers['X-Admin-Pin'] = getPin();
    const tryList = [SERVER, ...candidates.filter(u=>u!==SERVER)];
    let lastErr = null;
    for (const base of tryList) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), opts.timeout || 8000);
      try {
        const res = await fetch(base + path, Object.assign({}, opts, { headers, signal: controller.signal }));
        const text = await res.text();
        let data = null;
        try { data = text ? JSON.parse(text) : null; } catch { data = text; }
        if (!res.ok) {
          const msg = (data && data.error) ? data.error : ('HTTP ' + res.status);
          throw new Error(msg);
        }
        SERVER = base;
        localStorage.setItem('menuqr_server_url', SERVER);
        return data;
      } catch (e) {
        lastErr = e;
        // si fue error HTTP de negocio (401/400) no seguir probando otros servidores
        if (e && e.message && /^HTTP |No autorizado|inv?lid|requerid/i.test(e.message)) throw e;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastErr || new Error('No se pudo conectar al servidor');
  }

  window.API = {
    get SERVER() { return SERVER; },
    setServer, getPin, setPin,
    health: () => req('/api/health'),
    getConfig: () => req('/api/config'),
    saveConfig: (d) => req('/api/config', { method: 'PUT', body: JSON.stringify(d), admin: true }),
    getCategorias: () => req('/api/categorias'),
    addCategoria: (d) => req('/api/categorias', { method:'POST', body: JSON.stringify(d), admin:true }),
    getProductos: () => req('/api/productos'),
    addProducto: (d) => req('/api/productos', { method:'POST', body: JSON.stringify(d), admin:true }),
    updateProducto: (id,d) => req('/api/productos/'+id, { method:'PUT', body: JSON.stringify(d), admin:true }),
    delProducto: (id) => req('/api/productos/'+id, { method:'DELETE', admin:true }),
    getMesas: () => req('/api/mesas'),
    addMesa: (d) => req('/api/mesas', { method:'POST', body: JSON.stringify(d), admin:true }),
    liberarMesa: (id) => req('/api/mesas/'+encodeURIComponent(id)+'/liberar', { method:'POST', admin:true }),
    delMesa: (id) => req('/api/mesas/'+encodeURIComponent(id), { method:'DELETE', admin:true }),
    getPedidos: (estado) => req('/api/pedidos' + (estado?('?estado='+encodeURIComponent(estado)):'') ),
    crearPedido: (d) => req('/api/pedidos', { method:'POST', body: JSON.stringify(d) }),
    setEstadoPedido: (id, estado) => req('/api/pedidos/'+id+'/estado', { method:'PATCH', body: JSON.stringify({estado}), admin:true }),
    pagarPedido: (id, caja_id) => req('/api/pedidos/'+id+'/pagar', { method:'POST', body: JSON.stringify({caja_id}), admin:true }),
    getCajas: () => req('/api/cajas'),
    addCaja: (d) => req('/api/cajas', { method:'POST', body: JSON.stringify(d), admin:true }),
    saveGithubConfig: (d) => req('/api/save-github-config', { method:'POST', body: JSON.stringify(d), admin:true }),
    networkInfo: () => req('/api/network-info', { admin:true }),
    facturaPdfUrl: (pedidoId) => SERVER + '/api/facturas/' + pedidoId + '/pdf',
  };
})();
