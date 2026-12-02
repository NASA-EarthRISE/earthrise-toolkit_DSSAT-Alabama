from django.db import models
from django.utils import timezone


class ForecastReport(models.Model):
    """An admin-authored forecast update shown on the home page.

    Only the latest published report is displayed. Each report carries a
    descriptive narrative plus any number of numerical metric cards.
    """
    title = models.CharField(max_length=200, default="Alabama Maize Yield Forecast")
    report_date = models.DateField(default=timezone.now, help_text="Date this forecast applies to.")
    summary = models.TextField(help_text="Descriptive narrative shown in the home-page widget.")
    is_published = models.BooleanField(
        default=True,
        help_text="Only the latest published report is shown on the home page.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-report_date", "-created_at"]
        verbose_name = "Forecast report"
        verbose_name_plural = "Forecast reports"

    def __str__(self):
        return f"{self.title} — {self.report_date:%b %d, %Y}"


class ForecastMetric(models.Model):
    """A single numerical card (value + unit) attached to a forecast report."""
    EMPHASIS_CHOICES = [
        ("neutral", "Neutral"),
        ("high", "High / positive"),
        ("low", "Low / caution"),
    ]
    report = models.ForeignKey(ForecastReport, related_name="metrics", on_delete=models.CASCADE)
    label = models.CharField(max_length=100, help_text="e.g. 'Season high', 'Season low', 'State average'.")
    value = models.CharField(max_length=50, help_text="e.g. '3,487' or '45-60'.")
    unit = models.CharField(max_length=30, blank=True, help_text="e.g. 'kg/ha', 'in', '%'.")
    emphasis = models.CharField(
        max_length=10,
        choices=EMPHASIS_CHOICES,
        default="neutral",
        help_text="Color accent: neutral (blue), high (green), low (amber).",
    )
    order = models.PositiveIntegerField(default=0, help_text="Lower numbers appear first.")

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return f"{self.label}: {self.value} {self.unit}".strip()
