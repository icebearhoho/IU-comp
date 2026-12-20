import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native'
import {
  ApiError,
  createRemnant,
  deleteRemnant,
  fitRemnant,
  getRemnant,
  listRemnants,
  updateRemnant,
} from '../api'
import { RemnantFitSvg } from '../components/RemnantFitSvg'
import { loadCachedRemnants, saveCachedRemnants } from '../storage'
import { colors, formatNumber } from '../theme'
import type { FitResult, Remnant, RemnantStatus } from '../types'

interface RemnantsScreenProps {
  serverUrl: string
  initialJobIdForNew: string | null
  onConsumedInitialJobId: () => void
  onConnectionChange: (online: boolean) => void
}

const STATUS_LABEL: Record<RemnantStatus, string> = {
  available: 'Khả dụng',
  reserved: 'Giữ chỗ',
  used: 'Đã dùng',
}

const STATUS_STYLE: Record<RemnantStatus, { bg: string; fg: string }> = {
  available: { bg: colors.threadTint, fg: colors.thread },
  reserved: { bg: colors.chalkTint, fg: colors.ink },
  used: { bg: colors.table, fg: colors.ink2 },
}

const FILTERS: { key: string; label: string }[] = [
  { key: '', label: 'Tất cả' },
  { key: 'available', label: 'Khả dụng' },
  { key: 'reserved', label: 'Giữ chỗ' },
  { key: 'used', label: 'Đã dùng' },
]

