# EchoLens

EchoLens is a browser-based assistive app. It describes a photo in English and reads the description aloud using the device’s speech engine. You can choose a photo, drop or paste it, use the camera picker on a phone or tablet, or select a bundled sample. Captioning starts automatically after you add a photo.

## Project workflow

The complete workflow is:

1. Pull the project from Git.
2. Start a local static web server from the `dist` directory.
3. Open EchoLens in a browser.
4. Choose, drop, paste, or photograph an image.
5. EchoLens validates and downsizes the image to a maximum analysis edge of 640 pixels.
6. The browser sends the image pixels to a Web Worker, keeping the main interface responsive.
7. The worker downloads the AI model on its first run and generates an English caption.
8. EchoLens displays the caption and optionally reads it with the browser's speech engine.

No server-side application, database, build step, API key, or uploaded-image service is required. The app is intentionally distributed as static files from `dist`.

## Requirements

- Git
- Python 3 for the local static server
- A modern browser with JavaScript, Web Workers, Canvas, and WASM support
- Internet access for the first model download
- Python 3.10 or newer only when downloading VizWiz files with KaggleHub

## Get or update the project

Clone the EchoLens repository using HTTPS:

```sh
git clone https://github.com/dachepallysanthosh/echolens.git
cd echolens
```

Or, if you have SSH access configured for GitHub:

```sh
git clone git@github.com:dachepallysanthosh/echolens.git
cd echolens
```

Check that the repository is connected to GitHub:

```sh
git remote -v
```

The `origin` remote should show `https://github.com/dachepallysanthosh/echolens.git` or the matching SSH URL.

Before pulling, confirm the current branch and working-tree state:

```sh
git status
git branch --show-current
```

To download the latest changes from the `main` branch while preserving local commits and rejecting merge commits:

```sh
git pull --ff-only origin main
```


## Run it locally

Start the static server from the EchoLens project directory:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open <http://127.0.0.1:8000/> in Chrome, Safari, or another modern browser. Stop the server with `Ctrl+C`.

The server only serves files. It does not process photos or receive captions.

## Using EchoLens

Select a photo in one of these ways:

- Choose a local image file.
- Drop an image into the photo area.
- Paste an image from the clipboard.
- Use **Take a photo** on a supported phone or tablet.
- Select one of the bundled VizWiz sample images.

The app accepts image files up to 30 MB. Invalid or unreadable files show an error and a **Try again** action when applicable. Analysis starts automatically after a valid image is selected.

The result area shows model download progress on the first use, then the generated caption. The browser may download about 250 MB of model and runtime assets. Later descriptions can reuse assets cached by the browser.

Use Tab to reach the photo input and press Enter or Space to choose a file. The automatic speech checkbox stores its preference in browser local storage. You can use **Read aloud** to replay a caption or start speech if the browser blocked autoplay. Press Escape or use **Stop speech** to stop playback. An installed English voice is recommended. Phone camera behavior depends on the browser and operating system.

AI-generated captions are approximate. They may miss text, fine details, hazards, or important context. Use another source to confirm anything safety-critical.

## Project structure

```text
echolens/
|-- README.md                 Project documentation
|-- requirements-dataset.txt  Python dependency for KaggleHub
|-- scripts/
|   `-- download_vizwiz.py    Downloads Kaggle VizWiz files
|-- dist/
|   |-- index.html            Page structure and accessible controls
|   |-- app.js                UI, image validation, preview, and worker orchestration
|   |-- caption-worker.js     Model loading and image caption inference
|   |-- styles.css            Responsive and accessible presentation
|   |-- samples.json          Bundled sample metadata
|   `-- assets/               Fonts, icons, and bundled VizWiz photos
`-- .openai/
    `-- hosting.json          Static hosting configuration
```

## Runtime implementation

The runtime is split into two JavaScript layers:

- `dist/app.js` handles file selection, drag and drop, paste input, mobile camera input, image preview, input limits, Web Worker communication, status updates, retries, and browser speech playback.
- `dist/caption-worker.js` loads the quantized image-to-text model with Transformers.js, converts the browser image to model input, runs inference, formats the caption, and returns it to the main page.

The app downloads the `Xenova/vit-gpt2-image-captioning` ONNX model revision through a CDN, runs it on the browser's WASM backend, and rescales images to at most 640 pixels on their longest edge. Images are processed locally after the model has loaded. EchoLens does not store uploaded image data or generated captions on a server.

The UI uses a 120-second job timeout. If model loading or inference fails, it terminates the worker, shows a retry action, and allows the next image to start a fresh worker.

## Browser and privacy behavior

- Uploaded photos remain in the browser and are not sent to an application server.
- The model and runtime are fetched from a CDN when required.
- Browser storage is used only to remember the automatic-speech preference.
- Cached model assets are controlled by the browser; clearing browser cache can cause the model to download again.
- Speech uses locally available browser and device voices. Voice availability varies by browser and operating system.

## Try the Kaggle VizWiz dataset

The app includes three resized validation photos from [VizWiz-Captions](https://vizwiz.org/tasks-and-datasets/image-captioning/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Their image IDs are `23441`, `23453`, and `23433`.

To download individual or full VizWiz files from the [Kaggle dataset](https://www.kaggle.com/datasets/caiepiming/vizwiz-image-caption), use Python 3.10 or newer:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dataset.txt
.venv/bin/python scripts/download_vizwiz.py
```

By default, the script downloads `train/train/VizWiz_train_00000000.jpg` and prints its local path.

```sh
.venv/bin/python scripts/download_vizwiz.py --file train/train/VizWiz_train_00000001.jpg
.venv/bin/python scripts/download_vizwiz.py --output-dir dataset
.venv/bin/python scripts/download_vizwiz.py --all
```

- `--file` downloads a specific path within the Kaggle dataset.
- `--output-dir` saves downloaded files outside the KaggleHub cache.
- `--all` downloads the complete multi-gigabyte dataset.

Open a downloaded photo in EchoLens by choosing it through the file picker or by dropping it into the photo area. Files written to `dataset/` are ignored by Git through `.gitignore`.

KaggleHub may require Kaggle authentication and an accepted dataset license, depending on the environment.

## Deploying

Deploy the contents of `dist` to any static host. The host must serve ES modules, JavaScript workers, WASM content, and JSON files over HTTPS or localhost. For example, the app can be served with:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Do not deploy or publish files containing the `.venv`, `dataset`, or cache directories. Those items are listed in `.gitignore`.

## Troubleshooting

- **The model does not finish loading:** Check internet access and browser console network errors, then retry with a stable connection.
- **The browser blocks speech:** Select **Read aloud** after the caption appears.
- **The phone has no Take a photo button:** Camera support depends on the device, browser, permissions, and whether the page is on localhost or HTTPS.
- **A photo cannot be opened:** Save it as JPG or PNG and try again. Keep the file below 30 MB.
- **A Kaggle download fails:** Confirm KaggleHub and Kaggle authentication are configured, the dataset license is accepted, and Python 3.10 or newer is in use.
- **A change does not appear after editing:** Refresh the page and confirm the static server is serving `dist`.

## Data and model sources

EchoLens uses the pretrained [ViT–GPT-2 image captioning model](https://huggingface.co/nlpconnect/vit-gpt2-image-captioning) and [Xenova's quantized ONNX export](https://huggingface.co/Xenova/vit-gpt2-image-captioning) through Transformers.js. VizWiz images demonstrate inference and are used under their dataset terms. The project uses the pretrained weights and exported model as distributed.
