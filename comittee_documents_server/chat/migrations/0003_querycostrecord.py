from django.db import migrations, models
import django.db.models.deletion
import uuid


class Migration(migrations.Migration):

    dependencies = [
        ('usermanagement', '0001_initial'),
        ('chat', '0002_message_sources'),
    ]

    operations = [
        migrations.CreateModel(
            name='QueryCostRecord',
            fields=[
                ('record_id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False, unique=True)),
                ('query_text', models.TextField()),
                ('query_size', models.CharField(default='small', max_length=10)),
                ('model_name', models.CharField(blank=True, max_length=200)),
                ('prompt_tokens', models.IntegerField(default=0)),
                ('completion_tokens', models.IntegerField(default=0)),
                ('total_tokens', models.IntegerField(default=0)),
                ('prompt_price_per_token', models.FloatField(blank=True, null=True)),
                ('completion_price_per_token', models.FloatField(blank=True, null=True)),
                ('prompt_cost_usd', models.FloatField(default=0.0)),
                ('completion_cost_usd', models.FloatField(default=0.0)),
                ('total_cost_usd', models.FloatField(default=0.0)),
                ('has_complete_pricing', models.BooleanField(default=False)),
                ('timestamp', models.DateTimeField(auto_now_add=True)),
                ('session_id', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='cost_records', to='chat.session')),
                ('user_id', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='query_cost_records', to='usermanagement.customuser')),
            ],
        ),
    ]
