import type {
  AccessoryTemplate,
  HealthResponse,
  Instance,
  Job,
  PlacementsResponse,
  Remnant,
  RemnantCreatePayload,
  RemnantFitResponse,
  RemnantUpdatePayload,
} from './types'

export class ApiError extends Error {
  readonly status?: number
  readonly isNetworkError: boolean

  constructor(message: string, status?: number, isNetworkError = false) {
    super(message)
    this.status = status
    this.isNetworkError = isNetworkError
  }
}

const TIMEOUT_MS = 8000

async function apiRequest<T>(baseUrl: string, path: string, init?: RequestInit): Promise<T> {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${cleanBase}/api/v1${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError'
    throw new ApiError(
      aborted
        ? 'Hết thời gian chờ phản hồi từ máy chủ (8 giây). Đang hiển thị dữ liệu lưu cục bộ nếu có.'
        : 'Không kết nối được backend ONE MORE. Kiểm tra địa chỉ máy chủ trong mục Kết nối.',
      undefined,
      true,
    )
  } finally {
    clearTimeout(timer)
  }

  if (!res.ok) {
    let detail = res.statusText || 'Lỗi không xác định'
    try {
      const body = await res.json()
      if (typeof body?.detail === 'string') {
        detail = body.detail
      } else if (body?.detail) {
        detail = JSON.stringify(body.detail)
      }
    } catch {
      /* non-JSON body */
    }
    throw new ApiError(`Máy chủ trả lỗi ${res.status}: ${detail}`, res.status, false)
  }

  if (res.status === 204) {
    return undefined as T
  }
  return (await res.json()) as T
}

export function getHealth(baseUrl: string): Promise<HealthResponse> {
  return apiRequest<HealthResponse>(baseUrl, '/health')
}

export function listJobs(baseUrl: string): Promise<Job[]> {
  return apiRequest<Job[]>(baseUrl, '/jobs')
}

export function getJob(baseUrl: string, jobId: string): Promise<Job> {
  return apiRequest<Job>(baseUrl, `/jobs/${encodeURIComponent(jobId.trim())}`)
}

export function getJobInput(baseUrl: string, jobId: string): Promise<Instance> {
  return apiRequest<Instance>(baseUrl, `/jobs/${encodeURIComponent(jobId.trim())}/input`)
}

export function getJobPlacements(baseUrl: string, jobId: string): Promise<PlacementsResponse> {
  return apiRequest<PlacementsResponse>(baseUrl, `/jobs/${encodeURIComponent(jobId.trim())}/placements`)
}

export function getAccessoryTemplates(baseUrl: string): Promise<{ templates: AccessoryTemplate[] }> {
  return apiRequest<{ templates: AccessoryTemplate[] }>(baseUrl, '/accessory-templates')
}

export function listRemnants(
  baseUrl: string,
  params?: { status?: string; q?: string; job_id?: string },
): Promise<Remnant[]> {
  const qs = new URLSearchParams()
  if (params?.status) qs.set('status', params.status)
  if (params?.q?.trim()) qs.set('q', params.q.trim())
  if (params?.job_id?.trim()) qs.set('job_id', params.job_id.trim())
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return apiRequest<Remnant[]>(baseUrl, `/remnants${suffix}`)
}

export function createRemnant(baseUrl: string, payload: RemnantCreatePayload): Promise<Remnant> {
  return apiRequest<Remnant>(baseUrl, '/remnants', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function getRemnant(baseUrl: string, remnantId: string): Promise<Remnant> {
  return apiRequest<Remnant>(baseUrl, `/remnants/${encodeURIComponent(remnantId)}`)
}

export function updateRemnant(
  baseUrl: string,
  remnantId: string,
  patch: RemnantUpdatePayload,
): Promise<Remnant> {
  return apiRequest<Remnant>(baseUrl, `/remnants/${encodeURIComponent(remnantId)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export function deleteRemnant(baseUrl: string, remnantId: string): Promise<void> {
  return apiRequest<void>(baseUrl, `/remnants/${encodeURIComponent(remnantId)}`, {
    method: 'DELETE',
  })
}

export function fitRemnant(
  baseUrl: string,
  remnantId: string,
  templateId?: string,
): Promise<RemnantFitResponse> {
  return apiRequest<RemnantFitResponse>(baseUrl, `/remnants/${encodeURIComponent(remnantId)}/fit`, {
    method: 'POST',
    body: JSON.stringify(templateId ? { template_id: templateId } : {}),
  })
}
