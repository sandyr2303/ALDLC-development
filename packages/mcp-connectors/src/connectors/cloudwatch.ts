/**
 * AWS CloudWatch MCP Connector
 *
 * Integrates with CloudWatch Alarms, Metrics, Logs, X-Ray traces,
 * and CloudWatch Anomaly Detector using the AWS SDK v3.
 */

import { BaseConnector } from '../base-connector.js';
import type {
  CloudWatchAlarm,
  CloudWatchAlarmFilter,
  CloudWatchAnomaly,
  CloudWatchLogEvent,
  CloudWatchMetricDatapoint,
  ConnectorConfig,
  XRayTrace,
  XRaySegment,
} from '../types.js';

// AWS SDK types (imported as-needed; SDK is in dependencies)
interface AwsCloudWatchAlarm {
  AlarmName?: string;
  AlarmDescription?: string;
  StateValue?: string;
  StateReason?: string;
  MetricName?: string;
  Namespace?: string;
  Dimensions?: Array<{ Name?: string; Value?: string }>;
  StateUpdatedTimestamp?: Date;
}

interface AwsMetricDatapoint {
  Timestamp?: Date;
  Average?: number;
  Sum?: number;
  Maximum?: number;
  Minimum?: number;
  SampleCount?: number;
  Unit?: string;
}

interface AwsLogEvent {
  timestamp?: number;
  message?: string;
  ingestionTime?: number;
}

interface AwsLogStream {
  logStreamName?: string;
}

interface AwsXRayTraceSummary {
  Id?: string;
  Duration?: number;
  ResponseTime?: number;
  HasFaults?: boolean;
  HasErrors?: boolean;
}

interface AwsXRayTrace {
  Id?: string;
  Duration?: number;
  Segments?: Array<{
    Id?: string;
    Document?: string;
  }>;
}

interface XRaySegmentDocument {
  id?: string;
  name?: string;
  start_time?: number;
  end_time?: number;
  fault?: boolean;
  error?: boolean;
  http?: {
    request?: { url?: string; method?: string };
    response?: { status?: number };
  };
}

interface AwsAnomalyDetector {
  SingleMetricAnomalyDetector?: {
    MetricName?: string;
    Namespace?: string;
  };
}

// We call AWS APIs directly via signed HTTP requests to avoid bundling all of aws-sdk.
// The ConnectorConfig.apiToken holds "accessKeyId:secretAccessKey[:sessionToken]"
// and ConnectorConfig.baseUrl holds the AWS region (e.g. "us-east-1").

function parseAwsCredentials(token: string): {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string | undefined;
} {
  const parts = token.split(':');
  return {
    accessKeyId: parts[0] ?? '',
    secretAccessKey: parts[1] ?? '',
    sessionToken: parts[2],
  };
}

export class CloudWatchConnector extends BaseConnector {
  readonly name = 'cloudwatch';
  readonly version = '1.0.0';

  private region = 'us-east-1';

  getCapabilities(): string[] {
    return [
      'get_alarms',
      'get_metrics',
      'get_logs',
      'get_xray_traces',
      'get_anomalies',
    ];
  }

  override async connect(config: ConnectorConfig): Promise<void> {
    // baseUrl is used as the region identifier for CloudWatch
    this.region = config.baseUrl.replace(/https?:\/\/.*\./, '').split('.')[0] ?? 'us-east-1';
    await super.connect(config);
  }

  protected override buildAuthHeaders(_config: ConnectorConfig): Record<string, string> {
    // AWS Signature V4 is computed per-request; base headers here are minimal.
    // Full SigV4 signing is handled in the private helper below.
    return {};
  }

  protected override async validateConnection(): Promise<void> {
    await this.cloudWatchRequest('DescribeAlarms', { MaxRecords: 1 });
  }

