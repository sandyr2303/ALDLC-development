{{/*
ALDLC Platform — Helm Helper Templates
*/}}

{{/*
Expand the name of the chart.
*/}}
{{- define "aldlc.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
We truncate at 63 chars because some Kubernetes name fields are limited to this.
*/}}
{{- define "aldlc.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Create chart name and version as used by the chart label.
*/}}
{{- define "aldlc.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels applied to every resource.
*/}}
{{- define "aldlc.labels" -}}
helm.sh/chart: {{ include "aldlc.chart" . }}
{{ include "aldlc.selectorLabels" . }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/part-of: aldlc-platform
environment: {{ .Values.global.environment }}
{{- end }}

{{/*
Selector labels (used in spec.selector.matchLabels and pod template labels).
*/}}
{{- define "aldlc.selectorLabels" -}}
app.kubernetes.io/name: {{ include "aldlc.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
Component-specific selector labels.
Usage: {{ include "aldlc.componentSelectorLabels" (dict "component" "api" "context" .) }}
*/}}
{{- define "aldlc.componentSelectorLabels" -}}
app.kubernetes.io/name: {{ .component }}
app.kubernetes.io/instance: {{ .context.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{/*
Component-specific labels (full).
*/}}
{{- define "aldlc.componentLabels" -}}
helm.sh/chart: {{ include "aldlc.chart" .context }}
{{ include "aldlc.componentSelectorLabels" . }}
app.kubernetes.io/version: {{ .context.Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .context.Release.Service }}
app.kubernetes.io/part-of: aldlc-platform
environment: {{ .context.Values.global.environment }}
{{- end }}

{{/*
Create the name of the service account to use.
*/}}
{{- define "aldlc.serviceAccountName" -}}
{{- if .Values.serviceAccount.create }}
{{- default (include "aldlc.fullname" .) .Values.serviceAccount.name }}
{{- else }}
{{- default "default" .Values.serviceAccount.name }}
{{- end }}
{{- end }}

{{/*
Image reference helper.
Usage: {{ include "aldlc.image" (dict "repo" .Values.api.image.repository "tag" .Values.api.image.tag "context" .) }}
*/}}
{{- define "aldlc.image" -}}
{{- $registry := .context.Values.global.imageRegistry -}}
{{- if $registry -}}
{{ printf "%s/%s:%s" $registry .repo .tag }}
{{- else -}}
{{ printf "%s:%s" .repo .tag }}
{{- end -}}
{{- end }}

{{/*
ExternalSecrets ClusterSecretStore name.
*/}}
{{- define "aldlc.secretStoreName" -}}
aldlc-aws-secrets-store
{{- end }}

{{/*
Namespace helper.
*/}}
{{- define "aldlc.namespace" -}}
{{ .Values.global.namespace | default "aldlc" }}
{{- end }}
