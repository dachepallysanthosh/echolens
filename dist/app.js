const byId = (id) => document.getElementById(id);
const fields = Object.fromEntries([
  'filename', 'dropzone', 'viewfinder', 'preview', 'drop-content', 'description', 'caption', 'announcement',
  'result-detail', 'state-text', 'progress-line', 'progress', 'progress-text', 'result-actions',
  'replay', 'stop', 'retry', 'speech-notice', 'image-file', 'camera-file', 'auto-speak', 'sample-list', 'help',
].map((id) => [id, byId(id)]));

const MAX_BYTES = 30 * 1024 * 1024;
const ANALYSIS_EDGE = 640;
const JOB_TIMEOUT = 120_000;
const speech = window.speechSynthesis;
const canSpeak = Boolean(speech && window.SpeechSynthesisUtterance);
let worker;
let timer;
let sequence = 0;
let inFlight;
let selection;
let previewUrl;
let spokenCaption = '';
let activeVoice;
let speechTimer;

class ImageError extends Error {}

const statusLabels = {
  idle: 'Waiting for photo',
  working: 'Working on photo',
  ready: 'Caption ready',
  error: 'Photo needs attention',
};

function display(state, caption, detail = '', allowRetry = false) {
  fields.description.dataset.state = state;
  fields['state-text'].textContent = statusLabels[state];
  fields.caption.textContent = caption;
  fields['result-detail'].textContent = detail;
  fields['result-detail'].hidden = !detail;
  fields.announcement.textContent = state === 'ready' && fields['auto-speak'].checked
    ? 'Caption ready.'
    : `${caption} ${detail}`.trim();
  fields['progress-line'].hidden = true;
  fields.retry.hidden = !allowRetry;
  fields.replay.hidden = state !== 'ready' || !canSpeak;
  updateActions();
}

function updateActions() {
  fields['result-actions'].hidden = fields.replay.hidden && fields.stop.hidden && fields.retry.hidden;
}

function speechNotice(message) {
  fields['speech-notice'].textContent = message;
  fields['speech-notice'].hidden = !message;
}

function indicateSpeech(isSpeaking) {
  fields.description.dataset.speaking = String(isSpeaking);
  fields.stop.hidden = !isSpeaking;
  updateActions();
}

function stopSpeech() {
  clearTimeout(speechTimer);
  if (activeVoice) {
    activeVoice = undefined;
    speech.cancel();
  }
  if (document.activeElement === fields.stop && !fields.replay.hidden) fields.replay.focus();
  indicateSpeech(false);
}

function playCaption() {
  if (!canSpeak || !spokenCaption) return;
  stopSpeech();
  speechNotice('');

  const utterance = new SpeechSynthesisUtterance(spokenCaption);
  const voices = speech.getVoices();
  utterance.voice = voices.find((voice) => voice.localService && /^en([-_]|$)/i.test(voice.lang)) || null;
  utterance.lang = utterance.voice?.lang || 'en-US';
  utterance.rate = 0.95;
  utterance.onstart = () => {
    if (activeVoice === utterance) clearTimeout(speechTimer);
  };
  utterance.onend = () => {
    if (activeVoice === utterance) stopSpeech();
  };
  utterance.onerror = (event) => {
    if (activeVoice !== utterance) return;
    stopSpeech();
    speechNotice(event.error === 'not-allowed'
      ? 'Your browser blocked automatic speech. Select Read aloud to listen.'
      : 'Speech is temporarily unavailable. Check your device’s speech settings or try Read aloud again.');
  };

  activeVoice = utterance;
  indicateSpeech(true);
  speechTimer = setTimeout(() => {
    if (activeVoice !== utterance) return;
    stopSpeech();
    speechNotice('Speech could not start. Select Read aloud to try again.');
  }, 8_000);
  try {
    speech.speak(utterance);
  } catch {
    stopSpeech();
    speechNotice('Speech is unavailable. You can still read the caption above.');
  }
}

try {
  fields['auto-speak'].checked = localStorage.getItem('echolens.autoSpeak') !== 'off';
} catch {
  // The setting still works for this page when local storage is unavailable.
}

