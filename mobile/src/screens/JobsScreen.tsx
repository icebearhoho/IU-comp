import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { ApiError, getJob, getJobInput, getJobPlacements, listJobs } from '../api'
import { LayoutSvg } from '../components/LayoutSvg'
import { loadCachedJobs, saveCachedJobs } from '../storage'
import { colors, formatNumber } from '../theme'
import type { Instance, Job, Placement } from '../types'

interface JobsScreenProps {
  serverUrl: string
  onRecordRemnant: (jobId: string) => void
  onConnectionChange: (online: boolean) => void
}

const STATUS_META: Record<Job['status'], { label: string; bg: string; fg: string }> = {
  queued: { label: 'Đang chờ', bg: colors.chalkTint, fg: colors.ink },
  running: { label: 'Đang chạy', bg: colors.indigoTint, fg: colors.indigo },
  succeeded: { label: 'Thành công', bg: colors.threadTint, fg: colors.thread },
  failed: { label: 'Lỗi', bg: colors.selvedgeTint, fg: colors.selvedge },
}

export function JobsScreen({ serverUrl, onRecordRemnant, onConnectionChange }: JobsScreenProps) {
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [offlineMsg, setOfflineMsg] = useState<string | null>(null)
  const [queryId, setQueryId] = useState('')
  const [lookupBusy, setLookupBusy] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)

  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [instance, setInstance] = useState<Instance | null>(null)
  const [placements, setPlacements] = useState<Placement[]>([])

  const fetchJobs = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)
      try {
        const data = await listJobs(serverUrl)
        setJobs(data)
        setOfflineMsg(null)
        onConnectionChange(true)
        await saveCachedJobs(data)
      } catch (err) {
        const cached = await loadCachedJobs()
        if (cached.length > 0) setJobs(cached)
        if (err instanceof ApiError && err.isNetworkError) {
          onConnectionChange(false)
          setOfflineMsg(err.message)
        } else {
          setOfflineMsg(err instanceof Error ? err.message : 'Không tải được danh sách job.')
        }
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [serverUrl, onConnectionChange],
  )

  useEffect(() => {
    void fetchJobs()
  }, [fetchJobs])

  const openJobDetail = useCallback(
    async (job: Job) => {
      setSelectedJob(job)
      setInstance(null)
      setPlacements([])
      setDetailError(null)
      setDetailLoading(true)
      try {
        const fresh = await getJob(serverUrl, job.job_id)
        setSelectedJob(fresh)
        if (fresh.status === 'succeeded') {
          const [inp, pl] = await Promise.all([
            getJobInput(serverUrl, fresh.job_id),
            getJobPlacements(serverUrl, fresh.job_id),
          ])
          setInstance(inp)
          setPlacements(pl.placements)
        }
        onConnectionChange(true)
      } catch (err) {
        if (err instanceof ApiError && err.isNetworkError) onConnectionChange(false)
        setDetailError(err instanceof Error ? err.message : 'Không tải được chi tiết sơ đồ.')
      } finally {
        setDetailLoading(false)
      }
    },
    [serverUrl, onConnectionChange],
  )

  const handleLookup = useCallback(async () => {
    const id = queryId.trim()
    if (!id) {
      setLookupError('Nhập job_id để tra cứu.')
      return
    }
    setLookupError(null)
    setLookupBusy(true)
    try {
      const job = await getJob(serverUrl, id)
      onConnectionChange(true)
      await openJobDetail(job)
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Không tìm thấy job.')
    } finally {
      setLookupBusy(false)
    }
  }, [queryId, serverUrl, openJobDetail, onConnectionChange])

  return (
    <View style={styles.container}>
      <View style={styles.searchCard}>
        <Text style={styles.sectionLabel}>Tra cứu theo job_id</Text>
        <View style={styles.searchRow}>
          <TextInput
            value={queryId}
            onChangeText={(t) => {
              setQueryId(t)
              if (lookupError) setLookupError(null)
            }}
            placeholder="Dán job_id (32 ký tự hex)..."
            placeholderTextColor={colors.ink3}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
            onSubmitEditing={() => void handleLookup()}
          />
          <Pressable
            onPress={() => void handleLookup()}
            disabled={lookupBusy}
            style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
          >
            <Text style={styles.primaryBtnText}>{lookupBusy ? '...' : 'Tìm'}</Text>
          </Pressable>
        </View>
        {lookupError && <Text style={styles.errorText}>{lookupError}</Text>}
      </View>

      {offlineMsg && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{offlineMsg}</Text>
          <Pressable onPress={() => void fetchJobs(true)} style={styles.bannerBtn}>
            <Text style={styles.bannerBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>Lịch sử sơ đồ ({jobs.length})</Text>
        <Pressable onPress={() => void fetchJobs(true)}>
          <Text style={styles.linkText}>Làm mới</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.indigo} />
          <Text style={styles.muted}>Đang tải danh sách job...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void fetchJobs(true)} />}
        >
          {jobs.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Chưa có job nào</Text>
              <Text style={styles.muted}>
                Hãy chạy tối ưu từ website hoặc ứng dụng Windows ONE MORE để xem sơ đồ tại đây.
              </Text>
            </View>
          ) : (
            jobs.map((job) => {
              const meta = STATUS_META[job.status]
              return (
                <Pressable
                  key={job.job_id}
                  onPress={() => void openJobDetail(job)}
                  style={({ pressed }) => [styles.jobCard, pressed && styles.cardPressed]}
                >
                  <View style={styles.jobTop}>
                    <Text style={styles.jobLabel} numberOfLines={1}>
                      {job.label || 'Bộ rập không tên'}
                    </Text>
                    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                      <Text style={[styles.badgeText, { color: meta.fg }]}>{meta.label}</Text>
                    </View>
                  </View>
                  <Text style={styles.jobId} numberOfLines={1}>
                    ID: {job.job_id}
                  </Text>
                  <View style={styles.jobStats}>
                    <Text style={styles.statChip}>
                      {job.metrics ? `${job.metrics.n} bộ` : job.best_n != null ? `${job.best_n} bộ` : '—'}
                    </Text>
                    <Text style={styles.statChip}>
                      {job.metrics ? `${formatNumber(job.metrics.utilization * 100, 1)}% vải` : job.mode}
                    </Text>
                    {job.metrics && (
                      <Text style={styles.statChip}>{formatNumber(job.metrics.runtime_s, 2)} s</Text>
                    )}
                  </View>
                  {job.error && <Text style={styles.errorSmall}>{job.error}</Text>}
                </Pressable>
              )
            })
          )}
        </ScrollView>
      )}

      <Modal visible={selectedJob !== null} animationType="slide" onRequestClose={() => setSelectedJob(null)}>
        <View style={styles.modalWrap}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle} numberOfLines={1}>
              {selectedJob?.label || 'Chi tiết sơ đồ'}
            </Text>
            <Pressable onPress={() => setSelectedJob(null)} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>Đóng</Text>
            </Pressable>
          </View>

          {selectedJob && (
            <ScrollView contentContainerStyle={styles.modalBody}>
              <View style={styles.detailCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.detailKey}>job_id</Text>
                  <Text style={styles.detailMono} selectable>
                    {selectedJob.job_id}
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.detailKey}>Trạng thái</Text>
                  <View style={[styles.badge, { backgroundColor: STATUS_META[selectedJob.status].bg }]}>
                    <Text style={[styles.badgeText, { color: STATUS_META[selectedJob.status].fg }]}>
                      {STATUS_META[selectedJob.status].label}
                    </Text>
                  </View>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.detailKey}>Chế độ / Solver</Text>
                  <Text style={styles.detailVal}>
                    {selectedJob.mode} · {selectedJob.solver_version || '—'}
                  </Text>
                </View>
              </View>

              {selectedJob.metrics && (
                <View style={styles.metricsGrid}>
                  <MetricBox
                    label="Số bộ hoàn chỉnh (n)"
                    value={
                      selectedJob.metrics.upper_bound != null
                        ? `${selectedJob.metrics.n} / ${selectedJob.metrics.upper_bound}`
                        : `${selectedJob.metrics.n}`
                    }
                  />
                  <MetricBox
                    label="Tỉ lệ sử dụng"
                    value={`${formatNumber(selectedJob.metrics.utilization * 100, 2)}%`}
                  />
                  <MetricBox
                    label="Vải thừa (WA)"
                    value={`${formatNumber(selectedJob.metrics.wa, 0)} mm²`}
                  />
                  <MetricBox
                    label="Thời gian chạy"
                    value={`${formatNumber(selectedJob.metrics.runtime_s, 2)} s`}
                  />
                </View>
              )}

              {selectedJob.metrics && (
                <View style={styles.noteBox}>
                  <Text style={styles.noteText}>
                    Kiểm tra nội bộ: {selectedJob.metrics.valid ? 'Đạt' : 'Không đạt'}. (Chưa phải xác thực BTC chính thức.)
                  </Text>
                </View>
              )}

              {detailLoading ? (
                <View style={styles.center}>
                  <ActivityIndicator color={colors.indigo} />
                  <Text style={styles.muted}>Đang tải toạ độ sơ đồ...</Text>
                </View>
              ) : detailError ? (
                <View style={styles.banner}>
                  <Text style={styles.bannerText}>{detailError}</Text>
                </View>
              ) : instance && placements.length > 0 ? (
                <View style={styles.detailCard}>
                  <Text style={styles.sectionLabel}>Sơ đồ cắt thực tế</Text>
                  <LayoutSvg instance={instance} placements={placements} height={150} />
                </View>
              ) : null}

              <Pressable
                onPress={() => {
                  const jid = selectedJob.job_id
                  setSelectedJob(null)
                  onRecordRemnant(jid)
                }}
                style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
              >
                <Text style={styles.actionBtnText}>Ghi nhận vải dư từ job này</Text>
              </Pressable>
            </ScrollView>
          )}
        </View>
      </Modal>
    </View>
  )
}

