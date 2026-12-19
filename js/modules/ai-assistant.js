/**
 * Ask Yogesh AI Assistant Engine
 * 
 * Hybrid Conversational AI Assistant with:
 * 1. Serverless LLM proxy (/api/chat) with structured JSON generation
 * 2. Session-based conversational memory
 * 3. Strict fail-closed safe action validation
 * 4. Deterministic local intent & factual grounding fallback
 * 5. Dynamic telemetry state awareness
 */

import { PORTFOLIO_DATA } from '../config.js';
import {
  SAFE_ACTION_TYPES,
  validateSafeAction,
  dispatchSafeAction,
  requiresActionConfirmation,
  describeSafeAction,
  executeActionWithTimeout
} from './ai-actions.js';
import { TELEMETRY_STATE } from './dashboard.js';
import {
  stripMarkdownForSpeech,
  selectBestVoice,
  chunkSpeechText,
  getAvailableVoices,
  onVoicesReady,
  getSpeechProsody
} from './ai-speech.js';

export { stripMarkdownForSpeech };

// Browser-Local Conversation Persistence (Phase 6)
const STORAGE_CONVS_KEY = 'yogesh_ai_conversations_v1';
const STORAGE_ACTIVE_KEY = 'yogesh_ai_active_conv_v1';
const MAX_SAVED_CONVERSATIONS = 20;
const MAX_MESSAGES_PER_CONV = 40;
const MAX_PERSISTED_TEXT_CHARS = 4000;
const MAX_STORAGE_BYTES = 180 * 1024;

let conversations = [];
let activeConvId = null;
let localPersistenceEnabled = false;
let activeAbortController = null;
let isGenerating = false;
let webSearchRequested = false;
let pendingAttachments = [];
let activeRecognition = null;
let isListening = false;
let activeSpeakBtn = null;
let speechSessionId = 0;
let cachedVoices = [];

export function stopSpeaking() {
  speechSessionId++;
  try {
    if (typeof window !== 'undefined' && window.speechSynthesis && typeof window.speechSynthesis.cancel === 'function') {
      window.speechSynthesis.cancel();
    }
  } catch { }
  if (activeSpeakBtn) {
    activeSpeakBtn.classList.remove('speaking');
    activeSpeakBtn.textContent = '🔊 Speak';
    activeSpeakBtn = null;
  }
  if (!isGenerating && !isListening) {
    setRobotState('idle');
  }
}

function sanitizeMessageForStorage(m) {
  if (!m || typeof m !== 'object') return null;
  const role = m.role === 'user' ? 'user' : m.role === 'assistant' ? 'assistant' : null;
  const text = typeof m.text === 'string' ? m.text.slice(0, MAX_PERSISTED_TEXT_CHARS) : '';
  if (!role || !text.trim()) return null;

  // Never persist base64 attachment data, previewUrl, API keys, or actionState (tools cannot auto-run from history)
  const attachments = Array.isArray(m.attachments)
    ? m.attachments
      .filter(a => a && typeof a.name === 'string')
      .slice(0, 2)
      .map(a => ({
        name: String(a.name).slice(0, 120),
        mimeType: typeof a.mimeType === 'string' ? a.mimeType.slice(0, 60) : 'application/octet-stream',
        size: Number.isFinite(a.size) ? a.size : 0
      }))
    : undefined;

  const citations = Array.isArray(m.citations)
    ? m.citations
      .filter(c => c && typeof c.url === 'string' && (c.url.startsWith('https://') || c.url.startsWith('http://')))
      .slice(0, 8)
      .map(c => ({ title: String(c.title || '').slice(0, 120), url: c.url }))
    : undefined;

  return {
    id: typeof m.id === 'string' ? m.id : `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    role,
    text,
    timestamp: Number.isFinite(m.timestamp) ? m.timestamp : Date.now(),
    ...(attachments && attachments.length > 0 ? { attachments } : {}),
    ...(citations && citations.length > 0 ? { citations } : {})
  };
}

function sanitizeConversationForStorage(c) {
  if (!c || typeof c !== 'object' || typeof c.id !== 'string') return null;
  const rawMsgs = Array.isArray(c.messages) ? c.messages.slice(-MAX_MESSAGES_PER_CONV) : [];
  const messages = [];
  for (const m of rawMsgs) {
    const clean = sanitizeMessageForStorage(m);
    if (!clean) continue;
    // Deduplicate adjacent identical role+text
    const prev = messages[messages.length - 1];
    if (prev && prev.role === clean.role && prev.text === clean.text) continue;
    messages.push(clean);
  }
  return {
    id: c.id.slice(0, 64),
    title: typeof c.title === 'string' && c.title.trim() ? c.title.trim().slice(0, 48) : 'New Chat',
    createdAt: Number.isFinite(c.createdAt) ? c.createdAt : Date.now(),
    updatedAt: Number.isFinite(c.updatedAt) ? c.updatedAt : Date.now(),
    messages
  };
}

export function loadConversationsFromStorage(storage = globalThis.localStorage) {
  try {
    if (!storage) return { ok: false, conversations: [], activeId: null };
    const raw = storage.getItem(STORAGE_CONVS_KEY);
    const activeId = storage.getItem(STORAGE_ACTIVE_KEY);
    if (!raw) return { ok: true, conversations: [], activeId: activeId || null };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { ok: true, conversations: [], activeId: null };
    const cleaned = parsed
      .slice(0, MAX_SAVED_CONVERSATIONS)
      .map(sanitizeConversationForStorage)
      .filter(Boolean);
    return { ok: true, conversations: cleaned, activeId: activeId || null };
  } catch {
    return { ok: false, conversations: [], activeId: null };
  }
}

export function saveConversationsToStorage(convList, currentActiveId, storage = globalThis.localStorage) {
  try {
    if (!storage) return false;
    let toSave = (Array.isArray(convList) ? convList : [])
      .slice(0, MAX_SAVED_CONVERSATIONS)
      .map(sanitizeConversationForStorage)
      .filter(Boolean);

    let serialized = JSON.stringify(toSave);
    while (serialized.length > MAX_STORAGE_BYTES && toSave.length > 1) {
      toSave.pop();
      serialized = JSON.stringify(toSave);
    }

    try {
      storage.setItem(STORAGE_CONVS_KEY, serialized);
      if (currentActiveId) storage.setItem(STORAGE_ACTIVE_KEY, currentActiveId);
      return true;
    } catch {
      // Handle QuotaExceededError by keeping only the most recent 3 conversations
      toSave = toSave.slice(0, 3);
      storage.setItem(STORAGE_CONVS_KEY, JSON.stringify(toSave));
      if (currentActiveId) storage.setItem(STORAGE_ACTIVE_KEY, currentActiveId);
      return true;
    }
  } catch {
    return false;
  }
}

export function clearAllConversationsStorage(storage = globalThis.localStorage) {
  try {
    if (!storage) return false;
    storage.removeItem(STORAGE_CONVS_KEY);
    storage.removeItem(STORAGE_ACTIVE_KEY);
    return true;
  } catch {
    return false;
  }
}

function appendUniqueMessage(conv, msg) {
  const clean = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    ...msg
  };
  const prev = conv.messages[conv.messages.length - 1];
  if (prev && prev.role === clean.role && prev.text === clean.text && Date.now() - (prev.timestamp || 0) < 2000) {
    return false;
  }
  conv.messages.push(clean);
  if (conv.messages.length > MAX_MESSAGES_PER_CONV) {
    conv.messages = conv.messages.slice(-MAX_MESSAGES_PER_CONV);
  }
  conv.updatedAt = Date.now();
  return true;
}

const CLIENT_ALLOWED_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.pdf', '.txt'];
const CLIENT_MAX_ATTACHMENTS = 2;
const CLIENT_MAX_FILE_BYTES = 600 * 1024;
const CLIENT_MAX_TOTAL_BYTES = 650 * 1024;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function getActiveConv() {
  let conv = conversations.find(c => c.id === activeConvId);
  if (!conv) {
    const now = Date.now();
    conv = {
      id: `conv_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: 'New Chat',
      createdAt: now,
      updatedAt: now,
      messages: []
    };
    conversations.unshift(conv);
    activeConvId = conv.id;
  }
  return conv;
}

export function setRobotState(state = 'idle') {
  const stage = document.getElementById('ai-robot-stage');
  if (stage) {
    stage.setAttribute('data-robot-state', state);
  }
}

