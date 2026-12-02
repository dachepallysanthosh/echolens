"""Download a VizWiz photo or the complete dataset through KaggleHub."""

import argparse
from pathlib import Path

DATASET = "caiepiming/vizwiz-image-caption"
DEFAULT_PHOTO = "train/train/VizWiz_train_00000000.jpg"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    scope = parser.add_mutually_exclusive_group()
    scope.add_argument("--file", help="Path of a specific file within the Kaggle dataset")
    scope.add_argument("--all", action="store_true", help="Download the full dataset (several GB)")
    parser.add_argument("--output-dir", type=Path, help="Save files here instead of the KaggleHub cache")
    args = parser.parse_args()

    try:
        import kagglehub
    except ImportError:
        parser.exit(1, "Install KaggleHub with python3 -m pip install -r requirements-dataset.txt\n")

    path = None if args.all else args.file or DEFAULT_PHOTO
    options = {"output_dir": str(args.output_dir)} if args.output_dir else {}
    try:
        local_path = kagglehub.dataset_download(DATASET, path=path, **options)
    except Exception as error:
        parser.exit(1, f"Kaggle download failed: {error}\n")
    print(f"Path to dataset files: {local_path}")


if __name__ == "__main__":
    main()
