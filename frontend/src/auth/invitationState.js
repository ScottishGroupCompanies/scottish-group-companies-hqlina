const PASSWORD_SETUP_KEY = 'sgc-hq-invitation-password-setup';

export function passwordSetupPending(storage) {
  try {
    return storage?.getItem(PASSWORD_SETUP_KEY) === 'pending';
  } catch {
    return false;
  }
}

export function markPasswordSetup(storage, pending) {
  try {
    if (pending) storage?.setItem(PASSWORD_SETUP_KEY, 'pending');
    else storage?.removeItem(PASSWORD_SETUP_KEY);
  } catch {
    // Storage denial cannot expose tokens or weaken the backend boundary.
  }
}