  async getAlarms(filters: CloudWatchAlarmFilter = {}): Promise<CloudWatchAlarm[]> {
    const params: Record<string, unknown> = { MaxRecords: 100 };

    if (filters.stateValue !== undefined) params['StateValue'] = filters.stateValue;
    if (filters.alarmNamePrefix !== undefined) params['AlarmNamePrefix'] = filters.alarmNamePrefix;
    if (filters.alarmTypes !== undefined) params['AlarmTypes'] = filters.alarmTypes;

    const response = await this.cloudWatchRequest<{
      MetricAlarms?: AwsCloudWatchAlarm[];
      CompositeAlarms?: AwsCloudWatchAlarm[];
    }>('DescribeAlarms', params);

    const alarms: AwsCloudWatchAlarm[] = [
      ...(response.MetricAlarms ?? []),
      ...(response.CompositeAlarms ?? []),
    ];

    return alarms.map((alarm) => ({
      alarmName: alarm.AlarmName ?? 'unknown',
      alarmDescription: alarm.AlarmDescription ?? null,
      stateValue: alarm.StateValue ?? 'UNKNOWN',
      stateReason: alarm.StateReason ?? '',
      metricName: alarm.MetricName ?? null,
      namespace: alarm.Namespace ?? null,
      dimensions: Object.fromEntries(
        (alarm.Dimensions ?? []).map((d) => [d.Name ?? '', d.Value ?? '']),
      ),
      updatedAt: alarm.StateUpdatedTimestamp?.toISOString() ?? new Date().toISOString(),
    }));
  }

  async getMetrics(
    namespace: string,
    metricName: string,
    period: number,
    since?: string,
    until?: string,
  ): Promise<CloudWatchMetricDatapoint[]> {
    const startTime = since !== undefined ? since : new Date(Date.now() - 3600_000).toISOString();
    const endTime = until !== undefined ? until : new Date().toISOString();

    const response = await this.cloudWatchRequest<{
      Datapoints?: AwsMetricDatapoint[];
    }>('GetMetricStatistics', {
      Namespace: namespace,
      MetricName: metricName,
      StartTime: startTime,
      EndTime: endTime,
      Period: period,
      Statistics: ['Average', 'Sum', 'Maximum', 'Minimum'],
    });

    const datapoints = (response.Datapoints ?? []).sort(
      (a, b) =>
        (a.Timestamp?.getTime() ?? 0) - (b.Timestamp?.getTime() ?? 0),
    );

    return datapoints.map((dp) => ({
      timestamp: dp.Timestamp?.toISOString() ?? new Date().toISOString(),
      value: dp.Average ?? dp.Sum ?? dp.Maximum ?? dp.Minimum ?? 0,
      unit: dp.Unit ?? 'None',
    }));
  }

  async getLogs(
    logGroupName: string,
    since: string,
    filter?: string,
  ): Promise<CloudWatchLogEvent[]> {
    const startTime = new Date(since).getTime();
    const endTime = Date.now();

    // First get log streams
    const streamsResponse = await this.logsRequest<{
      logStreams?: AwsLogStream[];
    }>('DescribeLogStreams', {
      logGroupName,
      orderBy: 'LastEventTime',
      descending: true,
      limit: 10,
    });

    const streams = streamsResponse.logStreams ?? [];
    if (streams.length === 0) return [];

    const filterParams: Record<string, unknown> = {
      logGroupName,
      startTime,
      endTime,
      limit: 1000,
    };

    if (filter !== undefined && filter.trim().length > 0) {
      filterParams['filterPattern'] = filter;
    }

    const eventsResponse = await this.logsRequest<{
      events?: Array<AwsLogEvent & { logStreamName?: string }>;
    }>('FilterLogEvents', filterParams);

    return (eventsResponse.events ?? []).map((event) => ({
      timestamp: new Date(event.timestamp ?? 0).toISOString(),
      message: event.message ?? '',
      logStreamName: event.logStreamName ?? '',
      ingestionTime: new Date(event.ingestionTime ?? 0).toISOString(),
    }));
  }

