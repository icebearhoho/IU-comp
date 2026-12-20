export type JobStatus = 'queued' | 'running' | 'succeeded' | 'failed'

export interface JobMetrics {
  n: number
  wa: number
  utilization: number
  runtime_s: number
  valid: boolean
  upper_bound?: number
}

export interface Job {
  job_id: string
  status: JobStatus
  mode: 'baseline' | 'optimized'
  label?: string | null
  created_at: string | null
  started_at: string | null
  finished_at: string | null
  progress: number | null
  best_n: number | null
  metrics: JobMetrics | null
  errors?: string[]
  error: string | null
  solver_version?: string
  time_limit_s?: number
}

export interface HealthResponse {
  status: string
  solver_version: string
}

export type Point = [number, number]

export interface PolygonPiece {
  id: string
  quantity: number
  vertices: Point[]
}

export interface CirclePiece {
  id: string
  quantity: number
  radius: number
}

export type PieceSpec = PolygonPiece | CirclePiece

export interface Instance {
  L: number
  W: number
  pieces: PieceSpec[]
}

export interface PolygonPlacement {
  set_id: number
  piece_id: string
  vertices: Point[]
}

export interface CirclePlacement {
  set_id: number
  piece_id: string
  center: Point
}

export type Placement = PolygonPlacement | CirclePlacement

export interface PlacementsResponse {
  placements: Placement[]
}

export type RemnantStatus = 'available' | 'reserved' | 'used'

export interface AccessoryTemplatePiece {
  id: string
  label: string
  w: number
  h: number
  quantity: number
}

export interface AccessoryTemplate {
  id: string
  name: string
  description: string
  pieces: AccessoryTemplatePiece[]
}

export interface RemnantMatch {
  template_id: string
  template_name: string
  products: number
  added_area_mm2: number
  utilization: number
  reason: string | null
}

export interface FittedPiece {
  product: number
  piece_id: string
  label: string
  x: number
  y: number
  w: number
  h: number
}

export interface FitResult {
  template_id: string
  template_name: string
  products: number
  pieces: FittedPiece[]
  added_area_mm2: number
  utilization: number
  reason: string | null
}

export interface Remnant {
  id: string
  label: string
  material: string
  color: string
  length_mm: number
  width_mm: number
  area_mm2: number
  status: RemnantStatus
  measurement_confirmed: boolean
  rectangular_usable: boolean
  job_id: string | null
  notes: string | null
  created_at: string
  updated_at: string
  matches: RemnantMatch[]
  fits?: FitResult[]
}

export interface RemnantCreatePayload {
  label: string
  material: string
  color: string
  length_mm: number
  width_mm: number
  status: RemnantStatus
  measurement_confirmed: boolean
  rectangular_usable: boolean
  job_id?: string | null
  notes?: string | null
}

export interface RemnantUpdatePayload {
  label?: string
  material?: string
  color?: string
  length_mm?: number
  width_mm?: number
  status?: RemnantStatus
  measurement_confirmed?: boolean
  rectangular_usable?: boolean
  job_id?: string | null
  notes?: string | null
}

export interface RemnantFitResponse {
  remnant_id: string
  rectangular_usable: boolean
  fits: FitResult[]
}