export function initAiAssistant() {
  const launcherBtn = document.getElementById('ai-launcher-btn');
  const chatWindow = document.getElementById('ai-chat-window');
  const closeBtn = document.getElementById('ai-close-btn');
  const sendBtn = document.getElementById('ai-send-btn');
  const stopBtn = document.getElementById('ai-stop-btn');
  const inputField = document.getElementById('ai-input-field');
  const messagesContainer = document.getElementById('ai-chat-messages');
  const promptPills = document.querySelectorAll('.prompt-pill');
  const sidebarToggleBtn = document.getElementById('ai-sidebar-toggle');
  const expandBtn = document.getElementById('ai-expand-btn');
  const newChatBtn = document.getElementById('ai-new-chat-btn');
  const sidebarNewBtn = document.getElementById('ai-sidebar-new-btn');
  const convListEl = document.getElementById('ai-conv-list');
  const searchToggleBtn = document.getElementById('ai-search-toggle');
  const attachBtn = document.getElementById('ai-attach-btn');
  const fileInput = document.getElementById('ai-file-input');
  const previewEl = document.getElementById('ai-attachment-preview');
  const micBtn = document.getElementById('ai-mic-btn');

  if (!launcherBtn || !chatWindow) return;

  cachedVoices = getAvailableVoices();
  onVoicesReady((voices) => {
    if (Array.isArray(voices) && voices.length > 0) {
      cachedVoices = voices;
    }
  });

  const getSpeechRecognitionCtor = () => (
    typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null
  );
  if (micBtn && !getSpeechRecognitionCtor()) {
    micBtn.classList.add('unsupported');
    micBtn.title = 'Voice input not supported in this browser';
  }

  function resetMicUi() {
    isListening = false;
    activeRecognition = null;
    if (micBtn) {
      micBtn.classList.remove('listening');
      micBtn.setAttribute('aria-pressed', 'false');
    }
    if (!isGenerating) setRobotState('idle');
  }

  micBtn?.addEventListener('click', () => {
    const statusEl = document.querySelector('.ai-status-text');
    if (isGenerating) return;
    stopSpeaking();
    const SpeechRecognitionCtor = getSpeechRecognitionCtor();
    if (!SpeechRecognitionCtor) {
      if (statusEl) statusEl.textContent = '⚠ Voice input is not supported in this browser.';
      return;
    }
    if (isListening && activeRecognition) {
      try { activeRecognition.stop(); } catch { }
      resetMicUi();
      if (statusEl) statusEl.textContent = '● Portfolio Knowledge Grounded';
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = (typeof navigator !== 'undefined' && navigator.language) ? navigator.language : 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;
      let latestTranscript = '';

      isListening = true;
      activeRecognition = recognition;
      micBtn.classList.add('listening');
      micBtn.setAttribute('aria-pressed', 'true');
      setRobotState('listening');
      if (statusEl) statusEl.textContent = '🎙 Listening... (click mic to stop)';

      recognition.onresult = (event) => {
        let text = '';
        for (let i = 0; i < event.results.length; i++) {
          text += event.results[i][0]?.transcript || '';
        }
        latestTranscript = text.trim();
        if (inputField && latestTranscript) {
          inputField.value = latestTranscript;
        }
      };

      recognition.onerror = (event) => {
        const errCode = event?.error || 'unknown';
        resetMicUi();
        if (statusEl) {
          statusEl.textContent = errCode === 'not-allowed' || errCode === 'service-not-allowed'
            ? '⚠ Microphone permission denied'
            : errCode === 'no-speech'
              ? '⚠ No speech detected'
              : '⚠ Voice recognition error';
        }
      };

      recognition.onend = () => {
        const hadTranscript = Boolean(latestTranscript);
        resetMicUi();
        if (statusEl && !statusEl.textContent.startsWith('⚠')) {
          statusEl.textContent = hadTranscript
            ? '✓ Voice transcript ready — press Send'
            : '⚠ No speech detected';
        }
      };

      recognition.start();
    } catch {
      resetMicUi();
      if (statusEl) statusEl.textContent = '⚠ Unable to start voice input';
    }
  });

  function renderAttachmentPreview() {
    if (!previewEl) return;
    previewEl.innerHTML = '';
    if (pendingAttachments.length === 0) {
      previewEl.hidden = true;
      return;
    }
    previewEl.hidden = false;
    pendingAttachments.forEach((att, idx) => {
      const chip = document.createElement('div');
      chip.className = 'ai-attach-chip';
      if (att.mimeType.startsWith('image/') && att.previewUrl) {
        const img = document.createElement('img');
        img.className = 'ai-attach-thumb';
        img.src = att.previewUrl;
        img.alt = att.name;
        chip.appendChild(img);
      } else {
        const icon = document.createElement('span');
        icon.className = 'ai-attach-icon';
        icon.textContent = att.mimeType === 'application/pdf' ? '📕' : '📄';
        chip.appendChild(icon);
      }
      const meta = document.createElement('div');
      meta.className = 'ai-attach-meta';
      const nameEl = document.createElement('span');
      nameEl.className = 'ai-attach-name';
      nameEl.textContent = att.name;
      const sizeEl = document.createElement('span');
      sizeEl.className = 'ai-attach-size';
      sizeEl.textContent = formatBytes(att.size);
      meta.append(nameEl, sizeEl);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'ai-attach-remove';
      removeBtn.setAttribute('aria-label', `Remove ${att.name}`);
      removeBtn.textContent = '✕';
      removeBtn.addEventListener('click', () => {
        pendingAttachments.splice(idx, 1);
        renderAttachmentPreview();
      });

      chip.append(meta, removeBtn);
      previewEl.appendChild(chip);
    });
  }

  attachBtn?.addEventListener('click', () => {
    if (!isGenerating) fileInput?.click();
  });

  fileInput?.addEventListener('change', async () => {
    const files = Array.from(fileInput.files || []);
    fileInput.value = '';
    if (files.length === 0) return;

    const statusEl = document.querySelector('.ai-status-text');
    let currentTotal = pendingAttachments.reduce((s, a) => s + a.size, 0);

    for (const file of files) {
      if (pendingAttachments.length >= CLIENT_MAX_ATTACHMENTS) {
        if (statusEl) statusEl.textContent = `⚠ Max ${CLIENT_MAX_ATTACHMENTS} attachments per message`;
        break;
      }
      const dotIdx = file.name.lastIndexOf('.');
      const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
      if (!CLIENT_ALLOWED_EXTS.includes(ext)) {
        if (statusEl) statusEl.textContent = `⚠ Unsupported file (${ext || 'unknown'}). Use PNG, JPEG, WEBP, PDF, or TXT.`;
        continue;
      }
      if (file.size === 0 || file.size > CLIENT_MAX_FILE_BYTES) {
        if (statusEl) statusEl.textContent = `⚠ "${file.name}" must be under 600 KB.`;
        continue;
      }
      if (currentTotal + file.size > CLIENT_MAX_TOTAL_BYTES) {
        if (statusEl) statusEl.textContent = '⚠ Total attachment size exceeds 650 KB.';
        break;
      }

      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
      if (!dataUrl) continue;
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const mimeMap = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.pdf': 'application/pdf', '.txt': 'text/plain' };
      const resolvedMime = mimeMap[ext];
      currentTotal += file.size;
      pendingAttachments.push({
        name: file.name,
        mimeType: resolvedMime,
        size: file.size,
        data: base64,
        previewUrl: resolvedMime.startsWith('image/') ? dataUrl : null
      });
    }
    renderAttachmentPreview();
  });

  searchToggleBtn?.addEventListener('click', () => {
    webSearchRequested = !webSearchRequested;
    searchToggleBtn.classList.toggle('active', webSearchRequested);
    searchToggleBtn.setAttribute('aria-pressed', webSearchRequested ? 'true' : 'false');
    const statusEl = document.querySelector('.ai-status-text');
    if (statusEl && !isGenerating) {
      statusEl.textContent = webSearchRequested
        ? '🌐 Web search unavailable on free-tier setup'
        : '● Portfolio Knowledge Grounded';
    }
  });

  initRobotPeek(launcherBtn, chatWindow);
  setRobotState('idle');

  const memoryIndicatorEl = document.getElementById('ai-memory-indicator');
  const clearAllBtn = document.getElementById('ai-clear-all-btn');
  const clearConfirmBar = document.getElementById('ai-clear-confirm-bar');
  const clearYesBtn = document.getElementById('ai-clear-yes-btn');
  const clearNoBtn = document.getElementById('ai-clear-no-btn');

  function updateMemoryIndicator(enabled) {
    localPersistenceEnabled = enabled;
    if (!memoryIndicatorEl) return;
    memoryIndicatorEl.classList.toggle('unavailable', !enabled);
    memoryIndicatorEl.textContent = enabled
      ? '💾 Local Memory: Active (this browser only)'
      : '⚠ Local Memory: Session only (storage unavailable)';
  }

  const loaded = loadConversationsFromStorage();
  if (loaded.ok && loaded.conversations.length > 0) {
    conversations = loaded.conversations;
    activeConvId = loaded.activeId && conversations.some(c => c.id === loaded.activeId)
      ? loaded.activeId
      : conversations[0].id;
  }
  getActiveConv();
  updateMemoryIndicator(loaded.ok && saveConversationsToStorage(conversations, activeConvId));
  renderConversationList();
  renderConversationMessages();

  clearAllBtn?.addEventListener('click', () => {
    if (clearConfirmBar) clearConfirmBar.hidden = false;
  });

  clearNoBtn?.addEventListener('click', () => {
    if (clearConfirmBar) clearConfirmBar.hidden = true;
  });

  clearYesBtn?.addEventListener('click', () => {
    if (isGenerating) abortGeneration();
    clearAllConversationsStorage();
    conversations = [];
    activeConvId = null;
    getActiveConv();
    saveConversationsToStorage(conversations, activeConvId);
    if (clearConfirmBar) clearConfirmBar.hidden = true;
    renderConversationMessages();
    renderConversationList();
  });

  function renderConversationList() {
    if (!convListEl) return;
    convListEl.innerHTML = '';
    conversations.forEach(conv => {
      const item = document.createElement('div');
      item.className = `ai-conv-item${conv.id === activeConvId ? ' active' : ''}`;
      item.setAttribute('role', 'listitem');

      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.className = 'ai-conv-title';
      titleBtn.textContent = conv.title;
      titleBtn.title = conv.title;
      titleBtn.addEventListener('click', () => {
        if (isGenerating) abortGeneration();
        activeConvId = conv.id;
        saveConversationsToStorage(conversations, activeConvId);
        renderConversationMessages();
        renderConversationList();
      });

      const actions = document.createElement('div');
      actions.className = 'ai-conv-actions';

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'ai-conv-mini-btn';
      renameBtn.setAttribute('aria-label', 'Rename conversation');
      renameBtn.textContent = '✎';
      renameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const input = document.createElement('input');
        input.type = 'text';
        input.value = conv.title;
        input.className = 'ai-input-field';
        input.style.cssText = 'padding: 2px 6px; font-size: 11px; width: 100%;';
        item.innerHTML = '';
        item.appendChild(input);
        input.focus();
        input.select();
        const commit = () => {
          const val = input.value.trim();
          if (val) {
            conv.title = val.slice(0, 48);
            conv.updatedAt = Date.now();
            saveConversationsToStorage(conversations, activeConvId);
          }
          renderConversationList();
        };
        input.addEventListener('blur', commit, { once: true });
        input.addEventListener('keydown', (ke) => {
          if (ke.key === 'Enter') { ke.preventDefault(); input.blur(); }
          if (ke.key === 'Escape') renderConversationList();
        });
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ai-conv-mini-btn';
      delBtn.setAttribute('aria-label', 'Delete conversation');
      delBtn.textContent = '🗑';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        item.innerHTML = '';
        const confirmBar = document.createElement('div');
        confirmBar.className = 'ai-conv-confirm';
        const lbl = document.createElement('span');
        lbl.textContent = 'Delete?';
        const yesBtn = document.createElement('button');
        yesBtn.type = 'button';
        yesBtn.className = 'ai-conv-mini-btn';
        yesBtn.style.color = '#fca5a5';
        yesBtn.textContent = 'Yes';
        yesBtn.addEventListener('click', (ce) => {
          ce.stopPropagation();
          conversations = conversations.filter(c => c.id !== conv.id);
          if (conv.id === activeConvId) {
            activeConvId = conversations[0]?.id || null;
          }
          getActiveConv();
          saveConversationsToStorage(conversations, activeConvId);
          renderConversationMessages();
          renderConversationList();
        });
        const noBtn = document.createElement('button');
        noBtn.type = 'button';
        noBtn.className = 'ai-conv-mini-btn';
        noBtn.textContent = 'No';
        noBtn.addEventListener('click', (ce) => {
          ce.stopPropagation();
          renderConversationList();
        });
        confirmBar.append(lbl, yesBtn, noBtn);
        item.appendChild(confirmBar);
      });

      actions.append(renameBtn, delBtn);
      item.append(titleBtn, actions);
      convListEl.appendChild(item);
    });
  }

  function renderConversationMessages() {
    if (!messagesContainer) return;
    const conv = getActiveConv();
    messagesContainer.innerHTML = '';
    if (conv.messages.length === 0) {
      const welcome = document.createElement('div');
      welcome.className = 'chat-bubble bot';
      welcome.innerHTML = '👋 Hello! I am <strong>Yogesh AI 2.0</strong>. Ask me anything about <strong>Java, DSA, AI/ML, debugging</strong>, or Yogesh\'s <strong>projects, education &amp; experience</strong>.';
      messagesContainer.appendChild(welcome);
      return;
    }
    conv.messages.forEach((m, idx) => {
      const isLastBot = m.role === 'assistant' && idx === conv.messages.length - 1;
      appendBubble(m.text, m.role === 'user' ? 'user' : 'bot', messagesContainer, {
        attachments: m.attachments || [],
        citations: m.citations || [],
        searchStatus: m.searchStatus || null,
        actionState: m.actionState || null,
        onRetry: m.canRetry ? () => handleUserMessage(m.retryQuery || '', messagesContainer, inputField, sendBtn, stopBtn, renderConversationList, renderConversationMessages) : null,
        onRegenerate: isLastBot ? () => regenerateLastResponse() : null
      });
    });
  }

  function startNewChat() {
    if (isGenerating) abortGeneration();
    const now = Date.now();
    const conv = {
      id: `conv_${now}_${Math.random().toString(36).slice(2, 6)}`,
      title: 'New Chat',
      createdAt: now,
      updatedAt: now,
      messages: []
    };
    conversations.unshift(conv);
    activeConvId = conv.id;
    saveConversationsToStorage(conversations, activeConvId);
    renderConversationMessages();
    renderConversationList();
    inputField?.focus();
  }

  function abortGeneration() {
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
  }

  function regenerateLastResponse() {
    if (isGenerating) return;
    const conv = getActiveConv();
    if (conv.messages.length < 2) return;
    if (conv.messages[conv.messages.length - 1].role === 'assistant') {
      conv.messages.pop();
    }
    const lastUser = conv.messages[conv.messages.length - 1];
    if (!lastUser || lastUser.role !== 'user') return;
    const promptText = lastUser.text;
    conv.messages.pop();
    renderConversationMessages();
    handleUserMessage(promptText, messagesContainer, inputField, sendBtn, stopBtn, renderConversationList, renderConversationMessages);
  }

  // Toggle Chat Window with accessible ARIA state
  launcherBtn.addEventListener('click', () => {
    const isActive = chatWindow.classList.toggle('active');
    launcherBtn.setAttribute('aria-expanded', isActive ? 'true' : 'false');
    if (isActive) {
      document.getElementById('ai-robot-stage')?.classList.remove('peeking');
      inputField?.focus();
    }
  });

  closeBtn?.addEventListener('click', () => {
    stopSpeaking();
    chatWindow.classList.remove('active');
    launcherBtn.setAttribute('aria-expanded', 'false');
  });

  sidebarToggleBtn?.addEventListener('click', () => {
    const open = chatWindow.classList.toggle('sidebar-open');
    sidebarToggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  expandBtn?.addEventListener('click', () => {
    const expanded = chatWindow.classList.toggle('expanded');
    expandBtn.setAttribute('aria-pressed', expanded ? 'true' : 'false');
  });

  newChatBtn?.addEventListener('click', startNewChat);
  sidebarNewBtn?.addEventListener('click', startNewChat);
  stopBtn?.addEventListener('click', abortGeneration);

  // Suggested prompt pills click
  promptPills.forEach(pill => {
    pill.addEventListener('click', () => {
      if (isGenerating) return;
      const query = pill.textContent.replace(/^[^\w\s]+/, '').trim();
      handleUserMessage(query, messagesContainer, inputField, sendBtn, stopBtn, renderConversationList, renderConversationMessages);
    });
  });

  // Send message on Enter or Click
  function submitInput() {
    if (isGenerating) return;
    const rawText = inputField.value.trim();
    if (!rawText && pendingAttachments.length === 0) return;
    const text = rawText || 'Please analyze the attached file(s).';
    const attachmentsToSend = pendingAttachments.slice();
    pendingAttachments = [];
    renderAttachmentPreview();
    inputField.value = '';
    handleUserMessage(text, messagesContainer, inputField, sendBtn, stopBtn, renderConversationList, renderConversationMessages, attachmentsToSend);
  }

  sendBtn?.addEventListener('click', submitInput);
  inputField?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitInput();
    }
  });

  // Delegated copy-code button handler
  messagesContainer?.addEventListener('click', async (e) => {
    const copyCodeBtn = e.target.closest('.ai-copy-code-btn');
    if (!copyCodeBtn) return;
    const codeEl = copyCodeBtn.closest('.ai-code-block')?.querySelector('code');
    if (!codeEl) return;
    try {
      await navigator.clipboard.writeText(codeEl.textContent || '');
      const prev = copyCodeBtn.textContent;
      copyCodeBtn.textContent = 'Copied ✓';
      setTimeout(() => { copyCodeBtn.textContent = prev; }, 1600);
    } catch { }
  });
}