function MetricBox({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metricBox}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper, paddingHorizontal: 14, paddingTop: 12 },
  searchCard: {
    backgroundColor: colors.sheet,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 12,
    gap: 8,
  },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: colors.ink2, textTransform: 'uppercase', letterSpacing: 0.4 },
  searchRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.ruleStrong,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.ink,
  },
  primaryBtn: {
    backgroundColor: colors.indigo,
    borderRadius: 6,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  pressed: { opacity: 0.85 },
  cardPressed: { backgroundColor: colors.indigoTint },
  errorText: { fontSize: 12, color: colors.selvedge },
  errorSmall: { fontSize: 11, color: colors.selvedge, marginTop: 4 },
  banner: {
    marginTop: 10,
    backgroundColor: colors.selvedgeTint,
    borderWidth: 1,
    borderColor: colors.selvedge,
    borderRadius: 8,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerText: { flex: 1, fontSize: 12, color: colors.selvedge },
  bannerBtn: { backgroundColor: colors.selvedge, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  bannerBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 8,
  },
  listTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  linkText: { fontSize: 13, fontWeight: '600', color: colors.indigo },
  center: { paddingVertical: 32, alignItems: 'center', gap: 8 },
  muted: { fontSize: 13, color: colors.ink2, textAlign: 'center' },
  listContent: { paddingBottom: 24, gap: 10 },
  emptyCard: {
    backgroundColor: colors.sheet,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  jobCard: {
    backgroundColor: colors.sheet,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 12,
    gap: 6,
  },
  jobTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  jobLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.ink },
  jobId: { fontSize: 11, color: colors.ink3, fontFamily: 'monospace' },
  jobStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  statChip: {
    backgroundColor: colors.table,
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  modalWrap: { flex: 1, backgroundColor: colors.paper },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: colors.sheet,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
    gap: 10,
  },
  modalTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.ink },
  closeBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, backgroundColor: colors.table },
  closeBtnText: { fontSize: 13, fontWeight: '700', color: colors.ink },
  modalBody: { padding: 14, gap: 12, paddingBottom: 32 },
  detailCard: {
    backgroundColor: colors.sheet,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 12,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  detailKey: { fontSize: 12, color: colors.ink2, fontWeight: '600' },
  detailVal: { fontSize: 13, color: colors.ink, fontWeight: '600' },
  detailMono: { flex: 1, textAlign: 'right', fontSize: 11, color: colors.ink, fontFamily: 'monospace' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metricBox: {
    width: '48.5%',
    backgroundColor: colors.sheet,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 12,
    gap: 4,
  },
  metricLabel: { fontSize: 11, color: colors.ink2 },
  metricValue: { fontSize: 16, fontWeight: '800', color: colors.indigo },
  noteBox: {
    backgroundColor: colors.threadTint,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.thread,
    padding: 10,
  },
  noteText: { fontSize: 12, color: colors.thread, fontWeight: '600' },
  actionBtn: {
    backgroundColor: colors.indigo,
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: 'center',
  },
  actionBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
})
