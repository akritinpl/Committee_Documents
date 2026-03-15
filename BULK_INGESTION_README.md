# APPC Document Ingestion Pipeline - Bulk Processing Guide

This guide details how to perform the one-time bulk extraction and database insertion of historical APPC meeting minutes on the Reclaim Cloud production server.

## When to Use This Guide
- Follow these instructions when we are initializing the database for the very first time and need to process the backlog of decades of PDF minutes.

**Note:** For day-to-day operations where a user uploads a single PDF via the web interface, the system handles the ingestion automatically in the background via Celery. You do not need to run this command for web uploads.

---

## Prerequisites

Before running the batch process, ensure the following are configured on the Reclaim Cloud server:
1. **Environment Variables:** `.env` file must contain a valid `OPENROUTER_API_KEY` for the AI course extraction to work.
2. **Database:** The PostgreSQL (`pgvector`) database must be running and the Django migrations must be applied (`python manage.py migrate`).
3. **Reference Data:** Ensure `gbc-class-list.csv` and `gbc-dept-abbrev.csv` are present in the `documents/data/` folder.

---

## Step-by-Step Execution

### Step 1: Stage the PDF Files
You need to securely transfer the batch of PDFs to the server.
1. Connect to your Reclaim Cloud instance.
2. Navigate to your project's root directory: `cd CommitteeDocuments/comittee_documents_server/`
3. Create a folder to hold the PDFs (e.g., `historical_archives`) or use the default `sample_pdfs` folder.
4. Upload all the target PDF files into this folder.

### Step 2: Ensure Containers are Running
Ensure your Docker environment is up and running. The persistent volumes must be active to cache the OCR models.
```bash
docker-compose up -d
```

### Step 3: Run the Ingestion Command
Execute the custom Django management command inside the running backend container. If the PDFs are in the default sample_pdfs folder:

```bash
docker-compose exec backend python manage.py extract_pdfs
```

If you placed your PDFs in a custom folder (e.g., historical_archives):

```bash
docker-compose exec backend python manage.py extract_pdfs --folder historical_archives
```

### Step 4: Monitor the Output
The script will output its progress to the terminal.

The Cold Start: If this is the very first time you are running this on the server, the script will pause for a few minutes before processing the first file. It is downloading the PyTorch/HuggingFace OCR models to the persistent Docker volume. Do not cancel the script. Future runs will skip this step and start instantly.

Processing: You will see logs indicating which file is currently being chunked and how many courses the AI successfully matched.

### Step 5: Verification
Once the script prints Batch ingestion complete!, you can verify the data was saved by checking your database (via pgAdmin, a database GUI, or the Django Admin panel). You can safely delete the PDFs from the staging folder once they are successfully stored in the database.

### Troubleshooting
API Error / Missing Courses: If the AI is failing to extract courses, verify that your Reclaim Cloud server has outbound internet access and that the OPENROUTER_API_KEY is not expired.

Out of Memory (OOM) Kill: docling is heavily multi-threaded. If Reclaim Cloud kills the container due to RAM limits, you may need to temporarily scale up your cloud instance's RAM during the bulk ingestion, then scale it back down for normal web operations.