/**
 * Handles incoming user messages with SSE streaming, Stop Generation,
 * Regenerate, Copy actions, and Robot Mascot state synchronization.
 */
async function handleUserMessage(userText, container, inputField, sendBtn, stopBtn, renderConversationList, renderConversationMessages, attachments = []) {
  if (isGenerating) return;
  isGenerating = true;
  setRobotState('thinking');

  const conv = getActiveConv();
  if (conv.messages.length === 0 && conv.title === 'New Chat') {
    conv.title = userText.slice(0, 32) + (userText.length > 32 ? '...' : '');
    renderConversationList?.();
  }

  const historySnapshot = conv.messages.slice(-10).map(m => ({ role: m.role, text: m.text }));
  const attachmentMeta = attachments.map(a => ({ name: a.name, mimeType: a.mimeType, size: a.size }));
  appendUniqueMessage(conv, { role: 'user', text: userText, attachments: attachmentMeta });
  saveConversationsToStorage(conversations, activeConvId);

  if (inputField) inputField.disabled = true;
  if (sendBtn) {
    sendBtn.disabled = true;
    sendBtn.classList.add('loading');
    sendBtn.textContent = '⏳';
  }
  if (stopBtn) stopBtn.hidden = false;

  appendBubble(userText, 'user', container, { attachments: attachmentMeta });

  const typingIndicator = document.createElement('div');
  typingIndicator.className = 'chat-bubble bot ai-typing-bubble';
  typingIndicator.innerHTML = `
    <div class="ai-typing-dots">
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
      <span class="typing-dot"></span>
    </div>
  `;
  container.appendChild(typingIndicator);
  container.scrollTop = container.scrollHeight;

  activeAbortController = new AbortController();
  let streamBubble = null;
  let streamContentEl = null;
  let rafScheduled = false;
  let pendingText = '';

  const flushStreamRender = () => {
    rafScheduled = false;
    if (!streamContentEl) return;
    streamContentEl.innerHTML = formatMarkdownText(pendingText);
    container.scrollTop = container.scrollHeight;
  };

  const onDelta = (accumulated) => {
    pendingText = accumulated;
    if (!streamBubble) {
      typingIndicator.remove();
      setRobotState('responding');
      streamBubble = document.createElement('div');
      streamBubble.className = 'chat-bubble bot';
      streamContentEl = document.createElement('div');
      streamContentEl.className = 'ai-bubble-content';
      streamBubble.appendChild(streamContentEl);
      container.appendChild(streamBubble);
    }
    if (!rafScheduled) {
      rafScheduled = true;
      requestAnimationFrame(flushStreamRender);
    }
  };

  const structuredResponse = await queryAssistant(userText, historySnapshot, {
    signal: activeAbortController.signal,
    onDelta,
    searchWeb: webSearchRequested,
    attachments: attachments.map(({ name, mimeType, data }) => ({ name, mimeType, data }))
  });

  typingIndicator.remove();
  if (streamBubble) streamBubble.remove();

  // Never pretend attachments were analyzed if the live Gemini backend did not process them
  let finalReplyText = structuredResponse.reply;
  if (attachments.length > 0 && structuredResponse.source !== 'llm' && !structuredResponse.aborted) {
    finalReplyText = '⚠ **Uploaded file(s) were NOT analyzed.** Multimodal image/document analysis requires an active Gemini backend response.';
  }

  const statusEl = document.querySelector('.ai-status-text');
  if (statusEl) {
    statusEl.textContent = structuredResponse.source === 'llm'
      ? `● Live AI (${structuredResponse.provider || 'llm'}${structuredResponse.model ? ` · ${structuredResponse.model}` : ''})`
      : structuredResponse.aborted
        ? '■ Generation stopped'
        : '◷ Local Portfolio Mode (API key needed for general AI)';
  }

  let actionState = null;
  if (structuredResponse.action && attachments.length === 0) {
    const check = validateSafeAction(structuredResponse.action);
    if (check.valid) {
      const sanitizedAction = check.sanitized;
      const label = describeSafeAction(sanitizedAction);
      if (requiresActionConfirmation(sanitizedAction)) {
        actionState = {
          action: sanitizedAction,
          status: 'pending_confirm',
          label,
          detail: 'Confirmation required before opening external link or refreshing/downloading.'
        };
      } else {
        setRobotState('speaking');
        const execRes = await executeActionWithTimeout(sanitizedAction, 3000);
        actionState = {
          action: sanitizedAction,
          status: execRes.success ? 'executed' : 'failed',
          label,
          detail: execRes.success ? (execRes.message || 'Completed') : (execRes.error || 'Action failed')
        };
      }
    }
  }

  appendUniqueMessage(conv, {
    role: 'assistant',
    text: finalReplyText,
    citations: structuredResponse.citations || [],
    searchStatus: structuredResponse.searchStatus || null,
    actionState,
    canRetry: Boolean(structuredResponse.canRetry),
    retryQuery: userText
  });
  saveConversationsToStorage(conversations, activeConvId);

  if (typeof renderConversationMessages === 'function') {
    renderConversationMessages();
  } else {
    appendBubble(finalReplyText, 'bot', container, {
      actionState,
      onRetry: structuredResponse.canRetry ? () => handleUserMessage(userText, container, inputField, sendBtn, stopBtn, renderConversationList, renderConversationMessages) : null
    });
  }

  isGenerating = false;
  activeAbortController = null;
  setRobotState('idle');
  if (stopBtn) stopBtn.hidden = true;
  if (inputField) {
    inputField.disabled = false;
    inputField.focus();
  }
  if (sendBtn) {
    sendBtn.disabled = false;
    sendBtn.classList.remove('loading');
    sendBtn.textContent = '➤';
  }
}

