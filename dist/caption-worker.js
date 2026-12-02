const MODEL = 'Xenova/vit-gpt2-image-captioning';
const REVISION = '077550ae0729f9af280c9d885ea9b0380fc8e815';
const DOWNLOAD_BYTES = 247_000_000;
let captioner;
let RawImage;

async function loadCaptioner(id) {
  self.postMessage({ id, type: 'loading' });
  const transformers = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js');
  RawImage = transformers.RawImage;
  transformers.env.allowLocalModels = false;
  transformers.env.backends.onnx.wasm.numThreads = 1;
  const downloaded = new Map();
  let lastProgress = 0;

  captioner = await transformers.pipeline('image-to-text', MODEL, {
    revision: REVISION,
    device: 'wasm',
    dtype: 'q8',
    progress_callback(event) {
      if (event.status !== 'progress') return;
      downloaded.set(event.file, event.loaded);
      const bytes = Array.from(downloaded.values()).reduce((sum, loaded) => sum + loaded, 0);
      const percent = Math.min(99, Math.floor(100 * bytes / DOWNLOAD_BYTES));
      if (percent > lastProgress) {
        lastProgress = percent;
        self.postMessage({ id, type: 'progress', percent });
      }
    },
  });
}

function formatCaption(text) {
  const trimmed = text?.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const capitalized = trimmed[0].toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
}

self.addEventListener('message', async ({ data: { id, pixels, width, height } }) => {
  try {
    if (!captioner) await loadCaptioner(id);
    self.postMessage({ id, type: 'describing' });
    const image = new RawImage(pixels, width, height, 4);
    const result = await captioner(image, { max_new_tokens: 35, num_beams: 3, no_repeat_ngram_size: 3 });
    const caption = formatCaption(result[0]?.generated_text);
    if (!caption) throw new Error('The model returned an empty caption');
    self.postMessage({ id, type: 'caption', caption });
  } catch (error) {
    self.postMessage({ id, type: 'error', message: error.message });
  }
});
