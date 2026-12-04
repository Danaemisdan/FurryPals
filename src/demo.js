const backdrop = document.getElementById('apply-modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const appliedCountEl = document.getElementById('applied-count');
let activeJobBtn = null;
let appliedCount = 0;

function openModalFor(btn) {
  activeJobBtn = btn;
  modalTitle.textContent = `Apply — ${btn.dataset.job || 'Role'}`;
  document.querySelectorAll('[data-pawply-field]').forEach((el) => {
    el.value = '';
  });
  backdrop.classList.add('open');
}

function closeModal() {
  backdrop.classList.remove('open');
}

document.querySelectorAll('.apply-btn').forEach((btn) => {
  btn.addEventListener('click', () => openModalFor(btn));
});

document.getElementById('close-modal').addEventListener('click', closeModal);
document.getElementById('cancel-modal').addEventListener('click', closeModal);

document.getElementById('submit-app').addEventListener('click', () => {
  closeModal();
  if (activeJobBtn) {
    activeJobBtn.textContent = 'Applied ✓';
    activeJobBtn.disabled = true;
    activeJobBtn.className = 'applied-badge';
    appliedCount += 1;
    appliedCountEl.textContent = String(appliedCount);
  }
});

document.getElementById('run-auto-apply').addEventListener('click', () => {
  const firstPending = document.querySelector('.apply-btn:not(:disabled)');
  if (!firstPending) {
    document.getElementById('reset-demo').click();
  }
  const target = document.querySelector('.apply-btn:not(:disabled)');
  if (target) {
    document.querySelectorAll('[data-pawply-apply-btn]').forEach((b) => b.removeAttribute('data-pawply-apply-btn'));
    target.setAttribute('data-pawply-apply-btn', '');
  }
  window.postMessage({ pawplyCmd: 'RUN_DEMO_SEQUENCE' }, '*');
});

document.getElementById('toggle-parkour').addEventListener('click', async () => {
  const res = await chrome.storage.local.get('pawplySettings');
  const cur = res?.pawplySettings || {};
  const nextMode = cur.mode === 'parkour' ? 'chill' : 'parkour';
  await chrome.storage.local.set({ pawplySettings: { ...cur, mode: nextMode, enabled: true } });
});

document.getElementById('celebrate-btn').addEventListener('click', () => {
  window.postMessage({ pawplyCmd: 'CELEBRATE', payload: { text: '100x vibes! ★' } }, '*');
});

document.getElementById('reset-demo').addEventListener('click', () => {
  appliedCount = 0;
  appliedCountEl.textContent = '0';
  document.querySelectorAll('.feed .job-card').forEach((card, idx) => {
    const oldControl = card.querySelector('button');
    if (oldControl) {
      oldControl.disabled = false;
      oldControl.textContent = 'Easy Apply';
      oldControl.className = 'btn btn-primary apply-btn';
      if (idx === 0) oldControl.setAttribute('data-pawply-apply-btn', '');
    }
  });
});
