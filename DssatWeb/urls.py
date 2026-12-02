"""DssatWeb URL Configuration

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/4.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin

from dssat.api import regions_geojson
from dssat.views import run_experiment
from dssat.views import home, sensitivity_charts, irrigation_charts, about,clear_charts
from dssat.views import economic
from django.urls import path

urlpatterns = [
    path('demo/admin/', admin.site.urls),
    path('demo/',home,name='home'),
    # path('run-spatial-dssat/',run_spatial_dssat,name='run-spatial-dssat'),
    path('demo/sensitivity/clear-charts/', clear_charts, name='clear-charts'),

    path('demo/sensitivity/',sensitivity_charts,name='sensitivity-charts'),
    path('demo/irrigation/',irrigation_charts,name='irrigation_charts'),
    path('demo/economic/',economic,name='economic'),
    path('demo/sensitivity/validation-char/t',home,name='validation-chart'),
    # path('charts/<str:admin1>/baseline-chart/',baseline,name='baseline-chart'),
    path('demo/sensitivity/run-experiment/',run_experiment,name='run-experiment'),
    path('demo/get-regions/',regions_geojson,name='regions-geojson'),
    path('demo/about/',about,name='about'),
]
