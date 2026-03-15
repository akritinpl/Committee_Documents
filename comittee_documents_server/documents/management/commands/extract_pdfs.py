import os
from django.core.management.base import BaseCommand
from django.conf import settings
from documents.services.ingestion_service import DocumentIngestionService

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

        # Initialize the service (Loads the heavy AI models for text extraction and CSVs ONCE)
        try:
            service = DocumentIngestionService()
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"Failed to initialize service: {e}"))
            return

        # Process the entire folder using docling's multi-core convert_all()
        results = service.process_batch_folder(pdf_dir)

        if not results:
            self.stdout.write(self.style.WARNING("No chunks were generated. Check your PDF folder."))
            return

        self.stdout.write(self.style.SUCCESS(f"Successfully generated {len(results)} chunks!"))

        # Save to PostgreSQL (Draft implementation)
        self.stdout.write("Saving results to the database...")
        for chunk_data in results:
            # TODO: Integrate with the specific Django models (Document, Chunk)
            # Example:
            # doc_record, _ = Document.objects.get_or_create(filename=chunk_data['file_name'])
            # Chunk.objects.create(
            #     document=doc_record,
            #     text=chunk_data['text'],
            #     chunk_index=chunk_data['chunk_index'],
            #     # Store the JSON array of courses as metadata
            #     courses_metadata=chunk_data['courses'] 
            # )
            pass

        self.stdout.write(self.style.SUCCESS('Batch ingestion complete!'))