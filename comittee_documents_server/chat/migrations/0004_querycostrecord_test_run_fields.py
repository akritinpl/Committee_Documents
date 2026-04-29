from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('chat', '0003_querycostrecord'),
    ]

    operations = [
        migrations.AddField(
            model_name='querycostrecord',
            name='requested_model',
            field=models.CharField(blank=True, max_length=200),
        ),
        migrations.AddField(
            model_name='querycostrecord',
            name='test_run_id',
            field=models.UUIDField(blank=True, null=True),
        ),
    ]
