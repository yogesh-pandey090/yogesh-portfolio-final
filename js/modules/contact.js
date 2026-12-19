/**
 * Contact Experience & Real Email Delivery Module (/api/contact)
 */

export function initContact() {
  initContactForm();
  initClipboardButtons();
}

function initContactForm() {
  const form = document.getElementById('portfolio-contact-form');
  const statusMsg = document.getElementById('form-status-msg');
  const submitBtn = document.getElementById('btn-contact-submit') || form?.querySelector('button[type="submit"]');

  if (!form) return;

  let statusTimer = null;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('contact-name')?.value.trim();
    const email = document.getElementById('contact-email')?.value.trim();
    const subject = document.getElementById('contact-subject')?.value.trim();
    const message = document.getElementById('contact-message')?.value.trim();
    const website = document.getElementById('contact-website')?.value || '';

    if (!name || !email || !subject || !message) {
      showStatus('Please fill in all required fields.', 'error');
      return;
    }

    if (!isValidEmail(email)) {
      showStatus('Please enter a valid email address.', 'error');
      return;
    }

    if (message.length < 5) {
      showStatus('Please enter a message of at least 5 characters.', 'error');
      return;
    }

    const originalHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ Sending Message...';
    }

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, message, website }),
        signal: AbortSignal.timeout(12000)
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.delivered === true) {
        showStatus('✓ Message delivered to Yogesh Raj! You will receive a reply at your email.', 'success');
        form.reset();
      } else if (data.code === 'email_not_configured') {
        showStatus(
          data.storedIn
            ? 'Server email is awaiting Resend configuration; your inquiry was saved in fallback storage. You can also email yp673179@gmail.com directly.'
            : 'Email delivery is not configured yet on this server. Please use the direct Email / WhatsApp buttons on the left.',
          'error'
        );
      } else {
        showStatus(data.error || `Unable to send message right now (HTTP ${res.status}).`, 'error');
      }
    } catch (err) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      showStatus(
        isTimeout
          ? 'Request timed out while sending. Please try again or use direct Email / WhatsApp.'
          : 'Network error while sending message. Please try again or use direct Email / WhatsApp.',
        'error'
      );
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalHtml;
      }
    }
  });

  function showStatus(text, type) {
    if (!statusMsg) return;
    clearTimeout(statusTimer);
    statusMsg.textContent = text;
    statusMsg.className = `form-status-msg ${type}`;
    statusTimer = setTimeout(() => {
      statusMsg.className = 'form-status-msg';
    }, 8000);
  }
}

function initClipboardButtons() {
  const copyButtons = document.querySelectorAll('[data-copy-text]');
  copyButtons.forEach(btn => {
    btn.addEventListener('click', async () => {
      const textToCopy = btn.getAttribute('data-copy-text');
      if (!textToCopy) return;

      try {
        await navigator.clipboard.writeText(textToCopy);
        const originalText = btn.textContent;
        btn.textContent = 'Copied ✓';
        btn.classList.add('copied');
        setTimeout(() => {
          btn.textContent = originalText;
          btn.classList.remove('copied');
        }, 2000);
      } catch (e) {
        console.warn('Clipboard write failed:', e);
      }
    });
  });
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