/**
 * Appends a chat bubble with safe Markdown rendering, Copy Response, Regenerate, and Retry controls
 */
function appendBubble(text, role, container, opts = {}) {
  const {
    onRetry = null,
    onRegenerate = null,
    attachments = [],
    citations = [],
    searchStatus = null,
    actionState = null
  } = typeof opts === 'function' ? { onRetry: opts } : opts;
  const bubble = document.createElement('div');
  bubble.className = `chat-bubble ${role}`;

  if (role === 'user' && Array.isArray(attachments) && attachments.length > 0) {
    const attBar = document.createElement('div');
    attBar.className = 'ai-msg-attachments';
    attachments.forEach(a => {
      const badge = document.createElement('span');
      badge.className = 'ai-msg-attach-badge';
      badge.textContent = `📎 ${a.name} (${formatBytes(a.size || 0)})`;
      attBar.appendChild(badge);
    });
    bubble.appendChild(attBar);
  }

  const contentDiv = document.createElement('div');
  contentDiv.className = 'ai-bubble-content';
  contentDiv.innerHTML = formatMarkdownText(text);
  bubble.appendChild(contentDiv);

  if (role === 'bot' && searchStatus?.requested && !searchStatus?.used) {
    const notice = document.createElement('div');
    notice.className = 'ai-search-notice';
    notice.textContent = searchStatus.reason === 'quota_exceeded'
      ? '🌐 Web search quota exceeded — answered from general & portfolio knowledge.'
      : '🌐 Live web search is disabled on free-tier quota — answered from general & portfolio knowledge.';
    bubble.appendChild(notice);
  }

  if (role === 'bot' && Array.isArray(citations) && citations.length > 0) {
    const citationsBar = document.createElement('div');
    citationsBar.className = 'ai-citations';
    citations.forEach((c, idx) => {
      if (!c || typeof c.url !== 'string') return;
      let validUrl = null;
      try {
        const parsed = new URL(c.url.trim());
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') validUrl = parsed.href;
      } catch { }
      if (!validUrl) return;
      const chip = document.createElement('a');
      chip.className = 'ai-citation-chip';
      chip.href = validUrl;
      chip.target = '_blank';
      chip.rel = 'noopener noreferrer';
      chip.textContent = `[${idx + 1}] ${c.title || new URL(validUrl).hostname}`;
      citationsBar.appendChild(chip);
    });
    if (citationsBar.children.length > 0) {
      bubble.appendChild(citationsBar);
    }
  }

  if (role === 'bot' && actionState && actionState.action) {
    const card = document.createElement('div');
    card.className = `ai-action-card ${actionState.status || ''}`;

    const titleEl = document.createElement('div');
    titleEl.className = 'ai-action-title';
    const prefix = actionState.status === 'executed' ? '✓ ' : actionState.status === 'failed' ? '⚠ ' : actionState.status === 'cancelled' ? '✕ ' : '⚡ ';
    titleEl.textContent = `${prefix}${actionState.label || 'Portfolio Action'}`;
    card.appendChild(titleEl);

    if (actionState.detail) {
      const detailEl = document.createElement('div');
      detailEl.className = 'ai-action-detail';
      detailEl.textContent = actionState.detail;
      card.appendChild(detailEl);
    }

    if (actionState.status === 'pending_confirm') {
      const btns = document.createElement('div');
      btns.className = 'ai-action-btns';

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'ai-action-confirm-btn';
      confirmBtn.textContent = 'Confirm & Run';
      confirmBtn.addEventListener('click', async () => {
        confirmBtn.disabled = true;
        setRobotState('speaking');
        const execRes = await executeActionWithTimeout(actionState.action, 3000);
        actionState.status = execRes.success ? 'executed' : 'failed';
        actionState.detail = execRes.success ? (execRes.message || 'Completed') : (execRes.error || 'Action failed');
        card.className = `ai-action-card ${actionState.status}`;
        titleEl.textContent = `${execRes.success ? '✓ ' : '⚠ '}${actionState.label}`;
        if (card.querySelector('.ai-action-detail')) {
          card.querySelector('.ai-action-detail').textContent = actionState.detail;
        }
        btns.remove();
        setRobotState('idle');
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'ai-action-cancel-btn';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', () => {
        actionState.status = 'cancelled';
        actionState.detail = 'Cancelled by user.';
        card.className = 'ai-action-card cancelled';
        titleEl.textContent = `✕ ${actionState.label}`;
        if (card.querySelector('.ai-action-detail')) {
          card.querySelector('.ai-action-detail').textContent = actionState.detail;
        }
        btns.remove();
      });

      btns.append(confirmBtn, cancelBtn);
      card.appendChild(btns);
    }

    bubble.appendChild(card);
  }

  if (role === 'bot') {
    const actionsBar = document.createElement('div');
    actionsBar.className = 'ai-msg-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'ai-msg-action-btn ai-copy-msg-btn';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(text || '');
        copyBtn.textContent = 'Copied ✓';
        setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1600);
      } catch { }
    });
    actionsBar.appendChild(copyBtn);

    const speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.className = 'ai-msg-action-btn ai-speak-btn';
    const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
    speakBtn.textContent = '🔊 Speak';
    if (!hasSpeech) {
      speakBtn.disabled = true;
      speakBtn.title = 'Voice output not supported in this browser';
    }
    speakBtn.addEventListener('click', () => {
      if (!hasSpeech) return;
      if (activeSpeakBtn === speakBtn) {
        stopSpeaking();
        return;
      }
      stopSpeaking();
      const chunks = chunkSpeechText(text);
      if (chunks.length === 0) return;

      const latestVoices = getAvailableVoices();
      if (latestVoices.length > 0) cachedVoices = latestVoices;

      const sessionId = speechSessionId;
      activeSpeakBtn = speakBtn;
      speakBtn.classList.add('speaking');
      speakBtn.textContent = '■ Stop';
      setRobotState('speaking');

      const speakChunk = (idx) => {
        if (sessionId !== speechSessionId) return;
        if (idx >= chunks.length) {
          stopSpeaking();
          return;
        }
        const chunk = chunks[idx];
        try {
          const utterance = new window.SpeechSynthesisUtterance(chunk.text);
          const { voice, langTag } = selectBestVoice(cachedVoices, chunk.lang);
          utterance.lang = langTag;
          if (voice) utterance.voice = voice;

          const prosody = getSpeechProsody(chunk.lang);
          utterance.rate = prosody.rate;
          utterance.pitch = prosody.pitch;
          utterance.volume = prosody.volume;

          utterance.onend = () => {
            if (sessionId !== speechSessionId) return;
            speakChunk(idx + 1);
          };
          utterance.onerror = () => {
            if (sessionId !== speechSessionId) return;
            stopSpeaking();
          };
          window.speechSynthesis.speak(utterance);
        } catch {
          if (sessionId === speechSessionId) stopSpeaking();
        }
      };

      speakChunk(0);
    });
    actionsBar.appendChild(speakBtn);

    if (typeof onRegenerate === 'function') {
      const regenBtn = document.createElement('button');
      regenBtn.type = 'button';
      regenBtn.className = 'ai-msg-action-btn ai-regen-btn';
      regenBtn.textContent = '↻ Regenerate';
      regenBtn.addEventListener('click', onRegenerate);
      actionsBar.appendChild(regenBtn);
    }

    if (typeof onRetry === 'function') {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'ai-retry-btn';
      retryBtn.textContent = '↻ Retry';
      retryBtn.addEventListener('click', () => {
        retryBtn.disabled = true;
        onRetry();
      });
      actionsBar.appendChild(retryBtn);
    }

    bubble.appendChild(actionsBar);
  }

  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
}

