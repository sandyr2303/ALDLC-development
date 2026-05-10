/**
 * @aldlc/memory
 *
 * Project indexing, knowledge storage, and incremental updates.
 * Embeddings via voyage-code-3. Vector storage in customer-hosted Qdrant.
 */

export { ProjectIndexer } from './project-indexer.js';
export { KnowledgeStore } from './knowledge-store.js';
export { PlatformMdGenerator } from './platform-md-gen.js';
export { IncrementalUpdater } from './incremental-updater.js';

export type {
  IndexerConfig,
  IndexedChunk,
  ChunkType,
  FileChunk,
  ProjectMetadata,
  EmbeddingResult,
} from './project-indexer.js';

export type {
  SearchResult,
  ArchitectureGraph,
  ServiceNode,
  ServiceEdge,
  DecisionRecord,
} from './knowledge-store.js';

export type {
  UpdateResult,
  PatternChange,
} from './incremental-updater.js';