if (!canSpeak) {
  fields['auto-speak'].checked = false;
  fields['auto-speak'].disabled = true;
  speechNotice('Speech playback is unavailable in this browser. Captions will appear as text.');
}

fields['auto-speak'].addEventListener('change', () => {
  try {
    localStorage.setItem('echolens.autoSpeak', fields['auto-speak'].checked ? 'on' : 'off');
  } catch {
    // Browsers can restrict access to local storage.
  }
  if (!fields['auto-speak'].checked) {
    stopSpeech();
    speechNotice('');
  }
});

fields.replay.addEventListener('click', (event) => {
  event.preventDefault();
  playCaption();
});
fields.stop.addEventListener('click', (event) => {
  event.preventDefault();
  stopSpeech();
});
fields.retry.addEventListener('click', (event) => {
  event.preventDefault();
  if (selection) {
    fields['image-file'].focus();
    selectImage(selection.source, selection.name, selection.link);
  }
});

function resetPreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = undefined;
  fields.preview.hidden = true;
  fields.preview.removeAttribute('src');
  fields.viewfinder.hidden = false;
  fields['drop-content'].hidden = false;
  fields.filename.hidden = true;
}

async function prepareImage(blob, current) {
  if (!blob.size) throw new ImageError('This file is empty. Choose another photo.');
  if (blob.size > MAX_BYTES) throw new ImageError('Choose a photo under 30 MB.');
  if (blob.type && blob.type !== 'application/octet-stream' && !blob.type.startsWith('image/')) {
    throw new ImageError('Choose an image file such as a JPG, PNG, or WebP.');
  }

  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new ImageError('This photo could not be opened. Try saving it as a JPG or PNG.');
    }
    if (selection !== current) return;

    const scale = Math.min(1, ANALYSIS_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas is unavailable');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;

    previewUrl = url;
    fields.preview.src = url;
    fields.preview.hidden = false;
    fields.viewfinder.hidden = true;
    fields['drop-content'].hidden = true;
    fields.filename.textContent = current.name;
    fields.filename.title = current.name;
    fields.filename.hidden = false;
    return { pixels, width, height };
  } finally {
    if (previewUrl !== url) URL.revokeObjectURL(url);
  }
}

