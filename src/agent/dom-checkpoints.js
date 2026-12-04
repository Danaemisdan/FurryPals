// Live DOM Checkpoints: context-aware workflow & auth stage detector.
// Prevents chat/social apps (like Discord) from triggering job-apply state,
// and cleanly surfaces login/OAuth stages alongside job application checkpoints.

export function inspectDomCheckpoints(intentMap, screen = null) {
  const host = (typeof window !== 'undefined' ? window.location?.hostname : '')?.toLowerCase() || '';
  const url = (typeof window !== 'undefined' ? window.location?.href : '')?.toLowerCase() || '';
  const pageText = (typeof document !== 'undefined' ? document.body?.innerText : '')?.slice(0, 2200) || '';

  const isChatApp = screen?.siteCategory === 'Messaging / Chat App'
    || /\b(discord\.com|web\.whatsapp\.com|slack\.com|messenger\.com|mail\.google\.com|teams\.microsoft\.com)\b/.test(host);

  const isJobOrFormContext = !isChatApp && (
    screen?.siteCategory === 'Job / Career Portal'
    || screen?.siteCategory === 'Form / Application'
    || /\b(jobs?|careers?|lever\.co|greenhouse\.io|myworkdayjobs|ashbyhq|indeed\.com|naukri\.com|wellfound\.com|glassdoor|pawply)\b/i.test(url)
    || /\b(easy apply|apply now|apply for this|job description|qualifications)\b/i.test(pageText)
  );

  const applyNodes = isJobOrFormContext
    ? intentMap.filter((n) => n.intent === 'apply' && n.checkpointState !== 'done')
    : [];
  const submitNodes = isJobOrFormContext
    ? intentMap.filter((n) => n.intent === 'submit' && n.checkpointState !== 'done')
    : [];
  const nextNodes = isJobOrFormContext
    ? intentMap.filter((n) => n.intent === 'next' && n.checkpointState !== 'done')
    : [];

  const modalInputs = intentMap.filter((n) => n.kind === 'input' && n.isModal && n.intent !== 'search_input');
  const allInputs = intentMap.filter((n) => n.kind === 'input');
  const passwordNodes = intentMap.filter((n) => n.intent === 'input_password');
  const emailNodes = intentMap.filter((n) => n.intent === 'input_email' || (n.kind === 'input' && /\b(email|username|user id)\b/i.test(n.label || '')));
  const googleAuthNodes = intentMap.filter((n) => n.intent === 'oauth_google');
  const authNodes = intentMap.filter((n) => n.intent === 'auth' || n.intent === 'oauth_google');

  const unfilledModalInputs = modalInputs.filter((n) => !(n.el.value || '').trim());
  const unfilledInputs = allInputs.filter((n) => !(n.el.value || '').trim());

  const hasSubmittedText = isJobOrFormContext
    && /\b(application sent|thank you for applying|applied ✓|application submitted|successfully submitted)\b/i.test(pageText);

  const hasLoginWall = passwordNodes.length > 0
    || screen?.siteCategory === 'Authentication / Sign-In'
    || (isJobOrFormContext && (authNodes.length > 0 || /\b(sign in to apply|log in to continue|sign in with google)\b/i.test(pageText)));

  const hasActiveModal = intentMap.some((n) => n.isModal);
  const modalApplyNodes = applyNodes.filter((n) => n.isModal);
  const modalSubmitNodes = submitNodes.filter((n) => n.isModal);
  const modalNextNodes = nextNodes.filter((n) => n.isModal);

  const effectiveApply = hasActiveModal && modalApplyNodes.length > 0 ? modalApplyNodes : applyNodes;
  const effectiveSubmit = hasActiveModal && modalSubmitNodes.length > 0 ? modalSubmitNodes : submitNodes;
  const effectiveNext = hasActiveModal && modalNextNodes.length > 0 ? modalNextNodes : nextNodes;

  let stage = 'browsing';
  let nextActionLabel = 'Explore page';

  if (hasSubmittedText) {
    stage = 'submitted';
    nextActionLabel = 'Application submitted';
  } else if (passwordNodes.length > 0 || screen?.siteCategory === 'Authentication / Sign-In') {
    stage = 'login_form';
    nextActionLabel = googleAuthNodes.length > 0 ? 'Smart Login or Google Sign-In' : 'Fill email & Sign In';
  } else if (hasLoginWall && effectiveApply.length === 0 && modalInputs.length === 0 && modalNextNodes.length === 0) {
    stage = 'auth_gate';
    nextActionLabel = googleAuthNodes.length > 0 ? 'Sign in with Google' : 'Sign in to continue';
  } else if (isJobOrFormContext && modalInputs.length > 0 && unfilledModalInputs.length > 0) {
    stage = 'form_open';
    nextActionLabel = `Fill ${unfilledModalInputs.length} form field(s)`;
  } else if (isJobOrFormContext && effectiveSubmit.length > 0 && (modalInputs.length > 0 || modalSubmitNodes.length > 0)) {
    stage = 'submit_ready';
    nextActionLabel = `Click ${effectiveSubmit[0].label || 'Submit'}`;
  } else if (effectiveSubmit.length > 0 && unfilledInputs.length === 0) {
    stage = 'submit_ready';
    nextActionLabel = `Click ${effectiveSubmit[0].label || 'Submit'}`;
  } else if (modalNextNodes.length > 0) {
    stage = 'next_step';
    nextActionLabel = `Click ${modalNextNodes[0].label || 'Continue'}`;
  } else if (effectiveNext.length > 0 && modalInputs.length > 0) {
    stage = 'next_step';
    nextActionLabel = `Click ${effectiveNext[0].label || 'Next'}`;
  } else if (effectiveApply.length > 0) {
    stage = 'apply_available';
    nextActionLabel = `Apply (${effectiveApply.length} found)`;
  } else if (authNodes.length > 0 && isJobOrFormContext) {
    stage = 'auth_gate';
    nextActionLabel = 'Sign-in required to apply';
  }

  return {
    stage,
    nextActionLabel,
    isJobOrFormContext,
    hasActiveModal,
    counts: {
      totalMapped: intentMap.length,
      buttons: intentMap.filter((n) => n.kind === 'button').length,
      inputs: allInputs.length,
      applyTriggers: effectiveApply.length,
      modalInputs: modalInputs.length
    },
    nodes: {
      applyNodes: effectiveApply,
      submitNodes: effectiveSubmit,
      nextNodes: effectiveNext,
      unfilledModalInputs,
      unfilledInputs,
      passwordNodes,
      emailNodes,
      googleAuthNodes,
      authNodes
    }
  };
}

export function markCheckpointDone(el, tag = 'done') {
  if (!el || !el.isConnected) return;
  el.dataset.pawplyCp = tag;
}

export function clearDomCheckpoints() {
  document.querySelectorAll('[data-pawply-cp]').forEach((el) => {
    delete el.dataset.pawplyCp;
  });
}
