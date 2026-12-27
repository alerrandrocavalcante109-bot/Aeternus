const dailyRedirect = () => {
  const serverSelect = document.getElementById('menu-server-select');
  const pathMatch = window.location.pathname.match(/^\/admin\/([^/]+)$/);
  const guildId = (serverSelect && serverSelect.value) || (pathMatch && decodeURIComponent(pathMatch[1]));

  if (!guildId) {
    window.location.href = '/servidores';
    return;
  }

  window.location.href = '/daily?guild=' + encodeURIComponent(guildId);
};