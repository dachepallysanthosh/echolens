# EchoLens

EchoLens is a browser-based assistive app. It describes a photo in English and reads the description aloud using the device’s speech engine. You can choose a photo, drop or paste it, use the camera picker on a phone or tablet, or select a bundled sample. Captioning starts automatically after you add a photo.

## Update locally

From the repository root, pull the latest changes:

```sh
git pull --ff-only
```

If you are already inside the EchoLens project directory, update the repository from there:

```sh
git -C ../.. pull --ff-only
```

## Run it locally

From the EchoLens project directory, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open <http://127.0.0.1:8000/> in Chrome, Safari, or another modern browser. The browser downloads about 250 MB of model and runtime assets on first use and can reuse them from its cache. It runs inference in a Web Worker and keeps selected photo data in the browser. EchoLens does not store uploaded photos or captions.

Use Tab to reach the photo input and press Enter or Space to choose a file. The automatic speech checkbox saves your preference for this browser. You can use **Read aloud** to replay the caption or start it if your browser blocked autoplay. Press Escape or use **Stop speech** to stop playback. An installed English voice is recommended. Phone camera behavior depends on the browser and operating system.

Captions are approximate. They may miss text, fine details, or hazards. Use another source to confirm anything safety-critical.

## Try the Kaggle VizWiz dataset

The app includes three resized validation photos from [VizWiz-Captions](https://vizwiz.org/tasks-and-datasets/image-captioning/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Their image IDs are `23441`, `23453`, and `23433`.

To try more images from the [Kaggle dataset](https://www.kaggle.com/datasets/caiepiming/vizwiz-image-caption), use Python 3.10 or newer:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-dataset.txt
.venv/bin/python scripts/download_vizwiz.py
```

The script prints the path to a single photo by default. Open that photo in EchoLens. Use `--file` for another dataset path, `--output-dir dataset` to save in this project, or `--all` if you want the complete multi-gigabyte dataset.

## Implementation

The app uses the pretrained [ViT–GPT-2 image captioning model](https://huggingface.co/nlpconnect/vit-gpt2-image-captioning) and [Xenova’s quantized ONNX export](https://huggingface.co/Xenova/vit-gpt2-image-captioning) through Transformers.js. VizWiz images are used to demonstrate inference. The project uses the pretrained weights as distributed.
