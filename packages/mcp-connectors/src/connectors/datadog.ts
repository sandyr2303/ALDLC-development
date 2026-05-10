/**
 * Datadog MCP Connector
 *
 * Wraps the Datadog API v2 for incidents, APM traces, logs, and dashboard metrics.
 * ConnectorConfig.apiToken should be "DD-API-KEY:DD-APPLICATION-KEY".
 */

import { BaseConnector } from '../base-connector.js';
import type {
  ConnectorConfig,
  DatadogIncident,
  DatadogIncidentFilter,
  DatadogLogEntry,
  DatadogMetric,
  DatadogTrace,
} from '../types.js';

// Datadog API response shapes
interface DdIncidentData {
  id: string;
  type: string;
  attributes: {
    title: string;
    status: string;
    severity?: string;
    created: string;
    resolved?: string | null;
    commander_user?: { data?: { attributes?: { name?: string } } } | null;
    fields?: {
      services?: { value?: string[] };
    };
  };
}

interface DdIncidentResponse {
  data: DdIncidentData[];
  meta?: { pagination?: { offset?: number; limit?: number; total?: number } };
}

interface DdSpan {
  spanID: string;
  traceID: string;
  service: string;
  name: string;
  resource: string;
  duration: number;
  start: number;
  error: number;
  meta: Record<string, string>;
}

interface DdTracesResponse {
  data: Array<{
    id: string;
    type: string;
    attributes: {
      spans: DdSpan[];
    };
  }>;
}

interface DdLogEvent {
  id: string;
  attributes: {
    timestamp: string;
    service?: string;
    status?: string;
    message?: string;
    host?: string;
    tags?: string[];
  };
}

interface DdLogsResponse {
  data: DdLogEvent[];
  meta?: { page?: { after?: string } };
}

interface DdMetricSeries {
  metric: string;
  displayName?: string;
  unit?: Array<{ name?: string }>;
  pointlist?: Array<[number, number]>;
}

interface DdMetricsQueryResponse {
  series?: DdMetricSeries[];
}

export class DatadogConnector extends BaseConnector {
  readonly name = 'datadog';
  readonly version = '1.0.0';

  private apiKey = '';
  private appKey = '';

  getCapabilities(): string[] {
    return [
      'get_incidents',
      'get_apm_traces',
      'get_logs',
      'get_dashboard_metrics',
    ];
  }

  override async connect(config: ConnectorConfig): Promise<void> {
    const parts = config.apiToken.split(':');
    this.apiKey = parts[0] ?? '';
    this.appKey = parts[1] ?? '';
    await super.connect(config);
  }

  protected override buildAuthHeaders(_config: ConnectorConfig): Record<string, string> {
    return {
      'DD-API-KEY': this.apiKey,
      'DD-APPLICATION-KEY': this.appKey,
    };
  }

  protected override async validateConnection(): Promise<void> {
    await this.request<{ valid: boolean }>({
      method: 'GET',
      path: '/api/v1/validate',
    });
  }

  async getIncidents(filters: DatadogIncidentFilter = {}): Promise<DatadogIncident[]> {
    const params: Record<string, string | number | boolean | undefined> = {
      'page[size]': 50,
    };

    if (filters.state !== undefined) params['filter[status]'] = filters.state;
    if (filters.since !== undefined) params['filter[from]'] = filters.since;

    const response = await this.request<DdIncidentResponse>({
      method: 'GET',
      path: '/api/v2/incidents',
      params,
    });

    let incidents = response.data.data;

    // Filter by severity client-side (API doesn't support filter[severity])
    if (filters.severity !== undefined && filters.severity.length > 0) {
      incidents = incidents.filter(
        (i) =>
          i.attributes.severity !== undefined &&
          filters.severity!.includes(i.attributes.severity),
      );
    }

    return incidents.map((incident) => ({
      id: incident.id,
      title: incident.attributes.title,
      state: incident.attributes.status,
      severity: incident.attributes.severity ?? 'unknown',
      createdAt: incident.attributes.created,
      resolvedAt: incident.attributes.resolved ?? null,
      commander:
        incident.attributes.commander_user?.data?.attributes?.name ?? null,
      impactedServices:
        incident.attributes.fields?.services?.value ?? [],
      url: `${this.getConfig().baseUrl}/incidents/${incident.id}`,
    }));
  }

