import React, { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { getHealth } from '../api'
import { clearAllCache, normalizeServerUrl, saveServerUrl } from '../storage'
import { colors } from '../theme'

interface SettingsScreenProps {
  serverUrl: string
  onServerUrlSaved: (url: string) => void
  onConnectionChange: (online: boolean, version?: string) => void
  solverVersion: string | null
  online: boolean | null
}

export function SettingsScreen({
  serverUrl,
  onServerUrlSaved,
  onConnectionChange,
  solverVersion,
  online,
}: SettingsScreenProps) {
  const [draftUrl, setDraftUrl] = useState(serverUrl)
  const [testing, setTesting] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const handleSaveAndTest = async (urlToUse?: string) => {
    const clean = normalizeServerUrl(urlToUse ?? draftUrl)
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      setMessage({ ok: false, text: 'Địa chỉ máy chủ phải bắt đầu bằng http:// hoặc https://.' })
      return
    }
    setDraftUrl(clean)
    setTesting(true)
    setMessage(null)
    try {
      await saveServerUrl(clean)
      onServerUrlSaved(clean)
      const health = await getHealth(clean)
      onConnectionChange(true, health.solver_version)
      setMessage({
        ok: true,
        text: `Kết nối thành công! solver_version: ${health.solver_version}`,
      })
    } catch (err) {
      onConnectionChange(false)
      setMessage({
        ok: false,
        text: err instanceof Error ? err.message : 'Không kết nối được máy chủ.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleClearCache = async () => {
    await clearAllCache()
    setMessage({ ok: true, text: 'Đã xoá bộ nhớ đệm cục bộ (jobs & remnants).' })
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>Kết nối backend ONE MORE</Text>
        <Text style={styles.desc}>
          Dùng chung API FastAPI với website và ứng dụng Windows ONE-MORE.exe (mặc định cổng 8000).
        </Text>
        <TextInput
          value={draftUrl}
          onChangeText={setDraftUrl}
          placeholder="http://192.168.1.x:8000"
          placeholderTextColor={colors.ink3}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
        />
        <View style={styles.presetRow}>
          <Pressable
            onPress={() => void handleSaveAndTest('http://10.0.2.2:8000')}
            style={styles.presetBtn}
          >
            <Text style={styles.presetText}>Android Emulator (10.0.2.2:8000)</Text>
          </Pressable>
          <Pressable
            onPress={() => void handleSaveAndTest('http://127.0.0.1:8000')}
            style={styles.presetBtn}
          >
            <Text style={styles.presetText}>Localhost (127.0.0.1:8000)</Text>
          </Pressable>
        </View>
        <Pressable
          onPress={() => void handleSaveAndTest()}
          disabled={testing}
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
        >
          <Text style={styles.primaryBtnText}>{testing ? 'Đang kiểm tra...' : 'Lưu & Kiểm tra kết nối'}</Text>
        </Pressable>

        {message && (
          <View style={[styles.msgBox, message.ok ? styles.msgOk : styles.msgErr]}>
            <Text style={[styles.msgText, message.ok ? styles.textOk : styles.textErr]}>
              {message.text}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Trạng thái hiện tại</Text>
        <View style={styles.rowBetween}>
          <Text style={styles.metaKey}>Trạng thái</Text>
          <Text style={[styles.metaVal, { color: online ? colors.thread : colors.selvedge }]}>
            {online === null ? 'Đang kiểm tra' : online ? 'Trực tuyến' : 'Ngoại tuyến'}
          </Text>
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.metaKey}>Phiên bản solver</Text>
          <Text style={styles.metaVal}>{solverVersion || '—'}</Text>
        </View>
        <Pressable onPress={() => void handleClearCache()} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>Xoá cache cục bộ trên máy</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Kịch bản kiểm tra nghiệm thu (S1 Bảng 10)</Text>
        <Text style={styles.bullet}>1. Chạy tối ưu trên web hoặc Windows ONE-MORE.exe.</Text>
        <Text style={styles.bullet}>2. Mở tab “Sơ đồ”, tra cứu đúng job_id và xem bố cục SVG.</Text>
        <Text style={styles.bullet}>3. Mở tab “Kho vải dư”, thêm mảnh dư (hoặc fixture 280×240 / 140×90 mm).</Text>
        <Text style={styles.bullet}>4. Kiểm tra kết quả ONE MORE LIFE (số sản phẩm / 0 sản phẩm khi không đủ chỗ).</Text>
        <Text style={styles.bullet}>5. Tắt và mở lại ứng dụng để xác nhận dữ liệu vẫn lưu trong SQLite.</Text>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  card: {
    backgroundColor: colors.sheet,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 14,
    gap: 10,
  },
  title: { fontSize: 15, fontWeight: '700', color: colors.ink },
  desc: { fontSize: 12, color: colors.ink2, lineHeight: 18 },
  input: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.ruleStrong,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
    color: colors.ink,
  },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetBtn: {
    backgroundColor: colors.indigoTint,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  presetText: { fontSize: 11, fontWeight: '700', color: colors.indigo },
  primaryBtn: { backgroundColor: colors.indigo, borderRadius: 8, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: colors.ruleStrong,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryBtnText: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  pressed: { opacity: 0.85 },
  msgBox: { borderRadius: 8, padding: 10, borderWidth: 1 },
  msgOk: { backgroundColor: colors.threadTint, borderColor: colors.thread },
  msgErr: { backgroundColor: colors.selvedgeTint, borderColor: colors.selvedge },
  msgText: { fontSize: 12, fontWeight: '600' },
  textOk: { color: colors.thread },
  textErr: { color: colors.selvedge },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaKey: { fontSize: 13, color: colors.ink2 },
  metaVal: { fontSize: 13, fontWeight: '700', color: colors.ink },
  bullet: { fontSize: 12, color: colors.ink2, lineHeight: 19 },
})
