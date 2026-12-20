import { StatusBar } from 'expo-status-bar'
import React, { useCallback, useEffect, useState } from 'react'
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native'
import Svg, { Path, Rect } from 'react-native-svg'
import { getHealth } from './src/api'
import { JobsScreen } from './src/screens/JobsScreen'
import { RemnantsScreen } from './src/screens/RemnantsScreen'
import { SettingsScreen } from './src/screens/SettingsScreen'
import { defaultServerUrl, loadServerUrl } from './src/storage'
import { colors } from './src/theme'

type Tab = 'jobs' | 'remnants' | 'settings'

const TABS: { key: Tab; label: string }[] = [
  { key: 'jobs', label: 'Sơ đồ' },
  { key: 'remnants', label: 'Kho vải dư' },
  { key: 'settings', label: 'Kết nối' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('jobs')
  const [serverUrl, setServerUrl] = useState<string>(defaultServerUrl())
  const [ready, setReady] = useState(false)
  const [online, setOnline] = useState<boolean | null>(null)
  const [solverVersion, setSolverVersion] = useState<string | null>(null)
  const [pendingJobId, setPendingJobId] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      const url = await loadServerUrl()
      setServerUrl(url)
      setReady(true)
      try {
        const h = await getHealth(url)
        setOnline(true)
        setSolverVersion(h.solver_version)
      } catch {
        setOnline(false)
      }
    })()
  }, [])

  const handleConnectionChange = useCallback((isOnline: boolean, version?: string) => {
    setOnline(isOnline)
    if (version) setSolverVersion(version)
  }, [])

  const handleRecordRemnant = useCallback((jobId: string) => {
    setPendingJobId(jobId)
    setTab('remnants')
  }, [])

  const handleConsumedJobId = useCallback(() => {
    setPendingJobId(null)
  }, [])

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.brand}>
          <Logo />
          <View>
            <Text style={styles.wordmark}>ONE MORE</Text>
            <Text style={styles.subtitle}>Di động & Kho vải dư</Text>
          </View>
        </View>
        <Pressable onPress={() => setTab('settings')} style={styles.statusPill}>
          <View
            style={[
              styles.dot,
              {
                backgroundColor:
                  online === null ? colors.chalk : online ? colors.thread : colors.selvedge,
              },
            ]}
          />
          <Text style={styles.statusText}>
            {online === null ? 'Đang nối' : online ? 'Trực tuyến' : 'Ngoại tuyến'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        {ready && tab === 'jobs' && (
          <JobsScreen
            serverUrl={serverUrl}
            onRecordRemnant={handleRecordRemnant}
            onConnectionChange={(ok) => handleConnectionChange(ok)}
          />
        )}
        {ready && tab === 'remnants' && (
          <RemnantsScreen
            serverUrl={serverUrl}
            initialJobIdForNew={pendingJobId}
            onConsumedInitialJobId={handleConsumedJobId}
            onConnectionChange={(ok) => handleConnectionChange(ok)}
          />
        )}
        {ready && tab === 'settings' && (
          <SettingsScreen
            serverUrl={serverUrl}
            onServerUrlSaved={(url) => setServerUrl(url)}
            onConnectionChange={handleConnectionChange}
            solverVersion={solverVersion}
            online={online}
          />
        )}
      </View>

      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const active = tab === t.key
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              style={[styles.tabItem, active && styles.tabItemActive]}
            >
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
            </Pressable>
          )
        })}
      </View>
    </SafeAreaView>
  )
}

function Logo() {
  return (
    <Svg width={28} height={28} viewBox="0 0 32 32">
      <Rect width={32} height={32} rx={7} fill={colors.indigo} />
      <Path d="M7 9h18v14H7z" fill="none" stroke="#fff" strokeWidth={2} />
      <Path d="M16 9v5" stroke={colors.chalk} strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.sheet },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.sheet,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wordmark: { fontSize: 15, fontWeight: '800', color: colors.ink, letterSpacing: 0.5 },
  subtitle: { fontSize: 11, color: colors.ink3 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.paper,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 11, fontWeight: '700', color: colors.ink2 },
  body: { flex: 1, backgroundColor: colors.paper },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.sheet,
    borderTopWidth: 1,
    borderTopColor: colors.rule,
    paddingBottom: 6,
    paddingTop: 6,
    paddingHorizontal: 10,
    gap: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 8,
  },
  tabItemActive: { backgroundColor: colors.indigoTint },
  tabLabel: { fontSize: 13, fontWeight: '600', color: colors.ink2 },
  tabLabelActive: { color: colors.indigo, fontWeight: '800' },
})
