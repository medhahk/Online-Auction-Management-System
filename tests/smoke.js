const baseUrl = process.env.BASE_URL || 'http://localhost:5000';

async function check(path) {
  const response = await fetch(`${baseUrl}${path}`);
  const body = await response.text();
  console.log(`${path}: HTTP ${response.status} ${body}`);
  return response.ok;
}

(async () => {
  const health = await check('/api/health');
  await check('/api/db-test');
  await check('/api/auctions');
  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'buyer1@bidsphere.local',
      password: 'Password123!'
    })
  });
  const loginBody = await loginResponse.text();
  console.log(`/api/auth/login: HTTP ${loginResponse.status} ${loginBody}`);
  const login = JSON.parse(loginBody);
  if (!login.success || !login.token) process.exitCode = 1;
  if (login.token) {
    const dashboardResponse = await fetch(`${baseUrl}/api/buyer/dashboard`, {
      headers: { Authorization: `Bearer ${login.token}` }
    });
    const dashboardBody = await dashboardResponse.text();
    console.log(`/api/buyer/dashboard: HTTP ${dashboardResponse.status} ${dashboardBody}`);
    if (!dashboardResponse.ok) process.exitCode = 1;

    const watchlistResponse = await fetch(`${baseUrl}/api/watchlist`, {
      headers: { Authorization: `Bearer ${login.token}` }
    });
    const watchlistBody = await watchlistResponse.text();
    console.log(`/api/watchlist: HTTP ${watchlistResponse.status} ${watchlistBody}`);
    if (!watchlistResponse.ok) process.exitCode = 1;

    const filteredAuctionsResponse = await fetch(
      `${baseUrl}/api/auctions?search=clock&status=ACTIVE&sort=ending&limit=10&offset=0`
    );
    const filteredAuctionsBody = await filteredAuctionsResponse.text();
    console.log(`/api/auctions filters: HTTP ${filteredAuctionsResponse.status} ${filteredAuctionsBody}`);
    if (!filteredAuctionsResponse.ok) process.exitCode = 1;

    const notificationsResponse = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${login.token}` }
    });
    const notificationsBody = await notificationsResponse.text();
    console.log(`/api/notifications: HTTP ${notificationsResponse.status} ${notificationsBody}`);
    if (!notificationsResponse.ok) process.exitCode = 1;

    const markAllResponse = await fetch(`${baseUrl}/api/notifications/read-all`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${login.token}` }
    });
    const markAllBody = await markAllResponse.text();
    console.log(`/api/notifications/read-all: HTTP ${markAllResponse.status} ${markAllBody}`);
    if (!markAllResponse.ok) process.exitCode = 1;
  }
  if (!health) process.exitCode = 1;
})();
