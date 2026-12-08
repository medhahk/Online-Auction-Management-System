window.SellerStudio = (() => {
  const links = [
    ['overview', 'Overview', '/seller-dashboard.html'],
    ['products', 'My Products', '/seller-products.html'],
    ['add-product', 'Add Product', '/add-product.html'],
    ['auctions', 'My Auctions', '/seller-auctions.html'],
    ['create-auction', 'Create Auction', '/seller-create-auction.html'],
    ['live-bids', 'Live Bids', '/seller-live-bids.html'],
    ['results', 'Auction Results', '/seller-results.html'],
    ['orders', 'Orders & Payments', '/seller-orders.html'],
    ['analytics', 'Sales Analytics', '/seller-analytics.html'],
    ['notifications', 'Notifications', '/seller-notifications.html'],
    ['store', 'Store Profile', '/seller-store.html'],
    ['settings', 'Settings', '/seller-settings.html']
  ];

  function escape(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function money(value) {
    return `Rs. ${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function date(value) {
    return value ? new Date(value).toLocaleString() : '—';
  }

  function image(value, alt = '') {
    return value
      ? `<img class="seller-product-image" src="${escape(value)}" alt="${escape(alt)}">`
      : '<div class="seller-image-placeholder" aria-label="No image">No image</div>';
  }

  function message(element, text, type = 'error') {
    if (window.BidSphere) BidSphere.message(element, text, type);
    else {
      element.textContent = text;
      element.className = `message ${type}`;
    }
  }

  function setup(active, title) {
    const user = BidSphere.user();
    if (!sessionStorage.getItem('bidsphereToken') || !user || user.role !== 'SELLER') {
      window.location.replace('/login.html');
      return;
    }
    BidSphere.navbar();
    const root = document.querySelector('[data-seller-root]');
    if (!root) return;
    root.innerHTML = `
      <div class="seller-shell">
        <aside class="seller-sidebar">
          <div class="seller-sidebar-heading">Seller Studio</div>
          ${links.map(([key, label, href]) =>
            `<a href="${href}"${key === active ? ' class="active" aria-current="page"' : ''}>${label}</a>`
          ).join('')}
          <button class="seller-logout" type="button" id="sellerLogout">Logout</button>
        </aside>
        <section class="seller-content">
          <div class="seller-page-heading"><div><p class="eyebrow">BIDSPHERE SELLER STUDIO</p><h1>${escape(title)}</h1></div>
          <span class="seller-account">${escape(user.username)}</span></div>
          <div class="seller-alert" id="sellerAlert" role="status" aria-live="polite"></div>
          <div id="sellerPageContent"></div>
        </section>
      </div>`;
    document.getElementById('sellerLogout').addEventListener('click', () => {
      BidSphere.logout();
      window.location.assign('/login.html');
    });
  }

  async function load(path) {
    const content = document.getElementById('sellerPageContent');
    if (!content.innerHTML.trim()) content.innerHTML = '<div class="seller-loading">Loading your seller data…</div>';
    try {
      return await BidSphere.request(path);
    } catch (error) {
      message(document.getElementById('sellerAlert'), error.message);
      throw error;
    }
  }

  function stat(label, value, note = '') {
    return `<article class="seller-stat"><span>${escape(label)}</span><strong>${escape(value ?? 0)}</strong>${note ? `<small>${escape(note)}</small>` : ''}</article>`;
  }

  function empty(label, action = '') {
    return `<div class="seller-empty"><h3>${escape(label)}</h3>${action}</div>`;
  }

  function table(headers, rows, emptyText, colspan = headers.length) {
    return `<div class="seller-table-wrap"><table class="seller-table"><thead><tr>${headers.map(header => `<th>${escape(header)}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${colspan}">${empty(emptyText)}</td></tr>`}</tbody></table></div>`;
  }

  function toast(text, type = 'success') {
    message(document.getElementById('sellerAlert'), text, type);
  }

  function renderChart(label, rows, key, labelKey) {
    if (!rows.length) return `<section class="seller-panel"><h2>${escape(label)}</h2>${empty('No chart data for this period yet.')}</section>`;
    const max = Math.max(1, ...rows.map(row => Number(row[key]) || 0));
    return `<section class="seller-panel"><h2>${escape(label)}</h2><div class="seller-chart" role="img" aria-label="${escape(label)}">
      ${rows.map(row => {
        const value = Number(row[key]) || 0;
        const width = Math.max(value ? 3 : 0, Math.round((value / max) * 100));
        return `<div class="seller-chart-row"><span>${escape(row[labelKey])}</span><div class="seller-chart-track"><i style="width:${width}%"></i></div><strong>${escape(value)}</strong></div>`;
      }).join('')}
    </div></section>`;
  }

  function setContent(html) {
    document.getElementById('sellerPageContent').innerHTML = html;
  }

  return { setup, load, stat, table, empty, toast, escape, money, date, image, renderChart, setContent };
})();
