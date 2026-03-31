from django.db import migrations, models


def set_attempt_number_one(apps, schema_editor):
    TestAttempt = apps.get_model('tests_module', 'TestAttempt')
    TestAttempt.objects.all().update(attempt_number=1)


class Migration(migrations.Migration):

    dependencies = [
        ('tests_module', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='testattempt',
            name='attempt_number',
            field=models.PositiveIntegerField(default=1),
        ),
        migrations.RunPython(set_attempt_number_one, migrations.RunPython.noop),
        migrations.AlterUniqueTogether(
            name='testattempt',
            unique_together=set(),
        ),
        migrations.AddConstraint(
            model_name='testattempt',
            constraint=models.UniqueConstraint(
                fields=('test', 'student', 'attempt_number'),
                name='alms_test_attempt_test_student_attempt_num',
            ),
        ),
    ]