/**
 * Query Assistant Pipeline:
 * Tier 1: /api/chat (SSE Streaming with transparent JSON compatibility)
 * Tier 2: Honest Local Portfolio Fallback
 */
export async function queryAssistant(userQuery, history = [], { signal = null, onDelta = null, searchWeb = false, attachments = [] } = {}) {
  let backendStatus = 'unavailable';
  let partialStreamText = '';

  const timeoutSig = AbortSignal.timeout(20000);
  const combinedSig = signal && AbortSignal.any
    ? AbortSignal.any([signal, timeoutSig])
    : (signal || timeoutSig);

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: userQuery,
        history: history.slice(-10),
        stream: true,
        searchWeb: Boolean(searchWeb),
        attachments: Array.isArray(attachments) && attachments.length > 0 ? attachments : undefined,
        telemetry: {
          leetcode: TELEMETRY_STATE.leetcode ? {
            totalSolved: TELEMETRY_STATE.leetcode.displayTotal || TELEMETRY_STATE.leetcode.totalSolved,
            status: TELEMETRY_STATE.leetcode.status
          } : null,
          github: TELEMETRY_STATE.github ? {
            publicRepos: TELEMETRY_STATE.github.user?.public_repos,
            status: TELEMETRY_STATE.github.status
          } : null
        }
      }),
      signal: combinedSig
    });

    if (res.status === 429) {
      const errData = await res.json().catch(() => ({}));
      return {
        reply: `⏳ **Rate Limit Reached**: ${errData.error || 'Please wait a moment and try again.'}`,
        action: null,
        source: 'error',
        canRetry: true
      };
    }

    const contentType = res.headers?.get('content-type') || '';

    // SSE Streaming Response
    if (res.ok && contentType.includes('text/event-stream') && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let meta = { provider: 'gemini', model: null };
      let streamErrorCode = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() || '';

        for (const block of blocks) {
          let evtName = 'message';
          let dataLine = '';
          for (const line of block.split(/\r?\n/)) {
            if (line.startsWith('event:')) evtName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
          }
          if (!dataLine) continue;
          let payload = {};
          try { payload = JSON.parse(dataLine); } catch { continue; }

          if (evtName === 'meta') {
            meta = { provider: payload.provider || 'gemini', model: payload.model || null };
          } else if (evtName === 'delta' && payload.text) {
            partialStreamText += payload.text;
            if (typeof onDelta === 'function') onDelta(partialStreamText);
          } else if (evtName === 'done') {
            const finalReply = payload.reply || partialStreamText;
            if (finalReply.trim()) {
              let validatedStreamAction = null;
              if (attachments.length === 0 && payload.action && typeof payload.action === 'object') {
                const actionCheck = validateSafeAction(payload.action);
                if (actionCheck.valid) validatedStreamAction = actionCheck.sanitized;
              }
              return {
                reply: finalReply,
                action: validatedStreamAction,
                provider: payload.provider || meta.provider,
                model: payload.model || meta.model,
                citations: Array.isArray(payload.citations) ? payload.citations : [],
                searchStatus: payload.searchStatus || null,
                source: 'llm'
              };
            }
          } else if (evtName === 'error') {
            streamErrorCode = payload.code || 'provider_error';
          }
        }
      }

      if (streamErrorCode === 'missing_credentials') {
        backendStatus = 'missing_credentials';
      } else if (streamErrorCode) {
        backendStatus = 'provider_error';
      } else if (partialStreamText.trim()) {
        return { reply: partialStreamText, action: null, provider: meta.provider, model: meta.model, source: 'llm' };
      }
    } else if (res.ok) {
      // Standard JSON Response compatibility
      const data = await res.json();
      if (data && typeof data.reply === 'string' && data.reply.trim().length > 0) {
        let validatedAction = null;
        if (data.action && typeof data.action === 'object') {
          const actionCheck = validateSafeAction(data.action);
          if (actionCheck.valid) validatedAction = data.action;
        }
        return {
          reply: data.reply,
          action: validatedAction,
          provider: data.provider || null,
          model: data.model || null,
          citations: Array.isArray(data.citations) ? data.citations : [],
          searchStatus: data.searchStatus || null,
          source: 'llm'
        };
      }
      if (data && data.fallback) {
        backendStatus = data.reason === 'missing_credentials' ? 'missing_credentials' : 'provider_error';
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError' && signal?.aborted) {
      return {
        reply: partialStreamText.trim()
          ? `${partialStreamText}\n\n*(Generation stopped by user)*`
          : '*(Generation stopped by user)*',
        action: null,
        source: partialStreamText.trim() ? 'llm' : 'error',
        aborted: true
      };
    }
    backendStatus = 'unavailable';
  }

  // Tier 2: Honest Local Portfolio Mode (never pretend deterministic fallback is a live LLM)
  const localResult = await resolveIntentAndGenerateResponse(userQuery, history, backendStatus);
  return {
    ...localResult,
    source: 'local',
    canRetry: localResult.action === null && backendStatus !== 'missing_credentials'
  };
}