export function RemnantsScreen({
  serverUrl,
  initialJobIdForNew,
  onConsumedInitialJobId,
  onConnectionChange,
}: RemnantsScreenProps) {
  const [items, setItems] = useState<Remnant[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [offlineMsg, setOfflineMsg] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')

  // Add modal state
  const [showAdd, setShowAdd] = useState(false)
  const [label, setLabel] = useState('')
  const [material, setMaterial] = useState('Cotton')
  const [color, setColor] = useState('Indigo')
  const [lengthMm, setLengthMm] = useState('280')
  const [widthMm, setWidthMm] = useState('240')
  const [newStatus, setNewStatus] = useState<RemnantStatus>('available')
  const [measured, setMeasured] = useState(true)
  const [rectUsable, setRectUsable] = useState(true)
  const [jobId, setJobId] = useState('')
  const [notes, setNotes] = useState('')
  const [saveBusy, setSaveBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Detail modal state
  const [selected, setSelected] = useState<Remnant | null>(null)
  const [detailFits, setDetailFits] = useState<FitResult[]>([])
  const [detailBusy, setDetailBusy] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const fetchRemnants = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)
      try {
        const data = await listRemnants(serverUrl, {
          status: statusFilter || undefined,
          q: search.trim() || undefined,
        })
        setItems(data)
        setOfflineMsg(null)
        onConnectionChange(true)
        if (!statusFilter && !search.trim()) {
          await saveCachedRemnants(data)
        }
      } catch (err) {
        const cached = await loadCachedRemnants()
        if (cached.length > 0) {
          const filtered = cached.filter((r) => {
            if (statusFilter && r.status !== statusFilter) return false
            if (search.trim()) {
              const q = search.trim().toLowerCase()
              const hay = `${r.label} ${r.material} ${r.color} ${r.notes ?? ''}`.toLowerCase()
              if (!hay.includes(q)) return false
            }
            return true
          })
          setItems(filtered)
        }
        if (err instanceof ApiError && err.isNetworkError) {
          onConnectionChange(false)
          setOfflineMsg(err.message)
        } else {
          setOfflineMsg(err instanceof Error ? err.message : 'Không tải được kho vải dư.')
        }
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [serverUrl, statusFilter, search, onConnectionChange],
  )

  useEffect(() => {
    void fetchRemnants()
  }, [fetchRemnants])

  useEffect(() => {
    if (initialJobIdForNew) {
      setJobId(initialJobIdForNew)
      setLabel(`Vải dư từ job ${initialJobIdForNew.slice(0, 6)}`)
      setFormError(null)
      setShowAdd(true)
      onConsumedInitialJobId()
    }
  }, [initialJobIdForNew, onConsumedInitialJobId])

  const applyFixture = (kind: 'fit' | 'small') => {
    if (kind === 'fit') {
      setLabel('Fixture đủ chỗ (280 × 240 mm)')
      setMaterial('Canvas cotton')
      setColor('Kem')
      setLengthMm('280')
      setWidthMm('240')
      setNewStatus('available')
      setMeasured(true)
      setRectUsable(true)
      setNotes('Dữ liệu mẫu kiểm thử trường hợp cắt được bao thẻ vải')
    } else {
      setLabel('Fixture không đủ chỗ (140 × 90 mm)')
      setMaterial('Denim')
      setColor('Xanh đậm')
      setLengthMm('140')
      setWidthMm('90')
      setNewStatus('available')
      setMeasured(true)
      setRectUsable(true)
      setNotes('Dữ liệu mẫu kiểm thử trường hợp trả về 0 sản phẩm')
    }
    setFormError(null)
  }

  const handleCreate = async () => {
    const l = Number(lengthMm.replace(',', '.'))
    const w = Number(widthMm.replace(',', '.'))
    if (!label.trim()) return setFormError('Nhập tên / nhãn mảnh vải dư.')
    if (!material.trim()) return setFormError('Nhập chất liệu.')
    if (!color.trim()) return setFormError('Nhập màu sắc.')
    if (!Number.isFinite(l) || l <= 0 || !Number.isFinite(w) || w <= 0) {
      return setFormError('Kích thước dài và rộng phải là số dương (mm).')
    }
    setFormError(null)
    setSaveBusy(true)
    try {
      const created = await createRemnant(serverUrl, {
        label: label.trim(),
        material: material.trim(),
        color: color.trim(),
        length_mm: l,
        width_mm: w,
        status: newStatus,
        measurement_confirmed: measured,
        rectangular_usable: rectUsable,
        job_id: jobId.trim() || null,
        notes: notes.trim() || null,
      })
      setShowAdd(false)
      setLabel('')
      setNotes('')
      setJobId('')
      onConnectionChange(true)
      await fetchRemnants(true)
      setSelected(created)
      setDetailFits(created.fits ?? [])
      setDetailError(null)
      setConfirmDelete(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không lưu được mảnh vải dư.')
    } finally {
      setSaveBusy(false)
    }
  }

  const openDetail = async (item: Remnant) => {
    setSelected(item)
    setDetailFits(item.fits ?? [])
    setDetailError(null)
    setConfirmDelete(false)
    setDetailBusy(true)
    try {
      const fresh = await getRemnant(serverUrl, item.id)
      setSelected(fresh)
      setDetailFits(fresh.fits ?? [])
      onConnectionChange(true)
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkError) onConnectionChange(false)
      setDetailError(err instanceof Error ? err.message : 'Không tải được kết quả thử rập.')
    } finally {
      setDetailBusy(false)
    }
  }

  const handlePatch = async (patch: Parameters<typeof updateRemnant>[2]) => {
    if (!selected) return
    setDetailBusy(true)
    setDetailError(null)
    try {
      const updated = await updateRemnant(serverUrl, selected.id, patch)
      setSelected(updated)
      const fitRes = await fitRemnant(serverUrl, updated.id)
      setDetailFits(fitRes.fits)
      await fetchRemnants(true)
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Không cập nhật được mảnh dư.')
    } finally {
      setDetailBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!selected) return
    setDetailBusy(true)
    setDetailError(null)
    try {
      await deleteRemnant(serverUrl, selected.id)
      setSelected(null)
      setConfirmDelete(false)
      await fetchRemnants(true)
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Không xoá được mảnh dư.')
    } finally {
      setDetailBusy(false)
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.topCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionLabel}>Kho mảnh vải dư (SQLite)</Text>
          <Pressable
            onPress={() => {
              setFormError(null)
              setShowAdd(true)
            }}
            style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
          >
            <Text style={styles.addBtnText}>+ Thêm mảnh dư</Text>
          </Pressable>
        </View>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Tìm theo nhãn, chất liệu, màu..."
          placeholderTextColor={colors.ink3}
          style={styles.input}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = statusFilter === f.key
            return (
              <Pressable
                key={f.key || 'all'}
                onPress={() => setStatusFilter(f.key)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{f.label}</Text>
              </Pressable>
            )
          })}
        </ScrollView>
      </View>

      {offlineMsg && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{offlineMsg}</Text>
          <Pressable onPress={() => void fetchRemnants(true)} style={styles.bannerBtn}>
            <Text style={styles.bannerBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.indigo} />
          <Text style={styles.muted}>Đang tải kho vải dư...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void fetchRemnants(true)} />
          }
        >
          {items.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Kho chưa có mảnh dư phù hợp</Text>
              <Text style={styles.muted}>
                Bấm “+ Thêm mảnh dư” để ghi nhận mảnh vải đã đo hoặc nạp nhanh dữ liệu fixture.
              </Text>
            </View>
          ) : (
            items.map((item) => {
              const st = STATUS_STYLE[item.status]
              return (
                <Pressable
                  key={item.id}
                  onPress={() => void openDetail(item)}
                  style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                >
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {item.label}
                    </Text>
                    <View style={[styles.badge, { backgroundColor: st.bg }]}>
                      <Text style={[styles.badgeText, { color: st.fg }]}>{STATUS_LABEL[item.status]}</Text>
                    </View>
                  </View>
                  <Text style={styles.cardMeta}>
                    {item.material} · {item.color} · {formatNumber(item.length_mm)} × {formatNumber(item.width_mm)} mm
                  </Text>
                  <View style={styles.chipRow}>
                    <Text
                      style={[
                        styles.flagChip,
                        item.measurement_confirmed ? styles.flagOk : styles.flagWarn,
                      ]}
                    >
                      {item.measurement_confirmed ? 'Đã đo thực tế' : 'Chưa xác nhận đo'}
                    </Text>
                    <Text
                      style={[
                        styles.flagChip,
                        item.rectangular_usable ? styles.flagOk : styles.flagWarn,
                      ]}
                    >
                      {item.rectangular_usable ? 'Vùng CN khả dụng' : 'Chưa XN vùng CN'}
                    </Text>
                  </View>
                  <View style={styles.chipRow}>
                    {item.matches.map((m) => (
                      <Text
                        key={m.template_id}
                        style={[
                          styles.matchChip,
                          m.products > 0 ? styles.matchOk : styles.matchZero,
                        ]}
                      >
                        {m.template_name}: {m.products}
                      </Text>
                    ))}
                  </View>
                </Pressable>
              )
            })
          )}
        </ScrollView>
      )}

      {/* ADD MODAL */}
      <Modal visible={showAdd} animationType="slide" onRequestClose={() => setShowAdd(false)}>
        <View style={styles.modalWrap}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Thêm mảnh vải dư</Text>
            <Pressable onPress={() => setShowAdd(false)} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>Đóng</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            <View style={styles.fixtureRow}>
              <Pressable onPress={() => applyFixture('fit')} style={styles.fixtureBtn}>
                <Text style={styles.fixtureBtnText}>Fixture đủ chỗ: 280×240 mm</Text>
              </Pressable>
              <Pressable onPress={() => applyFixture('small')} style={styles.fixtureBtn}>
                <Text style={styles.fixtureBtnText}>Fixture không đủ chỗ: 140×90 mm</Text>
              </Pressable>
            </View>

            <View style={styles.formCard}>
              <Field label="Nhãn mảnh dư *" value={label} onChangeText={setLabel} placeholder="VD: Đuôi tấm #3" />
              <Field label="Chất liệu *" value={material} onChangeText={setMaterial} placeholder="Cotton, Denim..." />
              <Field label="Màu sắc *" value={color} onChangeText={setColor} placeholder="Indigo, Trắng..." />
              <View style={styles.twoCol}>
                <View style={styles.col}>
                  <Field
                    label="Dài (mm) *"
                    value={lengthMm}
                    onChangeText={setLengthMm}
                    keyboardType="numeric"
                    placeholder="280"
                  />
                </View>
                <View style={styles.col}>
                  <Field
                    label="Rộng (mm) *"
                    value={widthMm}
                    onChangeText={setWidthMm}
                    keyboardType="numeric"
                    placeholder="240"
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>Tình trạng</Text>
              <View style={styles.filterRow}>
                {(['available', 'reserved', 'used'] as RemnantStatus[]).map((st) => (
                  <Pressable
                    key={st}
                    onPress={() => setNewStatus(st)}
                    style={[styles.filterPill, newStatus === st && styles.filterPillActive]}
                  >
                    <Text style={[styles.filterText, newStatus === st && styles.filterTextActive]}>
                      {STATUS_LABEL[st]}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Đã đo thực tế</Text>
                <Switch value={measured} onValueChange={setMeasured} trackColor={{ true: colors.indigo }} />
              </View>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Xác nhận vùng hình chữ nhật khả dụng</Text>
                <Switch value={rectUsable} onValueChange={setRectUsable} trackColor={{ true: colors.thread }} />
              </View>

              <Field
                label="Liên kết job_id (tuỳ chọn)"
                value={jobId}
                onChangeText={setJobId}
                placeholder="Dán job_id nếu có"
                autoCapitalize="none"
              />
              <Field label="Ghi chú (tuỳ chọn)" value={notes} onChangeText={setNotes} placeholder="Lỗi biên, vị trí..." />

              {formError && <Text style={styles.errorText}>{formError}</Text>}
            </View>

            <Pressable
              onPress={() => void handleCreate()}
              disabled={saveBusy}
              style={({ pressed }) => [styles.primaryAction, pressed && styles.pressed]}
            >
              <Text style={styles.primaryActionText}>{saveBusy ? 'Đang lưu...' : 'Lưu vào kho SQLite'}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      {/* DETAIL MODAL */}
      <Modal
        visible={selected !== null}
        animationType="slide"
        onRequestClose={() => {
          setSelected(null)
          setConfirmDelete(false)
        }}
      >
        <View style={styles.modalWrap}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle} numberOfLines={1}>
              {selected?.label || 'Chi tiết mảnh dư'}
            </Text>
            <Pressable
              onPress={() => {
                setSelected(null)
                setConfirmDelete(false)
              }}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>Đóng</Text>
            </Pressable>
          </View>

          {selected && (
            <ScrollView contentContainerStyle={styles.modalBody}>
              <View style={styles.formCard}>
                <Text style={styles.cardMeta}>
                  {selected.material} · {selected.color} · {formatNumber(selected.length_mm)} × {formatNumber(selected.width_mm)} mm (
                  {formatNumber(selected.area_mm2)} mm²)
                </Text>
                {selected.job_id && (
                  <Text style={styles.monoSmall} selectable>
                    Job nguồn: {selected.job_id}
                  </Text>
                )}
                {selected.notes && <Text style={styles.notesText}>{selected.notes}</Text>}

                <Text style={styles.fieldLabel}>Trạng thái</Text>
                <View style={styles.filterRow}>
                  {(['available', 'reserved', 'used'] as RemnantStatus[]).map((st) => (
                    <Pressable
                      key={st}
                      disabled={detailBusy}
                      onPress={() => void handlePatch({ status: st })}
                      style={[styles.filterPill, selected.status === st && styles.filterPillActive]}
                    >
                      <Text style={[styles.filterText, selected.status === st && styles.filterTextActive]}>
                        {STATUS_LABEL[st]}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Đã đo thực tế</Text>
                  <Switch
                    value={selected.measurement_confirmed}
                    disabled={detailBusy}
                    onValueChange={(v) => void handlePatch({ measurement_confirmed: v })}
                    trackColor={{ true: colors.indigo }}
                  />
                </View>
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Xác nhận vùng hình chữ nhật khả dụng</Text>
                  <Switch
                    value={selected.rectangular_usable}
                    disabled={detailBusy}
                    onValueChange={(v) => void handlePatch({ rectangular_usable: v })}
                    trackColor={{ true: colors.thread }}
                  />
                </View>
              </View>

              {detailError && (
                <View style={styles.banner}>
                  <Text style={styles.bannerText}>{detailError}</Text>
                </View>
              )}

              <Text style={styles.sectionHeading}>ONE MORE LIFE — Thử rập phụ kiện</Text>
              {detailBusy && detailFits.length === 0 ? (
                <ActivityIndicator color={colors.indigo} />
              ) : (
                detailFits.map((fit) => (
                  <View key={fit.template_id} style={styles.fitCard}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.fitTitle}>{fit.template_name}</Text>
                      <View
                        style={[
                          styles.badge,
                          {
                            backgroundColor: fit.products > 0 ? colors.threadTint : colors.selvedgeTint,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            { color: fit.products > 0 ? colors.thread : colors.selvedge },
                          ]}
                        >
                          {fit.products} sản phẩm
                        </Text>
                      </View>
                    </View>
                    {fit.products > 0 ? (
                      <>
                        <Text style={styles.cardMeta}>
                          Diện tích sử dụng thêm: {formatNumber(fit.added_area_mm2)} mm² ({formatNumber(fit.utilization * 100, 1)}%)
                        </Text>
                        <RemnantFitSvg
                          lengthMm={selected.length_mm}
                          widthMm={selected.width_mm}
                          pieces={fit.pieces}
                        />
                      </>
                    ) : (
                      <Text style={styles.zeroReason}>{fit.reason || 'Không đủ chỗ để cắt đủ 1 bộ.'}</Text>
                    )}
                  </View>
                ))
              )}

              {confirmDelete ? (
                <View style={styles.confirmBox}>
                  <Text style={styles.confirmText}>Xoá vĩnh viễn mảnh vải dư này khỏi SQLite?</Text>
                  <View style={styles.twoCol}>
                    <Pressable onPress={() => setConfirmDelete(false)} style={[styles.col, styles.cancelBtn]}>
                      <Text style={styles.cancelBtnText}>Huỷ</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handleDelete()}
                      disabled={detailBusy}
                      style={[styles.col, styles.dangerBtn]}
                    >
                      <Text style={styles.dangerBtnText}>Xác nhận xoá</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable onPress={() => setConfirmDelete(true)} style={styles.dangerOutlineBtn}>
                  <Text style={styles.dangerOutlineText}>Xoá mảnh vải dư</Text>
                </Pressable>
              )}
            </ScrollView>
          )}
        </View>
      </Modal>
    </View>
  )
}

function Field(props: {
  label: string
  value: string
  onChangeText: (v: string) => void
  placeholder?: string
  keyboardType?: 'default' | 'numeric'
  autoCapitalize?: 'none' | 'sentences'
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{props.label}</Text>
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={colors.ink3}
        keyboardType={props.keyboardType}
        autoCapitalize={props.autoCapitalize}
        style={styles.input}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper, paddingHorizontal: 14, paddingTop: 12 },
  topCard: {
    backgroundColor: colors.sheet,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 12,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: colors.ink2, textTransform: 'uppercase' },
  sectionHeading: { fontSize: 14, fontWeight: '800', color: colors.ink, marginTop: 4 },
  addBtn: { backgroundColor: colors.indigo, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 7 },
  addBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  pressed: { opacity: 0.85 },
  cardPressed: { backgroundColor: colors.indigoTint },
  input: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.ruleStrong,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.ink,
  },
  filterRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: colors.ruleStrong,
    backgroundColor: colors.sheet,
  },
  filterPillActive: { backgroundColor: colors.indigo, borderColor: colors.indigo },
  filterText: { fontSize: 12, fontWeight: '600', color: colors.ink2 },
  filterTextActive: { color: '#fff' },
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
  center: { paddingVertical: 32, alignItems: 'center', gap: 8 },
  muted: { fontSize: 13, color: colors.ink2, textAlign: 'center' },
  listContent: { paddingTop: 10, paddingBottom: 24, gap: 10 },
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
  card: {
    backgroundColor: colors.sheet,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 12,
    gap: 6,
  },
  cardTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: colors.ink },
  cardMeta: { fontSize: 12, color: colors.ink2 },
  monoSmall: { fontSize: 11, color: colors.ink3, fontFamily: 'monospace' },
  notesText: { fontSize: 12, color: colors.ink, fontStyle: 'italic' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flagChip: { fontSize: 11, fontWeight: '600', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 4 },
  flagOk: { backgroundColor: colors.threadTint, color: colors.thread },
  flagWarn: { backgroundColor: colors.chalkTint, color: colors.ink },
  matchChip: { fontSize: 11, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 4 },
  matchOk: { backgroundColor: colors.indigoTint, color: colors.indigo },
  matchZero: { backgroundColor: colors.table, color: colors.ink3 },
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
  modalBody: { padding: 14, gap: 12, paddingBottom: 36 },
  fixtureRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  fixtureBtn: {
    backgroundColor: colors.chalkTint,
    borderWidth: 1,
    borderColor: colors.chalk,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  fixtureBtnText: { fontSize: 11, fontWeight: '700', color: colors.ink },
  formCard: {
    backgroundColor: colors.sheet,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 12,
    gap: 10,
  },
  fieldWrap: { gap: 4 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: colors.ink2 },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  switchLabel: { flex: 1, fontSize: 13, color: colors.ink, fontWeight: '500' },
  errorText: { fontSize: 12, color: colors.selvedge, fontWeight: '600' },
  primaryAction: { backgroundColor: colors.indigo, borderRadius: 8, paddingVertical: 13, alignItems: 'center' },
  primaryActionText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  fitCard: {
    backgroundColor: colors.sheet,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 12,
    gap: 6,
  },
  fitTitle: { fontSize: 14, fontWeight: '700', color: colors.ink },
  zeroReason: { fontSize: 12, color: colors.selvedge },
  confirmBox: {
    backgroundColor: colors.selvedgeTint,
    borderWidth: 1,
    borderColor: colors.selvedge,
    borderRadius: 8,
    padding: 12,
    gap: 10,
  },
  confirmText: { fontSize: 13, fontWeight: '700', color: colors.selvedge },
  cancelBtn: { backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.ruleStrong, borderRadius: 6, paddingVertical: 10, alignItems: 'center' },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: colors.ink },
  dangerBtn: { backgroundColor: colors.selvedge, borderRadius: 6, paddingVertical: 10, alignItems: 'center' },
  dangerBtnText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  dangerOutlineBtn: { borderWidth: 1, borderColor: colors.selvedge, borderRadius: 8, paddingVertical: 11, alignItems: 'center' },
  dangerOutlineText: { fontSize: 13, fontWeight: '700', color: colors.selvedge },
})
