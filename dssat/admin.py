from django.contrib import admin

from .models import ForecastReport, ForecastMetric


class ForecastMetricInline(admin.TabularInline):
    model = ForecastMetric
    extra = 3
    fields = ("order", "label", "value", "unit", "emphasis")


@admin.register(ForecastReport)
class ForecastReportAdmin(admin.ModelAdmin):
    list_display = ("title", "report_date", "is_published", "updated_at")
    list_filter = ("is_published",)
    search_fields = ("title", "summary")
    date_hierarchy = "report_date"
    inlines = [ForecastMetricInline]
    fieldsets = (
        (None, {"fields": ("title", "report_date", "is_published")}),
        ("Narrative", {"fields": ("summary",)}),
    )
