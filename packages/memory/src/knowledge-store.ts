/**
 * KnowledgeStore
 *
 * Provides semantic search over indexed project knowledge stored in Qdrant.
 * Also exposes architecture graph building, project rules (PLATFORM.md),
 * and team decision history (ADR + PR decisions).
 */

export interface SearchResult {
  readonly id: string;
  readonly filePath: string;
  readonly language: string;
  readonly type: string;
  readonly name: string;
  readonly content: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly score: number;
  readonly author: string;
  readonly isHighChurn: boolean;
}

export interface ServiceNode {
  readonly id: string;
  readonly name: string;
  readonly type: 'service' | 'library' | 'database' | 'queue' | 'external';
  readonly language: string;
  readonly filePaths: string[];
}

export interface ServiceEdge {
  readonly from: string;
  readonly to: string;
  readonly type: 'imports' | 'calls' | 'reads' | 'writes' | 'publishes' | 'subscribes';
  readonly weight: number;
}

export interface ArchitectureGraph {
  readonly projectId: string;
  readonly nodes: ServiceNode[];
  readonly edges: ServiceEdge[];
  readonly generatedAt: string;
}

export interface DecisionRecord {
  readonly id: string;
  readonly title: string;
  readonly source: 'adr' | 'pr' | 'changelog' | 'notion';
  readonly content: string;
  readonly filePath: string;
  readonly date: string;
  readonly relevanceScore: number;
}

export interface KnowledgeStoreConfig {
  readonly qdrantUrl: string;
  readonly qdrantApiKey?: string;
  readonly voyageApiKey: string;
  readonly collectionNamePrefix?: string;
}

interface QdrantPayload {
  project_id?: string;
  file_path?: string;
  language?: string;
  type?: string;
  name?: string;
  content?: string;
  start_line?: number;
  end_line?: number;
  author?: string;
  is_high_churn?: boolean;
  imports?: string[];
  exports?: string[];
  indexed_at?: string;
}

interface QdrantSearchResult {
  id: string | number;
  score: number;
  payload?: QdrantPayload;
}

export class KnowledgeStore {
  private readonly config: KnowledgeStoreConfig;

  constructor(config: KnowledgeStoreConfig) {
    this.config = config;
  }

  /**
   * Semantic search across indexed project chunks.
   *
   * @param query     - Natural language or code query
   * @param projectId - Scopes search to a single project
   * @param limit     - Maximum results to return (default 10)
   * @param filter    - Optional filters (language, type, etc.)
   */
  async search(
    query: string,
    projectId: string,
    limit = 10,
    filter?: { language?: string; type?: string; onlyHighChurn?: boolean },
  ): Promise<SearchResult[]> {
    const embedding = await this.embed(query);
    const { QdrantClient } = await import('@qdrant/js-client-rest');

    const qdrant = new QdrantClient({
      url: this.config.qdrantUrl,
      apiKey: this.config.qdrantApiKey,
    });

    const collectionName = `${this.config.collectionNamePrefix ?? 'aldlc'}-${projectId}`;

    const qdrantFilter: Record<string, unknown> = {
      must: [
        { key: 'project_id', match: { value: projectId } },
      ],
    };

    const must = qdrantFilter['must'] as Array<Record<string, unknown>>;
    if (filter?.language !== undefined) {
      must.push({ key: 'language', match: { value: filter.language } });
    }
    if (filter?.type !== undefined) {
      must.push({ key: 'type', match: { value: filter.type } });
    }
    if (filter?.onlyHighChurn === true) {
      must.push({ key: 'is_high_churn', match: { value: true } });
    }

    const results = await qdrant.search(collectionName, {
      vector: embedding,
      limit,
      filter: qdrantFilter,
      with_payload: true,
      score_threshold: 0.3,
    });

    return results.map((r) => {
      const result = r as QdrantSearchResult;
      const p = result.payload ?? {};
      return {
        id: String(result.id),
        filePath: p.file_path ?? '',
        language: p.language ?? '',
        type: p.type ?? '',
        name: p.name ?? '',
        content: p.content ?? '',
        startLine: p.start_line ?? 0,
        endLine: p.end_line ?? 0,
        score: result.score,
        author: p.author ?? 'unknown',
        isHighChurn: p.is_high_churn ?? false,
      };
    });
  }