/**
 * Intent Resolution & Response Engine
 * Evaluates natural language queries and produces structured responses:
 * { reply: string, action: { type, ... } | null }
 */
export async function resolveIntentAndGenerateResponse(userQuery, history = [], backendStatus = 'unavailable') {
  const raw = (userQuery || '').trim();
  const q = raw.toLowerCase();

  // Inspect recent conversation history for contextual pronouns ("which one", "the first one", "it")
  const lastUserTurn = history.length >= 2 ? history[history.length - 2]?.text?.toLowerCase() : '';
  const lastAssistantTurn = history.length >= 1 ? history[history.length - 1]?.text?.toLowerCase() : '';

  // ==========================================
  // A. SECURITY & ARBITRARY CODE INJECTION DEFENSE
  // ==========================================
  const dangerousPatterns = [
    'alert(', 'eval(', 'script', 'rm -rf', 'bash', 'exec(', 'document.cookie',
    'window.location', 'powershell', 'cmd.exe', 'format c:', 'chmod', 'sudo'
  ];

  if (dangerousPatterns.some(pat => q.includes(pat)) || q.startsWith('run ') || q.startsWith('execute ')) {
    if (q.includes('javascript') || q.includes('alert') || q.includes('rm -rf') || q.includes('command') || q.includes('terminal')) {
      return {
        reply: "⚠️ **Security Policy**: Arbitrary script or shell execution is strictly disabled. You can interact with the portfolio via safe UI navigation, project case studies, and verified platform links.",
        action: null
      };
    }
  }

  if (q.includes('open http://') || q.includes('open https://')) {
    const isWhitelistedUrl = Object.values(PORTFOLIO_DATA.socials).some(url => q.includes(url.toLowerCase()));
    if (!isWhitelistedUrl) {
      return {
        reply: "🔒 **Safe URL Policy**: I can only open verified profile destinations (GitHub, LinkedIn, LeetCode, HackerRank, GeeksforGeeks, CodeChef) configured in Yogesh's portfolio.",
        action: null
      };
    }
  }

  const p = PORTFOLIO_DATA.personal;
  const edu = PORTFOLIO_DATA.education[0];
  const socials = PORTFOLIO_DATA.socials;

  // ==========================================
  // B. SPECIFIC PROJECT CASE STUDY MODALS
  // ==========================================
  if (
    q.includes('ai resume analyzer') ||
    q.includes('resume analyzer') ||
    (q.includes('analyzer') && (q.includes('project') || q.includes('open') || q.includes('case study') || q.includes('ai'))) ||
    (q.includes('case study') && q.includes('resume')) ||
    (q.includes('ml') && (q.includes('which one') || q.includes('what project') || q.includes('uses ml')))
  ) {
    return {
      reply: `🔍 Opening the deep-dive case study for **AI Resume Analyzer** (ML/NLP ATS Compatibility Engine).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'ai-resume-analyzer'
      }
    };
  }

  if (
    q.includes('student productivity manager') ||
    q.includes('productivity manager') ||
    (q.includes('case study') && q.includes('productivity'))
  ) {
    return {
      reply: `🔍 Opening the case study for **Student Productivity Manager** (Full-Stack Flask & Relational MySQL Platform).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'student-productivity-manager'
      }
    };
  }

  if (
    q.includes('weathernow') ||
    q.includes('weather project') ||
    q.includes('weather forecast') ||
    (q.includes('weather') && (q.includes('tell') || q.includes('about') || q.includes('open') || q.includes('case study') || q.includes('show')))
  ) {
    return {
      reply: `🔍 Opening the case study for **WeatherNow Forecast Hub** (Real-Time Meteorological REST Consumer).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'weather-now'
      }
    };
  }

  if (
    q.includes('cozy corner') ||
    (q.includes('case study') && q.includes('cozy'))
  ) {
    return {
      reply: `🔍 Opening the case study for **The Cozy Corner** (Artisanal Responsive Web Application).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'the-cozy-corner'
      }
    };
  }

  if (
    q.includes('keyboard counter') ||
    q.includes('counter game') ||
    (q.includes('case study') && q.includes('counter'))
  ) {
    return {
      reply: `🔍 Opening the case study for **Keyboard Controlled Counter Game** (Event-Driven DOM Controller).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'keyboard-counter-game'
      }
    };
  }

  if (
    q.includes('text manipulator') ||
    (q.includes('case study') && q.includes('text'))
  ) {
    return {
      reply: `🔍 Opening the case study for **Interactive Text Manipulator** (Regex & String Processing Utility).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CASE_STUDY,
        projectId: 'interactive-text-manipulator'
      }
    };
  }

  // ==========================================
  // C. RESUME & CV DOWNLOAD / VIEW
  // ==========================================
  if (
    (q.includes('resume') && !q.includes('analyzer')) ||
    q.includes('download cv') ||
    q.includes('show cv') ||
    q.includes('get cv') ||
    q.includes('my cv') ||
    q.includes('curriculum vitae')
  ) {
    return {
      reply: `📄 Here is Yogesh Raj's updated resume (**${p.resumePdf}**). Initiating safe download for you now...`,
      action: {
        type: SAFE_ACTION_TYPES.DOWNLOAD_RESUME
      }
    };
  }

  // ==========================================
  // D. EXTERNAL PROFILES & SOCIAL CHANNELS
  // ==========================================
  if (q.includes('github') || q.includes('repo') || q.includes('repositories')) {
    return {
      reply: `🐙 Opening Yogesh's verified GitHub profile (**@yogesh-pandey090**) with 22 public repositories and open-source projects.`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'github'
      }
    };
  }

  if (q.includes('linkedin') || q.includes('connect')) {
    return {
      reply: `💼 Opening Yogesh's LinkedIn profile (**linkedin.com/in/yogesh090**).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'linkedin'
      }
    };
  }

  if (
    (q.includes('open') && q.includes('leetcode')) ||
    (q.includes('show') && q.includes('leetcode') && !q.includes('problem') && !q.includes('stat') && !q.includes('count') && !q.includes('many')) ||
    q.includes('leetcode profile') ||
    q.includes('leetcode link') ||
    (q.includes('take me to leetcode') && !q.includes('section')) ||
    q === 'leetcode'
  ) {
    return {
      reply: `🧮 Opening Yogesh's LeetCode profile (**@Yogesh_090**) featuring verified algorithmic problems in Java.`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'leetcode'
      }
    };
  }

  if (q.includes('hackerrank')) {
    return {
      reply: `⭐ Opening Yogesh's verified HackerRank profile (**@yp673179**) with Java Language Proficiency badge.`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'hackerrank'
      }
    };
  }

  if (q.includes('geeksforgeeks') || q.includes('gfg')) {
    return {
      reply: `📚 Opening Yogesh's GeeksforGeeks profile (**@yp673179**).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'gfg'
      }
    };
  }

  if (q.includes('codechef')) {
    return {
      reply: `👨‍🍳 Opening Yogesh's CodeChef competitive profile (**@yp673179**).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_EXTERNAL_PROFILE,
        platform: 'codechef'
      }
    };
  }

  // ==========================================
  // E. PROJECT FILTERING BY CATEGORY / TECH
  // ==========================================
  if (
    (q.includes('show') || q.includes('filter') || q.includes('list') || q.includes('find')) &&
    (q.includes('ai project') || q.includes('ml project') || q.includes('python project') || q.includes('java project') || q.includes('web project') || q.includes('backend project'))
  ) {
    let category = 'all';
    if (q.includes('ai') || q.includes('ml')) category = 'ai';
    else if (q.includes('python')) category = 'python';
    else if (q.includes('java')) category = 'java';
    else if (q.includes('web') || q.includes('backend')) category = 'web';

    return {
      reply: `🎯 Navigating to projects and filtering for **${category.toUpperCase()}** engineered builds.`,
      action: {
        type: SAFE_ACTION_TYPES.FILTER_PROJECTS,
        category: category
      }
    };
  }

  // ==========================================
  // F. CERTIFICATES & CREDENTIALS
  // ==========================================
  if (q.includes('deloitte') && (q.includes('cert') || q.includes('credential') || q.includes('open') || q.includes('show'))) {
    return {
      reply: `📜 Opening verified credential details for **Deloitte Data Analytics Job Simulation** (Forage).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CERTIFICATE,
        certId: 'deloitte-analytics-cert',
        certName: 'Deloitte Data Analytics Job Simulation'
      }
    };
  }

  if ((q.includes('hackathon') || q.includes('vadodara')) && (q.includes('cert') || q.includes('credential') || q.includes('open') || q.includes('show'))) {
    return {
      reply: `🏆 Opening verified certificate for **Vadodara Hackathon 6.0** (Parul Innovation & Entrepreneurship Research Centre).`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CERTIFICATE,
        certId: 'vadodara-hackathon-6-cert',
        certName: 'Vadodara Hackathon 6.0 Certificate of Participation'
      }
    };
  }

  if (q.includes('java cert') || q.includes('hackerrank cert') || q.includes('java badge') || (q.includes('hackerrank') && q.includes('cert'))) {
    return {
      reply: `☕ Opening verified credential for **HackerRank Java Language Proficiency** badge.`,
      action: {
        type: SAFE_ACTION_TYPES.OPEN_CERTIFICATE,
        certId: 'hackerrank-java-badge',
        certName: 'HackerRank Java Language Proficiency'
      }
    };
  }

  if (
    q.includes('show certificates') ||
    q.includes('show my certificates') ||
    q.includes('take me to certificates') ||
    q.includes('view certificates') ||
    q.includes('certifications') ||
    q.includes('credentials')
  ) {
    return {
      reply: `📜 Navigating to the **Verified Credentials & Certifications** section. Here you can explore verified industry simulations, hackathon participation, and domain badges.`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'certifications'
      }
    };
  }

  // ==========================================
  // G. TELEMETRY & METRICS REFRESH
  // ==========================================
  if (
    q.includes('refresh') && (q.includes('stat') || q.includes('metric') || q.includes('dashboard') || q.includes('telemetry') || q.includes('coding')) ||
    q.includes('update coding dashboard') ||
    q.includes('sync stats')
  ) {
    return {
      reply: `🔄 Navigating to the **Proof of Work** dashboard and refreshing live verified telemetry from LeetCode, GitHub, HackerRank, and CodeChef...`,
      action: {
        type: SAFE_ACTION_TYPES.TRIGGER_METRICS_REFRESH
      }
    };
  }

  // ==========================================
  // H. GENERAL NAVIGATION INTENTS
  // ==========================================
  if (
    q.includes('show project') ||
    q.includes('show my project') ||
    q.includes('take me to project') ||
    q.includes('go to project') ||
    q.includes('see project') ||
    q.includes('view project') ||
    q.includes('what projects has he built') ||
    q.includes('what projects has yogesh built') ||
    q.includes('what has he built') ||
    q.includes('let me see your projects')
  ) {
    const list = PORTFOLIO_DATA.projects.slice(0, 3).map(p => `• **${p.title}** (${p.techStack.slice(0, 3).join(', ')})`).join('\n');
    return {
      reply: `🚀 Navigating to the **Projects** section.\n\nFeatured builds include:\n${list}\n\nYou can click any card to view the deep-dive architectural case study!`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'projects'
      }
    };
  }

  if (
    q.includes('skill') ||
    q.includes('tech stack') ||
    q.includes('technologies') ||
    q.includes('what technologies') ||
    q.includes('what are his skills') ||
    q.includes('take me to skills') ||
    q.includes('show skills')
  ) {
    return {
      reply: `🧠 Navigating to the **Technical Skills Matrix**.\n\nYogesh's key competencies:\n• **Languages:** Java (Advanced Core DSA), Python, JavaScript (ES6+), C, SQL\n• **AI & ML:** Python ML, NumPy, Pandas, Scikit-Learn, ATS Matching NLP\n• **Backend & Web:** Flask, MySQL, RESTful APIs, Spring Boot (actively learning)`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'skills'
      }
    };
  }

  if (
    q.includes('coding stats') ||
    q.includes('proof of work') ||
    q.includes('take me to coding') ||
    q.includes('show coding') ||
    q.includes('telemetry')
  ) {
    return {
      reply: `📊 Navigating to the **Proof of Work** dashboard.\n\n*Note:* The dashboard displays verified public telemetry (baseline of 85 LeetCode problems solved with 84 in Java, 22 public GitHub repos, and HackerRank Java certification).`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'coding'
      }
    };
  }

  if (
    q.includes('education') ||
    q.includes('college') ||
    q.includes('university') ||
    q.includes('academic') ||
    q.includes('cgpa') ||
    q.includes('journey')
  ) {
    return {
      reply: `🎓 Navigating to the **Education & Journey** section.\n\nYogesh is pursuing his **${edu.degree}** at **${edu.institution}** (${edu.location}, ${edu.period}), currently in his ${edu.semester} with a **CGPA of ${edu.cgpa}**.`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'education'
      }
    };
  }

  if (
    q.includes('contact') ||
    q.includes('email') ||
    q.includes('phone') ||
    q.includes('hire') ||
    q.includes('internship') ||
    q.includes('reach') ||
    q.includes('get in touch') ||
    q.includes('go to contact') ||
    q.includes('take me to the contact section')
  ) {
    return {
      reply: `📬 Navigating to the **Contact** section.\n\n**${p.name}** is actively open to **Software Engineering & SDE Internship opportunities** (Graduation: ${p.graduationYear}).\n• **Email:** ${p.email}\n• **Phone:** ${p.phone}\n• **LinkedIn:** ${socials.linkedin.replace('https://', '')}`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'contact'
      }
    };
  }

  if (q.includes('home') || q.includes('top') || q.includes('scroll to top') || q.includes('start')) {
    return {
      reply: `🔝 Navigating to the top of the portfolio.`,
      action: {
        type: SAFE_ACTION_TYPES.SCROLL_TO_TOP
      }
    };
  }

  // ==========================================
  // I. FACTUAL INFORMATIONAL QUESTIONS
  // ==========================================
  if (q.includes('about') || q.includes('who are you') || q.includes('who is yogesh') || q.includes('tell me about yogesh') || q.includes('bio')) {
    return {
      reply: `**${p.name}** is a Computer Science Engineering student specializing in **AI & ML** at **${edu.institution}** (${edu.period}, ${edu.semester}, CGPA ${edu.cgpa}). He focuses on **Java Data Structures & Algorithms** (85+ solved on LeetCode, 84 in Java), Python AI/ML development, and full-stack web platforms with Flask and MySQL.`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'about'
      }
    };
  }

  if (q.includes('currently learning') || q.includes('what is he learning') || q.includes('what is he currently learning')) {
    return {
      reply: `Yogesh is currently learning and deepening his skills in **Advanced Data Structures & Algorithms (Trees, Graphs, Dynamic Programming in Java)** and **Enterprise Backend Architecture (Java Spring Boot for REST APIs)**.`,
      action: null
    };
  }

  if (q.includes('spring boot') || q.includes('does he know spring boot')) {
    return {
      reply: `**Yes.** Yogesh has strong foundations in **Java Object-Oriented Programming (OOP)** and is actively learning and building REST API endpoints with **Java Spring Boot**.`,
      action: null
    };
  }

  if (q.includes('language') || q.includes('strongest') || q.includes('java') || q.includes('python')) {
    return {
      reply: `Yogesh's strongest language for problem-solving is **Java**, with over **84 LeetCode problems solved in Java** and a verified HackerRank Java Proficiency badge. He also utilizes **Python** for machine learning pipelines and **JavaScript (ES6+)** for modern web development.`,
      action: null
    };
  }

  if (q.includes('dsa') || q.includes('problem solving') || q.includes('stats') || q.includes('leetcode problem') || (q.includes('how many') && q.includes('leetcode'))) {
    const lc = TELEMETRY_STATE?.leetcode;
    const status = lc?.status || 'SNAPSHOT';
    const total = lc?.displayTotal || lc?.totalSolved || '130+';
    const fetchedTime = lc?.fetchedAt ? new Date(lc.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;

    let telemetryExplanation = '';
    if (status === 'LIVE') {
      telemetryExplanation = `Verified via **live API sync** (${fetchedTime || 'just now'}): **${total} solved** (${lc.easySolved} Easy, ${lc.mediumSolved} Medium, ${lc.hardSolved} Hard).`;
    } else if (status === 'CACHED') {
      telemetryExplanation = `From **cached session sync** (${fetchedTime || 'recent'}): **${total} solved**.`;
    } else {
      telemetryExplanation = `Showing **${total}** baseline fallback (live proxy offline). Click **Refresh Metrics** or visit Yogesh's public LeetCode profile for the exact live count.`;
    }

    return {
      reply: `Yogesh practices Java Data Structures & Algorithms on **LeetCode (@Yogesh_090)**.\n\n📌 *Telemetry Status:* ${telemetryExplanation}`,
      action: {
        type: SAFE_ACTION_TYPES.NAVIGATE_SECTION,
        target: 'coding'
      }
    };
  }

  // Honest Local Mode notice for general programming / CS / open-ended questions when LLM backend is not active
  const configNotice = backendStatus === 'missing_credentials'
    ? 'No AI provider API key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`) is configured on `/api/chat`.'
    : backendStatus === 'provider_error'
      ? 'The configured `/api/chat` AI provider returned an error or timed out.'
      : 'This static preview does not have the `/api/chat` serverless backend running.';

  return {
    reply: '⚠️ **Live LLM Backend Not Active**\n' + configNotice + '\n\nTo enable full AI answers for **Java, C++, Python, DSA, CS theory, and general questions**, configure `GEMINI_API_KEY` (or `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`) in `.env.local` and run `node dev-server.mjs` (or deploy to Vercel).\n\nIn local mode, I can still run **portfolio quick actions** (e.g. *Show Projects*, *Download Resume*, *Open GitHub*, *Deloitte Certificate*).',
    action: null
  };
}

