import os
import sys
from pathlib import Path
import time

import requests

DOWNLOAD_DIR = Path("download")
PROCESSED_DIR = Path("processed")


def upload_documents(api_url: str, md_path: Path, pdf_path: Path) -> requests.Response:

    with md_path.open("rb") as md_file, pdf_path.open("rb") as pdf_file:
        files = {
            "markdown": (md_path.name, md_file, "text/markdown"),
            "pdf": (pdf_path.name, pdf_file, "application/pdf"),
        }
        response = requests.post(api_url, files=files)
    response.raise_for_status()
    return response


def main() -> None:

    if not DOWNLOAD_DIR.exists() or not DOWNLOAD_DIR.is_dir():
        print(f"Download folder not found: {DOWNLOAD_DIR}")
        sys.exit(1)

    if not PROCESSED_DIR.exists() or not PROCESSED_DIR.is_dir():
        print(f"Processed folder not found: {PROCESSED_DIR}")
        sys.exit(1)

    md_files = sorted(PROCESSED_DIR.glob("*.md"))
    pdf_files = sorted(DOWNLOAD_DIR.glob("*.pdf"))

    if not md_files or not pdf_files:
        print("Upload requires both a markdown file and a PDF file in the download folder.")
        sys.exit(1)
    
    total_length  =min(len(md_files),len(pdf_files))
   
    for i in range(478,total_length):
        md_path = md_files[i]
        pdf_path = pdf_files[i]
        print(f"Uploading MD: {md_path.name}, PDF: {pdf_path.name}")
        if not md_path and not pdf_path:
            continue
        response = upload_documents("http://commiteedoc.us.reclaim.cloud/api/upload/v1/bulk_upload", md_path, pdf_path)
        print(f"Upload completed with status {response.status_code}")
        time.sleep(0.5)
        print(response.text)


if __name__ == "__main__":
    main()