  /**
   * Builds a service dependency graph by analyzing import/export relationships
   * across all indexed chunks.
   */
  async getArchitectureGraph(projectId: string): Promise<ArchitectureGraph> {
    const { QdrantClient } = await import('@qdrant/js-client-rest');
    const qdrant = new QdrantClient({
      url: this.config.qdrantUrl,
      apiKey: this.config.qdrantApiKey,
    });

    const collectionName = `${this.config.collectionNamePrefix ?? 'aldlc'}-${projectId}`;

    // Scroll all chunks with file-level type
    const scrollResult = await qdrant.scroll(collectionName, {
      filter: {
        must: [
          { key: 'project_id', match: { value: projectId } },
          { key: 'type', match: { value: 'file' } },
        ],
      },
      limit: 1000,
      with_payload: true,
    });

    const fileChunks = scrollResult.points as Array<{ payload?: QdrantPayload }>;

    // Build nodes from unique directories / major modules
    const moduleMap = new Map<string, string[]>();

    for (const chunk of fileChunks) {
      const p = chunk.payload ?? {};
      const filePath = p.file_path ?? '';
      const parts = filePath.split('/');
      const module = parts.slice(0, 2).join('/') || filePath;

      if (!moduleMap.has(module)) {
        moduleMap.set(module, []);
      }
      moduleMap.get(module)!.push(filePath);
    }

    const nodes: ServiceNode[] = [];
    const nodeIndex = new Map<string, string>();

    for (const [module, files] of moduleMap.entries()) {
      const lang = files.length > 0
        ? (fileChunks.find((c) => c.payload?.file_path === files[0])?.payload?.language ?? 'unknown')
        : 'unknown';

      const nodeId = module.replace(/[^a-zA-Z0-9]/g, '_');
      nodeIndex.set(module, nodeId);

      nodes.push({
        id: nodeId,
        name: module,
        type: 'service',
        language: lang,
        filePaths: files,
      });
    }

    // Build edges from import relationships
    const edgeCounts = new Map<string, number>();
    const edgeTypes = new Map<string, ServiceEdge['type']>();

    for (const chunk of fileChunks) {
      const p = chunk.payload ?? {};
      const filePath = p.file_path ?? '';
      const imports = p.imports ?? [];

      const srcParts = filePath.split('/');
      const srcModule = srcParts.slice(0, 2).join('/');
      const srcNodeId = nodeIndex.get(srcModule);

      for (const imp of imports) {
        // Only track internal imports (relative or local package)
        if (!imp.startsWith('.') && !imp.startsWith('@aldlc')) continue;

        // Find matching module
        for (const [module, nodeId] of nodeIndex.entries()) {
          if (module !== srcModule && imp.includes(module.split('/').pop() ?? '')) {
            const edgeKey = `${srcNodeId ?? ''}→${nodeId}`;
            edgeCounts.set(edgeKey, (edgeCounts.get(edgeKey) ?? 0) + 1);
            edgeTypes.set(edgeKey, 'imports');
          }
        }
      }
    }

    const edges: ServiceEdge[] = [];
    for (const [key, count] of edgeCounts.entries()) {
      const [from, to] = key.split('→');
      if (from !== undefined && to !== undefined) {
        edges.push({
          from,
          to,
          type: edgeTypes.get(key) ?? 'imports',
          weight: count,
        });
      }
    }

    return {
      projectId,
      nodes,
      edges,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Returns the PLATFORM.md content for a project.
   * Falls back to generating a minimal version from metadata if not found.
   */
  async getProjectRules(projectId: string): Promise<string> {
    const { QdrantClient } = await import('@qdrant/js-client-rest');
    const qdrant = new QdrantClient({
      url: this.config.qdrantUrl,
      apiKey: this.config.qdrantApiKey,
    });

    const metaCollection = `aldlc-meta-${projectId}`;

    try {
      const metaResult = await qdrant.retrieve(metaCollection, {
        ids: [1],
        with_payload: true,
      });

      if (metaResult.length > 0 && metaResult[0] !== undefined) {
        const payload = metaResult[0].payload as Record<string, unknown>;
        if (typeof payload['platform_md'] === 'string') {
          return payload['platform_md'];
        }
      }
    } catch {
      // Collection may not exist yet
    }

    // Search for PLATFORM.md in indexed docs
    const results = await this.search('PLATFORM.md project rules architecture', projectId, 3, {
      type: 'documentation',
    });

    if (results.length > 0 && results[0] !== undefined) {
      return results[0].content;
    }

    return `# PLATFORM.md for project ${projectId}\n\n_Not yet generated. Run ProjectIndexer first._`;
  }

  /**
   * Returns ADR and PR decision history for a given topic using semantic search.
   */
  async getDecisionHistory(
    projectId: string,
    topic: string,
    limit = 10,
  ): Promise<DecisionRecord[]> {
    const query = `architecture decision record: ${topic}`;
    const results = await this.search(query, projectId, limit, {
      type: 'documentation',
    });

    return results.map((r, idx) => {
      const source = this.inferDecisionSource(r.filePath);
      return {
        id: r.id,
        title: r.name,
        source,
        content: r.content,
        filePath: r.filePath,
        date: '', // Would come from git blame / metadata
        relevanceScore: r.score,
      };
    });
  }

  private inferDecisionSource(filePath: string): DecisionRecord['source'] {
    const lower = filePath.toLowerCase();
    if (lower.includes('adr') || lower.includes('decision')) return 'adr';
    if (lower.includes('changelog')) return 'changelog';
    if (lower.includes('notion')) return 'notion';
    return 'pr';
  }

  private async embed(text: string): Promise<number[]> {
    const response = await fetch('https://api.voyageai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.config.voyageApiKey}`,
      },
      body: JSON.stringify({
        model: 'voyage-code-3',
        input: [text],
        input_type: 'query',
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Voyage AI embedding error ${response.status}: ${body}`);
    }

    const data = await response.json() as { data: Array<{ embedding: number[] }> };
    const embedding = data.data[0]?.embedding;
    if (embedding === undefined) {
      throw new Error('Voyage AI returned no embedding');
    }
    return embedding;
  }
}
