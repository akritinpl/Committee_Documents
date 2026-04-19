import sys
from pathlib import Path
from docling.document_converter import DocumentConverter

if __name__ == "__main__":
    download_dir = Path("download")
    if not download_dir.exists():
        print("Download folder not found.")
        sys.exit(1)

    pdf_paths = list(download_dir.glob("*.pdf"))
    if not pdf_paths:
        print("No PDFs found in download folder.")
        sys.exit(1)

    converter = DocumentConverter()
    results_iterator = converter.convert_all(pdf_paths)

    processed_count = 0
    for result in results_iterator:
        if result.document is None:
            continue

        processed_count += 1

        file_name = Path(result.input.file).stem
        processed_dir = Path("processed")
        processed_dir.mkdir(parents=True, exist_ok=True)
        filtered_text_blocks = []
        
        for item, _ in result.document.iterate_items():
            if hasattr(item, "prov") and item.prov and item.prov[0].page_no > 2:
                if hasattr(item, "export_to_markdown"):
                    filtered_text_blocks.append(item.export_to_markdown(result.document))
                elif hasattr(item, "text"):
                    filtered_text_blocks.append(item.text)
        
        text_content = "\n\n".join(filtered_text_blocks)
        with open(f"processed/{file_name}.md", "w") as f:
            f.write(text_content)

    print(f"Processed {processed_count} files.")
