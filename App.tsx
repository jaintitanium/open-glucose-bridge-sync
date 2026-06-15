import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppState,
  ActivityIndicator,
  Image,
  Linking,
  StatusBar as NativeStatusBar,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Cloud,
  Database,
  HeartPulse,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  TrendingUp,
} from 'lucide-react-native';
import {
  getPlatformGlucosePermissionStatus,
  healthPlatform,
  openPlatformHealthSettings,
  readRecentPlatformGlucoseSamples,
  requestPlatformGlucosePermissions,
  writePlatformGlucoseSample,
} from './src/platformHealth';
import { APP_NAME, APP_VERSION, TERMS_ACCEPTED_KEY, ThemeMode, UNIWORLD_CONTACT_URL, UNIWORLD_URL, themeModes } from './src/appMetadata';
import { clearLibreCredentials, loadLibreCredentials, saveLibreCredentials } from './src/libreSecureStore';
import { LibreConnectionSummary, LibreGlucoseReading, loginToLibreLinkUp } from './src/libreLink';
import {
  BackgroundSyncStatus,
  configureBackgroundSync,
  isBackgroundSyncDelayed,
  loadBackgroundSyncStatus,
} from './src/backgroundSync';

type Reading = {
  time: string;
  date: string;
  value: number;
  trend: 'Flat' | 'Rising' | 'Falling' | 'Unknown';
  source: 'Graph' | 'Logbook';
};

type SyncedReading = Reading & {
  syncedAt: string;
  verified: boolean;
};

const syncIntervalOptions = [15, 30, 60, 120];

const readings: Reading[] = [
  { time: '12:55 AM', date: 'Jun 13, 2026', value: 215, trend: 'Flat', source: 'Graph' },
  { time: '12:40 AM', date: 'Jun 13, 2026', value: 207, trend: 'Rising', source: 'Graph' },
  { time: '12:25 AM', date: 'Jun 13, 2026', value: 192, trend: 'Rising', source: 'Graph' },
  { time: '12:10 AM', date: 'Jun 13, 2026', value: 181, trend: 'Flat', source: 'Graph' },
  { time: '11:55 PM', date: 'Jun 12, 2026', value: 174, trend: 'Falling', source: 'Logbook' },
];

const metrics = [
  { label: 'Graph points', value: '47' },
  { label: 'Logbook', value: '13' },
  { label: 'Sensor', value: 'Active' },
];