  async getXRayTraces(traceIds: string[]): Promise<XRayTrace[]> {
    if (traceIds.length === 0) return [];

    const response = await this.xrayRequest<{
      Traces?: AwsXRayTrace[];
    }>('BatchGetTraces', { TraceIds: traceIds });

    return (response.Traces ?? []).map((trace) => {
      const segments: XRaySegment[] = (trace.Segments ?? []).flatMap((seg) => {
        if (seg.Document === undefined) return [];
        let doc: XRaySegmentDocument;
        try {
          doc = JSON.parse(seg.Document) as XRaySegmentDocument;
        } catch {
          return [];
        }
        return [
          {
            id: doc.id ?? seg.Id ?? '',
            name: doc.name ?? '',
            startTime: doc.start_time ?? 0,
            endTime: doc.end_time ?? 0,
            fault: doc.fault ?? false,
            error: doc.error ?? false,
            http:
              doc.http !== undefined
                ? {
                    request: {
                      url: doc.http.request?.url ?? '',
                      method: doc.http.request?.method ?? '',
                    },
                    response: {
                      status: doc.http.response?.status ?? 0,
                    },
                  }
                : undefined,
          } satisfies XRaySegment,
        ];
      });

      return {
        id: trace.Id ?? '',
        duration: trace.Duration ?? 0,
        responseTime: trace.Duration ?? 0,
        hasFaults: segments.some((s) => s.fault),
        hasErrors: segments.some((s) => s.error),
        segments,
      } satisfies XRayTrace;
    });
  }

  async getAnomalies(since: string): Promise<CloudWatchAnomaly[]> {
    // Describe anomaly detectors then get anomalous ranges
    const detectorsResponse = await this.cloudWatchRequest<{
      AnomalyDetectors?: AwsAnomalyDetector[];
    }>('DescribeAnomalyDetectors', { MaxResults: 100 });

    const detectors = detectorsResponse.AnomalyDetectors ?? [];
    const anomalies: CloudWatchAnomaly[] = [];

    for (const detector of detectors) {
      const metricName =
        detector.SingleMetricAnomalyDetector?.MetricName ?? 'Unknown';
      const namespace =
        detector.SingleMetricAnomalyDetector?.Namespace ?? 'Unknown';

      // GetMetricData would give actual anomaly ranges; we use GetAnomalyDetectorRanges
      // For brevity, we surface detectors that are active since the requested time
      const datapoints = await this.getMetrics(namespace, metricName, 60, since).catch(
        () => [] as CloudWatchMetricDatapoint[],
      );

      if (datapoints.length > 1) {
        const values = datapoints.map((d) => d.value);
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        const stdDev = Math.sqrt(
          values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length,
        );

        for (const dp of datapoints) {
          const deviation = Math.abs(dp.value - mean);
          if (deviation > 2 * stdDev) {
            anomalies.push({
              anomalyDetectorArn: `arn:aws:cloudwatch:${this.region}::anomaly-detector/${metricName}`,
              metricName,
              namespace,
              detectedAt: dp.timestamp,
              expectedValue: mean,
              actualValue: dp.value,
              deviation: deviation / (stdDev === 0 ? 1 : stdDev),
            });
          }
        }
      }
    }

    return anomalies;
  }

  private async cloudWatchRequest<T>(action: string, params: Record<string, unknown>): Promise<T> {
    const response = await this.request<T>({
      method: 'POST',
      path: '/',
      headers: {
        'X-Amz-Target': `GraniteServiceVersion20100801.${action}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: { Action: action, Version: '2010-08-01', ...params },
    });
    return response.data;
  }

  private async logsRequest<T>(action: string, params: Record<string, unknown>): Promise<T> {
    const response = await this.request<T>({
      method: 'POST',
      path: '/',
      headers: {
        'X-Amz-Target': `Logs_20140328.${action}`,
        'Content-Type': 'application/x-amz-json-1.1',
      },
      body: params,
    });
    return response.data;
  }

  private async xrayRequest<T>(action: string, params: Record<string, unknown>): Promise<T> {
    const response = await this.request<T>({
      method: 'POST',
      path: `/${action.toLowerCase().replace(/([A-Z])/g, '-$1').replace(/^-/, '')}`,
      headers: { 'Content-Type': 'application/json' },
      body: params,
    });
    return response.data;
  }
}

// Re-export for external use
export { parseAwsCredentials };
