document.addEventListener('DOMContentLoaded', async () => {
  const account = document.getElementById('daily-account');
  const avatar = document.getElementById('daily-avatar');
  const name = document.getElementById('daily-name');

  try {
    const response = await fetch('/api/me', { credentials: 'same-origin' });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.authenticated || !data.user) {
      window.location.href = '/login?returnTo=' + encodeURIComponent('/daily');
      return;
    }

    const user = data.user;
    name.textContent = user.global_name || user.username || 'Usuário Discord';
    avatar.src = user.avatar
      ? 'https://cdn.discordapp.com/avatars/' + encodeURIComponent(user.id) + '/' + encodeURIComponent(user.avatar) + '.png?size=128'
      : 'https://cdn.discordapp.com/embed/avatars/0.png';
    account.hidden = false;
  } catch {
    window.location.href = '/login?returnTo=' + encodeURIComponent('/daily');
  }
});
