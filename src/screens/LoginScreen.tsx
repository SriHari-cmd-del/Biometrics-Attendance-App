import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { useAppTheme } from '../core/theme';
import { useNavigation } from '@react-navigation/native';
import { useAppDispatch } from '../state/hooks';
import { setCredentials } from '../state/slices/authSlice';
import AppInput from '../components/ui/Input/AppInput';
import AppButton from '../components/ui/Button/AppButton';
import Icon from '../components/ui/AppIcon';
import AppLoader from '../components/ui/Loader/AppLoader';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';
import { saveAuthData } from '../libs/storage/authStorage';

export const LoginScreen = () => {
  const { theme, toggleTheme, isDark } = useAppTheme();
  const navigation = useNavigation<any>();
  const dispatch = useAppDispatch();

  const [employeeCode, setEmployeeCode] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [biometricScanning, setBiometricScanning] = useState(false);
  const [biometricStatus, setBiometricStatus] = useState<'idle' | 'scanning' | 'success'>('idle');

  const handleLogin = async () => {
    if (!employeeCode || !password) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    setLoading(true);
    try {
      const response = await apiClient.post(ENDPOINTS.EMPLOYEE_LOGIN, {
        employeeCode: employeeCode.trim(),
        password: password.trim(),
      });

      const resData = response.data;
      if (resData.success) {
        const employee = resData.data;
        const dummyToken = 'local-token-' + employee.EmployeeCode;
        const dummyRefreshToken = 'local-refresh-token';

        // Save to AsyncStorage
        await saveAuthData(dummyToken, dummyRefreshToken, employee);

        // Update Redux state
        dispatch(
          setCredentials({
            token: dummyToken,
            refreshToken: dummyRefreshToken,
            user: employee,
          })
        );
      } else {
        Alert.alert('Login Failed', resData.message || 'Invalid credentials');
      }
    } catch (error: any) {
      console.error('Employee Login API error:', error);
      const errorMsg = error.response?.data?.detail?.message || 
                       error.response?.data?.detail || 
                       error.message || 
                       'Something went wrong';
      Alert.alert('Authentication Failed', errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const runBiometricSimulation = () => {
    setBiometricScanning(true);
    setBiometricStatus('scanning');

    setTimeout(() => {
      setBiometricStatus('success');
      setTimeout(() => {
        setBiometricScanning(false);
        setBiometricStatus('idle');
        dispatch(
          setCredentials({
            token: 'mock-admin-token-xyz-123',
            refreshToken: 'mock-admin-refresh-token-xyz-123',
            user: {
              EmployeeId: 'admin-01',
              EmployeeName: 'Super Admin',
              EmployeeCode: 'ADMIN01',
              Designation: 'System Administrator',
              Status: 'Active',
            },
          })
        );
      }, 800);
    }, 1800);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer} keyboardShouldPersistTaps="handled">
        {/* Top Bar: Status + Theme Toggle */}
        {/* <View style={styles.topBar}>
          <View style={[styles.statusPill, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <View style={[styles.statusDot, { backgroundColor: theme.colors.success }]} />
            <Text style={[styles.statusText, { color: theme.colors.subText }]}>Server Online</Text>
          </View>

          <TouchableOpacity
            style={[styles.themeToggle, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
            onPress={toggleTheme}
            activeOpacity={0.7}
          >
            <Text style={{ fontSize: 16 }}>{isDark ? '☀️' : '🌙'}</Text>
          </TouchableOpacity>
        </View> */}

        {/* Brand Header */}
        <View style={styles.headerContainer}>
          <View style={[styles.logoBg, { backgroundColor: theme.colors.primary }]}>
            <Text style={styles.logoText}>SCOTO</Text>
          </View>
          <Text style={[styles.title, { color: theme.colors.text }]}>Attendance Management</Text>
          <Text style={[styles.subtitle, { color: theme.colors.subText }]}>
            Enterprise Attendance Management System
          </Text>
        </View>

        {/* Login Form Card */}
        <View style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: theme.colors.text }]}>Log In</Text>
            <Text style={[styles.cardSubtitle, { color: theme.colors.subText }]}>
              Enter your credentials to continue
            </Text>
          </View>

          <View style={styles.inputGroup}>
            <AppInput
              label="Employee Code"
              value={employeeCode}
              placeholder="Enter Employee Code"
              onChangeText={setEmployeeCode}
              keyboardType="default"
              iconName="user"
            />
          </View>

          <View style={styles.inputGroup}>
            <AppInput
              label="Password"
              value={password}
              placeholder="Enter Password"
              onChangeText={setPassword}
              secureTextEntry={true}
              iconName="lock"
            />
          </View>

          <TouchableOpacity style={styles.forgotContainer} activeOpacity={0.6}>
            <Text style={[styles.forgotText, { color: theme.colors.primary }]}>
              Forgot Credentials?
            </Text>
          </TouchableOpacity>

          <AppButton
            title="Authenticate"
            onPress={handleLogin}
            loading={loading}
          />

          {/* <View style={styles.dividerContainer}>
            <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
            <Text style={[styles.dividerText, { color: theme.colors.subText }]}>OR</Text>
            <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
          </View> */}

          {/* Biometric Quick Entry */}
          {/* <TouchableOpacity
            style={[
              styles.bioButton,
              {
                borderColor: theme.colors.primary,
                backgroundColor: theme.colors.inputBackground,
              },
            ]}
            onPress={runBiometricSimulation}
            activeOpacity={0.8}
          >
            <View style={[styles.bioIconWrap, { backgroundColor: theme.colors.primary + '15' }]}>
              <Icon name="fingerprint" color={theme.colors.primary} size={22} />
            </View>
            <View style={styles.bioTextWrap}>
              <Text style={[styles.bioButtonText, { color: theme.colors.text }]}>
                Quick Biometric Sign In
              </Text>
              <Text style={[styles.bioButtonSubtext, { color: theme.colors.subText }]}>
                Use fingerprint or face match
              </Text>
            </View>
          </TouchableOpacity> */}
        </View>

        {/* Bottom Info */}
        <View style={styles.footer}>
          <View style={styles.footerRow}>
            <View style={[styles.footerDot, { backgroundColor: theme.colors.success }]} />
            <Text style={[styles.footerText, { color: theme.colors.subText }]}>
              Developed By Scoto Systech Pvt Ltd
            </Text>
          </View>
          {/* <Text style={[styles.versionText, { color: theme.colors.subText }]}>Version 4.2.0</Text> */}
        </View>
      </ScrollView>

      {/* Biometric Scan Overlay Modal */}
      {/* {biometricScanning && (
        <View style={styles.bioOverlay}>
          <View style={[styles.bioModal, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <Text style={[styles.bioModalTitle, { color: theme.colors.text }]}>
              {biometricStatus === 'scanning' ? 'Verifying Identity' : 'Access Granted'}
            </Text>

           
            <View style={styles.scannerWrapper}>
              <View style={[
                styles.scannerOuterRing1,
                { borderColor: biometricStatus === 'success' ? theme.colors.success + '30' : theme.colors.primary + '30' }
              ]} />

              <View style={[
                styles.scannerOuterRing2,
                { borderColor: biometricStatus === 'success' ? theme.colors.success + '70' : theme.colors.primary + '70' }
              ]} />

              <View style={[
                styles.scannerCircle,
                {
                  borderColor: biometricStatus === 'success' ? theme.colors.success : theme.colors.primary,
                  backgroundColor: biometricStatus === 'success'
                    ? theme.colors.success + '12'
                    : theme.colors.primary + '12',
                },
              ]}>
                <Icon
                  name="fingerprint"
                  color={biometricStatus === 'success' ? theme.colors.success : theme.colors.primary}
                  size={52}
                />
              </View>
            </View>

            <Text style={[styles.bioModalSubtitle, { color: theme.colors.subText }]}>
              {biometricStatus === 'scanning'
                ? 'Touch the fingerprint sensor or match your face'
                : 'Welcome back, Administrator'}
            </Text>

            {biometricStatus === 'scanning' && (
              <TouchableOpacity
                style={[styles.cancelBtn, { backgroundColor: theme.colors.inputBackground, borderColor: theme.colors.border }]}
                onPress={() => setBiometricScanning(false)}
                activeOpacity={0.7}
              >
                <Text style={[styles.cancelBtnText, { color: theme.colors.text }]}>Cancel</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )} */}

      <AppLoader visible={loading} />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    paddingTop: 60,
  },
  topBar: {
    position: 'absolute',
    top: 20,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 10,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  themeToggle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 28,
    marginTop: 24,
  },
  logoBg: {
    width: 100,
    height: 100,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  logoText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  subtitle: {
    fontSize: 13.5,
    marginTop: 6,
    fontWeight: '500',
    letterSpacing: 0.3,
  },
  card: {
    borderRadius: 26,
    padding: 26,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 4,
  },
  cardHeader: {
    marginBottom: 20,
  },
  cardTitle: {
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 13,
    fontWeight: '400',
  },
  inputGroup: {
    marginBottom: 12,
  },
  forgotContainer: {
    alignSelf: 'flex-end',
    marginTop: 4,
    marginBottom: 18,
  },
  forgotText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 22,
  },
  divider: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    paddingHorizontal: 14,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  bioButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  bioIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  bioTextWrap: {
    flex: 1,
  },
  bioButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  bioButtonSubtext: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '400',
  },
  footer: {
    alignItems: 'center',
    marginTop: 32,
    marginBottom: 20,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  footerDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginRight: 6,
  },
  footerText: {
    fontSize: 12,
    fontWeight: '500',
  },
  versionText: {
    fontSize: 11,
    fontWeight: '400',
    opacity: 0.7,
  },
  bioOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(9, 13, 26, 0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  bioModal: {
    width: '84%',
    borderRadius: 30,
    borderWidth: 1,
    padding: 30,
    alignItems: 'center',
  },
  bioModalTitle: {
    fontSize: 21,
    fontWeight: '800',
    marginBottom: 22,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  scannerWrapper: {
    width: 180,
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 26,
  },
  scannerOuterRing1: {
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    position: 'absolute',
  },
  scannerOuterRing2: {
    width: 138,
    height: 138,
    borderRadius: 69,
    borderWidth: 2,
    borderStyle: 'dashed',
    position: 'absolute',
  },
  scannerCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'absolute',
  },
  bioModalSubtitle: {
    fontSize: 13.5,
    textAlign: 'center',
    paddingHorizontal: 12,
    lineHeight: 20,
    marginBottom: 26,
  },
  cancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 14,
    borderWidth: 1,
  },
  cancelBtnText: {
    fontWeight: '700',
    fontSize: 14,
  },
});

export default LoginScreen;