async function selectImage(source, name, link) {
  const current = { id: ++sequence, source, name, link };
  selection = current;
  spokenCaption = '';
  stopSpeech();
  if (canSpeak) speechNotice('');
  resetPreview();
  for (const sample of fields['sample-list'].querySelectorAll('a')) {
    if (sample === link) sample.setAttribute('aria-current', 'true');
    else sample.removeAttribute('aria-current');
  }
  display('working', 'Opening photo…', 'The description will start automatically.');

  try {
    let blob = source;
    if (typeof source === 'string') {
      const response = await fetch(source, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error('The sample could not be loaded');
      blob = await response.blob();
    }
    current.image = await prepareImage(blob, current);
    if (selection !== current) return;
    display('working', 'Preparing to describe…', inFlight ? 'Waiting for the current model task.' : 'Loading the caption model.');
    startNextJob();
  } catch (error) {
    if (selection !== current) return;
    if (error instanceof ImageError) {
      display('error', 'Couldn’t open the photo.', error.message);
      return;
    }
    console.error('Image preparation failed:', error);
    display('error', 'Couldn’t open the photo.', 'Check the connection for sample photos, or choose another image.', true);
  }
}

function startNextJob() {
  if (inFlight || !selection?.image) return;
  const { id, image } = selection;
  selection.image = undefined;
  inFlight = id;
  try {
    if (!worker) {
      worker = new Worker(new URL('./caption-worker.js', import.meta.url), { type: 'module' });
      worker.addEventListener('message', handleWorkerMessage);
      worker.addEventListener('error', (event) => failWorker(event.message));
      worker.addEventListener('messageerror', () => failWorker('Unexpected message from the caption model'));
    }
    extendDeadline();
    worker.postMessage({ id, ...image }, [image.pixels.buffer]);
  } catch (error) {
    failWorker(error);
  }
}

function extendDeadline() {
  clearTimeout(timer);
  timer = setTimeout(() => failWorker('The caption model timed out'), JOB_TIMEOUT);
}

function failWorker(reason) {
  console.error('Caption model failed:', reason);
  const failedId = inFlight;
  clearTimeout(timer);
  worker?.terminate();
  worker = undefined;
  inFlight = undefined;
  if (failedId === selection?.id) {
    display('error', 'Couldn’t describe this photo.', 'Check your internet connection and try again. If the problem continues, try a different browser or a smaller photo.', true);
  }
  startNextJob();
}

function handleWorkerMessage({ data }) {
  if (data.id !== inFlight) return;
  const isCurrent = data.id === selection?.id;
  if (data.type === 'error') {
    failWorker(data.message);
    return;
  }
  if (data.type === 'caption') {
    clearTimeout(timer);
    inFlight = undefined;
    if (isCurrent) {
      spokenCaption = data.caption;
      display('ready', spokenCaption, 'AI-generated description');
      if (fields['auto-speak'].checked) playCaption();
    }
    startNextJob();
    return;
  }

  extendDeadline();
  if (!isCurrent) return;
  if (data.type === 'loading') {
    display('working', 'Preparing the caption model…', 'The first download is about 250 MB. Later descriptions can reuse it.');
    fields['progress-line'].hidden = false;
    fields.progress.removeAttribute('value');
    fields['progress-text'].textContent = '';
  }
  if (data.type === 'progress') {
    fields.progress.value = data.percent / 100;
    fields['progress-text'].textContent = `${data.percent}%`;
  }
  if (data.type === 'describing') {
    display('working', 'Describing the photo…', 'Your caption is being created on this device.');
  }
}

for (const field of [fields['image-file'], fields['camera-file']]) {
  field.addEventListener('change', () => {
    const [file] = field.files;
    if (file) selectImage(file, file.name);
    field.value = '';
  });
}
const mobileDevice = navigator.userAgentData?.mobile || /Android|iPhone|iPad/i.test(navigator.userAgent)
  || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
if (mobileDevice) fields['camera-file'].closest('label').hidden = false;

function isFileDrag(event) {
  return event.dataTransfer?.types.includes('Files');
}

for (const eventType of ['dragenter', 'dragover']) {
  fields.dropzone.addEventListener(eventType, (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    fields.dropzone.dataset.dragging = 'true';
  });
}
fields.dropzone.addEventListener('dragleave', (event) => {
  if (!fields.dropzone.contains(event.relatedTarget)) fields.dropzone.dataset.dragging = 'false';
});
fields.dropzone.addEventListener('drop', (event) => {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  fields.dropzone.dataset.dragging = 'false';
  const [file] = event.dataTransfer.files;
  if (file) selectImage(file, file.name);
});
for (const eventType of ['dragover', 'drop']) {
  window.addEventListener(eventType, (event) => {
    if (isFileDrag(event)) event.preventDefault();
  });
}
window.addEventListener('paste', (event) => {
  const file = Array.from(event.clipboardData?.files ?? []).find((item) => item.type.startsWith('image/'));
  if (!file) return;
  event.preventDefault();
  selectImage(file, 'Pasted photo');
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && activeVoice) stopSpeech();
});
window.addEventListener('pagehide', stopSpeech);

document.querySelector('.help-link').addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  fields.help.open = true;
  fields.help.querySelector('summary').focus({ preventScroll: true });
  fields.help.scrollIntoView({ block: 'nearest' });
});

async function addSamples() {
  try {
    const response = await fetch('./samples.json');
    if (!response.ok) throw new Error('Sample list unavailable');
    const samples = await response.json();
    for (const sample of samples) {
      const link = document.createElement('a');
      link.className = 'sample';
      link.href = sample.path;
      link.innerHTML = '<img alt="" width="64" height="64"><span class="sample-name"></span><svg class="icon" aria-hidden="true"><use href="#i-sound"/></svg>';
      link.querySelector('img').src = sample.path;
      link.querySelector('span').textContent = sample.name;
      link.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        selectImage(link.href, sample.name, link);
      });
      fields['sample-list'].append(link);
    }
  } catch (error) {
    console.error('Sample list failed:', error);
    fields['sample-list'].textContent = 'Sample photos are unavailable. You can still choose your own photo.';
  }
}

addSamples();