  async getAPMTraces(service: string, since: string): Promise<DatadogTrace[]> {
    const sinceMs = new Date(since).getTime();
    const nowMs = Date.now();

    const body = {
      data: {
        attributes: {
          filter: {
            from: `${sinceMs}ms`,
            to: `${nowMs}ms`,
            query: `service:${service}`,
          },
          page: { limit: 100 },
          sort: '-timestamp',
        },
        type: 'search_request',
      },
    };

    const response = await this.request<DdTracesResponse>({
      method: 'POST',
      path: '/api/v2/spans/events/search',
      body,
    });

    const traces: DatadogTrace[] = [];

    for (const item of response.data.data) {
      for (const span of item.attributes.spans) {
        traces.push({
          traceId: span.traceID,
          spanId: span.spanID,
          service: span.service,
          operationName: span.name,
          resourceName: span.resource,
          duration: span.duration,
          error: span.error !== 0,
          startTime: new Date(span.start / 1_000_000).toISOString(),
          meta: span.meta,
        });
      }
    }

    return traces;
  }

  async getLogs(query: string, since: string): Promise<DatadogLogEntry[]> {
    const sinceMs = new Date(since).getTime();
    const nowMs = Date.now();

    const body = {
      filter: {
        from: new Date(sinceMs).toISOString(),
        to: new Date(nowMs).toISOString(),
        query,
      },
      page: { limit: 200 },
      sort: '-timestamp',
    };

    const response = await this.request<DdLogsResponse>({
      method: 'POST',
      path: '/api/v2/logs/events/search',
      body,
    });

    return response.data.data.map((log) => ({
      id: log.id,
      timestamp: log.attributes.timestamp,
      service: log.attributes.service ?? 'unknown',
      status: log.attributes.status ?? 'info',
      message: log.attributes.message ?? '',
      host: log.attributes.host ?? '',
      tags: log.attributes.tags ?? [],
    }));
  }

  async getDashboardMetrics(dashboardId: string): Promise<DatadogMetric[]> {
    // Fetch the dashboard to get widget definitions
    const dashResponse = await this.request<{
      widgets: Array<{
        definition: {
          requests?: Array<{ q?: string }>;
          type?: string;
        };
      }>;
    }>({
      method: 'GET',
      path: `/api/v1/dashboard/${dashboardId}`,
    });

    const queries: string[] = [];
    for (const widget of dashResponse.data.widgets) {
      for (const req of widget.definition.requests ?? []) {
        if (req.q !== undefined && req.q.trim().length > 0) {
          queries.push(req.q);
        }
      }
    }

    if (queries.length === 0) return [];

    const from = Math.floor(Date.now() / 1000) - 3600;
    const to = Math.floor(Date.now() / 1000);

    const metrics: DatadogMetric[] = [];

    // Query each metric series (batch where possible)
    const uniqueQueries = [...new Set(queries)];
    for (const q of uniqueQueries.slice(0, 20)) {
      const metricsResponse = await this.request<DdMetricsQueryResponse>({
        method: 'GET',
        path: '/api/v1/query',
        params: { from, to, query: q },
      }).catch(() => null);

      if (metricsResponse === null) continue;

      for (const series of metricsResponse.data.series ?? []) {
        metrics.push({
          metric: series.metric,
          points: series.pointlist ?? [],
          unit: series.unit?.[0]?.name ?? null,
          displayName: series.displayName ?? series.metric,
        });
      }
    }

    return metrics;
  }
}