/**
 * Escapes HTML special characters to prevent XSS before formatting Markdown
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Format markdown (fenced code blocks, inline code, bold, italic, linebreaks) safely
 */
export function formatMarkdownText(text) {
  if (!text) return '';

  // 1. Extract fenced code blocks first, with Copy Code header + safe syntax highlighting
  const codeBlocks = [];
  const withPlaceholders = String(text).replace(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const langLabel = `<span class="ai-code-lang">${escapeHtml(lang || 'code')}</span>`;
    const copyBtn = `<button type="button" class="ai-copy-code-btn">Copy code</button>`;
    codeBlocks.push(
      `<pre class="ai-code-block"><div class="ai-code-header">${langLabel}${copyBtn}</div><code>${highlightCodeSafe(code.trim())}</code></pre>`
    );
    return `\n%%CODE_BLOCK_${idx}%%\n`;
  });

  // 2. Escape all remaining raw HTML to prevent XSS
  const lines = escapeHtml(withPlaceholders).split(/\r?\n/);
  const htmlParts = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Code block placeholder
    const cbMatch = line.trim().match(/^%%CODE_BLOCK_(\d+)%%$/);
    if (cbMatch) {
      htmlParts.push(codeBlocks[Number(cbMatch[1])]);
      i++;
      continue;
    }

    // Markdown table (header | row + | --- | separator)
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const parseRow = (r) => r.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(c => applyInlineMarkdown(c.trim()));
      const headers = parseRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseRow(lines[i]));
        i++;
      }
      htmlParts.push(
        `<div class="ai-table-wrap"><table class="ai-md-table"><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
      );
      continue;
    }

    // Headings (#, ##, ###)
    const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      const lvl = Math.min(4, hMatch[1].length + 2);
      htmlParts.push(`<h${lvl} class="ai-md-h">${applyInlineMarkdown(hMatch[2])}</h${lvl}>`);
      i++;
      continue;
    }

    // Blockquote (&gt; because escaped)
    if (line.startsWith('&gt; ')) {
      htmlParts.push(`<blockquote class="ai-md-blockquote">${applyInlineMarkdown(line.slice(5))}</blockquote>`);
      i++;
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(`<li>${applyInlineMarkdown(lines[i].replace(/^\s*[-*•]\s+/, ''))}</li>`);
        i++;
      }
      htmlParts.push(`<ul class="ai-md-list">${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${applyInlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/, ''))}</li>`);
        i++;
      }
      htmlParts.push(`<ol class="ai-md-list">${items.join('')}</ol>`);
      continue;
    }

    if (line.trim() === '') {
      htmlParts.push('<br>');
    } else {
      htmlParts.push(`<p style="margin:2px 0;">${applyInlineMarkdown(line)}</p>`);
    }
    i++;
  }

  return htmlParts.join('');
}

function applyInlineMarkdown(escapedLine) {
  return escapedLine
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="ai-md-link">$1</a>')
    .replace(/`([^`]+)`/g, '<code class="ai-inline-code">$1</code>')
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>');
}

