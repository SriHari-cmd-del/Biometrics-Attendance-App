import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    FlatList,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { useAppTheme } from '../core/theme/theme';
import { useNavigation } from '@react-navigation/native';
import { useAppDispatch, useAppSelector } from '../state/hooks';
import { logout } from '../state/slices/authSlice';
import Icon from '../components/ui/AppIcon';
import { clearAuthData } from '../libs/storage/authStorage';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';
import { ChatbotModal } from '../components/ChatbotModal';

type ScreenName = string;
type IconType = string;

interface DashboardItem {
    id: ScreenName;
    title: string;
    desc: string;
    icon: IconType;
    badge?: string;
    badgeColor?: string;
    isChatbot?: boolean;
}

export const DashboardScreen = () => {
    const { theme, toggleTheme, isDark } = useAppTheme();
    const navigation = useNavigation<any>();
    const dispatch = useAppDispatch();
    const user = useAppSelector((state) => state.auth.user);
    const [syncing, setSyncing] = useState(false);
    const [chatbotVisible, setChatbotVisible] = useState(false);

    const menuItems: DashboardItem[] = [
        { id: 'ApplyLeavePermission', title: 'Leave & Permission', desc: 'Apply & approve requests', icon: 'calendar' },
        { id: 'EmployeeList', title: 'Employee List', desc: 'Workforce registry', icon: 'users' },
        { id: 'TodayAttendance', title: 'Today Summary', desc: 'Shift clocking audits', icon: 'today' },
        { id: 'MonthlyAttendance', title: 'Monthly Sheets', desc: 'Calendar logs', icon: 'calendar' },
        { id: 'LateComingReport', title: 'Late Arrivals', desc: 'Shift delay audits', icon: 'late' },
        { id: 'EarlyExitReport', title: 'Early Departures', desc: 'Early checkouts', icon: 'early' },
        { id: 'AbsentReport', title: 'Absentee Log', desc: 'Missing dialer', icon: 'absent' },
        { id: 'LunchBreakReport', title: 'Lunch Break Audits', desc: '45-min limit tracking', icon: 'exit' },
        { id: 'DownloadReports', title: 'Export Reports', desc: 'Compile PDF & Excel', icon: 'download' },
    ];

    const handleSyncDevices = () => {
        setSyncing(true);
        setTimeout(() => {
            setSyncing(false);
            Alert.alert('Sync Successful', 'Successfully synced logs from all connected eSSL Biometric machines.');
        }, 1500);
    };

    const handleLogout = () => {
        Alert.alert('Logout', 'Are you sure you want to sign out?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Logout',
                style: 'destructive',
                onPress: async () => {
                    await clearAuthData();
                    dispatch(logout());
                },
            },
        ]);
    };

    const [stats, setStats] = useState({
        totalStaff: 0,
        present: 0,
        late: 0,
        absent: 0
    });
    const [loading, setLoading] = useState(false);

    const fetchDashboardStats = async () => {
        const reportPersonId = user?.EmployeeCode || user?.EmployeeId || user?.id;
        if (!reportPersonId) return;

        setLoading(true);
        try {
            const todayStr = new Date().toISOString().split('T')[0];
            const response = await apiClient.get(`${ENDPOINTS.GET_SUBORDINATES_ATTENDANCE}?reportPersonId=${reportPersonId}&date=${todayStr}`);
            const resData = response.data;
            if (resData.success && Array.isArray(resData.data)) {
                const total = resData.data.filter((r: any) => r.status !== 'Weekly-Off').length;
                const pres = resData.data.filter((r: any) => r.status !== 'Absent' && r.status !== 'Weekly-Off' && r.status !== 'On-Leave').length;
                const abs = resData.data.filter((r: any) => r.status === 'Absent').length;
                const lt = resData.data.filter((r: any) => r.isLate).length;
                setStats({ totalStaff: total, present: pres, late: lt, absent: abs });
            }
        } catch (error) {
            console.error('Fetch dashboard stats error:', error);
            setStats({ totalStaff: 0, present: 0, late: 0, absent: 0 });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDashboardStats();
    }, [user]);

    const renderKPI = (title: string, value: string | number, sub: string, icon: IconType, color: string) => (
        <View style={[styles.kpiCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <View style={[styles.kpiAccentStrip, { backgroundColor: color }]} />
            <View style={styles.kpiHeader}>
                <Text style={[styles.kpiTitle, { color: theme.colors.subText }]}>{title}</Text>
                <View style={[styles.kpiIconWrapper, { backgroundColor: color + '18' }]}>
                    <Icon name={icon} color={color} size={17} />
                </View>
            </View>
            <Text style={[styles.kpiValue, { color: theme.colors.text }]}>{value}</Text>
            {/* <View style={styles.kpiSubRow}>
                <View style={[styles.kpiSubDot, { backgroundColor: color }]} />
                <Text style={[styles.kpiSub, { color: theme.colors.subText }]}>{sub}</Text>
            </View> */}
        </View>
    );

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header — royal blue + gold */}
            <View style={[styles.header, { backgroundColor: theme.colors.primary }]}>
                <View style={styles.headerLeft}>
                    <View style={[styles.avatarBadge, { backgroundColor: '#FFFFFF' }]}>
                        <Text style={[styles.avatarText, { color: theme.colors.primary }]}>
                            {user?.EmployeeName
                                ? user.EmployeeName.split(' ')
                                    .map((n: string) => n[0])
                                    .join('')
                                    .substring(0, 2)
                                    .toUpperCase()
                                : 'EE'}
                        </Text>
                    </View>
                    <View style={styles.headerTextWrap}>
                        <Text style={[styles.welcome, { color: 'rgba(255, 255, 255, 0.7)' }]}>
                            {user?.Designation || 'Employee'}
                        </Text>
                        <Text style={[styles.name, { color: '#FFFFFF' }]} numberOfLines={1}>
                            {user?.EmployeeName || 'Dashboard'}
                        </Text>
                    </View>
                </View>
                <View style={styles.headerActions}>
                    <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: 'rgba(255, 255, 255, 0.15)', borderColor: 'rgba(255, 255, 255, 0.25)' }]}
                        onPress={toggleTheme}
                        activeOpacity={0.7}
                    >
                        <Icon name={isDark ? 'sun' : 'moon'} color="#FFFFFF" size={18} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: 'rgba(239, 68, 68, 0.2)', borderColor: 'rgba(239, 68, 68, 0.4)' }]}
                        onPress={handleLogout}
                        activeOpacity={0.7}
                    >
                        <Icon name="power" color="#F87171" size={18} />
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* KPI Panel */}
                <View style={styles.kpiContainer}>
                    <View style={styles.kpiSectionHeader}>
                        <Text style={[styles.sectionTitle, { color: theme.colors.subText }]}>Overview</Text>
                    </View>
                    {loading ? (
                        <View style={{ paddingVertical: 20, alignItems: 'center' }}>
                            <ActivityIndicator size="small" color={theme.colors.primary} />
                        </View>
                    ) : (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kpiScroll}>
                            {renderKPI('Total Staff', stats.totalStaff, 'Active Subordinates', 'users', theme.colors.primary)}
                            {renderKPI('Present', stats.present, 'Logged In Today', 'checkmark', theme.colors.success)}
                            {renderKPI('Late Entry', stats.late, 'Shift Delays', 'late', theme.colors.warning)}
                            {renderKPI('Absent Staff', stats.absent, 'Missing Biometrics', 'absent', theme.colors.error)}
                        </ScrollView>
                    )}
                </View>

                {/* Quick Operations */}
                {/* <View style={styles.quickOpsContainer}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Maintenance Tasks</Text>
          <View style={styles.quickOpsRow}>
            <TouchableOpacity
              style={[styles.quickOpBtn, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
              onPress={handleSyncDevices}
              disabled={syncing}
            >
              <Icon name="sync" color={theme.colors.primary} size={18} />
              <Text style={[styles.quickOpText, { color: theme.colors.text }]}>
                {syncing ? 'Syncing...' : 'Sync Machines'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.quickOpBtn, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
              onPress={() => Alert.alert('Broadcast Alert', 'Broadcast a standard attendance notification to employee emails.')}
            >
              <Icon name="bell" color={theme.colors.warning} size={18} />
              <Text style={[styles.quickOpText, { color: theme.colors.text }]}>Broadcast Alerts</Text>
            </TouchableOpacity>
          </View>
        </View> */}

                {/* Navigation 2-Column Grid */}
                <View style={styles.moduleSectionHeader}>
                    <Text style={[styles.sectionTitle, { color: theme.colors.subText }]}>Modules</Text>
                    <Text style={[styles.sectionCaption, { color: theme.colors.subText }]}>{menuItems.length} available</Text>
                </View>
                <FlatList
                    data={menuItems}
                    keyExtractor={(item) => item.id}
                    scrollEnabled={false}
                    numColumns={2}
                    columnWrapperStyle={styles.gridRowWrapper}
                    renderItem={({ item }) => (
                        <TouchableOpacity
                            style={[styles.menuGridCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.accent }]}
                            onPress={() => (item.isChatbot ? setChatbotVisible(true) : navigation.navigate(item.id))}
                            activeOpacity={0.8}
                        >
                            <View style={[styles.menuAccentBar, { backgroundColor: item.badgeColor || theme.colors.accent }]} />

                            {/* Glowing Icon Wrapper */}
                            <View style={styles.iconBadgeRow}>
                                <View style={[styles.menuIconBg, { backgroundColor: theme.colors.primary + '14' }]}>
                                    <Icon name={item.icon} color={theme.colors.primary} size={30} />
                                </View>
                                {item.badge && (
                                    <View style={[styles.badge, { backgroundColor: item.badgeColor || theme.colors.primary }]}>
                                        <Text style={styles.badgeText}>{item.badge}</Text>
                                    </View>
                                )}
                            </View>

                            <Text style={[styles.menuTitle, { color: theme.colors.text }]} numberOfLines={1}>{item.title}</Text>
                            <Text style={[styles.menuDesc, { color: theme.colors.subText }]} numberOfLines={2}>{item.desc}</Text>

                            <View style={styles.menuFooterRow}>
                                <Text style={[styles.menuOpenText, { color: theme.colors.primary }]}>Open</Text>
                                <Icon name="arrow-right" color={theme.colors.primary} size={13} />
                            </View>
                        </TouchableOpacity>
                    )}
                    contentContainerStyle={styles.listContainer}
                />
            </ScrollView>

            {/* 🤖 Floating AI Chatbot Action Button */}
            <TouchableOpacity
                style={[styles.floatingAiBtn, { backgroundColor: theme.colors.primary }]}
                onPress={() => setChatbotVisible(true)}
                activeOpacity={0.85}
            >
                <Icon name="chat" color="#FFFFFF" size={24} />
                <View style={styles.floatingAiDot} />
            </TouchableOpacity>

            {/* AI Chatbot Modal */}
            <ChatbotModal
                visible={chatbotVisible}
                onClose={() => setChatbotVisible(false)}
                user={user}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingTop: 52,
        paddingBottom: 18,
        borderBottomLeftRadius: 22,
        borderBottomRightRadius: 22,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 6,
        overflow: 'hidden',
    },

    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 1,
    },
    avatarBadge: {
        width: 42,
        height: 42,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
        shadowColor: '#4F46E5',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.28,
        shadowRadius: 8,
        elevation: 4,
    },
    avatarText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    headerTextWrap: {
        flexShrink: 1,
    },
    welcome: {
        fontSize: 11.5,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 1.0,
    },
    name: {
        fontSize: 19,
        fontWeight: '800',
        marginTop: 2,
    },
    headerActions: {
        flexDirection: 'row',
    },
    actionBtn: {
        width: 40,
        height: 40,
        borderRadius: 13,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 10,
    },
    scrollContent: {
        paddingBottom: 80,
    },
    kpiContainer: {
        marginTop: 22,
    },
    kpiSectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        marginHorizontal: 20,
        marginBottom: 12,
    },
    sectionCaption: {
        fontSize: 11.5,
        fontWeight: '500',
    },
    kpiScroll: {
        paddingLeft: 20,
        paddingRight: 10,
    },
    kpiCard: {
        width: 160,
        borderRadius: 20,
        borderWidth: 1,
        padding: 16,
        paddingTop: 18,
        marginRight: 12,
        overflow: 'hidden',
    },
    kpiAccentStrip: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 3,
    },
    kpiHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
    },
    kpiTitle: {
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        flexShrink: 1,
        marginRight: 6,
    },
    kpiIconWrapper: {
        width: 30,
        height: 30,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    kpiValue: {
        fontSize: 24,
        fontWeight: '800',
        letterSpacing: 0.2,
    },
    kpiSubRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 6,
    },
    kpiSubDot: {
        width: 5,
        height: 5,
        borderRadius: 2.5,
        marginRight: 6,
    },
    kpiSub: {
        fontSize: 11,
        fontWeight: '500',
        flexShrink: 1,
    },
    quickOpsContainer: {
        paddingHorizontal: 20,
        marginTop: 24,
        marginBottom: 16,
    },
    sectionTitle: {
        fontSize: 12,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 1.0,
    },
    quickOpsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    quickOpBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 14,
        borderRadius: 16,
        borderWidth: 1,
        marginHorizontal: 4,
    },
    quickOpText: {
        marginLeft: 8,
        fontWeight: '700',
        fontSize: 13,
    },
    moduleSectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        marginHorizontal: 20,
        marginTop: 26,
    },
    listContainer: {
        paddingHorizontal: 16,
        marginTop: 12,
    },
    gridRowWrapper: {
        justifyContent: 'space-between',
        paddingHorizontal: 4,
    },
    menuGridCard: {
        width: '48%',
        borderRadius: 22,
        borderWidth: 1,
        padding: 16,
        paddingTop: 18,
        marginBottom: 12,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.04,
        shadowRadius: 10,
        elevation: 3,
    },
    menuAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: 1,
        bottom: 0,
        opacity: 0.6,
    },
    iconBadgeRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 14,
    },
    menuIconBg: {
        width: 44,
        height: 44,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
    },
    menuTitle: {
        fontSize: 14,
        fontWeight: '800',
        marginBottom: 4,
    },
    menuDesc: {
        fontSize: 11,
        fontWeight: '500',
        lineHeight: 15,
    },
    menuFooterRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 12,
    },
    menuOpenText: {
        fontSize: 11.5,
        fontWeight: '700',
        marginRight: 4,
    },
    badge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
    },
    badgeText: {
        color: '#FFFFFF',
        fontSize: 9,
        fontWeight: '900',
        textTransform: 'uppercase',
    },
    floatingAiBtn: {
        position: 'absolute',
        bottom: 24,
        right: 20,
        width: 58,
        height: 58,
        borderRadius: 29,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 8,
    },
    floatingAiDot: {
        position: 'absolute',
        top: 12,
        right: 14,
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#10B981',
        borderWidth: 1.5,
        borderColor: '#FFFFFF',
    },
});

export default DashboardScreen;