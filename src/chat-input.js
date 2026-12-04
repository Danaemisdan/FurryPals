const input = document.getElementById('q');

input.addEventListener('focus', () => {
  window.parent.postMessage({ pawplyInputEvt: 'focus' }, '*');
});

input.addEventListener('blur', () => {
  window.parent.postMessage({ pawplyInputEvt: 'blur' }, '*');
});

input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    const val = input.value.trim();
    if (!val) return;
    input.value = '';
    window.parent.postMessage({ pawplyInputEvt: 'submit', value: val }, '*');
  }
});

window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || typeof d !== 'object') return;
  if (d.pawplyHostCmd === 'theme') {
    document.body.classList.toggle('light', Boolean(d.isLight));
  } else if (d.pawplyHostCmd === 'setValue') {
    input.value = d.value || '';
  } else if (d.pawplyHostCmd === 'requestSubmit') {
    const val = input.value.trim();
    if (val) {
      input.value = '';
      window.parent.postMessage({ pawplyInputEvt: 'submit', value: val }, '*');
    }
  } else if (d.pawplyHostCmd === 'focus') {
    input.focus();
  }
});
