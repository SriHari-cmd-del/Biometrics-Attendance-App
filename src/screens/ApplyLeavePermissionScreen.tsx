import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    TextInput,
    Alert,
    ActivityIndicator,
    Modal,
    RefreshControl,
} from 'react-native';
import { useAppTheme } from '../core/theme/theme';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from '../components/ui/AppIcon';
import { useAppSelector } from '../state/hooks';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';
import {
    ApplicationRecord,
    DEFAULT_LEAVE_BALANCES,
    DEFAULT_PERMISSION_MAX_HOURS,
    LeaveBalance,
    PermissionPolicy,
    calculateMonthlyPermissionPolicy,
    getAllStoredApplications,
    saveApplication,
    updateApplicationStatus,
} from '../libs/storage/leavePermissionStorage';

type TabType = 'LEAVE' | 'PERMISSION' | 'HISTORY' | 'APPROVALS';

export const ApplyLeavePermissionScreen: React.FC = () => {
    const { theme } = useAppTheme();
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const user = useAppSelector((state) => state.auth.user);

    const initialTabParam = (route.params?.initialTab as TabType) || 'LEAVE';
    const [activeTab, setActiveTab] = useState<TabType>(initialTabParam);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Leave Balances: 1 Casual Leave (CL) per month (12 days/yr)
    const [leaveBalances, setLeaveBalances] = useState<LeaveBalance[]>(DEFAULT_LEAVE_BALANCES);

    // Permission Policy: Strictly 2.0 hours only per month
    const [permissionPolicy, setPermissionPolicy] = useState<PermissionPolicy>({
        maxMonthlyHours: 2.0,
        usedHoursThisMonth: 0.0,
        remainingHours: 2.0,
    });

    // Form: Apply Leave
    const todayISO = new Date().toISOString().split('T')[0];
    const [selectedLeaveType, setSelectedLeaveType] = useState('Casual Leave (CL)');
    const [leaveFromDate, setLeaveFromDate] = useState(todayISO);
    const [leaveToDate, setLeaveToDate] = useState(todayISO);
    const [isHalfDay, setIsHalfDay] = useState(false);
    const [leaveSession, setLeaveSession] = useState<'Forenoon (FN)' | 'Afternoon (AN)'>('Forenoon (FN)');
    const [leaveReason, setLeaveReason] = useState('');
    const [submittingLeave, setSubmittingLeave] = useState(false);

    // Form: Apply Permission (Strictly 2.0 hrs/month limit)
    const [selectedPermType, setSelectedPermType] = useState(
        route.params?.permissionType || 'Late Coming Permission'
    );
    const [permDate, setPermDate] = useState(route.params?.date || todayISO);
    const [permFromTime, setPermFromTime] = useState(route.params?.fromTime || '09:40 AM');
    const [permToTime, setPermToTime] = useState(route.params?.toTime || '10:40 AM');
    const [permDurationHours, setPermDurationHours] = useState(route.params?.durationHours || 1.0);
    const [permReason, setPermReason] = useState(
        route.params?.reason || ''
    );
    const [submittingPerm, setSubmittingPerm] = useState(false);

    // History & Approvals
    const [myHistory, setMyHistory] = useState<ApplicationRecord[]>([]);
    const [teamRequests, setTeamRequests] = useState<ApplicationRecord[]>([]);
    const [historyFilter, setHistoryFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'LATE'>('ALL');
    const [approvalFilter, setApprovalFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');

    // Reject Modal
    const [rejectModalVisible, setRejectModalVisible] = useState(false);
    const [selectedReqForReject, setSelectedReqForReject] = useState<ApplicationRecord | null>(null);
    const [rejectRemarks, setRejectRemarks] = useState('');
    const [actionLoading, setActionLoading] = useState(false);

    // Load initial data and enforce 2.0 hrs/month policy calculation
    const loadAllData = async () => {
        setLoading(true);
        const empCode = user?.EmployeeCode || user?.EmployeeId || user?.id || '1001';
        const currentMonth = new Date().toISOString().substring(0, 7);

        // Fetch stored applications
        const storedApps = await getAllStoredApplications();

        // Enforce 2.0 hrs monthly limit
        const calculatedPolicy = calculateMonthlyPermissionPolicy(storedApps, String(empCode), currentMonth);
        setPermissionPolicy({
            maxMonthlyHours: 2.0, // Strictly 2.0 hrs only
            usedHoursThisMonth: calculatedPolicy.usedHoursThisMonth,
            remainingHours: Math.max(0, Math.round((2.0 - calculatedPolicy.usedHoursThisMonth) * 10) / 10),
        });

        // Filter for my history vs team requests
        const myRecords = storedApps.filter((r) => r.employeeCode === String(empCode));
        setMyHistory(myRecords);

        const teamRecords = storedApps.filter((r) => r.reportPersonId === String(empCode) || r.employeeCode !== String(empCode));
        setTeamRequests(teamRecords);

        // Try syncing with API if available
        try {
            const res = await apiClient.get(`${ENDPOINTS.LEAVE_TYPES_AND_BALANCES}?employee_code=${empCode}`);
            if (res.data?.success) {
                if (res.data.leaveTypes && Array.isArray(res.data.leaveTypes)) {
                    // Ensure CL is 1 day/month (12 days/yr)
                    const updatedBalances = res.data.leaveTypes.map((lb: LeaveBalance) => {
                        if (lb.code === 'CL') {
                            return { ...lb, totalQuota: 12, desc: '1 day per month (12 days/yr)' };
                        }
                        return lb;
                    });
                    setLeaveBalances(updatedBalances);
                }
            }
        } catch (e) {
            console.log('Using local leave balances');
        }

        try {
            const histRes = await apiClient.get(`${ENDPOINTS.LEAVE_HISTORY}/${empCode}`);
            if (histRes.data?.success && Array.isArray(histRes.data.data)) {
                setMyHistory((prev) => {
                    const combined = [...histRes.data.data];
                    prev.forEach((p) => {
                        if (!combined.some((c) => c.id === p.id)) combined.unshift(p);
                    });
                    return combined;
                });
            }
        } catch (e) {
            console.log('Using local history');
        }

        try {
            const teamRes = await apiClient.get(`${ENDPOINTS.LEAVE_SUBORDINATES_REQUESTS}/${empCode}`);
            if (teamRes.data?.success && Array.isArray(teamRes.data.data)) {
                setTeamRequests((prev) => {
                    const combined = [...teamRes.data.data];
                    prev.forEach((p) => {
                        if (!combined.some((c) => c.id === p.id)) combined.unshift(p);
                    });
                    return combined;
                });
            }
        } catch (e) {
            console.log('Using local team requests');
        }

        setLoading(false);
    };

    useEffect(() => {
        loadAllData();
    }, [user]);

    const onRefresh = async () => {
        setRefreshing(true);
        await loadAllData();
        setRefreshing(false);
    };

    // Calculate Leave Duration
    const getCalculatedLeaveDuration = () => {
        if (isHalfDay) return '0.5 Day (' + (leaveSession === 'Forenoon (FN)' ? 'FN' : 'AN') + ')';
        try {
            const d1 = new Date(leaveFromDate);
            const d2 = new Date(leaveToDate);
            const diffTime = Math.abs(d2.getTime() - d1.getTime());
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
            return isNaN(diffDays) ? '1 Day' : `${diffDays} Day${diffDays > 1 ? 's' : ''}`;
        } catch {
            return '1 Day';
        }
    };

    // Quick Date Helpers
    const setQuickLeaveDate = (daysFromToday: number, durationDays: number = 1) => {
        const d = new Date();
        d.setDate(d.getDate() + daysFromToday);
        const start = d.toISOString().split('T')[0];
        setLeaveFromDate(start);

        const endD = new Date(d);
        endD.setDate(endD.getDate() + (durationDays - 1));
        setLeaveToDate(endD.toISOString().split('T')[0]);
    };

    // Submit Leave
    const handleApplyLeave = async () => {
        if (!leaveReason.trim()) {
            Alert.alert('Reason Required', 'Please enter a brief reason for your leave request.');
            return;
        }

        const empCode = user?.EmployeeCode || user?.EmployeeId || user?.id || '1001';
        const empName = user?.EmployeeName || user?.name || 'Employee';
        const durationText = getCalculatedLeaveDuration();

        setSubmittingLeave(true);
        try {
            const newRecord: ApplicationRecord = {
                id: `LV-${Date.now().toString().slice(-6)}`,
                type: 'Leave',
                employeeCode: String(empCode),
                employeeName: empName,
                department: user?.Department || 'General',
                reportPersonId: user?.ReportPersonId ? String(user?.ReportPersonId) : '1014',
                leaveType: selectedLeaveType,
                fromDate: leaveFromDate,
                toDate: isHalfDay ? leaveFromDate : leaveToDate,
                isHalfDay: isHalfDay,
                session: isHalfDay ? leaveSession : 'Full Day',
                duration: durationText,
                reason: leaveReason.trim(),
                status: 'Pending',
                appliedOn: new Date().toISOString(),
            };

            await saveApplication(newRecord);

            try {
                await apiClient.post(ENDPOINTS.LEAVE_APPLY, newRecord);
            } catch (apiErr) {
                console.log('Saved locally, API sync pending:', apiErr);
            }

            Alert.alert(
                'Leave Application Submitted',
                `Your ${selectedLeaveType} request for ${durationText} has been submitted for manager approval.`
            );
            setLeaveReason('');
            await loadAllData();
            setActiveTab('HISTORY');
        } catch (error: any) {
            console.error('Apply leave error:', error);
            Alert.alert('Submission Error', error.message || 'Failed to submit leave request.');
        } finally {
            setSubmittingLeave(false);
        }
    };

    // Submit Permission (Enforce strictly 2.0 hours per month limit)
    const handleApplyPermission = async () => {
        if (!permReason.trim()) {
            Alert.alert('Reason Required', 'Please enter a brief reason for your permission request.');
            return;
        }

        // Validate 2.0 hours monthly quota
        if (permDurationHours > permissionPolicy.remainingHours) {
            Alert.alert(
                'Exceeds Monthly 2-Hour Quota',
                `Monthly permission allowance is 2.0 hours only. You requested ${permDurationHours} hrs, but you only have ${permissionPolicy.remainingHours} hrs remaining for this month.`
            );
            return;
        }

        if (permDurationHours > 2.0) {
            Alert.alert(
                'Quota Limit',
                'Maximum allowed permission is 2.0 hours per month.'
            );
            return;
        }

        const empCode = user?.EmployeeCode || user?.EmployeeId || user?.id || '1001';
        const empName = user?.EmployeeName || user?.name || 'Employee';
        const isLateWaiver = selectedPermType === 'Late Coming Permission';

        setSubmittingPerm(true);
        try {
            const newRecord: ApplicationRecord = {
                id: `PM-${Date.now().toString().slice(-6)}`,
                type: 'Permission',
                employeeCode: String(empCode),
                employeeName: empName,
                department: user?.Department || 'General',
                reportPersonId: user?.ReportPersonId ? String(user?.ReportPersonId) : '1014',
                permissionType: selectedPermType,
                date: permDate,
                fromTime: permFromTime,
                toTime: permToTime,
                durationHours: permDurationHours,
                duration: `${permDurationHours} Hour${permDurationHours > 1 ? 's' : ''}`,
                reason: permReason.trim(),
                status: 'Pending',
                appliedOn: new Date().toISOString(),
                isLateWaiver: isLateWaiver,
            };

            await saveApplication(newRecord);

            try {
                await apiClient.post(ENDPOINTS.PERMISSION_APPLY, newRecord);
            } catch (apiErr) {
                console.log('Saved locally, API sync pending:', apiErr);
            }

            Alert.alert(
                'Permission Request Submitted',
                isLateWaiver
                    ? `Your Late Coming Permission for ${permDate} (${permDurationHours} hrs) has been submitted. Upon supervisor approval, your biometric late punch will be excused.`
                    : `Your permission request for ${permDate} (${permDurationHours} hrs) has been submitted successfully.`
            );
            setPermReason('');
            await loadAllData();
            setActiveTab('HISTORY');
        } catch (error: any) {
            console.error('Apply permission error:', error);
            Alert.alert('Submission Error', error.message || 'Failed to submit permission request.');
        } finally {
            setSubmittingPerm(false);
        }
    };

    // Quick Late Waiver setup preset
    const handleSetupLateWaiver = () => {
        setSelectedPermType('Late Coming Permission');
        setPermDate(todayISO);
        setPermFromTime('09:40 AM');
        setPermToTime('10:40 AM');
        setPermDurationHours(1.0);
        setPermReason('Late arrival due to transit delay; request waiver for shift check-in punch');
        setActiveTab('PERMISSION');
    };

    // Approve Request
    const handleApprove = async (appId: string) => {
        Alert.alert('Confirm Approval', 'Are you sure you want to approve this request?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Approve',
                style: 'default',
                onPress: async () => {
                    setActionLoading(true);
                    try {
                        await updateApplicationStatus(appId, 'Approved', 'Approved by supervisor');
                        try {
                            await apiClient.post(ENDPOINTS.LEAVE_APPROVE_REJECT, {
                                applicationId: appId,
                                action: 'Approved',
                                remarks: 'Approved by supervisor',
                                approverCode: user?.EmployeeCode || user?.id,
                            });
                        } catch (e) {
                            console.log('Synced locally');
                        }
                        Alert.alert('Approved', `Application ${appId} has been approved.`);
                        await loadAllData();
                    } catch (err: any) {
                        Alert.alert('Error', err.message || 'Failed to approve request.');
                    } finally {
                        setActionLoading(false);
                    }
                },
            },
        ]);
    };

    // Open Reject Modal
    const handleOpenReject = (req: ApplicationRecord) => {
        setSelectedReqForReject(req);
        setRejectRemarks('');
        setRejectModalVisible(true);
    };

    // Submit Rejection
    const handleConfirmReject = async () => {
        if (!selectedReqForReject) return;
        setActionLoading(true);
        try {
            const remarks = rejectRemarks.trim() || 'Declined due to departmental work exigencies';
            await updateApplicationStatus(selectedReqForReject.id, 'Rejected', remarks);
            try {
                await apiClient.post(ENDPOINTS.LEAVE_APPROVE_REJECT, {
                    applicationId: selectedReqForReject.id,
                    action: 'Rejected',
                    remarks: remarks,
                    approverCode: user?.EmployeeCode || user?.id,
                });
            } catch (e) {
                console.log('Synced locally');
            }
            Alert.alert('Rejected', `Application ${selectedReqForReject.id} has been declined.`);
            setRejectModalVisible(false);
            setSelectedReqForReject(null);
            await loadAllData();
        } catch (err: any) {
            Alert.alert('Error', err.message || 'Failed to reject request.');
        } finally {
            setActionLoading(false);
        }
    };

    const pendingApprovalsCount = teamRequests.filter((r) => r.status === 'Pending').length;

    // Filtered lists
    const filteredHistory = myHistory.filter((item) => {
        if (historyFilter === 'ALL') return true;
        if (historyFilter === 'LATE') {
            return item.type === 'Permission' && (item.permissionType?.includes('Late') || item.isLateWaiver);
        }
        return item.status.toUpperCase() === historyFilter;
    });

    const filteredTeamRequests = teamRequests.filter((item) => {
        if (approvalFilter === 'ALL') return true;
        return item.status.toUpperCase() === approvalFilter;
    });

    const renderStatusBadge = (status: string, isLateWaiver?: boolean) => {
        let bg = 'rgba(245, 158, 11, 0.15)';
        let text = '#F59E0B';
        let iconName = 'alert';
        let label = status;

        if (status === 'Approved') {
            bg = 'rgba(16, 185, 129, 0.15)';
            text = '#10B981';
            iconName = 'checkmark';
            if (isLateWaiver) label = 'Late Waived (Approved)';
        } else if (status === 'Rejected') {
            bg = 'rgba(239, 68, 68, 0.15)';
            text = '#EF4444';
            iconName = 'close';
            if (isLateWaiver) label = 'Late Waiver (Declined)';
        } else {
            if (isLateWaiver) label = 'Late Waiver (Pending)';
        }

        return (
            <View style={[styles.statusBadge, { backgroundColor: bg }]}>
                <Icon name={iconName} color={text} size={12} />
                <Text style={[styles.statusBadgeText, { color: text }]}>{label}</Text>
            </View>
        );
    };

    const statusAccent = (status: string) =>
        status === 'Approved' ? '#10B981' : status === 'Rejected' ? '#EF4444' : '#F59E0B';

    const tabs: { key: TabType; label: string }[] = [
        { key: 'LEAVE', label: 'Apply Leave' },
        { key: 'PERMISSION', label: 'Permission' },
        { key: 'HISTORY', label: `My History (${myHistory.length})` },
        { key: 'APPROVALS', label: 'Team Approvals' },
    ];

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header */}
            <View style={[styles.header, { backgroundColor: theme.colors.primary }]}>
                <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
                    <Icon name="back" color="#FFFFFF" size={22} />
                </TouchableOpacity>
                <View style={styles.headerCenter}>
                    <Text style={styles.headerTitle}>Leave & Permission</Text>
                    <View style={styles.headerSubRow}>
                        <View style={[styles.headerDot, { backgroundColor: theme.colors.accent }]} />
                        <Text style={[styles.headerSub, { color: theme.colors.accent }]}>
                            1 CL/month • 2 hrs/month Permission
                        </Text>
                    </View>
                </View>
                <TouchableOpacity style={styles.syncBtn} onPress={onRefresh} activeOpacity={0.7}>
                    <Icon name="sync" color="#FFFFFF" size={18} />
                </TouchableOpacity>
            </View>

            {/* Segmented Navigation Tabs */}
            <View style={styles.tabsContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsScroll}>
                    {tabs.map((t) => {
                        const active = activeTab === t.key;
                        return (
                            <TouchableOpacity
                                key={t.key}
                                style={[
                                    styles.tabItem,
                                    {
                                        backgroundColor: active ? theme.colors.primary : theme.colors.card,
                                        borderColor: active ? theme.colors.primary : theme.colors.border,
                                    },
                                ]}
                                onPress={() => setActiveTab(t.key)}
                                activeOpacity={0.8}
                            >
                                <Text style={[styles.tabText, { color: active ? '#FFFFFF' : theme.colors.text }]}>
                                    {t.label}
                                </Text>
                                {t.key === 'APPROVALS' && pendingApprovalsCount > 0 && (
                                    <View style={[styles.countBadge, { backgroundColor: theme.colors.warning }]}>
                                        <Text style={styles.countBadgeText}>{pendingApprovalsCount}</Text>
                                    </View>
                                )}
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            <ScrollView
                contentContainerStyle={styles.contentScroll}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.colors.primary]} />}
            >
                {/* TAB 1: APPLY LEAVE */}
                {activeTab === 'LEAVE' && (
                    <View style={styles.tabContent}>
                        {/* Leave Balance Quotas Summary (1 CL per month) */}
                        {/* <Text style={[styles.sectionHeading, { color: theme.colors.subText }]}>Leave Quota Allowance</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.balanceScroll}>
                            {leaveBalances.map((lb) => {
                                const isSelected = selectedLeaveType.includes(lb.code);
                                const pct = lb.totalQuota > 0 ? Math.min(100, (lb.balance / lb.totalQuota) * 100) : 0;
                                return (
                                    <TouchableOpacity
                                        key={lb.code}
                                        style={[
                                            styles.balanceCard,
                                            { backgroundColor: theme.colors.card, borderColor: isSelected ? theme.colors.primary : theme.colors.border },
                                            isSelected && { borderWidth: 2, backgroundColor: theme.colors.primary + '0A' },
                                        ]}
                                        onPress={() => setSelectedLeaveType(lb.name)}
                                        activeOpacity={0.85}
                                    >
                                        <View style={styles.balanceHeader}>
                                            <View style={[styles.balanceCodeWrap, { backgroundColor: theme.colors.primary + '14' }]}>
                                                <Text style={[styles.balanceCode, { color: theme.colors.primary }]}>{lb.code}</Text>
                                            </View>
                                            <View style={[styles.balancePill, { backgroundColor: theme.colors.primary + '18' }]}>
                                                <Text style={[styles.balancePillText, { color: theme.colors.primary }]}>{lb.balance} left</Text>
                                            </View>
                                        </View>
                                        <Text style={[styles.balanceName, { color: theme.colors.text }]} numberOfLines={1}>{lb.name}</Text>
                                        <View style={[styles.balanceTrack, { backgroundColor: theme.colors.border }]}>
                                            <View style={[styles.balanceFill, { width: `${pct}%`, backgroundColor: theme.colors.primary }]} />
                                        </View>
                                        <Text style={[styles.balanceDesc, { color: theme.colors.subText }]}>{lb.desc}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView> */}

                        {/* Leave Application Form */}
                        <View style={[styles.formCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                            <View style={[styles.cardAccentBar, { backgroundColor: theme.colors.primary }]} />
                            <Text style={[styles.formLabel, { color: theme.colors.subText }]}>Selected Leave Type</Text>
                            <View style={styles.pillWrap}>
                                {[
                                    'Casual Leave (CL)',
                                    'Sick Leave (SL)',
                                    // 'Earned Leave (EL)',
                                    // 'Compensatory Off (Comp-Off)',
                                    // 'Loss of Pay (LOP)',
                                ].map((type) => {
                                    const active = selectedLeaveType === type;
                                    return (
                                        <TouchableOpacity
                                            key={type}
                                            style={[
                                                styles.optionPill,
                                                { backgroundColor: active ? theme.colors.primary : theme.colors.inputBackground, borderColor: active ? theme.colors.primary : theme.colors.border },
                                            ]}
                                            onPress={() => setSelectedLeaveType(type)}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={[styles.optionPillText, { color: active ? '#FFFFFF' : theme.colors.text }]}>{type}</Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {selectedLeaveType.includes('CL') && (
                                <View style={[styles.policyNoticeBox, { backgroundColor: theme.colors.primary + '0C', borderColor: theme.colors.primary + '25' }]}>
                                    <Icon name="today" color={theme.colors.primary} size={15} />
                                    <Text style={[styles.policyNoticeText, { color: theme.colors.primary }]}>
                                        Casual Leave (CL): 1 day allocated per month (12 days total per annual cycle).
                                    </Text>
                                </View>
                            )}

                            <View style={styles.toggleRow}>
                                <Text style={[styles.formLabel, { color: theme.colors.subText, marginBottom: 0 }]}>Duration Type</Text>
                                <View style={[styles.toggleGroup, { backgroundColor: theme.colors.inputBackground, borderColor: theme.colors.border }]}>
                                    <TouchableOpacity
                                        style={[
                                            styles.toggleBtn,
                                            !isHalfDay && [styles.toggleBtnActive, { backgroundColor: theme.colors.primary }],
                                        ]}
                                        onPress={() => setIsHalfDay(false)}
                                    >
                                        <Text style={[styles.toggleBtnText, { color: !isHalfDay ? '#FFFFFF' : theme.colors.subText }]}>Full Day</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[
                                            styles.toggleBtn,
                                            isHalfDay && [styles.toggleBtnActive, { backgroundColor: theme.colors.primary }],
                                        ]}
                                        onPress={() => setIsHalfDay(true)}
                                    >
                                        <Text style={[styles.toggleBtnText, { color: isHalfDay ? '#FFFFFF' : theme.colors.subText }]}>Half Day (0.5)</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {isHalfDay && (
                                <View style={styles.halfDaySessionRow}>
                                    <TouchableOpacity
                                        style={[
                                            styles.sessionBtn,
                                            { borderColor: theme.colors.border },
                                            leaveSession === 'Forenoon (FN)' && [styles.sessionBtnActive, { borderColor: theme.colors.primary, backgroundColor: theme.colors.primary + '10' }],
                                        ]}
                                        onPress={() => setLeaveSession('Forenoon (FN)')}
                                    >
                                        <Text style={[styles.sessionBtnText, { color: leaveSession === 'Forenoon (FN)' ? theme.colors.primary : theme.colors.text }]}>
                                            🌅 Forenoon (FN / Morning)
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[
                                            styles.sessionBtn,
                                            { borderColor: theme.colors.border },
                                            leaveSession === 'Afternoon (AN)' && [styles.sessionBtnActive, { borderColor: theme.colors.primary, backgroundColor: theme.colors.primary + '10' }],
                                        ]}
                                        onPress={() => setLeaveSession('Afternoon (AN)')}
                                    >
                                        <Text style={[styles.sessionBtnText, { color: leaveSession === 'Afternoon (AN)' ? theme.colors.primary : theme.colors.text }]}>
                                            🌇 Afternoon (AN / Evening)
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            )}

                            {/* Dates Selection */}
                            <View style={styles.dateInputsRow}>
                                <View style={styles.dateInputCol}>
                                    <Text style={[styles.inputSubLabel, { color: theme.colors.subText }]}>From Date (YYYY-MM-DD)</Text>
                                    <TextInput
                                        style={[styles.textInput, { backgroundColor: theme.colors.inputBackground, color: theme.colors.text, borderColor: theme.colors.border }]}
                                        value={leaveFromDate}
                                        onChangeText={setLeaveFromDate}
                                        placeholder="YYYY-MM-DD"
                                        placeholderTextColor={theme.colors.subText}
                                    />
                                </View>
                                {!isHalfDay && (
                                    <View style={styles.dateInputCol}>
                                        <Text style={[styles.inputSubLabel, { color: theme.colors.subText }]}>To Date (YYYY-MM-DD)</Text>
                                        <TextInput
                                            style={[styles.textInput, { backgroundColor: theme.colors.inputBackground, color: theme.colors.text, borderColor: theme.colors.border }]}
                                            value={leaveToDate}
                                            onChangeText={setLeaveToDate}
                                            placeholder="YYYY-MM-DD"
                                            placeholderTextColor={theme.colors.subText}
                                        />
                                    </View>
                                )}
                            </View>

                            {/* Quick Date Short-Cuts */}
                            <View style={styles.quickChipsRow}>
                                <TouchableOpacity style={[styles.quickChip, { backgroundColor: theme.colors.primary + '12' }]} onPress={() => setQuickLeaveDate(0, 1)}>
                                    <Text style={[styles.quickChipText, { color: theme.colors.primary }]}>Today</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.quickChip, { backgroundColor: theme.colors.primary + '12' }]} onPress={() => setQuickLeaveDate(1, 1)}>
                                    <Text style={[styles.quickChipText, { color: theme.colors.primary }]}>Tomorrow</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.quickChip, { backgroundColor: theme.colors.primary + '12' }]} onPress={() => setQuickLeaveDate(0, 2)}>
                                    <Text style={[styles.quickChipText, { color: theme.colors.primary }]}>2 Days</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.quickChip, { backgroundColor: theme.colors.primary + '12' }]} onPress={() => setQuickLeaveDate(0, 3)}>
                                    <Text style={[styles.quickChipText, { color: theme.colors.primary }]}>3 Days</Text>
                                </TouchableOpacity>
                            </View>

                            {/* Calculated Duration Banner */}
                            <View style={[styles.calcDurationBox, { backgroundColor: theme.colors.primary + '10', borderColor: theme.colors.primary + '30' }]}>
                                <View style={[styles.calcIconWrap, { backgroundColor: theme.colors.primary + '18' }]}>
                                    <Icon name="calendar" color={theme.colors.primary} size={16} />
                                </View>
                                <Text style={[styles.calcDurationText, { color: theme.colors.primary }]}>
                                    Total Leave Duration: <Text style={{ fontWeight: '800' }}>{getCalculatedLeaveDuration()}</Text>
                                </Text>
                            </View>

                            {/* Reason for Leave */}
                            <Text style={[styles.formLabel, { color: theme.colors.subText, marginTop: 16 }]}>Reason for Leave</Text>
                            <TextInput
                                style={[styles.textArea, { backgroundColor: theme.colors.inputBackground, color: theme.colors.text, borderColor: theme.colors.border }]}
                                value={leaveReason}
                                onChangeText={setLeaveReason}
                                placeholder="State detailed reason for applying leave..."
                                placeholderTextColor={theme.colors.subText}
                                multiline
                                numberOfLines={3}
                            />

                            {/* Preset Reason Chips */}
                            {/* <View style={styles.presetReasonsRow}>
                                {['Monthly Casual Leave', 'Personal Work', 'Medical Illness', 'Family Function', 'Urgent Outstation Trip'].map((preset) => (
                                    <TouchableOpacity
                                        key={preset}
                                        style={[styles.presetChip, { backgroundColor: theme.colors.inputBackground, borderColor: theme.colors.border }]}
                                        onPress={() => setLeaveReason(preset)}
                                    >
                                        <Text style={[styles.presetChipText, { color: theme.colors.subText }]}>{preset}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View> */}

                            {/* Submit Button */}
                            <TouchableOpacity
                                style={[styles.submitButton, { backgroundColor: theme.colors.primary }]}
                                onPress={handleApplyLeave}
                                disabled={submittingLeave}
                                activeOpacity={0.85}
                            >
                                {submittingLeave ? (
                                    <ActivityIndicator color="#FFFFFF" size="small" />
                                ) : (
                                    <>
                                        <Icon name="check" color="#FFFFFF" size={18} />
                                        <Text style={styles.submitBtnText}>Submit Leave Application</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                )}

                {/* TAB 2: APPLY PERMISSION (Strictly 2.0 hrs/month limit) */}
                {activeTab === 'PERMISSION' && (
                    <View style={styles.tabContent}>
                        {/* Permission Policy Meter (Strictly 2.0 Hours per month limit) */}
                        <View style={[styles.policyCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                            <View style={[styles.cardAccentBar, { backgroundColor: theme.colors.accent }]} />
                            <View style={styles.policyHeader}>
                                <View style={[styles.policyIconBg, { backgroundColor: theme.colors.accent + '20' }]}>
                                    <Icon name="exit" color={theme.colors.accent} size={22} />
                                </View>
                                <View style={{ flex: 1, marginLeft: 14 }}>
                                    <Text style={[styles.policyTitle, { color: theme.colors.text }]}>Monthly Permission</Text>
                                    <Text style={[styles.policySub, { color: theme.colors.subText }]}>
                                        Strict Policy: Max 2.0 hrs/month • Covers Late Check-Ins & Gate Pass
                                    </Text>
                                </View>
                            </View>
                            <View style={[styles.policyStatsRow, { borderTopColor: theme.colors.border }]}>
                                <View style={styles.policyStatCol}>
                                    <Text style={[styles.policyStatVal, { color: theme.colors.primary }]}>2.0 hrs</Text>
                                    <Text style={[styles.policyStatLbl, { color: theme.colors.subText }]}>Monthly Limit</Text>
                                </View>
                                <View style={[styles.policyStatDivider, { backgroundColor: theme.colors.border }]} />
                                <View style={styles.policyStatCol}>
                                    <Text style={[styles.policyStatVal, { color: theme.colors.warning }]}>{permissionPolicy.usedHoursThisMonth} hrs</Text>
                                    <Text style={[styles.policyStatLbl, { color: theme.colors.subText }]}>Used</Text>
                                </View>
                                <View style={[styles.policyStatDivider, { backgroundColor: theme.colors.border }]} />
                                <View style={styles.policyStatCol}>
                                    <Text style={[styles.policyStatVal, { color: theme.colors.success }]}>{permissionPolicy.remainingHours} hrs</Text>
                                    <Text style={[styles.policyStatLbl, { color: theme.colors.subText }]}>Remaining</Text>
                                </View>
                            </View>
                        </View>

                        {/* Quick Action: Late Arrival Punch Waiver Banner */}
                        {/* <TouchableOpacity
                            style={[styles.lateWaiverBanner, { backgroundColor: theme.colors.warning + '12', borderColor: theme.colors.warning + '35' }]}
                            onPress={handleSetupLateWaiver}
                            activeOpacity={0.85}
                        >
                            <View style={[styles.lateWaiverIconWrap, { backgroundColor: theme.colors.warning + '25' }]}>
                                <Icon name="late" color={theme.colors.warning} size={20} />
                            </View>
                            <View style={{ flex: 1, marginLeft: 12 }}>
                                <Text style={[styles.lateWaiverTitle, { color: theme.colors.text }]}>Late Check-In Exemption (Waiver)</Text>
                                <Text style={[styles.lateWaiverDesc, { color: theme.colors.subText }]}>
                                    Arrived late today? Tap to auto-fill Late Coming Permission to excuse punch.
                                </Text>
                            </View>
                            <Icon name="arrow-right" color={theme.colors.warning} size={16} />
                        </TouchableOpacity> */}

                        {/* Permission Form */}
                        <View style={[styles.formCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                            <View style={[styles.cardAccentBar, { backgroundColor: theme.colors.primary }]} />
                            <Text style={[styles.formLabel, { color: theme.colors.subText }]}>Permission Category</Text>
                            <View style={styles.pillWrap}>
                                {[
                                    // 'Late Coming Permission',
                                    // 'Early Exit Permission',
                                    'Personal Work',
                                    'Hospital / Medical Visit',
                                    'Official Client Work',
                                ].map((pt) => {
                                    const active = selectedPermType === pt;
                                    const isLate = pt === 'Personal Work';
                                    return (
                                        <TouchableOpacity
                                            key={pt}
                                            style={[
                                                styles.optionPill,
                                                { backgroundColor: active ? (isLate ? theme.colors.warning : theme.colors.primary) : theme.colors.inputBackground, borderColor: active ? (isLate ? theme.colors.warning : theme.colors.primary) : theme.colors.border },
                                            ]}
                                            onPress={() => {
                                                setSelectedPermType(pt);
                                                if (isLate) {
                                                    setPermFromTime('09:40 AM');
                                                    setPermToTime('10:40 AM');
                                                    setPermDurationHours(1.0);
                                                }
                                            }}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={[styles.optionPillText, { color: active ? '#FFFFFF' : theme.colors.text }]}>
                                                {isLate ? '⏱️ ' : ''}{pt}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {/* {selectedPermType === 'Late Coming Permission' && (
                                <View style={[styles.policyNoticeBox, { backgroundColor: theme.colors.warning + '14', borderColor: theme.colors.warning + '35' }]}>
                                    <Icon name="late" color={theme.colors.warning} size={16} />
                                    <Text style={[styles.policyNoticeText, { color: theme.colors.text }]}>
                                        <Text style={{ fontWeight: '800', color: theme.colors.warning }}>Late Check-in Coverage: </Text>
                                        Approving this permission will mark your late punch as excused (deducts from 2.0 hrs monthly allowance).
                                    </Text>
                                </View>
                            )} */}

                            {/* Date */}
                            <Text style={[styles.inputSubLabel, { color: theme.colors.subText, marginTop: 12 }]}>Permission Date (YYYY-MM-DD)</Text>
                            <TextInput
                                style={[styles.textInput, { backgroundColor: theme.colors.inputBackground, color: theme.colors.text, borderColor: theme.colors.border }]}
                                value={permDate}
                                onChangeText={setPermDate}
                                placeholder="YYYY-MM-DD"
                                placeholderTextColor={theme.colors.subText}
                            />

                            {/* Quick Slot Presets (Max 2 hrs) */}
                            {/* <Text style={[styles.inputSubLabel, { color: theme.colors.subText, marginTop: 14 }]}>Quick Slot Presets (Max 2 hrs)</Text>
                            <View style={styles.quickChipsRow}>
                                <TouchableOpacity
                                    style={[styles.quickChip, { backgroundColor: theme.colors.primary + '12' }]}
                                    onPress={() => {
                                        setPermFromTime('09:40 AM');
                                        setPermToTime('10:40 AM');
                                        setPermDurationHours(1.0);
                                    }}
                                >
                                    <Text style={[styles.quickChipText, { color: theme.colors.primary }]}>Late Slot (09:40 - 10:40 AM • 1 hr)</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.quickChip, { backgroundColor: theme.colors.primary + '12' }]}
                                    onPress={() => {
                                        setPermFromTime('09:40 AM');
                                        setPermToTime('11:40 AM');
                                        setPermDurationHours(2.0);
                                    }}
                                >
                                    <Text style={[styles.quickChipText, { color: theme.colors.primary }]}>Late Slot (09:40 - 11:40 AM • 2 hrs)</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.quickChip, { backgroundColor: theme.colors.primary + '12' }]}
                                    onPress={() => {
                                        setPermFromTime('04:30 PM');
                                        setPermToTime('05:30 PM');
                                        setPermDurationHours(1.0);
                                    }}
                                >
                                    <Text style={[styles.quickChipText, { color: theme.colors.primary }]}>Evening Early Exit (04:30 - 05:30 PM)</Text>
                                </TouchableOpacity>
                            </View> */}

                            {/* Custom Times */}
                            <View style={styles.dateInputsRow}>
                                <View style={styles.dateInputCol}>
                                    <Text style={[styles.inputSubLabel, { color: theme.colors.subText }]}>From Time</Text>
                                    <TextInput
                                        style={[styles.textInput, { backgroundColor: theme.colors.inputBackground, color: theme.colors.text, borderColor: theme.colors.border }]}
                                        value={permFromTime}
                                        onChangeText={setPermFromTime}
                                        placeholder="09:40 AM"
                                        placeholderTextColor={theme.colors.subText}
                                    />
                                </View>
                                <View style={styles.dateInputCol}>
                                    <Text style={[styles.inputSubLabel, { color: theme.colors.subText }]}>To Time</Text>
                                    <TextInput
                                        style={[styles.textInput, { backgroundColor: theme.colors.inputBackground, color: theme.colors.text, borderColor: theme.colors.border }]}
                                        value={permToTime}
                                        onChangeText={setPermToTime}
                                        placeholder="10:40 AM"
                                        placeholderTextColor={theme.colors.subText}
                                    />
                                </View>
                            </View>

                            {/* Duration Pills (Max 2.0 hrs) */}
                            <Text style={[styles.formLabel, { color: theme.colors.subText, marginTop: 14 }]}>
                                Duration (Remaining: {permissionPolicy.remainingHours} hrs / 2.0 hrs max)
                            </Text>
                            <View style={styles.pillWrap}>
                                {[0.5, 1.0, 1.5, 2.0].map((hrs) => {
                                    const active = permDurationHours === hrs;
                                    const disabled = hrs > permissionPolicy.remainingHours;
                                    return (
                                        <TouchableOpacity
                                            key={hrs}
                                            disabled={disabled}
                                            style={[
                                                styles.durationPill,
                                                {
                                                    backgroundColor: active ? theme.colors.primary : theme.colors.inputBackground,
                                                    borderColor: active ? theme.colors.primary : theme.colors.border,
                                                    opacity: disabled ? 0.4 : 1,
                                                },
                                            ]}
                                            onPress={() => setPermDurationHours(hrs)}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={[styles.durationPillText, { color: active ? '#FFFFFF' : theme.colors.text }]}>
                                                {hrs} Hour{hrs > 1 ? 's' : ''}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {/* Reason */}
                            <Text style={[styles.formLabel, { color: theme.colors.subText, marginTop: 14 }]}>Reason for Permission</Text>
                            <TextInput
                                style={[styles.textArea, { backgroundColor: theme.colors.inputBackground, color: theme.colors.text, borderColor: theme.colors.border }]}
                                value={permReason}
                                onChangeText={setPermReason}
                                placeholder="Explain reason (e.g., Traffic delay, doctor visit, urgent personal work)..."
                                placeholderTextColor={theme.colors.subText}
                                multiline
                                numberOfLines={3}
                            />

                            {/* Preset Reason Chips */}
                            {/* <View style={styles.presetReasonsRow}>
                                {['Traffic / Transit Delay', 'Vehicle Breakdown', 'Medical Appointment', 'Urgent Domestic Task', 'Official External Work'].map((preset) => (
                                    <TouchableOpacity
                                        key={preset}
                                        style={[styles.presetChip, { backgroundColor: theme.colors.inputBackground, borderColor: theme.colors.border }]}
                                        onPress={() => setPermReason(preset)}
                                    >
                                        <Text style={[styles.presetChipText, { color: theme.colors.subText }]}>{preset}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View> */}

                            {/* Submit Permission Button */}
                            <TouchableOpacity
                                style={[styles.submitButton, { backgroundColor: theme.colors.primary }]}
                                onPress={handleApplyPermission}
                                disabled={submittingPerm}
                                activeOpacity={0.85}
                            >
                                {submittingPerm ? (
                                    <ActivityIndicator color="#FFFFFF" size="small" />
                                ) : (
                                    <>
                                        <Icon name="check" color="#FFFFFF" size={18} />
                                        <Text style={styles.submitBtnText}>Submit Permission Request</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                )}

                {/* TAB 3: MY HISTORY */}
                {activeTab === 'HISTORY' && (
                    <View style={styles.tabContent}>
                        {/* Status Filter Chips */}
                        <View style={styles.filterBar}>
                            {(['ALL', 'LATE', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((filter) => (
                                <TouchableOpacity
                                    key={filter}
                                    style={[
                                        styles.filterChip,
                                        { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                                        historyFilter === filter && [styles.filterChipActive, { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }],
                                    ]}
                                    onPress={() => setHistoryFilter(filter)}
                                    activeOpacity={0.8}
                                >
                                    <Text style={[styles.filterChipText, { color: historyFilter === filter ? '#FFFFFF' : theme.colors.subText }]}>
                                        {filter === 'LATE' ? '⏱️ Late Waivers' : filter}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {filteredHistory.length === 0 ? (
                            <View style={[styles.emptyCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                <View style={[styles.emptyIconWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                                    <Icon name="calendar" color={theme.colors.primary} size={30} />
                                </View>
                                <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No Applications Found</Text>
                                <Text style={[styles.emptySub, { color: theme.colors.subText }]}>
                                    You haven't applied for any leaves or permissions in this category yet.
                                </Text>
                            </View>
                        ) : (
                            filteredHistory.map((item) => {
                                const isLate = item.type === 'Permission' && (item.permissionType?.includes('Late') || item.isLateWaiver);
                                return (
                                    <View key={item.id} style={[styles.historyCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                        <View style={[styles.cardAccentBar, { backgroundColor: statusAccent(item.status) }]} />
                                        <View style={styles.historyCardHeader}>
                                            <View style={styles.typeBadgeRow}>
                                                <View style={[
                                                    styles.typeBadge,
                                                    { backgroundColor: isLate ? theme.colors.warning + '20' : item.type === 'Leave' ? theme.colors.primary + '18' : theme.colors.accent + '18' }
                                                ]}>
                                                    <Text style={[
                                                        styles.typeBadgeText,
                                                        { color: isLate ? theme.colors.warning : item.type === 'Leave' ? theme.colors.primary : theme.colors.accent }
                                                    ]}>
                                                        {isLate ? '⏱️ LATE WAIVER' : item.type === 'Leave' ? '🏖️ LEAVE' : '⏱️ PERMISSION'}
                                                    </Text>
                                                </View>
                                                <Text style={[styles.historyAppId, { color: theme.colors.subText }]}>{item.id}</Text>
                                            </View>
                                            {renderStatusBadge(item.status, isLate)}
                                        </View>

                                        <Text style={[styles.historyCategory, { color: theme.colors.text }]}>
                                            {item.leaveType || item.permissionType}
                                        </Text>

                                        <View style={[styles.historyDivider, { backgroundColor: theme.colors.border }]} />

                                        <View style={styles.historyDetailsRow}>
                                            <View style={styles.historyDetailItem}>
                                                <Icon name="today" color={theme.colors.subText} size={14} />
                                                <Text style={[styles.historyDetailText, { color: theme.colors.subText }]}>
                                                    {item.type === 'Leave' ? `${item.fromDate} ${item.toDate && item.toDate !== item.fromDate ? '➔ ' + item.toDate : ''}` : `${item.date} (${item.fromTime} - ${item.toTime})`}
                                                </Text>
                                            </View>
                                            <View style={styles.historyDetailItem}>
                                                <Icon name="calendar" color={theme.colors.primary} size={14} />
                                                <Text style={[styles.historyDetailText, { color: theme.colors.primary, fontWeight: '700' }]}>
                                                    {item.duration}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={[styles.reasonBox, { backgroundColor: theme.colors.inputBackground }]}>
                                            <Text style={[styles.reasonText, { color: theme.colors.text }]}>
                                                <Text style={{ fontWeight: '700' }}>Reason: </Text>{item.reason}
                                            </Text>
                                        </View>

                                        {item.approverRemarks && (
                                            <View style={[styles.remarksBox, { backgroundColor: item.status === 'Approved' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)' }]}>
                                                <Text style={[styles.remarksText, { color: item.status === 'Approved' ? '#059669' : '#DC2626' }]}>
                                                    <Text style={{ fontWeight: '700' }}>Approver Note: </Text>{item.approverRemarks}
                                                </Text>
                                            </View>
                                        )}

                                        <Text style={[styles.appliedDateFooter, { color: theme.colors.subText }]}>
                                            Applied on: {new Date(item.appliedOn).toLocaleDateString()} at {new Date(item.appliedOn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </Text>
                                    </View>
                                );
                            })
                        )}
                    </View>
                )}

                {/* TAB 4: TEAM APPROVALS (SUPERVISOR VIEW) */}
                {activeTab === 'APPROVALS' && (
                    <View style={styles.tabContent}>
                        {/* Approval Filter Chips */}
                        <View style={styles.filterBar}>
                            {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((filter) => (
                                <TouchableOpacity
                                    key={filter}
                                    style={[
                                        styles.filterChip,
                                        { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
                                        approvalFilter === filter && [styles.filterChipActive, { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }],
                                    ]}
                                    onPress={() => setApprovalFilter(filter)}
                                    activeOpacity={0.8}
                                >
                                    <Text style={[styles.filterChipText, { color: approvalFilter === filter ? '#FFFFFF' : theme.colors.subText }]}>
                                        {filter}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {filteredTeamRequests.length === 0 ? (
                            <View style={[styles.emptyCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                <View style={[styles.emptyIconWrap, { backgroundColor: theme.colors.success + '12' }]}>
                                    <Icon name="checkmark" color={theme.colors.success} size={30} />
                                </View>
                                <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>No Pending Requests</Text>
                                <Text style={[styles.emptySub, { color: theme.colors.subText }]}>
                                    All leave & permission applications from your team have been processed.
                                </Text>
                            </View>
                        ) : (
                            filteredTeamRequests.map((req) => {
                                const isLate = req.type === 'Permission' && (req.permissionType?.includes('Late') || req.isLateWaiver);
                                return (
                                    <View key={req.id} style={[styles.approvalCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                        <View style={[styles.cardAccentBar, { backgroundColor: statusAccent(req.status) }]} />
                                        <View style={styles.approvalHeader}>
                                            <View style={[styles.avatarCircle, { backgroundColor: theme.colors.primary + '14', borderColor: theme.colors.primary + '30' }]}>
                                                <Text style={[styles.avatarInitials, { color: theme.colors.primary }]}>
                                                    {req.employeeName ? req.employeeName.substring(0, 2).toUpperCase() : 'EM'}
                                                </Text>
                                            </View>
                                            <View style={{ flex: 1, marginLeft: 12 }}>
                                                <Text style={[styles.empNameText, { color: theme.colors.text }]}>{req.employeeName}</Text>
                                                <Text style={[styles.empMetaText, { color: theme.colors.subText }]}>
                                                    ID: {req.employeeCode} • {req.department || 'General'}
                                                </Text>
                                            </View>
                                            {renderStatusBadge(req.status, isLate)}
                                        </View>

                                        <View style={[styles.approvalDivider, { backgroundColor: theme.colors.border }]} />

                                        <View style={styles.typeBadgeRow}>
                                            <View style={[
                                                styles.typeBadge,
                                                { backgroundColor: isLate ? theme.colors.warning + '20' : req.type === 'Leave' ? theme.colors.primary + '18' : theme.colors.accent + '18' }
                                            ]}>
                                                <Text style={[
                                                    styles.typeBadgeText,
                                                    { color: isLate ? theme.colors.warning : req.type === 'Leave' ? theme.colors.primary : theme.colors.accent }
                                                ]}>
                                                    {isLate ? '⏱️ LATE WAIVER REQUEST' : req.type === 'Leave' ? '🏖️ LEAVE' : '⏱️ PERMISSION'}
                                                </Text>
                                            </View>
                                            <Text style={[styles.reqTypeTitle, { color: theme.colors.text }]}>
                                                {req.leaveType || req.permissionType}
                                            </Text>
                                        </View>

                                        <View style={styles.historyDetailsRow}>
                                            <View style={styles.historyDetailItem}>
                                                <Icon name="today" color={theme.colors.subText} size={14} />
                                                <Text style={[styles.historyDetailText, { color: theme.colors.subText }]}>
                                                    {req.type === 'Leave' ? `${req.fromDate} ${req.toDate && req.toDate !== req.fromDate ? '➔ ' + req.toDate : ''}` : `${req.date} (${req.fromTime} - ${req.toTime})`}
                                                </Text>
                                            </View>
                                            <View style={styles.historyDetailItem}>
                                                <Icon name="calendar" color={theme.colors.primary} size={14} />
                                                <Text style={[styles.historyDetailText, { color: theme.colors.primary, fontWeight: '700' }]}>
                                                    {req.duration}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={[styles.reasonBox, { backgroundColor: theme.colors.inputBackground }]}>
                                            <Text style={[styles.reasonText, { color: theme.colors.text }]}>
                                                <Text style={{ fontWeight: '700' }}>Reason: </Text>{req.reason}
                                            </Text>
                                        </View>

                                        {/* Action Buttons for Pending */}
                                        {req.status === 'Pending' && (
                                            <View style={styles.actionButtonsRow}>
                                                <TouchableOpacity
                                                    style={[styles.rejectBtn, { borderColor: theme.colors.error }]}
                                                    onPress={() => handleOpenReject(req)}
                                                    disabled={actionLoading}
                                                    activeOpacity={0.8}
                                                >
                                                    <Icon name="close" color={theme.colors.error} size={16} />
                                                    <Text style={[styles.rejectBtnText, { color: theme.colors.error }]}>Reject</Text>
                                                </TouchableOpacity>

                                                <TouchableOpacity
                                                    style={[styles.approveBtn, { backgroundColor: theme.colors.success }]}
                                                    onPress={() => handleApprove(req.id)}
                                                    disabled={actionLoading}
                                                    activeOpacity={0.85}
                                                >
                                                    <Icon name="checkmark" color="#FFFFFF" size={16} />
                                                    <Text style={styles.approveBtnText}>
                                                        {isLate ? 'Approve Waiver' : 'Approve'}
                                                    </Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}

                                        {req.approverRemarks && (
                                            <View style={[styles.remarksBox, { backgroundColor: req.status === 'Approved' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)', marginTop: 10 }]}>
                                                <Text style={[styles.remarksText, { color: req.status === 'Approved' ? '#059669' : '#DC2626' }]}>
                                                    <Text style={{ fontWeight: '700' }}>Remarks: </Text>{req.approverRemarks}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                );
                            })
                        )}
                    </View>
                )}
            </ScrollView>

            {/* Rejection Remarks Modal */}
            <Modal visible={rejectModalVisible} transparent animationType="fade">
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                        <View style={[styles.modalAccentBar, { backgroundColor: theme.colors.error }]} />
                        <Text style={[styles.modalTitle, { color: theme.colors.text }]}>Decline Request</Text>
                        <Text style={[styles.modalSub, { color: theme.colors.subText }]}>
                            Provide a reason for rejecting {selectedReqForReject?.employeeName}'s request.
                        </Text>
                        <TextInput
                            style={[styles.textArea, { backgroundColor: theme.colors.inputBackground, color: theme.colors.text, borderColor: theme.colors.border, marginVertical: 14 }]}
                            value={rejectRemarks}
                            onChangeText={setRejectRemarks}
                            placeholder="Reason for declining (e.g., Exceeds department quota, project critical)..."
                            placeholderTextColor={theme.colors.subText}
                            multiline
                            numberOfLines={3}
                        />
                        <View style={styles.modalBtnRow}>
                            <TouchableOpacity
                                style={[styles.modalCancelBtn, { borderColor: theme.colors.border, backgroundColor: theme.colors.inputBackground }]}
                                onPress={() => setRejectModalVisible(false)}
                                activeOpacity={0.8}
                            >
                                <Text style={[styles.modalCancelText, { color: theme.colors.text }]}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalConfirmRejectBtn, { backgroundColor: theme.colors.error }]}
                                onPress={handleConfirmReject}
                                disabled={actionLoading}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.modalConfirmRejectText}>Confirm Reject</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },

    /* Header */
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 52,
        paddingBottom: 20,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 6,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.15)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerCenter: {
        flex: 1,
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#FFFFFF',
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
        letterSpacing: 0.3,
    },
    syncBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.15)',
        justifyContent: 'center',
        alignItems: 'center',
    },

    /* Tabs */
    tabsContainer: {
        marginTop: 16,
    },
    tabsScroll: {
        paddingHorizontal: 20,
        gap: 10,
    },
    tabItem: {
        height: 42,
        paddingHorizontal: 16,
        borderRadius: 12,
        borderWidth: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    tabText: {
        fontSize: 13,
        fontWeight: '700',
    },
    countBadge: {
        marginLeft: 8,
        borderRadius: 10,
        minWidth: 20,
        alignItems: 'center',
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    countBadgeText: {
        color: '#FFFFFF',
        fontSize: 10,
        fontWeight: '800',
    },

    /* Content */
    contentScroll: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 40,
    },
    tabContent: {},
    sectionHeading: {
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        marginBottom: 10,
    },
    cardAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        bottom: 0,
        width: 4,
    },

    /* Balance cards */
    balanceScroll: {
        gap: 12,
        paddingBottom: 14,
    },
    balanceCard: {
        width: 155,
        padding: 14,
        borderRadius: 20,
        borderWidth: 1,
        justifyContent: 'space-between',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
        elevation: 1,
    },
    balanceHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    balanceCodeWrap: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
    },
    balanceCode: {
        fontSize: 13,
        fontWeight: '800',
    },
    balancePill: {
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 8,
    },
    balancePillText: {
        fontSize: 10,
        fontWeight: '800',
    },
    balanceName: {
        fontSize: 12,
        fontWeight: '700',
        marginTop: 10,
    },
    balanceTrack: {
        height: 5,
        borderRadius: 3,
        marginTop: 8,
        overflow: 'hidden',
    },
    balanceFill: {
        height: 5,
        borderRadius: 3,
    },
    balanceDesc: {
        fontSize: 10,
        fontWeight: '600',
        marginTop: 6,
    },

    /* Form card */
    formCard: {
        padding: 18,
        paddingLeft: 22,
        borderRadius: 20,
        borderWidth: 1,
        marginTop: 8,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
        elevation: 1,
    },
    formLabel: {
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        marginBottom: 10,
    },
    inputSubLabel: {
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        marginBottom: 6,
    },
    pillWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 12,
    },
    optionPill: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
    },
    optionPillText: {
        fontSize: 12,
        fontWeight: '700',
    },
    durationPill: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
    },
    durationPillText: {
        fontSize: 12,
        fontWeight: '700',
    },
    policyNoticeBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 10,
        borderRadius: 12,
        borderWidth: 1,
        marginBottom: 12,
    },
    policyNoticeText: {
        flex: 1,
        fontSize: 11,
        fontWeight: '600',
        lineHeight: 16,
    },
    lateWaiverBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 14,
        borderRadius: 18,
        borderWidth: 1.5,
        marginBottom: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 3,
        elevation: 1,
    },
    lateWaiverIconWrap: {
        width: 38,
        height: 38,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    lateWaiverTitle: {
        fontSize: 13,
        fontWeight: '800',
    },
    lateWaiverDesc: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 2,
        lineHeight: 15,
    },
    toggleRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginVertical: 10,
    },
    toggleGroup: {
        flexDirection: 'row',
        borderRadius: 12,
        borderWidth: 1,
        padding: 3,
    },
    toggleBtn: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 9,
    },
    toggleBtnActive: {},
    toggleBtnText: {
        fontSize: 12,
        fontWeight: '700',
    },
    halfDaySessionRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 12,
    },
    sessionBtn: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        alignItems: 'center',
    },
    sessionBtnActive: {},
    sessionBtnText: {
        fontSize: 11,
        fontWeight: '700',
    },
    dateInputsRow: {
        flexDirection: 'row',
        gap: 10,
        marginVertical: 6,
    },
    dateInputCol: {
        flex: 1,
    },
    textInput: {
        height: 48,
        borderRadius: 16,
        borderWidth: 1,
        paddingHorizontal: 16,
        fontSize: 14,
        fontWeight: '700',
    },
    quickChipsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginVertical: 8,
    },
    quickChip: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 10,
    },
    quickChipText: {
        fontSize: 11,
        fontWeight: '700',
    },
    calcDurationBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 12,
        borderRadius: 14,
        borderWidth: 1,
        marginVertical: 10,
    },
    calcIconWrap: {
        width: 30,
        height: 30,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    calcDurationText: {
        fontSize: 13,
        fontWeight: '600',
    },
    textArea: {
        height: 88,
        borderRadius: 16,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingVertical: 12,
        textAlignVertical: 'top',
        fontSize: 14,
        fontWeight: '600',
    },
    presetReasonsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 10,
    },
    presetChip: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 10,
        borderWidth: 1,
    },
    presetChipText: {
        fontSize: 11,
        fontWeight: '600',
    },
    submitButton: {
        flexDirection: 'row',
        height: 50,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
        marginTop: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 6,
        elevation: 3,
    },
    submitBtnText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '800',
    },

    /* Permission Policy card */
    policyCard: {
        padding: 16,
        paddingLeft: 22,
        borderRadius: 20,
        borderWidth: 1,
        marginBottom: 12,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
        elevation: 1,
    },
    policyHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    policyIconBg: {
        width: 44,
        height: 44,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    policyTitle: {
        fontSize: 15,
        fontWeight: '800',
    },
    policySub: {
        fontSize: 11,
        fontWeight: '600',
        marginTop: 2,
    },
    policyStatsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 1,
    },
    policyStatCol: {
        flex: 1,
        alignItems: 'center',
    },
    policyStatDivider: {
        width: 1,
        height: 26,
    },
    policyStatVal: {
        fontSize: 15,
        fontWeight: '800',
    },
    policyStatLbl: {
        fontSize: 10,
        fontWeight: '600',
        marginTop: 2,
    },

    /* Filters */
    filterBar: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 14,
    },
    filterChip: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
    },
    filterChipActive: {},
    filterChipText: {
        fontSize: 11,
        fontWeight: '800',
    },

    /* Empty */
    emptyCard: {
        paddingVertical: 40,
        paddingHorizontal: 24,
        borderRadius: 20,
        borderWidth: 1,
        alignItems: 'center',
        marginTop: 10,
    },
    emptyIconWrap: {
        width: 60,
        height: 60,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyTitle: {
        fontSize: 15,
        fontWeight: '800',
        marginTop: 14,
    },
    emptySub: {
        fontSize: 12,
        fontWeight: '500',
        textAlign: 'center',
        marginTop: 6,
        lineHeight: 18,
    },

    /* History & Approval cards */
    historyCard: {
        padding: 16,
        paddingLeft: 20,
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
    historyCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    typeBadgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    typeBadge: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 10,
    },
    typeBadgeText: {
        fontSize: 10,
        fontWeight: '800',
    },
    historyAppId: {
        fontSize: 11,
        fontWeight: '600',
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 10,
    },
    statusBadgeText: {
        fontSize: 10,
        fontWeight: '800',
        textTransform: 'uppercase',
    },
    historyCategory: {
        fontSize: 15,
        fontWeight: '800',
        marginTop: 10,
    },
    historyDivider: {
        height: 1,
        marginVertical: 10,
    },
    historyDetailsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 4,
    },
    historyDetailItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    historyDetailText: {
        fontSize: 12,
        fontWeight: '600',
    },
    reasonBox: {
        padding: 12,
        borderRadius: 12,
        marginTop: 10,
    },
    reasonText: {
        fontSize: 12,
        lineHeight: 18,
    },
    remarksBox: {
        padding: 10,
        borderRadius: 12,
        marginTop: 8,
    },
    remarksText: {
        fontSize: 11,
        lineHeight: 16,
    },
    appliedDateFooter: {
        fontSize: 10,
        fontWeight: '600',
        marginTop: 10,
        textAlign: 'right',
    },
    approvalCard: {
        padding: 16,
        paddingLeft: 20,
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
    approvalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatarCircle: {
        width: 42,
        height: 42,
        borderRadius: 21,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarInitials: {
        fontWeight: '800',
        fontSize: 14,
    },
    empNameText: {
        fontSize: 15,
        fontWeight: '800',
    },
    empMetaText: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 2,
    },
    approvalDivider: {
        height: 1,
        marginVertical: 12,
    },
    reqTypeTitle: {
        fontSize: 13,
        fontWeight: '800',
    },
    actionButtonsRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 14,
    },
    rejectBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        borderWidth: 1.5,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
    },
    rejectBtnText: {
        fontSize: 13,
        fontWeight: '800',
    },
    approveBtn: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
    },
    approveBtnText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '800',
    },

    /* Modal */
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalCard: {
        width: '100%',
        maxWidth: 380,
        borderRadius: 20,
        borderWidth: 1,
        padding: 24,
        overflow: 'hidden',
    },
    modalAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 4,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
        marginTop: 6,
    },
    modalSub: {
        fontSize: 12,
        fontWeight: '500',
        marginTop: 4,
        lineHeight: 17,
    },
    modalBtnRow: {
        flexDirection: 'row',
        gap: 10,
        justifyContent: 'flex-end',
    },
    modalCancelBtn: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
    },
    modalCancelText: {
        fontSize: 13,
        fontWeight: '700',
    },
    modalConfirmRejectBtn: {
        paddingHorizontal: 18,
        paddingVertical: 12,
        borderRadius: 12,
    },
    modalConfirmRejectText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '800',
    },
});

export default ApplyLeavePermissionScreen;