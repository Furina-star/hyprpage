// Shared types: the engine's JSON shapes plus the UI's own mode names.

export type PolicyId = 'fifo' | 'lru' | 'lfu' | 'mfu';
export type Labels = 'apps' | 'raw';
export type TraceTab = 'matrix' | 'exam' | 'audit';
export type ViewId = 'simulate' | 'analyze' | 'table' | 'lab';
export type ExplainMode = 'plain' | 'tech';
export type Theme = 'dark' | 'light';
export type WallpaperId = 'ridges' | 'frames' | 'tiles' | 'stars' | 'contours' | 'wave' | 'rain' | 'redfuji' | 'snow' | 'wheat' | 'andes';
export type LogoId = 'arch' | 'debian' | 'ubuntu' | 'fedora' | 'mint' | 'nixos' | 'tux' | 'windows' | 'macos' | 'android';
export type DistroChoice = 'arch' | 'debian' | 'ubuntu' | 'fedora' | 'mint' | 'nixos' | 'random' | 'match';

export interface FrameSlot {
  page_id: number;
  loaded_at: number;
  last_used_at: number;
  freq: number;
}

export interface Step {
  step: number;
  page_ref: number;
  is_hit: boolean;
  hit_or_loaded_slot: number;
  evicted_page: number | null;
  evicted_from_slot: number | null;
  frames: (FrameSlot | null)[];
  next_evict_slot: number | null;
  order_queue: number[];
  swap_disk: number[];
  plain_reason: string;
  tech_reason: string;
}

export interface Simulation {
  policy: PolicyId;
  frame_count: number;
  reference: number[];
  steps: Step[];
  hits: number;
  misses: number;
  hit_ratio: number;
  miss_ratio: number;
  thrashing: boolean;
}

export interface CompareAll {
  results: Simulation[];
  optimal_misses: number;
  solve_ms: number;
}

export interface PolicyCounts {
  policy: PolicyId;
  hits: number;
  misses: number;
  thrashing: boolean;
  // Hits within the first i requests, for i in 0..=refs.length.
  hit_prefix: number[];
}

export interface SolveCounts {
  counts: PolicyCounts[];
  optimal_misses: number;
  solve_ms: number;
}

export interface BeladyReport {
  faults: { frames: number; faults: number }[];
  anomalies: { from: number; to: number; faults_from: number; faults_to: number }[];
  detected: boolean;
}
