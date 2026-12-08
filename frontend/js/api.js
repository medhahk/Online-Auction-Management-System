window.BidSphere = (() => {
  const API = '/api';
  function token() { return sessionStorage.getItem('bidsphereToken'); }
  function authHeaders() {
    return token() ? { Authorization: `Bearer ${token()}` } : {};
  }
  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}), ...authHeaders() };
    if (!(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${API}${path}`, { ...options, headers });
    const data = await response.json().catch(() => ({ success: false, message: 'Invalid server response.' }));
    if (!response.ok) throw new Error(data.message || 'Request failed.');
    return data;
  }
  function setSession(auth) {
    sessionStorage.setItem('bidsphereToken', auth.token);
    sessionStorage.setItem('bidsphereUser', JSON.stringify(auth.user));
  }
  function user() {
    try { return JSON.parse(sessionStorage.getItem('bidsphereUser')); }
    catch (_error) { return null; }
  }
  function logout() {
    sessionStorage.removeItem('bidsphereToken');
    sessionStorage.removeItem('bidsphereUser');
  }
  function navbar(extra = '') {
    const current = user();
    const roleLink = current?.role === 'ADMIN'
      ? '<a href="/admin-dashboard.html">Dashboard</a>'
      : current?.role === 'SELLER'
        ? '<a href="/seller-dashboard.html">Dashboard</a>'
        : current?.role === 'BUYER'
          ? '<a href="/buyer-dashboard.html">Dashboard</a><a href="/buyer/watchlist">♡ Watchlist</a><a href="/notifications.html">Notifications</a>'
          : '<a href="/login.html">Login</a>';
    document.querySelectorAll('[data-nav]').forEach(el => {
      el.innerHTML = `
        <a class="brand" href="/index.html">Bid<span>Sphere</span></a>
        <div class="nav-links">
          <a href="/auctions.html">Auctions</a>
          ${roleLink}
          ${current ? '<a href="/profile.html">My Profile</a>' : ''}
          ${current ? `<button class="btn secondary" id="logoutButton">Logout</button>` : '<a href="/register.html">Register</a>'}
        </div>`;
    });
    const logoutButton = document.getElementById('logoutButton');
    if (logoutButton) logoutButton.addEventListener('click', () => {
      logout();
      window.location.href = '/index.html';
    });
  }
  function message(element, text, type = 'error') {
    element.textContent = text;
    element.className = `message ${type}`;
  }
  return { request, setSession, user, logout, navbar, message };
})();
