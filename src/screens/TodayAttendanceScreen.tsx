import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    TextInput,
    ScrollView,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { useAppTheme } from '../core/theme/theme';
import { useNavigation } from '@react-navigation/native';
import Icon from '../components/ui/AppIcon';
import { DailyAttendanceRecord } from '../api/types';
import { useAppSelector } from '../state/hooks';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';
import { ApplicationRecord, getAllStoredApplications, getPermissionStatusForDate } from '../libs/storage/leavePermissionStorage';

export const TodayAttendanceScreen = () => {
    const { theme } = useAppTheme();
    const navigation = useNavigation<any>();
    const goBack = () => navigation.goBack();
    const navigate = (screen: string) => navigation.navigate(screen);

    const user = useAppSelector((state) => state.auth.user);
    const [search, setSearch] = useState('');
    const [activeFilter, setActiveFilter] = useState<'ALL' | 'PRESENT' | 'LATE' | 'EARLY-EXIT' | 'ABSENT'>('PRESENT');

    const [dailyRecords, setDailyRecords] = useState<DailyAttendanceRecord[]>([]);
    const [storedApplications, setStoredApplications] = useState<ApplicationRecord[]>([]);
    const [loading, setLoading] = useState(false);

    const fetchAttendance = async () => {
        const reportPersonId = user?.EmployeeCode || user?.EmployeeId || user?.id;
        if (!reportPersonId) {
            console.warn('No reporting person ID available');
            return;
        }

        setLoading(true);
        try {
            // Load stored permissions
            const apps = await getAllStoredApplications();
            setStoredApplications(apps);

            const todayStr = new Date().toISOString().split('T')[0];
            const response = await apiClient.get(`${ENDPOINTS.GET_SUBORDINATES_ATTENDANCE}?reportPersonId=${reportPersonId}&date=${todayStr}`);

            const resData = response.data;
            if (resData.success && Array.isArray(resData.data)) {
                setDailyRecords(resData.data);
            } else {
                Alert.alert('Error', resData.message || 'Failed to retrieve attendance logs');
            }
        } catch (error: any) {
            console.error('Fetch subordinates attendance error:', error);
            const errorMsg = error.response?.data?.detail?.message ||
                error.response?.data?.detail ||
                error.message ||
                'Failed to fetch attendance logs from server';
            Alert.alert('Network Error', errorMsg);

            setDailyRecords([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAttendance();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    const totalEmployees = dailyRecords.filter(r => r.status !== 'Weekly-Off').length;
    const presentCount = dailyRecords.filter(r => r.status !== 'Absent' && r.status !== 'Weekly-Off' && r.status !== 'On-Leave').length;
    const absentCount = dailyRecords.filter(r => r.status === 'Absent').length;
    const lateCount = dailyRecords.filter(r => r.isLate).length;
    const earlyCount = dailyRecords.filter(r => r.isEarlyExit).length;

    const attendanceRate = totalEmployees > 0 ? Math.round((presentCount / totalEmployees) * 100) : 0;

    const filteredRecords = dailyRecords.filter((rec) => {
        const matchesSearch = rec.employeeName.toLowerCase().includes(search.toLowerCase()) ||
            rec.employeeId.toLowerCase().includes(search.toLowerCase());

        if (!matchesSearch) return false;

        if (activeFilter === 'ALL') return true;
        if (activeFilter === 'PRESENT') return rec.status !== 'Absent' && rec.status !== 'Weekly-Off';
        if (activeFilter === 'LATE') return rec.isLate;
        if (activeFilter === 'EARLY-EXIT') return rec.isEarlyExit;
        if (activeFilter === 'ABSENT') return rec.status === 'Absent';
        return true;
    });

    const formatTimeString = (isoString: string | null) => {
        if (!isoString) return '--:--';
        try {
            const date = new Date(isoString);
            return date.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
            });
        } catch {
            return '--:--';
        }
    };

    const getStatusColor = (status: DailyAttendanceRecord['status'], isLate: boolean, isEarly: boolean, permStatus?: any) => {
        if (status === 'Absent') return theme.colors.error;
        if (status === 'Weekly-Off') return theme.colors.subText;
        if (status === 'On-Leave') return theme.colors.info;
        if (isLate) {
            if (permStatus?.hasPermission && permStatus.status === 'Approved') return '#10B981';
            return theme.colors.warning;
        }
        if (isEarly) return theme.colors.info;
        return theme.colors.success;
    };

    const getStatusText = (rec: DailyAttendanceRecord, permStatus?: any) => {
        if (rec.status === 'Absent') return 'Absent';
        if (rec.status === 'Weekly-Off') return 'Weekly Off';
        if (rec.status === 'On-Leave') return 'On Leave';
        if (rec.isLate) {
            if (permStatus?.hasPermission && permStatus.status === 'Approved') return 'Late (Permitted)';
            if (permStatus?.hasPermission && permStatus.status === 'Pending') return 'Late (Perm Applied)';
            if (rec.isEarlyExit) return 'Late & Early';
            return 'Late Entry';
        }
        if (rec.isEarlyExit) return 'Early Exit';
        return 'Present';
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header */}
            <View style={[styles.header, { backgroundColor: theme.colors.primary }]}>
                <TouchableOpacity style={styles.backBtn} onPress={goBack} activeOpacity={0.7}>
                    <Icon name="back" color="#FFFFFF" size={20} />
                </TouchableOpacity>
                <View style={styles.headerTitleWrap}>
                    <Text style={styles.title}>Today's Attendance</Text>
                    <View style={styles.headerSubRow}>
                        <View style={[styles.headerDot, { backgroundColor: theme.colors.accent }]} />
                        <Text style={[styles.headerSub, { color: theme.colors.accent }]}>{attendanceRate}% attendance rate</Text>
                    </View>
                </View>
                <View style={{ width: 40 }} />
            </View>

            {loading && dailyRecords.length === 0 ? (
                <View style={styles.loadingWrapper}>
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                    <Text style={[styles.loadingText, { color: theme.colors.subText }]}>Loading logs...</Text>
                </View>
            ) : (
                <FlatList
                    data={filteredRecords}
                    keyExtractor={(item) => item.employeeId}
                    refreshing={loading}
                    onRefresh={fetchAttendance}
                    ListHeaderComponent={
                        <View>
                            {/* Summary Card */}
                            <View style={[styles.dialCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                <View style={[styles.dialAccentStrip, { backgroundColor: theme.colors.primary }]} />
                                <View style={styles.dialRow}>
                                    <View style={styles.dialLeft}>
                                        <View style={[styles.dialRing, { borderColor: theme.colors.primary + '22' }]}>
                                            <Text style={[styles.dialText, { color: theme.colors.primary }]}>{attendanceRate}%</Text>
                                        </View>
                                        <Text style={[styles.dialLabel, { color: theme.colors.subText }]}>Attendance Rate</Text>
                                    </View>
                                    <View style={[styles.dividerVertical, { backgroundColor: theme.colors.border }]} />
                                    <View style={styles.dialRight}>
                                        <View style={styles.statLine}>
                                            <View style={styles.statLabelRow}>
                                                <View style={[styles.statDot, { backgroundColor: theme.colors.text }]} />
                                                <Text style={[styles.statLabel, { color: theme.colors.subText }]}>Active Staff</Text>
                                            </View>
                                            <Text style={[styles.statVal, { color: theme.colors.text }]}>{totalEmployees}</Text>
                                        </View>
                                        <View style={styles.statLine}>
                                            <View style={styles.statLabelRow}>
                                                <View style={[styles.statDot, { backgroundColor: theme.colors.success }]} />
                                                <Text style={[styles.statLabel, { color: theme.colors.subText }]}>Present Logs</Text>
                                            </View>
                                            <Text style={[styles.statVal, { color: theme.colors.success }]}>{presentCount}</Text>
                                        </View>
                                        <View style={styles.statLine}>
                                            <View style={styles.statLabelRow}>
                                                <View style={[styles.statDot, { backgroundColor: theme.colors.error }]} />
                                                <Text style={[styles.statLabel, { color: theme.colors.subText }]}>Absent Staff</Text>
                                            </View>
                                            <Text style={[styles.statVal, { color: theme.colors.error }]}>{absentCount}</Text>
                                        </View>
                                    </View>
                                </View>
                            </View>

                            {/* Quick Action Navigation Grid */}
                            <View style={styles.metricGrid}>
                                <TouchableOpacity
                                    style={[styles.metricCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                                    onPress={() => navigate('LateComingReport')}
                                    activeOpacity={0.8}
                                >
                                    <View style={[styles.metricAccentBar, { backgroundColor: theme.colors.warning }]} />
                                    <Text style={[styles.metricVal, { color: theme.colors.warning }]}>{lateCount}</Text>
                                    <Text style={[styles.metricLabelText, { color: theme.colors.subText }]}>Late Entry</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.metricCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                                    onPress={() => navigate('EarlyExitReport')}
                                    activeOpacity={0.8}
                                >
                                    <View style={[styles.metricAccentBar, { backgroundColor: theme.colors.info }]} />
                                    <Text style={[styles.metricVal, { color: theme.colors.info }]}>{earlyCount}</Text>
                                    <Text style={[styles.metricLabelText, { color: theme.colors.subText }]}>Early Exit</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.metricCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                                    onPress={() => navigate('AbsentReport')}
                                    activeOpacity={0.8}
                                >
                                    <View style={[styles.metricAccentBar, { backgroundColor: theme.colors.error }]} />
                                    <Text style={[styles.metricVal, { color: theme.colors.error }]}>{absentCount}</Text>
                                    <Text style={[styles.metricLabelText, { color: theme.colors.subText }]}>Absent List</Text>
                                </TouchableOpacity>
                            </View>

                            {/* Search Filter Panel */}
                            <View style={styles.searchSection}>
                                <View style={[styles.searchBar, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                    <Icon name="search" color={theme.colors.subText} size={16} />
                                    <TextInput
                                        placeholder="Search Employee logs..."
                                        placeholderTextColor={theme.colors.subText}
                                        value={search}
                                        onChangeText={setSearch}
                                        style={[styles.searchInput, { color: theme.colors.text }]}
                                    />
                                    {search !== '' && (
                                        <TouchableOpacity onPress={() => setSearch('')}>
                                            <Icon name="close" color={theme.colors.subText} size={16} />
                                        </TouchableOpacity>
                                    )}
                                </View>

                                {/* Status Filter Tabs with Count Badges */}
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={{ paddingRight: 16 }}>
                                    {[
                                        { key: 'PRESENT', label: 'Present', count: presentCount },
                                        { key: 'LATE', label: 'Late', count: lateCount },
                                        { key: 'EARLY-EXIT', label: 'Early Exit', count: earlyCount },
                                        { key: 'ABSENT', label: 'Absent', count: absentCount },
                                    ].map((tab) => {
                                        const isSelected = activeFilter === tab.key;
                                        return (
                                            <TouchableOpacity
                                                key={tab.key}
                                                style={[
                                                    styles.tab,
                                                    {
                                                        backgroundColor: isSelected ? theme.colors.primary : theme.colors.card,
                                                        borderColor: isSelected ? theme.colors.primary : theme.colors.border,
                                                    },
                                                ]}
                                                onPress={() => setActiveFilter(tab.key as any)}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={[styles.tabText, { color: isSelected ? '#FFFFFF' : theme.colors.text }]}>
                                                    {tab.label}
                                                </Text>
                                                <View style={[
                                                    styles.tabCountPill,
                                                    { backgroundColor: isSelected ? 'rgba(255,255,255,0.25)' : theme.colors.background }
                                                ]}>
                                                    <Text style={[styles.tabCountText, { color: isSelected ? '#FFFFFF' : theme.colors.subText }]}>
                                                        {tab.count}
                                                    </Text>
                                                </View>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            </View>

                            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Check Log History</Text>
                        </View>
                    }
                    renderItem={({ item }) => {
                        const nameInitials = item.employeeName
                            .split(' ')
                            .map((n: string) => n[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase();

                        const isAbsent = item.status === 'Absent';
                        const isWeeklyOff = item.status === 'Weekly-Off';
                        const isLeave = item.status === 'On-Leave';
                        const todayStr = new Date().toISOString().split('T')[0];
                        const permStatus = getPermissionStatusForDate(storedApplications, item.employeeId, item.date || todayStr);
                        const statusBg = getStatusColor(item.status, item.isLate, item.isEarlyExit, permStatus);

                        return (
                            <View style={[styles.punchItem, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                <View style={[styles.badgeIndicator, { backgroundColor: statusBg }]} />

                                <View style={styles.punchDetails}>
                                    <View style={styles.detailsRow}>
                                        <View style={[styles.avatar, { backgroundColor: theme.colors.primary + '14', borderColor: theme.colors.primary + '2A' }]}>
                                            <Text style={[styles.avatarText, { color: theme.colors.primary }]}>
                                                {nameInitials}
                                            </Text>
                                        </View>
                                        <View style={styles.nameMeta}>
                                            <Text style={[styles.empNameText, { color: theme.colors.text }]} numberOfLines={1}>{item.employeeName}</Text>
                                            <Text style={[styles.empIdText, { color: theme.colors.subText }]} numberOfLines={1}>{item.employeeId} • {item.department}</Text>
                                        </View>
                                        <View style={styles.timeMeta}>
                                            <View style={[
                                                styles.statusIndicatorBadge,
                                                { backgroundColor: statusBg + '15' }
                                            ]}>
                                                <View style={[styles.statusDot, { backgroundColor: statusBg }]} />
                                                <Text style={[
                                                    styles.statusIndicatorText,
                                                    { color: statusBg }
                                                ]}>
                                                    {getStatusText(item, permStatus)}
                                                </Text>
                                            </View>
                                        </View>
                                    </View>

                                    {(!isAbsent && !isWeeklyOff && !isLeave) && (
                                        <>
                                            <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
                                            <View style={styles.timeRow}>
                                                <View style={[styles.timeCell, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}>
                                                    <Text style={[styles.timeLabel, { color: theme.colors.subText }]}>First IN</Text>
                                                    <Text style={[styles.timeVal, { color: theme.colors.text }]}>
                                                        {formatTimeString(item.firstIn)}
                                                    </Text>
                                                </View>
                                                <View style={[styles.timeCell, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}>
                                                    <Text style={[styles.timeLabel, { color: theme.colors.subText }]}>Last OUT</Text>
                                                    <Text style={[styles.timeVal, { color: theme.colors.text }]}>
                                                        {formatTimeString(item.lastOut)}
                                                    </Text>
                                                </View>
                                                <View style={[styles.timeCell, { backgroundColor: theme.colors.primary + '0D', borderColor: theme.colors.primary + '22' }]}>
                                                    <Text style={[styles.timeLabel, { color: theme.colors.primary }]}>Hours</Text>
                                                    <Text style={[styles.timeVal, { color: theme.colors.primary }]}>
                                                        {item.totalWorkMinutes > 0
                                                            ? `${Math.floor(item.totalWorkMinutes / 60)}h ${item.totalWorkMinutes % 60}m`
                                                            : '--:--'}
                                                    </Text>
                                                </View>
                                            </View>

                                            {item.isLate && permStatus.hasPermission && (
                                                <View style={[
                                                    styles.todayPermBadge,
                                                    {
                                                        backgroundColor: permStatus.status === 'Approved' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                                                        borderColor: permStatus.status === 'Approved' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)',
                                                    }
                                                ]}>
                                                    <Icon
                                                        name={permStatus.status === 'Approved' ? 'checkmark' : 'alert'}
                                                        color={permStatus.status === 'Approved' ? '#10B981' : '#F59E0B'}
                                                        size={12}
                                                    />
                                                    <Text style={{
                                                        fontSize: 11,
                                                        fontWeight: '700',
                                                        color: permStatus.status === 'Approved' ? '#10B981' : '#F59E0B',
                                                        marginLeft: 6
                                                    }}>
                                                        {permStatus.status === 'Approved'
                                                            ? `Permission Approved: Late punch waived (${permStatus.record?.duration || '1 hr'})`
                                                            : `Late Waiver Applied • Pending Supervisor Review`}
                                                    </Text>
                                                </View>
                                            )}
                                        </>
                                    )}
                                </View>
                            </View>
                        );
                    }}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <View style={[styles.emptyIconWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                                <Icon name="search" color={theme.colors.primary} size={24} />
                            </View>
                            <Text style={[styles.emptyText, { color: theme.colors.text }]}>No records match the filter</Text>
                        </View>
                    }
                    contentContainerStyle={styles.listContent}
                />
            )}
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
        paddingHorizontal: 16,
        paddingTop: 52,
        paddingBottom: 22,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 12,
        elevation: 6,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255, 255, 255, 0.15)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitleWrap: {
        alignItems: 'center',
    },
    title: {
        fontSize: 18,
        fontWeight: '800',
        color: '#FFFFFF',
        letterSpacing: 0.5,
    },
    headerSubRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 5,
        gap: 5,
    },
    headerDot: {
        width: 5,
        height: 5,
        borderRadius: 2.5,
    },
    headerSub: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    listContent: {
        paddingHorizontal: 16,
        paddingBottom: 40,
    },
    dialCard: {
        borderRadius: 24,
        borderWidth: 1,
        padding: 20,
        paddingTop: 22,
        marginTop: 20,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.03,
        shadowRadius: 10,
        elevation: 2,
    },
    dialAccentStrip: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 3,
    },
    dialRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    dialLeft: {
        flex: 1.2,
        alignItems: 'center',
    },
    dialRing: {
        width: 78,
        height: 78,
        borderRadius: 39,
        borderWidth: 4,
        justifyContent: 'center',
        alignItems: 'center',
    },
    dialText: {
        fontSize: 20,
        fontWeight: '900',
    },
    dialLabel: {
        fontSize: 11,
        fontWeight: '700',
        marginTop: 8,
    },
    dividerVertical: {
        width: 1,
        height: 78,
        marginHorizontal: 16,
    },
    dialRight: {
        flex: 1.5,
    },
    statLine: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginVertical: 5,
    },
    statLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    statDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    statLabel: {
        fontSize: 12,
        fontWeight: '600',
    },
    statVal: {
        fontSize: 13,
        fontWeight: '800',
    },
    metricGrid: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 16,
    },
    metricCard: {
        flex: 1,
        borderRadius: 16,
        borderWidth: 1,
        padding: 12,
        paddingTop: 14,
        alignItems: 'center',
        marginHorizontal: 4,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.02,
        shadowRadius: 4,
        elevation: 1.5,
    },
    metricAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 3.5,
    },
    metricVal: {
        fontSize: 20,
        fontWeight: '800',
    },
    metricLabelText: {
        fontSize: 10,
        fontWeight: '700',
        marginTop: 4,
    },
    searchSection: {
        marginTop: 24,
    },
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        borderRadius: 16,
        borderWidth: 1,
        height: 50,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.02,
        shadowRadius: 4,
        elevation: 1,
    },
    searchInput: {
        flex: 1,
        marginLeft: 10,
        fontSize: 14,
        fontWeight: '600',
    },
    tabsScroll: {
        marginTop: 12,
        marginBottom: 20,
        flexDirection: 'row',
    },
    tab: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 12,
        borderWidth: 1,
        marginRight: 8,
        height: 36,
        gap: 6,
    },
    tabText: {
        fontSize: 12,
        fontWeight: '700',
    },
    tabCountPill: {
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        paddingHorizontal: 4,
        justifyContent: 'center',
        alignItems: 'center',
    },
    tabCountText: {
        fontSize: 10,
        fontWeight: '800',
    },
    sectionTitle: {
        fontSize: 13,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: 12,
    },
    punchItem: {
        flexDirection: 'row',
        borderRadius: 20,
        borderWidth: 1,
        marginBottom: 12,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.03,
        shadowRadius: 3,
        elevation: 1,
    },
    badgeIndicator: {
        width: 4,
    },
    punchDetails: {
        flex: 1,
        padding: 14,
    },
    detailsRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarText: {
        fontSize: 13,
        fontWeight: '800',
    },
    nameMeta: {
        flex: 1,
        marginLeft: 12,
    },
    empNameText: {
        fontSize: 14,
        fontWeight: '800',
    },
    empIdText: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 1,
    },
    timeMeta: {
        alignItems: 'flex-end',
        justifyContent: 'center',
    },
    statusIndicatorBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    statusDot: {
        width: 5,
        height: 5,
        borderRadius: 2.5,
    },
    statusIndicatorText: {
        fontSize: 9,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 0.3,
    },
    divider: {
        height: 1,
        marginVertical: 12,
        opacity: 0.6,
    },
    timeRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 6,
    },
    timeCell: {
        flex: 1,
        borderRadius: 12,
        borderWidth: 0.5,
        paddingHorizontal: 8,
        paddingVertical: 6,
        alignItems: 'center',
    },
    timeLabel: {
        fontSize: 8,
        fontWeight: '700',
        textTransform: 'uppercase',
    },
    timeVal: {
        fontSize: 11,
        fontWeight: '800',
        marginTop: 2,
    },
    todayPermBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 10,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 10,
        borderWidth: 1,
    },
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: 40,
    },
    emptyIconWrap: {
        width: 56,
        height: 56,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    emptyText: {
        fontSize: 13,
        fontWeight: '600',
    },
    loadingWrapper: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 60,
    },
    loadingText: {
        fontSize: 14,
        fontWeight: '600',
        marginTop: 12,
    },
});

export default TodayAttendanceScreen;