export default function App() {
  const scrollRef = useRef<ScrollView>(null);
  const systemScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');
  const [permissionMessage, setPermissionMessage] = useState('Not requested yet');
  const [syncMessage, setSyncMessage] = useState(`Preview sync is waiting for ${healthPlatform.permissionName} permission`);
  const [permissionState, setPermissionState] = useState({ canRead: false, canWrite: false, checked: false });
  const [syncing, setSyncing] = useState(false);
  const [termsLoaded, setTermsLoaded] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsChecked, setTermsChecked] = useState(false);
  const [libreEmail, setLibreEmail] = useState('');
  const [librePassword, setLibrePassword] = useState('');
  const [rememberLibreLogin, setRememberLibreLogin] = useState(false);
  const [libreConnecting, setLibreConnecting] = useState(false);
  const [libreConnected, setLibreConnected] = useState(false);
  const [showLibreLoginDetails, setShowLibreLoginDetails] = useState(false);
  const [libreMessage, setLibreMessage] = useState('Live LibreLinkUp is not connected.');
  const [libreUserSummary, setLibreUserSummary] = useState('');
  const [libreConnections, setLibreConnections] = useState<LibreConnectionSummary[]>([]);
  const [liveCurrentReading, setLiveCurrentReading] = useState<LibreGlucoseReading | null>(null);
  const [liveGraphReadings, setLiveGraphReadings] = useState<LibreGlucoseReading[]>([]);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [syncIntervalMinutes, setSyncIntervalMinutes] = useState(60);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [nextSyncAt, setNextSyncAt] = useState('');
  const [syncedReadings, setSyncedReadings] = useState<SyncedReading[]>([]);
  const [backgroundSyncStatus, setBackgroundSyncStatus] = useState<BackgroundSyncStatus | null>(null);
  const isDark = themeMode === 'dark' || (themeMode === 'system' && systemScheme === 'dark');
  const styles = useMemo(() => createStyles(isDark), [isDark]);
  const iconColor = isDark ? '#D9F0FF' : '#173B57';
  const textIconColor = isDark ? '#F4F8FA' : '#14171A';
  const greenIconColor = isDark ? '#2DD4BF' : '#0F6B5F';
  const warningIconColor = isDark ? '#F6D48B' : '#8A4B00';
  const statusBarBackground = isDark ? '#081013' : '#F4F8FA';
  const previewReading = {
    valueMgDl: 215,
    timestamp: '2026-06-13T00:55:00Z',
    trend: 'Flat' as const,
    isHigh: true,
    isLow: false,
    source: 'current' as const,
  };
  const displayReading = libreConnected ? liveCurrentReading : previewReading;
  const displayReadings = libreConnected
    ? syncedReadings
    : readings;
  const syncIntervalMs = syncIntervalMinutes * 60 * 1000;
  const lastSyncedLabel = lastSyncedAt ? formatDateTime(lastSyncedAt) : 'Not synced yet';
  const nextSyncLabel = autoSyncEnabled && nextSyncAt ? formatDateTime(nextSyncAt) : 'Paused';
  const backgroundSyncDelayed = !!backgroundSyncStatus && isBackgroundSyncDelayed(backgroundSyncStatus.lastSuccessAt, syncIntervalMinutes);

  const openUniworldSite = () => {
    Linking.openURL(UNIWORLD_URL).catch(() => {
      setPermissionMessage('Unable to open Uniworld website from this device.');
    });
  };

  const openDeviceAppSettings = () => {
    Linking.openSettings().catch(() => {
      setSyncMessage('Unable to open application settings from this device.');
    });
  };

  const refreshPermissionState = async () => {
    if (Platform.OS !== 'android') {
      if (Platform.OS !== 'ios') {
        setPermissionState({ canRead: false, canWrite: false, checked: true });
        setPermissionMessage(healthPlatform.unavailableMessage);
        return;
      }
    }

    try {
      const status = await getPlatformGlucosePermissionStatus();
      setPermissionState({ ...status, checked: true });
      if (status.canRead && status.canWrite) {
        setSyncMessage(`${healthPlatform.storeName} is connected. ${libreConnected ? 'Live sync is ready.' : 'Connect LibreLinkUp to sync live data.'}`);
      } else {
        setSyncMessage(`Preview sync is waiting for ${healthPlatform.permissionName} permission`);
      }
      setPermissionMessage(
        status.canRead && status.canWrite
          ? `Glucose read/write permission already connected to ${healthPlatform.storeName}`
          : `${healthPlatform.permissionName} glucose permission is not fully connected`
      );
    } catch (error) {
      setPermissionState({ canRead: false, canWrite: false, checked: true });
      setPermissionMessage(error instanceof Error ? error.message : `Unable to check ${healthPlatform.storeName} permission.`);
    }
  };

  useEffect(() => {
    if (Platform.OS === 'android') {
      NativeStatusBar.setBackgroundColor(statusBarBackground);
      NativeStatusBar.setTranslucent(false);
    }
  }, [statusBarBackground]);

  useEffect(() => {
    AsyncStorage.getItem(TERMS_ACCEPTED_KEY)
      .then((value) => setTermsAccepted(value === 'accepted'))
      .catch(() => setTermsAccepted(false))
      .finally(() => setTermsLoaded(true));
  }, []);

  useEffect(() => {
    if (!termsAccepted) {
      return;
    }

    loadLibreCredentials()
      .then((credentials) => {
        if (credentials) {
          setLibreEmail(credentials.email);
          setLibrePassword(credentials.password);
          setRememberLibreLogin(true);
          setLibreMessage('Saved LibreLinkUp credentials loaded from secure storage. Tap Connect to fetch live data.');
        }
      })
      .catch(() => setLibreMessage('Unable to read saved LibreLinkUp credentials.'));
  }, [termsAccepted]);

  useEffect(() => {
    if (!termsAccepted) {
      return undefined;
    }

    refreshPermissionState();
    loadBackgroundSyncStatus()
      .then(setBackgroundSyncStatus)
      .catch(() => setBackgroundSyncStatus(null));

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshPermissionState();
        loadBackgroundSyncStatus()
          .then((status) => {
            setBackgroundSyncStatus(status);
            if (status.lastSuccessAt) {
              setLastSyncedAt((current) => current || status.lastSuccessAt);
            }
          })
          .catch(() => setBackgroundSyncStatus(null));
      }
    });

    return () => subscription.remove();
  }, [termsAccepted]);

  useEffect(() => {
    if (!termsAccepted) {
      return;
    }

    configureBackgroundSync({ enabled: autoSyncEnabled, intervalMinutes: syncIntervalMinutes })
      .then(setBackgroundSyncStatus)
      .catch((error) =>
        setBackgroundSyncStatus({
          available: false,
          registered: false,
          lastAttemptAt: '',
          lastSuccessAt: '',
          lastMessage: error instanceof Error ? error.message : 'Unable to configure background sync.',
        })
      );
  }, [termsAccepted, autoSyncEnabled, syncIntervalMinutes]);

  const acceptTerms = async () => {
    if (!termsChecked) {
      return;
    }

    await AsyncStorage.setItem(TERMS_ACCEPTED_KEY, 'accepted');
    setTermsAccepted(true);
  };

  const requestPlatformPermission = async () => {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      setPermissionMessage(healthPlatform.unavailableMessage);
      return;
    }

    try {
      const current = await getPlatformGlucosePermissionStatus();

      if (current.canRead && current.canWrite) {
        setPermissionState({ ...current, checked: true });
        setPermissionMessage(`Glucose read/write permission already connected to ${healthPlatform.storeName}.`);
        if (Platform.OS === 'android') {
          openPlatformHealthSettings();
        }
        return;
      }

      const granted = await requestPlatformGlucosePermissions();
      const canRead = granted.canRead;
      const canWrite = granted.canWrite;
      setPermissionState({ canRead, canWrite, checked: true });
      setSyncMessage(canWrite ? `${healthPlatform.storeName} is connected. ${libreConnected ? 'Live sync is ready.' : 'Connect LibreLinkUp to sync live data.'}` : `Preview sync is waiting for ${healthPlatform.permissionName} permission`);
      setPermissionMessage(canRead && canWrite ? 'Glucose read/write permission granted' : `Permission request opened. Review ${healthPlatform.storeName} access.`);
    } catch (error) {
      setPermissionMessage(error instanceof Error ? error.message : 'Unable to request permissions.');
    }
  };

  useEffect(() => {
    if (!termsAccepted || !autoSyncEnabled || !libreConnected || !nextSyncAt) {
      return undefined;
    }

    const delay = Math.max(new Date(nextSyncAt).getTime() - Date.now(), 1000);
    const timer = setTimeout(() => {
      void syncGlucose({ automatic: true });
    }, delay);

    return () => clearTimeout(timer);
  }, [termsAccepted, autoSyncEnabled, libreConnected, nextSyncAt, syncIntervalMinutes, liveCurrentReading, libreEmail, librePassword]);

  const scheduleNextSync = (from: Date) => {
    setNextSyncAt(new Date(from.getTime() + syncIntervalMs).toISOString());
  };

  const changeSyncInterval = (minutes: number) => {
    setSyncIntervalMinutes(minutes);
    if (autoSyncEnabled && libreConnected) {
      setNextSyncAt(new Date(Date.now() + minutes * 60 * 1000).toISOString());
    }
  };

  const syncGlucose = async ({ automatic = false }: { automatic?: boolean } = {}) => {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      setSyncMessage(healthPlatform.unavailableMessage);
      return;
    }

    try {
      setSyncing(true);
      setSyncMessage(automatic ? 'Automatic sync is checking LibreLinkUp...' : 'Sync is checking LibreLinkUp...');
      const status = await getPlatformGlucosePermissionStatus();
      setPermissionState({ ...status, checked: true });

      if (!status.canWrite) {
        setSyncMessage(`Grant ${healthPlatform.storeName} glucose write access before syncing.`);
        return;
      }

      if (!libreConnected) {
        setSyncMessage('Connect LibreLinkUp before syncing live glucose to the health store.');
        return;
      }

      let readingToSync = liveCurrentReading;
      if (libreEmail.trim() && librePassword) {
        const result = await loginToLibreLinkUp(libreEmail.trim(), librePassword);
        setLibreUserSummary(result.session.userSummary);
        setLibreConnections(result.connections);
        setLiveCurrentReading(result.currentReading);
        setLiveGraphReadings(result.graphReadings);
        readingToSync = result.currentReading;
        setLibreMessage(
          result.currentReading
            ? `Live LibreLinkUp refreshed. Latest reading ${result.currentReading.valueMgDl} mg/dL.`
            : `Live LibreLinkUp refreshed. ${result.connections.length} connection(s), no current glucose returned.`
        );
      }

      if (!readingToSync) {
        setSyncMessage('LibreLinkUp is connected, but no current live glucose reading was returned. Nothing was written.');
        return;
      }

      const glucoseValue = readingToSync.valueMgDl;
      const sampleTime = new Date(readingToSync.timestamp);
      if (!Number.isFinite(sampleTime.getTime())) {
        setSyncMessage('LibreLinkUp returned an invalid reading timestamp. Nothing was written.');
        return;
      }

      await writePlatformGlucoseSample(glucoseValue, sampleTime.toISOString());

      const startTime = new Date(sampleTime.getTime() - 10 * 60 * 1000).toISOString();
      const endTime = new Date(sampleTime.getTime() + 60 * 1000).toISOString();
      const recent = await readRecentPlatformGlucoseSamples(startTime, endTime);
      const records = Array.isArray((recent as { records?: unknown[] }).records) ? (recent as { records: unknown[] }).records : [];
      const syncedAt = new Date().toISOString();
      const syncedReading = formatSyncedReading(readingToSync, syncedAt, records.length > 0);

      setLastSyncedAt(syncedAt);
      scheduleNextSync(new Date(syncedAt));
      setSyncedReadings((current) => [syncedReading, ...current].slice(0, 20));

      setSyncMessage(
        records.length > 0
          ? `Synced and verified live LibreLinkUp glucose, ${glucoseValue} mg/dL.`
          : `Live LibreLinkUp glucose was written. ${healthPlatform.storeName} read-back returned no recent records.`
      );
    } catch (error) {
      setSyncMessage(error instanceof Error ? error.message : 'Unable to write glucose sample.');
    } finally {
      setSyncing(false);
    }
  };

  const connectLibreLinkUp = async () => {
    const email = libreEmail.trim();

    if (!email || !librePassword) {
      setLibreMessage('Enter LibreLinkUp email and password.');
      return;
    }

    try {
      setLibreConnecting(true);
      setLibreMessage('Connecting to LibreLinkUp...');
      const result = await loginToLibreLinkUp(email, librePassword);

      setLibreConnected(true);
      setLibreUserSummary(result.session.userSummary);
      setLibreConnections(result.connections);
      setLiveCurrentReading(result.currentReading);
      setLiveGraphReadings(result.graphReadings);
      setShowLibreLoginDetails(false);
      scheduleNextSync(new Date());
      setLibreMessage(
        result.currentReading
          ? `Live LibreLinkUp connected. Latest reading ${result.currentReading.valueMgDl} mg/dL. Auto sync every ${syncIntervalMinutes} minutes.`
          : `Live LibreLinkUp connected. ${result.connections.length} connection(s), no current glucose returned.`
      );

      if (rememberLibreLogin) {
        await saveLibreCredentials({ email, password: librePassword });
      } else {
        await clearLibreCredentials();
      }
    } catch (error) {
      setLiveCurrentReading(null);
      setLiveGraphReadings([]);
      setLibreConnections([]);
      setLibreConnected(false);
      setLibreMessage(error instanceof Error ? error.message : 'Unable to connect to LibreLinkUp.');
    } finally {
      setLibreConnecting(false);
    }
  };

  const disconnectLibreLinkUp = async () => {
    await clearLibreCredentials();
    setLibrePassword('');
    setRememberLibreLogin(false);
    setLibreUserSummary('');
    setLibreConnections([]);
    setLiveCurrentReading(null);
    setLiveGraphReadings([]);
    setLibreConnected(false);
    setShowLibreLoginDetails(false);
    setLastSyncedAt('');
    setNextSyncAt('');
    setSyncedReadings([]);
    setLibreMessage('LibreLinkUp disconnected and saved credentials cleared.');
  };

  if (!termsLoaded) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={styles.loadingGate}>
          <ActivityIndicator color={greenIconColor} />
        </View>
      </SafeAreaView>
    );
  }

  if (!termsAccepted) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={styles.termsShell}>
          <ScrollView contentContainerStyle={styles.termsContent} showsVerticalScrollIndicator={false}>
            <Image source={require('./assets/icon.png')} style={styles.termsLogo} resizeMode="contain" />
            <Text style={styles.termsKicker}>Before you continue</Text>
            <Text style={styles.termsTitle}>{APP_NAME}</Text>
            <Text style={styles.termsSubtitle}>Terms, privacy, and responsibility notice</Text>

            <View style={styles.termsCard}>
              <Text style={styles.termsSectionTitle}>Use at your own risk</Text>
              <Text style={styles.termsText}>
                This app is provided as-is for personal experimentation, education, and open-source review. It is not a
                medical device, clinical service, or emergency monitoring system.
              </Text>

              <Text style={styles.termsSectionTitle}>Unofficial Libre integration</Text>
              <Text style={styles.termsText}>
                LibreLinkUp access is planned around unofficial, reverse-engineered community research. Abbott, Libre,
                LibreLink, and LibreLinkUp do not authorize, endorse, or support this app.
              </Text>

              <Text style={styles.termsSectionTitle}>Your data and decisions</Text>
              <Text style={styles.termsText}>
                You are responsible for reviewing the source, credentials, tokens, permissions, and any health data written
                to Health Connect or Apple Health. Do not use this app for treatment decisions.
              </Text>

              <Text style={styles.termsSectionTitle}>Medical data privacy</Text>
              <Text style={styles.termsText}>
                This prototype stores only this acceptance flag locally. A future live Libre build must store credentials,
                tokens, and cached health readings only in reviewed encrypted storage such as Android Keystore or iOS
                Keychain-backed storage.
              </Text>

              <Text style={styles.termsSectionTitle}>No warranty</Text>
              <Text style={styles.termsText}>
                APIs may stop working, data may be delayed or wrong, and sync behavior may change. By continuing, you accept
                responsibility for any issues from installing, testing, or using this app.
              </Text>
            </View>
          </ScrollView>

          <View style={styles.termsFooterBar}>
            <Pressable
              style={styles.termsCheckRow}
              accessibilityLabel="Accept responsibility checkbox"
              onPress={() => setTermsChecked((value) => !value)}
            >
              <View style={[styles.termsCheckbox, termsChecked && styles.termsCheckboxChecked]}>
                {termsChecked ? <Check size={16} color="#FFFFFF" /> : null}
              </View>
              <Text style={styles.termsCheckText}>
                I understand and accept the as-is terms, privacy notice, and my responsibility.
              </Text>
            </Pressable>

            <Pressable
              style={[styles.termsAcceptButton, !termsChecked && styles.termsAcceptButtonDisabled]}
              accessibilityLabel="Accept terms and continue"
              disabled={!termsChecked}
              onPress={acceptTerms}
            >
              <Text style={styles.termsAcceptText}>Accept and Continue</Text>
            </Pressable>

            <Text style={styles.termsFooter}>Version {APP_VERSION}</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScrollView ref={scrollRef} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.kicker}>Libre to {healthPlatform.storeName}</Text>
            <Text style={styles.title}>{APP_NAME}</Text>
            <Text style={styles.versionText}>Version {APP_VERSION}</Text>
          </View>
          <Pressable style={styles.iconButton} accessibilityLabel={`Refresh ${healthPlatform.storeName} status`} onPress={refreshPermissionState}>
            <RefreshCw size={21} color={iconColor} strokeWidth={2.2} />
          </Pressable>
        </View>

        <View style={styles.themeSelector} accessibilityLabel="Theme mode selector">
          {themeModes.map((mode) => (
            <Pressable
              key={mode}
              style={[styles.themeOption, themeMode === mode && styles.themeOptionActive]}
              accessibilityLabel={`Use ${mode} theme`}
              onPress={() => setThemeMode(mode)}
            >
              <Text style={[styles.themeOptionText, themeMode === mode && styles.themeOptionTextActive]}>
                {mode === 'system' ? 'System' : mode === 'light' ? 'Light' : 'Dark'}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.sourcePill}>
              <Cloud size={15} color={greenIconColor} />
              <Text style={styles.sourceText}>{libreConnected ? 'Live LibreLinkUp data' : 'Preview - connect LibreLinkUp'}</Text>
            </View>
            <View style={styles.healthBadge}>
              <Smartphone size={16} color={textIconColor} />
              <HeartPulse size={16} color="#D73A49" />
            </View>
          </View>

          <View style={styles.readingRow}>
            <Text style={styles.readingValue}>{displayReading ? displayReading.valueMgDl : '--'}</Text>
            <View style={styles.readingMeta}>
              <Text style={styles.unit}>mg/dL</Text>
              <View style={styles.trendRow}>
                <TrendingUp size={16} color="#B45309" />
                <Text style={styles.trendText}>{displayReading ? `${displayReading.trend} trend` : 'No live reading'}</Text>
              </View>
            </View>
          </View>

          <View style={styles.rangeTrack}>
            <View style={styles.rangeLow} />
            <View style={styles.rangeTarget} />
            <View style={styles.rangeHigh} />
            <View style={styles.rangeMarker} />
          </View>
          <View style={styles.rangeLabels}>
            <Text style={styles.rangeText}>70</Text>
            <Text style={styles.rangeText}>Target 70-180</Text>
            <Text style={styles.rangeText}>{displayReading ? displayReading.valueMgDl : '--'}</Text>
          </View>
        </View>

        <View style={styles.liveLoginPanel}>
          <View style={styles.permissionHeader}>
            <View style={styles.permissionIcon}>
              <Cloud size={21} color={greenIconColor} />
            </View>
            <View style={styles.permissionCopy}>
              <Text style={styles.permissionTitle}>{libreConnected ? 'LibreLinkUp connected' : 'Live LibreLinkUp login'}</Text>
              <Text style={styles.permissionText}>
                {libreConnected
                  ? 'Login details are collapsed to reduce accidental disconnects or credential edits.'
                  : 'Connect with your LibreLinkUp account to fetch current glucose and graph readings from the unofficial API.'}
              </Text>
            </View>
          </View>
          {libreConnected && !showLibreLoginDetails ? (
            <View style={styles.connectedAccountBox}>
              <Text style={styles.liveSummary}>Account: {libreUserSummary || libreEmail}</Text>
              {libreConnections[0] ? <Text style={styles.liveSummary}>Connection: {libreConnections[0].displayName}</Text> : null}
              <Text style={styles.liveSummary}>Next sync: {nextSyncLabel}</Text>
              <Pressable style={styles.secondaryButton} accessibilityLabel="Manage LibreLinkUp login" onPress={() => setShowLibreLoginDetails(true)}>
                <Text style={styles.secondaryButtonText}>Manage login</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <TextInput
                style={styles.loginInput}
                accessibilityLabel="LibreLinkUp email"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                placeholder="LibreLinkUp email"
                placeholderTextColor={isDark ? '#95A6AE' : '#70818A'}
                value={libreEmail}
                onChangeText={setLibreEmail}
              />
              <TextInput
                style={styles.loginInput}
                accessibilityLabel="LibreLinkUp password"
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="LibreLinkUp password"
                placeholderTextColor={isDark ? '#95A6AE' : '#70818A'}
                secureTextEntry
                value={librePassword}
                onChangeText={setLibrePassword}
              />
              <Pressable style={styles.termsCheckRow} accessibilityLabel="Remember LibreLinkUp login" onPress={() => setRememberLibreLogin((value) => !value)}>
                <View style={[styles.termsCheckbox, rememberLibreLogin && styles.termsCheckboxChecked]}>
                  {rememberLibreLogin ? <Check size={16} color="#FFFFFF" /> : null}
                </View>
                <Text style={styles.termsCheckText}>Remember on this device using Keychain/Keystore-backed storage.</Text>
              </Pressable>
              <View style={styles.liveButtonRow}>
                <Pressable style={styles.primaryButton} accessibilityLabel="Connect LibreLinkUp" onPress={connectLibreLinkUp} disabled={libreConnecting}>
                  {libreConnecting ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Cloud size={17} color="#FFFFFF" />}
                  <Text style={styles.primaryButtonText}>{libreConnected ? 'Reconnect' : 'Connect'}</Text>
                </Pressable>
                {libreConnected ? (
                  <Pressable style={styles.secondaryButton} accessibilityLabel="Disconnect LibreLinkUp" onPress={disconnectLibreLinkUp}>
                    <Text style={styles.secondaryButtonText}>Disconnect</Text>
                  </Pressable>
                ) : null}
              </View>
            </>
          )}
          <Text style={styles.inlineStatus}>{libreMessage}</Text>
        </View>

        <View style={styles.disclaimer}>
          <ShieldCheck size={18} color={warningIconColor} />
          <Text style={styles.disclaimerText}>
            Disclaimer: {APP_NAME} is not authorized, endorsed, or supported by Abbott, Libre, LibreLink, or LibreLinkUp.
            Pre-login preview data is for UI testing only. After LibreLinkUp login, the app shows live readings or a clear
            no-reading state and should not be used for medical decisions.
          </Text>
        </View>

        <View style={styles.statusGrid}>
          <StatusCard
            styles={styles}
            icon={<ShieldCheck size={20} color={greenIconColor} />}
            title={healthPlatform.storeName}
            value={permissionState.canRead && permissionState.canWrite ? 'Connected' : permissionState.checked ? 'Needs access' : 'Checking'}
            detail={
              permissionState.canRead && permissionState.canWrite
                ? 'Glucose read/write access'
                : 'Open permissions to connect'
            }
          />
          <StatusCard
            styles={styles}
            icon={<Database size={20} color={iconColor} />}
            title="Last synced"
            value={lastSyncedAt ? formatTime(lastSyncedAt) : 'Never'}
            detail={lastSyncedAt ? formatDate(lastSyncedAt) : 'No health write yet'}
          />
        </View>

        <View style={styles.permissionPanel}>
          <View style={styles.permissionHeader}>
            <View style={styles.permissionIcon}>
              <ShieldCheck size={21} color={greenIconColor} />
            </View>
            <View style={styles.permissionCopy}>
              <Text style={styles.permissionTitle}>{healthPlatform.connectTitle}</Text>
              <Text style={styles.permissionText}>
                {APP_NAME} needs {healthPlatform.storeName} access to write glucose readings and verify what was synced.
              </Text>
            </View>
          </View>
          <View style={styles.reasonGrid}>
            <ReasonItem styles={styles} label="Write glucose" />
            <ReasonItem styles={styles} label="Prevent duplicates" />
            <ReasonItem styles={styles} label="You control access" />
          </View>
          <Text style={styles.inlineStatus}>{permissionMessage}</Text>
          <Pressable style={styles.permissionButton} accessibilityLabel={`Continue to ${healthPlatform.storeName} permissions`} onPress={requestPlatformPermission}>
            <ShieldCheck size={18} color="#FFFFFF" />
            <Text style={styles.permissionButtonText}>
              {permissionState.canRead && permissionState.canWrite ? `Open ${healthPlatform.storeName} settings` : healthPlatform.connectAction}
            </Text>
          </Pressable>
        </View>

        <View style={styles.actionPanel}>
          <View style={styles.actionCopy}>
            <Text style={styles.actionTitle}>{healthPlatform.shareName}</Text>
            <Text style={styles.panelText}>
              Sync live LibreLinkUp glucose to {healthPlatform.storeName} every {syncIntervalMinutes} minutes when the app is active,
              with best-effort background sync when the OS allows it.
            </Text>
          </View>
          <Pressable style={styles.primaryButton} accessibilityLabel={`Sync glucose to ${healthPlatform.storeName} now`} onPress={() => syncGlucose()}>
            {syncing ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Activity size={17} color="#FFFFFF" />}
            <Text style={styles.primaryButtonText}>Sync now</Text>
          </Pressable>
        </View>

        <View style={styles.syncControlPanel}>
          <View style={styles.syncControlHeader}>
            <View>
              <Text style={styles.syncControlTitle}>Auto sync</Text>
              <Text style={styles.syncControlDetail}>Last: {lastSyncedLabel}</Text>
              <Text style={styles.syncControlDetail}>Next: {nextSyncLabel}</Text>
            </View>
            <Pressable
              style={[styles.syncToggle, autoSyncEnabled && styles.syncToggleActive]}
              accessibilityLabel={autoSyncEnabled ? 'Pause auto sync' : 'Resume auto sync'}
              onPress={() => {
                const nextEnabled = !autoSyncEnabled;
                setAutoSyncEnabled(nextEnabled);
                setNextSyncAt(nextEnabled && libreConnected ? new Date(Date.now() + syncIntervalMs).toISOString() : '');
              }}
            >
              <Text style={[styles.syncToggleText, autoSyncEnabled && styles.syncToggleTextActive]}>{autoSyncEnabled ? 'On' : 'Paused'}</Text>
            </Pressable>
          </View>
          <View style={styles.intervalRow}>
            {syncIntervalOptions.map((minutes) => (
              <Pressable
                key={minutes}
                style={[styles.intervalOption, syncIntervalMinutes === minutes && styles.intervalOptionActive]}
                accessibilityLabel={`Sync every ${minutes} minutes`}
                onPress={() => changeSyncInterval(minutes)}
              >
                <Text style={[styles.intervalOptionText, syncIntervalMinutes === minutes && styles.intervalOptionTextActive]}>{minutes}m</Text>
              </Pressable>
            ))}
          </View>
          <View style={[styles.backgroundNotice, backgroundSyncDelayed && styles.backgroundNoticeWarning]}>
            <Text style={styles.backgroundNoticeTitle}>
              {backgroundSyncDelayed ? 'Background sync may be delayed' : 'Background sync is best-effort'}
            </Text>
            <Text style={styles.backgroundNoticeText}>
              {backgroundSyncStatus?.lastMessage ?? 'Background task status will appear after registration.'}
            </Text>
            <Text style={styles.backgroundNoticeText}>
              If the app is force-quit, Background App Refresh is off, battery saver is active, or the OS does not wake the
              app, sync can be delayed or skipped.
            </Text>
            {autoSyncEnabled && !rememberLibreLogin ? (
              <Text style={styles.backgroundNoticeText}>
                Background sync needs Remember enabled so LibreLinkUp credentials are available securely when the app wakes.
              </Text>
            ) : null}
            <Pressable style={styles.settingsLinkButton} accessibilityLabel="Open application settings" onPress={openDeviceAppSettings}>
              <Text style={styles.settingsLinkText}>Open Settings</Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.syncStatus}>{syncMessage}</Text>

        <View style={styles.metricsRow}>
          {metrics.map((metric) => (
            <View key={metric.label} style={styles.metric}>
              <Text style={styles.metricValue}>{metric.value}</Text>
              <Text style={styles.metricLabel}>{metric.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{libreConnected ? 'Synced readings' : 'Preview readings'}</Text>
        </View>

        <View style={styles.list}>
          {displayReadings.length > 0 ? (
            displayReadings.map((reading) => (
              <ReadingRow key={`${reading.time}-${reading.value}-${'syncedAt' in reading ? reading.syncedAt : reading.date}`} styles={styles} reading={reading} />
            ))
          ) : (
            <Text style={styles.emptyReadingsText}>No synced readings yet. Tap Sync now or wait for the next scheduled sync.</Text>
          )}
        </View>

        <View style={styles.deviceCard}>
          <Smartphone size={20} color={iconColor} />
          <View style={styles.deviceText}>
            <Text style={styles.deviceTitle}>{Platform.OS === 'ios' ? 'iPhone target' : Platform.OS === 'android' ? 'Android phone target' : 'Health sync target'}</Text>
            <Text style={styles.deviceDetail}>
              {permissionState.canRead && permissionState.canWrite
                ? `${healthPlatform.storeName} glucose access is connected for sync testing.`
                : `Grant ${healthPlatform.storeName} glucose permission, then test sync.`}
            </Text>
          </View>
          <Check size={20} color={greenIconColor} />
        </View>

        <View style={styles.openSourceNotice}>
          <View style={styles.noticeHeader}>
            <ShieldCheck size={18} color={iconColor} />
            <Text style={styles.noticeTitle}>Open-source and unofficial API notice</Text>
          </View>
          <Text style={styles.noticeText}>
            This project is intended to be open-sourced so other people can inspect, reuse, and improve the code. Libre data
            access is planned around community reverse-engineered LibreLinkUp behavior, including research from the
            `libre-link-unofficial-api` GitHub project. It is not an official Abbott, Libre, LibreLink, or LibreLinkUp
            integration.
          </Text>
          <Text style={styles.noticeText}>
            Reverse-engineered endpoints can change without notice, may stop working, and may conflict with service terms.
            Users should review the source, understand what credentials and tokens are stored, and avoid using this app for
            treatment decisions. Health Connect and Apple Health writes should always remain explicit, permission-based, and
            auditable.
          </Text>
        </View>

        <View style={styles.acknowledgementCard}>
          <Text style={styles.acknowledgementTitle}>Acknowledgements</Text>
          <Text style={styles.acknowledgementText}>
            This application would not be possible without the work shared by the open-source and diabetes technology
            community. We especially acknowledge the contributors behind `libre-link-unofficial-api`,
            `libre-link-up-api-client`, `react-native-health-connect`, Expo, React Native, Lucide, and the developers who
            documented LibreLinkUp behavior for educational and personal interoperability use.
          </Text>
          <Text style={styles.acknowledgementText}>
            Their public code, research, and documentation save future builders many hours of discovery. This project should
            preserve attribution, link upstream projects where practical, and contribute improvements back when possible.
          </Text>
        </View>

        <View style={styles.medicalPrivacyCard}>
          <ShieldCheck size={19} color={warningIconColor} />
          <View style={styles.medicalPrivacyCopy}>
            <Text style={styles.medicalPrivacyTitle}>Medical and privacy disclaimer</Text>
            <Text style={styles.medicalPrivacyText}>
              Open Glucose Bridge Sync is not a medical device, does not provide diagnosis or treatment advice, and is
              provided as-is without warranty. Do not use it for emergency care or treatment decisions. Live Libre
              credentials, tokens, or cached glucose readings must be stored only with reviewed platform encryption before
              real data is enabled.
            </Text>
          </View>
        </View>

        <View style={styles.companyCard}>
          <Image source={require('./assets/uniworld-logo.png')} style={styles.companyLogo} resizeMode="contain" />
          <Text style={styles.companyText}>
            Prepared by Uniworld Technologies Pvt. Ltd. for open-source community review and reuse.
          </Text>
          <Pressable style={styles.companyLinkButton} accessibilityLabel="Open Uniworld Technologies website" onPress={openUniworldSite}>
            <Text style={styles.companyLinkText}>Visit Uniworld</Text>
          </Pressable>
          <Text style={styles.companyContact}>
            Working on a project that we can help with? Reach out at letstalk@uniworldtechnologies.com or use the contact form:
            {' '}{UNIWORLD_CONTACT_URL}
          </Text>
          <Text style={styles.footerVersion}>{APP_NAME} v{APP_VERSION}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function StatusCard({
  styles,
  icon,
  title,
  value,
  detail,
}: {
  styles: ReturnType<typeof createStyles>;
  icon: React.ReactNode;
  title: string;
  value: string;
  detail: string;
}) {
  return (
    <View style={styles.statusCard}>
      <View style={styles.cardIcon}>{icon}</View>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardValue}>{value}</Text>
      <Text style={styles.cardDetail}>{detail}</Text>
    </View>
  );
}

function formatLibreReading(reading: LibreGlucoseReading): Reading {
  const date = new Date(reading.timestamp);
  const isValid = Number.isFinite(date.getTime());

  return {
    time: isValid ? formatTime(reading.timestamp) : reading.timestamp,
    date: isValid ? formatDate(reading.timestamp) : '',
    value: reading.valueMgDl,
    trend: reading.trend,
    source: reading.source === 'logbook' ? 'Logbook' : 'Graph',
  };
}

function formatSyncedReading(reading: LibreGlucoseReading, syncedAt: string, verified: boolean): SyncedReading {
  return {
    ...formatLibreReading(reading),
    syncedAt,
    verified,
  };
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return 'Unknown';
  }

  return `${formatDate(value)} ${formatTime(value)}`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '';
}

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
}

function ReasonItem({ styles, label }: { styles: ReturnType<typeof createStyles>; label: string }) {
  return (
    <View style={styles.reasonItem}>
      <Check size={14} color="#0F6B5F" />
      <Text style={styles.reasonText}>{label}</Text>
    </View>
  );
}

function ReadingRow({ styles, reading }: { styles: ReturnType<typeof createStyles>; reading: Reading | SyncedReading }) {
  const isHigh = reading.value > 180;
  const accentColor = isHigh ? '#B45309' : '#0F6B5F';
  const syncedAt = 'syncedAt' in reading ? reading.syncedAt : '';
  const verified = 'verified' in reading ? reading.verified : false;

  return (
    <View style={styles.readingItem}>
      <View style={[styles.readingDot, { backgroundColor: accentColor }]}>
        <Activity size={15} color="#FFFFFF" />
      </View>
      <View style={styles.readingDetails}>
        <Text style={styles.readingTime}>{reading.time}</Text>
        <Text style={styles.readingDate}>{reading.date}</Text>
        <Text style={styles.readingSource}>
          {syncedAt ? `Synced ${formatTime(syncedAt)} ${verified ? 'and verified' : 'write only'}` : `${reading.source} reading`}
        </Text>
      </View>
      <View style={styles.readingRight}>
        <Text style={styles.listValue}>{reading.value}</Text>
        <Text style={styles.listTrend}>{reading.trend}</Text>
      </View>
    </View>
  );
}

function createStyles(isDark: boolean) {
  const palette = {
    appBg: isDark ? '#0D1418' : '#F5F7F8',
    surface: isDark ? '#141F25' : '#FFFFFF',
    surfaceAlt: isDark ? '#1A2A31' : '#EAF1F4',
    subtle: isDark ? '#1B2A31' : '#F1F5F7',
    border: isDark ? '#2B3E48' : '#DDE5E8',
    borderStrong: isDark ? '#3A515C' : '#D2DEE4',
    text: isDark ? '#F4F8FA' : '#14171A',
    muted: isDark ? '#B8C5CB' : '#5A6972',
    softMuted: isDark ? '#95A6AE' : '#70818A',
    faint: isDark ? '#758A94' : '#8B9AA3',
    navy: isDark ? '#D9F0FF' : '#173B57',
    green: isDark ? '#2DD4BF' : '#0F6B5F',
    greenSoft: isDark ? '#123A35' : '#EAF7F3',
    bluePanel: isDark ? '#102D3D' : '#173B57',
    warningBg: isDark ? '#2A2111' : '#FFF8E8',
    warningBorder: isDark ? '#6F541D' : '#F1D39B',
    warningText: isDark ? '#F6D48B' : '#6F4700',
    divider: isDark ? '#263842' : '#EDF1F3',
  };

  return StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: palette.appBg,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 96,
  },
  loadingGate: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  termsContent: {
    paddingBottom: 24,
    paddingHorizontal: 22,
    paddingTop: 28,
  },
  termsShell: {
    flex: 1,
  },
  termsLogo: {
    alignSelf: 'center',
    height: 88,
    marginBottom: 22,
    width: 88,
  },
  termsKicker: {
    color: palette.green,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0,
    textTransform: 'uppercase',
  },
  termsTitle: {
    color: palette.text,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 0,
    lineHeight: 34,
    marginTop: 5,
  },
  termsSubtitle: {
    color: palette.muted,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0,
    marginTop: 6,
  },
  termsCard: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 18,
    padding: 16,
  },
  termsSectionTitle: {
    color: palette.text,
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0,
    marginTop: 14,
  },
  termsText: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0,
    lineHeight: 18,
    marginTop: 6,
  },
  termsCheckRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
  },
  termsFooterBar: {
    backgroundColor: palette.appBg,
    borderColor: palette.border,
    borderTopWidth: 1,
    paddingBottom: 18,
    paddingHorizontal: 22,
    paddingTop: 12,
  },
  termsCheckbox: {
    alignItems: 'center',
    borderColor: palette.borderStrong,
    borderRadius: 6,
    borderWidth: 2,
    height: 24,
    justifyContent: 'center',
    marginTop: 1,
    width: 24,
  },
  termsCheckboxChecked: {
    backgroundColor: palette.green,
    borderColor: palette.green,
  },
  termsCheckText: {
    color: palette.text,
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0,
    lineHeight: 18,
  },
  termsAcceptButton: {
    alignItems: 'center',
    backgroundColor: palette.green,
    borderRadius: 8,
    height: 52,
    justifyContent: 'center',
    marginTop: 14,
  },
  termsAcceptButtonDisabled: {
    backgroundColor: palette.borderStrong,
  },
  termsAcceptText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0,
  },
  termsFooter: {
    color: palette.faint,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0,
    marginTop: 18,
    textAlign: 'center',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 18,
    paddingTop: 18,
  },
  headerCopy: {
    flex: 1,
    paddingRight: 12,
  },
  kicker: {
    color: palette.muted,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0,
  },
  title: {
    color: palette.text,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 0,
    lineHeight: 30,
    marginTop: 2,
  },
  versionText: {
    color: palette.softMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0,
    marginTop: 3,
  },
  iconButton: {
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  themeSelector: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
    padding: 5,
  },
  themeOption: {
    alignItems: 'center',
    borderRadius: 7,
    flex: 1,
    height: 34,
    justifyContent: 'center',
  },
  themeOptionActive: {
    backgroundColor: palette.green,
  },
  themeOptionText: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0,
  },
  themeOptionTextActive: {
    color: '#FFFFFF',
  },
  hero: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    padding: 18,
  },
  heroTop: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sourcePill: {
    alignItems: 'center',
    backgroundColor: palette.greenSoft,
    borderRadius: 8,
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sourceText: {
    color: palette.green,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0,
  },
  healthBadge: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7,
  },
  readingRow: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: 12,
    marginTop: 22,
  },
  readingValue: {
    color: palette.text,
    fontSize: 76,
    fontWeight: '900',
    letterSpacing: 0,
    lineHeight: 82,
  },
  readingMeta: {
    paddingBottom: 12,
  },
  unit: {
    color: palette.muted,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0,
  },
  trendRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
    marginTop: 6,
  },
  trendText: {
    color: '#B45309',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0,
  },
  rangeTrack: {
    flexDirection: 'row',
    height: 10,
    marginTop: 16,
    position: 'relative',
  },
  rangeLow: {
    backgroundColor: '#D73A49',
    borderBottomLeftRadius: 8,
    borderTopLeftRadius: 8,
    flex: 0.24,
  },
  rangeTarget: {
    backgroundColor: palette.green,
    flex: 0.48,
  },
  rangeHigh: {
    backgroundColor: '#D97706',
    borderBottomRightRadius: 8,
    borderTopRightRadius: 8,
    flex: 0.28,
  },
  rangeMarker: {
    backgroundColor: '#14171A',
    borderColor: '#FFFFFF',
    borderRadius: 7,
    borderWidth: 2,
    height: 18,
    position: 'absolute',
    right: 12,
    top: -4,
    width: 18,
  },
  rangeLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  rangeText: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
  },
  disclaimer: {
    alignItems: 'flex-start',
    backgroundColor: palette.warningBg,
    borderColor: palette.warningBorder,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    padding: 12,
  },
  disclaimerText: {
    color: palette.warningText,
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
    lineHeight: 17,
  },
  statusGrid: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  topActions: {
    marginTop: 12,
  },
  topSyncButton: {
    alignItems: 'center',
    backgroundColor: palette.green,
    borderRadius: 8,
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    height: 48,
    justifyContent: 'center',
  },
  topSyncStatus: {
    color: palette.softMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
    lineHeight: 17,
    marginTop: 8,
  },
  statusCard: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    padding: 14,
  },
  cardIcon: {
    alignItems: 'center',
    backgroundColor: palette.subtle,
    borderRadius: 8,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  cardTitle: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
    marginTop: 12,
  },
  cardValue: {
    color: palette.text,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: 0,
    marginTop: 3,
  },
  cardDetail: {
    color: palette.softMuted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0,
    lineHeight: 16,
    marginTop: 4,
  },
  permissionPanel: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 12,
    padding: 16,
  },
  liveLoginPanel: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 12,
    padding: 16,
  },
  loginInput: {
    backgroundColor: palette.subtle,
    borderColor: palette.borderStrong,
    borderRadius: 8,
    borderWidth: 1,
    color: palette.text,
    fontSize: 14,
    fontWeight: '700',
    height: 46,
    letterSpacing: 0,
    marginTop: 12,
    paddingHorizontal: 12,
  },
  liveButtonRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  connectedAccountBox: {
    backgroundColor: palette.subtle,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
    marginTop: 12,
    padding: 12,
  },
  secondaryButton: {
    alignItems: 'center',
    borderColor: palette.borderStrong,
    borderRadius: 8,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    minWidth: 104,
    paddingHorizontal: 14,
  },
  secondaryButtonText: {
    color: palette.text,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0,
  },
  liveSummary: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
    lineHeight: 17,
    marginTop: 6,
  },
  permissionHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
  },
  permissionIcon: {
    alignItems: 'center',
    backgroundColor: palette.greenSoft,
    borderRadius: 8,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  permissionCopy: {
    flex: 1,
  },
  permissionTitle: {
    color: palette.text,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0,
  },
  permissionText: {
    color: palette.muted,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0,
    lineHeight: 18,
    marginTop: 5,
  },
  reasonGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  reasonItem: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 5,
  },
  reasonText: {
    color: palette.navy,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0,
  },
  inlineStatus: {
    color: palette.softMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
    marginTop: 14,
  },
  permissionButton: {
    alignItems: 'center',
    backgroundColor: palette.bluePanel,
    borderRadius: 8,
    flexDirection: 'row',
    gap: 8,
    height: 44,
    justifyContent: 'center',
    marginTop: 8,
  },
  permissionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0,
  },
  actionPanel: {
    alignItems: 'center',
    backgroundColor: palette.bluePanel,
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    padding: 16,
  },
  actionCopy: {
    flex: 1,
    paddingRight: 16,
  },
  sectionTitle: {
    color: palette.text,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0,
  },
  actionTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0,
  },
  panelText: {
    color: isDark ? '#DDECF2' : '#D9E6EC',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0,
    lineHeight: 18,
    marginTop: 4,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: palette.green,
    borderRadius: 8,
    flexDirection: 'row',
    gap: 8,
    height: 44,
    justifyContent: 'center',
    minWidth: 92,
    paddingHorizontal: 14,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0,
  },
  syncStatus: {
    color: palette.softMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
    marginTop: 8,
  },
  syncControlPanel: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 12,
    padding: 14,
  },
  syncControlHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  syncControlTitle: {
    color: palette.text,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0,
  },
  syncControlDetail: {
    color: palette.softMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
    lineHeight: 17,
    marginTop: 2,
  },
  syncToggle: {
    alignItems: 'center',
    borderColor: palette.borderStrong,
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 74,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  syncToggleActive: {
    backgroundColor: palette.green,
    borderColor: palette.green,
  },
  syncToggleText: {
    color: palette.text,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0,
  },
  syncToggleTextActive: {
    color: '#FFFFFF',
  },
  intervalRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  intervalOption: {
    alignItems: 'center',
    backgroundColor: palette.subtle,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    height: 38,
    justifyContent: 'center',
  },
  intervalOptionActive: {
    backgroundColor: palette.bluePanel,
    borderColor: palette.bluePanel,
  },
  intervalOptionText: {
    color: palette.muted,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0,
  },
  intervalOptionTextActive: {
    color: '#FFFFFF',
  },
  backgroundNotice: {
    backgroundColor: palette.subtle,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 12,
    padding: 12,
  },
  backgroundNoticeWarning: {
    backgroundColor: palette.warningBg,
    borderColor: palette.warningBorder,
  },
  backgroundNoticeTitle: {
    color: palette.text,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0,
  },
  backgroundNoticeText: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0,
    lineHeight: 17,
    marginTop: 5,
  },
  settingsLinkButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderColor: palette.borderStrong,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  settingsLinkText: {
    color: palette.text,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  metric: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    padding: 13,
  },
  metricValue: {
    color: palette.text,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0,
  },
  metricLabel: {
    color: palette.softMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
    marginTop: 4,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 24,
  },
  viewAllButton: {
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  list: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 10,
    overflow: 'hidden',
  },
  readingItem: {
    alignItems: 'center',
    borderBottomColor: palette.divider,
    borderBottomWidth: 1,
    flexDirection: 'row',
    minHeight: 68,
    paddingHorizontal: 14,
  },
  readingDot: {
    alignItems: 'center',
    borderRadius: 8,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  readingDetails: {
    flex: 1,
    marginLeft: 12,
  },
  readingTime: {
    color: palette.text,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0,
  },
  readingDate: {
    color: palette.faint,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0,
    marginTop: 1,
  },
  readingSource: {
    color: palette.softMuted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0,
    marginTop: 2,
  },
  readingRight: {
    alignItems: 'flex-end',
  },
  emptyReadingsText: {
    color: palette.muted,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0,
    lineHeight: 18,
    padding: 14,
  },
  listValue: {
    color: palette.text,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0,
  },
  listTrend: {
    color: palette.softMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
    marginTop: 2,
  },
  deviceCard: {
    alignItems: 'center',
    backgroundColor: palette.surfaceAlt,
    borderColor: palette.borderStrong,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
    padding: 14,
  },
  deviceText: {
    flex: 1,
  },
  deviceTitle: {
    color: palette.navy,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0,
  },
  deviceDetail: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0,
    lineHeight: 17,
    marginTop: 3,
  },
  openSourceNotice: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 16,
    padding: 14,
  },
  noticeHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  noticeTitle: {
    color: palette.navy,
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0,
  },
  noticeText: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0,
    lineHeight: 16,
    marginTop: 9,
  },
  acknowledgementCard: {
    backgroundColor: isDark ? '#16251E' : '#F0FAF5',
    borderColor: isDark ? '#2E5C49' : '#BFE8D1',
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 12,
    padding: 14,
  },
  acknowledgementTitle: {
    color: palette.green,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0,
  },
  acknowledgementText: {
    color: isDark ? '#C7DED3' : '#315B48',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0,
    lineHeight: 16,
    marginTop: 8,
  },
  medicalPrivacyCard: {
    alignItems: 'flex-start',
    backgroundColor: palette.warningBg,
    borderColor: palette.warningBorder,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
    padding: 14,
  },
  medicalPrivacyCopy: {
    flex: 1,
  },
  medicalPrivacyTitle: {
    color: palette.warningText,
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0,
  },
  medicalPrivacyText: {
    color: palette.warningText,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
    lineHeight: 18,
    marginTop: 6,
  },
  companyCard: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 16,
    padding: 14,
  },
  companyLogo: {
    alignSelf: 'flex-start',
    height: 28,
    width: 210,
  },
  companyText: {
    color: palette.navy,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0,
    lineHeight: 18,
    marginTop: 10,
  },
  companyLinkButton: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: palette.bluePanel,
    borderRadius: 8,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  companyLinkText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0,
  },
  companyContact: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0,
    lineHeight: 16,
    marginTop: 10,
  },
  footerVersion: {
    color: palette.faint,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0,
    marginTop: 12,
  },
  });
}

