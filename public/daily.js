document.addEventListener('DOMContentLoaded', async () => {
  const account = document.getElementById('daily-account');
  const avatar = document.getElementById('daily-avatar');
  const name = document.getElementById('daily-name');
  const claimButton = document.getElementById('daily-claim-button');
  const claimMessage = document.getElementById('daily-claim-message');

  const showMessage = (message, type = '') => {
    claimMessage.textContent = message || '';
    claimMessage.className = 'daily-claim-message' + (type ? ' is-' + type : '');
  };

  const updateDailyStatus = async () => {
    const response = await fetch('/api/daily', { credentials: 'same-origin' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok || !data.daily) {
      throw new Error(data.error || 'Não foi possível consultar seu resgate diário.');
    }
    if (data.daily.claimed) {
      claimButton.disabled = true;
      claimButton.textContent = 'Resgatado hoje';
      showMessage(data.daily.leftText || 'Volte após meia-noite de Brasília.');
    } else {
      claimButton.disabled = false;
      claimButton.textContent = 'Resgatar Éter';
      showMessage('Seu resgate diário está disponível.');
    }
    return data.daily;
  };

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

    await updateDailyStatus();
  } catch (error) {
    if (error instanceof TypeError) {
      window.location.href = '/login?returnTo=' + encodeURIComponent('/daily');
      return;
    }
    claimButton.disabled = true;
    claimButton.textContent = 'Resgatar Éter';
    showMessage(error.message || 'Não foi possível carregar o Daily.', 'error');
  }

  claimButton.addEventListener('click', async () => {
    if (claimButton.disabled) return;
    claimButton.disabled = true;
    claimButton.textContent = 'Resgatando...';
    showMessage('Confirmando seu resgate...');

    try {
      const response = await fetch('/api/daily/claim', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.ok) {
        if (data.daily?.claimed) {
          claimButton.textContent = 'Resgatado hoje';
          showMessage(data.error || 'Você já resgatou hoje.');
        } else {
          claimButton.disabled = false;
          claimButton.textContent = 'Resgatar Éter';
          showMessage(data.error || 'Não foi possível concluir o resgate.', 'error');
        }
        return;
      }

      claimButton.textContent = 'Resgatado hoje';
      showMessage('Você recebeu ' + Number(data.reward?.amount || 0).toLocaleString('pt-BR') + ' Éter! Seu saldo agora é ' + Number(data.reward?.balance || 0).toLocaleString('pt-BR') + ' Éter.', 'success');
    } catch {
      claimButton.disabled = false;
      claimButton.textContent = 'Resgatar Éter';
      showMessage('Falha de conexão. Tente novamente.', 'error');
    }
  });
});