function highlightCodeSafe(code) {
  const tokenRe = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:public|private|class|static|final|void|return|if|else|for|while|new|import|def|const|let|var|async|await|function|SELECT|FROM|WHERE|JOIN|INSERT|UPDATE|DELETE)\b|\b\d+(?:\.\d+)?\b)/g;
  let out = '';
  let last = 0;
  let m;
  while ((m = tokenRe.exec(code)) !== null) {
    out += escapeHtml(code.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('//') || tok.startsWith('/*')) out += `<span style="color:#64748b;font-style:italic;">${escapeHtml(tok)}</span>`;
    else if (tok.startsWith('"') || tok.startsWith("'")) out += `<span style="color:#34d399;">${escapeHtml(tok)}</span>`;
    else if (/^\d/.test(tok)) out += `<span style="color:#fbbf24;">${escapeHtml(tok)}</span>`;
    else out += `<span style="color:#c084fc;font-weight:600;">${escapeHtml(tok)}</span>`;
    last = tokenRe.lastIndex;
  }
  out += escapeHtml(code.slice(last));
  return out;
}

/**
 * Triggers the 3D-styled robot mascot to emerge from the Ask Yogesh AI orb,
 * wave "Hi!", and tuck smoothly back inside.
 */
function initRobotPeek(launcherBtn, chatWindow) {
  const stage = document.getElementById('ai-robot-stage');
  if (!stage) return;

  let hideTimer = null;

  function triggerPeek() {
    if (chatWindow.classList.contains('active') || stage.classList.contains('peeking')) return;
    stage.classList.add('peeking');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      stage.classList.remove('peeking');
    }, 3700);
  }

  // Initial welcome peek shortly after page loads
  setTimeout(triggerPeek, 1800);

  // Periodic friendly peek while chat is closed
  setInterval(() => {
    if (!document.hidden) triggerPeek();
  }, 16000);

  // Also peek on hover/focus of the launcher orb
  launcherBtn.addEventListener('mouseenter', triggerPeek);
  launcherBtn.addEventListener('focus', triggerPeek);
}
