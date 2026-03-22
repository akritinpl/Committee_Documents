import os
from collections import defaultdict
from django.core.management.base import BaseCommand
from django.conf import settings
from django.db import transaction
from documents.services.ingestion_service import DocumentIngestionService
from documents.models import Document

class Command(BaseCommand):
    help = 'Batch extracts text and courses from PDFs in a folder and saves to the database'

    def add_arguments(self, parser):
        # Specify a custom folder, defaults to 'sample_pdfs'
        parser.add_argument(
            '--folder',
            type=str,
            default='sample_pdfs',
            help='Name of the folder inside the base directory containing the PDFs'
        )

    def handle(self, *args, **kwargs):
        folder_name = kwargs['folder']
        pdf_dir = os.path.join(settings.BASE_DIR, folder_name)

        if not os.path.exists(pdf_dir):
            self.stdout.write(self.style.ERROR(f"Folder not found: {pdf_dir}"))
            return

        self.stdout.write(self.style.SUCCESS(f"Starting batch ingestion from: {pdf_dir}"))

        try:
            service = DocumentIngestionService()
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"Failed to initialize service: {e}"))
            return

        # Process the entire folder
        results = service.process_batch_folder(pdf_dir)

        if not results:
            self.stdout.write(self.style.WARNING("No chunks were generated. Check your PDF folder."))
            return

        self.stdout.write(self.style.SUCCESS(f"Successfully generated {len(results)} chunks!"))

        # Group the flat results list by file_name so we can save per Document
        self.stdout.write("Grouping results by file and saving to database...")
        grouped_results = defaultdict(list)
        for chunk_data in results:
            grouped_results[chunk_data['file_name']].append(chunk_data)

        # Save to PostgreSQL per Document
        for file_name, file_chunks in grouped_results.items():
            doc_record, created = Document.objects.get_or_create(filename=file_name)
            
            doc_record.status = 'PROCESSING'
            doc_record.save()
            
            try:
                with transaction.atomic():
                    service.save_ingestion_results(doc_record, file_chunks)
                    doc_record.status = 'COMPLETED'
                    doc_record.save()
                
                status_text = "Created" if created else "Updated"
                self.stdout.write(f" - {status_text} and saved: {file_name}")
                
            except Exception as e:
                doc_record.status = 'FAILED'
                doc_record.save()
                self.stdout.write(self.style.ERROR(f" - Failed to save {file_name}: {e}"))

        self.stdout.write(self.style.SUCCESS('Batch ingestion complete!'))