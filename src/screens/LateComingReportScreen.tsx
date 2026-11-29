import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    Alert,
    ScrollView,
    ActivityIndicator,
    TextInput,
    Modal,
} from 'react-native';
import { useAppTheme } from '../core/theme';
import { useNavigation } from '@react-navigation/native';
import Icon from '../components/ui/AppIcon';

import { DailyAttendanceRecord } from '../api/types';
import { useAppSelector } from '../state/hooks';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';
import { ApplicationRecord, getAllStoredApplications, getPermissionStatusForDate } from '../libs/storage/leavePermissionStorage';

export const LateComingReportScreen = () => {
    const { theme } = useAppTheme();
    const navigation = useNavigation<any>();

    const user = useAppSelector((state) => state.auth.user);
    const [filterType, setFilterType] = useState<'daily' | 'monthly'>('daily');
    const [selectedDept, setSelectedDept] = useState('All');
    const [selectedDesg, setSelectedDesg] = useState('All');
    const [notifyingMap, setNotifyingMap] = useState<Record<string, boolean>>({});
    const [lateRecords, setLateRecords] = useState<DailyAttendanceRecord[]>([]);
    const [storedApplications, setStoredApplications] = useState<ApplicationRecord[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
    const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().split('T')[0].substring(0, 7));

    const [departments, setDepartments] = useState<string[]>(['All']);
    const [designations, setDesignations] = useState<string[]>(['All']);
    const [calendarModalVisible, setCalendarModalVisible] = useState(false);
    const [calendarMonthDate, setCalendarMonthDate] = useState(new Date());
    const [searchQuery, setSearchQuery] = useState('');
    const [searchDropdownVisible, setSearchDropdownVisible] = useState(false);
    const [deptDropdownVisible, setDeptDropdownVisible] = useState(false);
    const [desgDropdownVisible, setDesgDropdownVisible] = useState(false);

    const handleSelectDay = (day: number) => {
        const year = calendarMonthDate.getFullYear();
        const month = String(calendarMonthDate.getMonth() + 1).padStart(2, '0');
        const dayStr = String(day).padStart(2, '0');
        setSelectedDate(`${year}-${month}-${dayStr}`);
        setCalendarModalVisible(false);
    };

    const prevMonth = () => {
        setCalendarMonthDate(new Date(calendarMonthDate.getFullYear(), calendarMonthDate.getMonth() - 1, 1));
    };

    const nextMonth = () => {
        setCalendarMonthDate(new Date(calendarMonthDate.getFullYear(), calendarMonthDate.getMonth() + 1, 1));
    };

    const isSelected = (day: number) => {
        const yearStr = calendarMonthDate.getFullYear();
        const monthStr = String(calendarMonthDate.getMonth() + 1).padStart(2, '0');
        const dayStr = String(day).padStart(2, '0');
        return selectedDate === `${yearStr}-${monthStr}-${dayStr}`;
    };

    const getCalendarDays = () => {
        const year = calendarMonthDate.getFullYear();
        const month = calendarMonthDate.getMonth();
        const totalDays = new Date(year, month + 1, 0).getDate();
        const startDayIndex = new Date(year, month, 1).getDay();

        const daysArray: (number | null)[] = [];
        for (let i = 0; i < startDayIndex; i++) {
            daysArray.push(null);
        }
        for (let d = 1; d <= totalDays; d++) {
            daysArray.push(d);
        }
        return daysArray;
    };

    const daysArray = getCalendarDays();

    useEffect(() => {
        const fetchLateReport = async () => {
            const reportPersonId = user?.EmployeeCode || user?.EmployeeId || user?.id;
            if (!reportPersonId) return;

            setLoading(true);
            try {
                // Fetch stored permission applications
                const apps = await getAllStoredApplications();
                setStoredApplications(apps);

                let response;
                if (filterType === 'daily') {
                    response = await apiClient.get(
                        `${ENDPOINTS.GET_SUBORDINATES_ATTENDANCE}?reportPersonId=${reportPersonId}&date=${selectedDate}`
                    );
                } else {
                    response = await apiClient.get(
                        `${ENDPOINTS.GET_SUBORDINATES_MONTHLY_ATTENDANCE}?reportPersonId=${reportPersonId}&month=${selectedMonth}`
                    );
                }
                const resData = response.data;
                if (resData.success && Array.isArray(resData.data)) {
                    const lates = resData.data.filter((r: any) => r.isLate);
                    setLateRecords(lates);

                    const uniqueDepts = ['All', ...new Set(resData.data.map((r: any) => r.department).filter(Boolean) as string[])];
                    setDepartments(uniqueDepts);

                    const uniqueDesgs = ['All', ...new Set(resData.data.map((r: any) => r.designation).filter(Boolean) as string[])];
                    setDesignations(uniqueDesgs);
                } else {
                    Alert.alert('Error', resData.message || 'Failed to retrieve late report');
                }
            } catch (error: any) {
                console.error('Fetch late coming report error:', error);
                const errorMsg = error.response?.data?.detail?.message ||
                    error.response?.data?.detail ||
                    error.message ||
                    'Failed to fetch late coming logs';
                Alert.alert('Network Error', errorMsg);
                setLateRecords([]);
            } finally {
                setLoading(false);
            }
        };

        fetchLateReport();
    }, [user, selectedDate, selectedMonth, filterType]);

    const uniqueEmployees = Array.from(
        new Map(
            lateRecords.map((r) => [
                r.employeeId,
                {
                    id: r.employeeId,
                    name: r.employeeName,
                    gender: r.gender,
                    department: r.department,
                    designation: r.designation,
                },
            ])
        ).values()
    );

    const filteredLateRecords = lateRecords.filter((p) => {
        const matchesDept = selectedDept === 'All' || p.department === selectedDept;
        const matchesDesg = selectedDesg === 'All' || p.designation === selectedDesg;
        const matchesSearch =
            p.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
            p.employeeId.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (p.department && p.department.toLowerCase().includes(searchQuery.toLowerCase())) ||
            (p.designation && p.designation.toLowerCase().includes(searchQuery.toLowerCase()));
        return matchesDept && matchesDesg && matchesSearch;
    });

    const triggerNotifyEmployee = async (rec: DailyAttendanceRecord) => {
        setNotifyingMap((prev) => ({ ...prev, [rec.employeeId]: true }));
        try {
            const response = await apiClient.post('/notify-late-coming', {
                employeeCode: rec.employeeId,
                employeeName: rec.employeeName,
                lateMinutes: rec.lateMinutes || 0,
                date: selectedDate
            });
            const resData = response.data;
            if (resData.success) {
                Alert.alert('Alert Sent', resData.message);
            } else {
                Alert.alert('Error', resData.message || 'Failed to send alert');
            }
        } catch (error: any) {
            console.error('Send alert error:', error);
            const errorMsg = error.response?.data?.detail?.message || error.message || 'Failed to dispatch alert';
            Alert.alert('Error', errorMsg);
        } finally {
            setNotifyingMap((prev) => ({ ...prev, [rec.employeeId]: false }));
        }
    };

    const notifyAllLate = () => {
        if (filteredLateRecords.length === 0) return;

        Alert.alert(
            'Bulk Dispatch',
            `Dispatch late-coming notifications to all ${filteredLateRecords.length} employees listed?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Send Notices',
                    onPress: async () => {
                        setLoading(true);
                        try {
                            const response = await apiClient.post('/notify-bulk-late-coming', {
                                employees: filteredLateRecords.map(r => ({
                                    employeeCode: r.employeeId,
                                    employeeName: r.employeeName,
                                    lateMinutes: r.lateMinutes || 0
                                })),
                                date: selectedDate
                            });
                            const resData = response.data;
                            if (resData.success) {
                                Alert.alert('Success', resData.message);
                            } else {
                                Alert.alert('Error', resData.message || 'Failed to send bulk notifications');
                            }
                        } catch (error: any) {
                            console.error('Bulk notice error:', error);
                            const errorMsg = error.response?.data?.detail?.message || error.message || 'Failed to send bulk notices';
                            Alert.alert('Error', errorMsg);
                        } finally {
                            setLoading(false);
                        }
                    },
                },
            ]
        );
    };

    const formatTimeString = (isoString: string | null) => {
        if (!isoString) return '--:--';
        try {
            const date = new Date(isoString);
            return date.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
            });
        } catch (e) {
            return '--:--';
        }
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header */}
            <View style={[styles.header, { backgroundColor: theme.colors.primary }]}>
                <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
                    <Icon name="back" color="#FFFFFF" size={22} />
                </TouchableOpacity>
                <View style={styles.headerTitleWrap}>
                    <Text style={styles.title}>Late Coming Report</Text>
                    <View style={styles.headerSubRow}>
                        <View style={[styles.headerDot, { backgroundColor: theme.colors.accent }]} />
                        <Text style={[styles.headerSub, { color: theme.colors.accent }]}>
                            {filteredLateRecords.length} flagged {filterType === 'daily' ? 'today' : 'this month'}
                        </Text>
                    </View>
                </View>
                <View style={{ width: 40 }} />
            </View>

            {/* Filter Mode Selector (Daily vs Monthly) */}
            <View style={styles.toggleContainer}>
                <TouchableOpacity
                    style={[
                        styles.toggleBtn,
                        {
                            backgroundColor: filterType === 'daily' ? theme.colors.primary : theme.colors.card,
                            borderColor: filterType === 'daily' ? theme.colors.primary : theme.colors.border,
                        },
                    ]}
                    onPress={() => setFilterType('daily')}
                    activeOpacity={0.8}
                >
                    <Text style={[styles.toggleText, { color: filterType === 'daily' ? '#FFFFFF' : theme.colors.text }]}>
                        Daily Wise
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[
                        styles.toggleBtn,
                        {
                            backgroundColor: filterType === 'monthly' ? theme.colors.primary : theme.colors.card,
                            borderColor: filterType === 'monthly' ? theme.colors.primary : theme.colors.border,
                        },
                    ]}
                    onPress={() => setFilterType('monthly')}
                    activeOpacity={0.8}
                >
                    <Text style={[styles.toggleText, { color: filterType === 'monthly' ? '#FFFFFF' : theme.colors.text }]}>
                        Monthly Wise
                    </Text>
                </TouchableOpacity>
            </View>

            {/* Date/Month Selection */}
            {filterType === 'daily' ? (
                <View style={styles.dateFilterSection}>
                    <Text style={[styles.filterLabel, { color: theme.colors.subText }]}>Report Date</Text>
                    <TouchableOpacity
                        style={[
                            styles.inputContainer,
                            {
                                backgroundColor: theme.colors.card,
                                borderColor: theme.colors.border,
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                paddingVertical: 12,
                                paddingHorizontal: 16
                            }
                        ]}
                        onPress={() => setCalendarModalVisible(true)}
                        activeOpacity={0.7}
                    >
                        <Text style={{ color: theme.colors.text, fontSize: 15, fontWeight: '700' }}>
                            {selectedDate}
                        </Text>
                        <Icon name="calendar" color={theme.colors.primary} size={18} />
                    </TouchableOpacity>
                </View>
            ) : (
                <View style={styles.dateFilterSection}>
                    <Text style={[styles.filterLabel, { color: theme.colors.subText }]}>Report Month</Text>
                    <View style={styles.monthSelectorRow}>
                        <TouchableOpacity
                            onPress={() => {
                                const [y, m] = selectedMonth.split('-').map(Number);
                                let prevMonth = m - 1;
                                let prevYear = y;
                                if (prevMonth === 0) {
                                    prevMonth = 12;
                                    prevYear = y - 1;
                                }
                                setSelectedMonth(`${prevYear}-${String(prevMonth).padStart(2, '0')}`);
                            }}
                            style={[styles.monthSelectorNavBtn, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                            activeOpacity={0.8}
                        >
                            <Icon name="back" color={theme.colors.text} size={16} />
                        </TouchableOpacity>
                        <View style={[styles.monthDisplayCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                            <Icon name="calendar" color={theme.colors.primary} size={16} />
                            <Text style={[styles.monthText, { color: theme.colors.text }]}>
                                {(() => {
                                    const [y, m] = selectedMonth.split('-').map(Number);
                                    const dateObj = new Date(y, m - 1, 1);
                                    return dateObj.toLocaleString('default', { month: 'long', year: 'numeric' });
                                })()}
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={() => {
                                const [y, m] = selectedMonth.split('-').map(Number);
                                let nextMonth = m + 1;
                                let nextYear = y;
                                if (nextMonth === 13) {
                                    nextMonth = 1;
                                    nextYear = y + 1;
                                }
                                setSelectedMonth(`${nextYear}-${String(nextMonth).padStart(2, '0')}`);
                            }}
                            style={[styles.monthSelectorNavBtn, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                            activeOpacity={0.8}
                        >
                            <Icon name="arrow-right" color={theme.colors.text} size={16} />
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* Calendar Modal */}
            <Modal
                visible={calendarModalVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setCalendarModalVisible(false)}
            >
                <TouchableOpacity
                    style={styles.calendarModalOverlay}
                    activeOpacity={1}
                    onPress={() => setCalendarModalVisible(false)}
                >
                    <View style={[styles.calendarCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                        {/* Calendar Header */}
                        <View style={styles.calendarHeader}>
                            <TouchableOpacity onPress={prevMonth} style={[styles.monthNavBtn, { backgroundColor: theme.colors.primary + '0F' }]} activeOpacity={0.7}>
                                <Icon name="back" color={theme.colors.primary} size={18} />
                            </TouchableOpacity>
                            <Text style={[styles.calendarMonthText, { color: theme.colors.text }]}>
                                {calendarMonthDate.toLocaleString('default', { month: 'long' })} {calendarMonthDate.getFullYear()}
                            </Text>
                            <TouchableOpacity onPress={nextMonth} style={[styles.monthNavBtn, { backgroundColor: theme.colors.primary + '0F' }]} activeOpacity={0.7}>
                                <Icon name="arrow-right" color={theme.colors.primary} size={18} />
                            </TouchableOpacity>
                        </View>

                        {/* Weekday headers */}
                        <View style={styles.weekHeaders}>
                            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((dayName) => (
                                <Text key={dayName} style={[styles.weekDayText, { color: theme.colors.subText }]}>
                                    {dayName}
                                </Text>
                            ))}
                        </View>

                        {/* Calendar Grid */}
                        <View style={styles.calendarGrid}>
                            {daysArray.map((day, idx) => {
                                if (day === null) {
                                    return <View key={`empty-${idx}`} style={styles.calendarDayCell} />;
                                }
                                const selected = isSelected(day);
                                return (
                                    <TouchableOpacity
                                        key={`day-${day}`}
                                        style={[
                                            styles.calendarDayCell,
                                            selected && { backgroundColor: theme.colors.primary, borderRadius: 18 }
                                        ]}
                                        onPress={() => handleSelectDay(day)}
                                        activeOpacity={0.8}
                                    >
                                        <Text
                                            style={[
                                                styles.calendarDayText,
                                                { color: selected ? '#FFFFFF' : theme.colors.text }
                                            ]}
                                        >
                                            {day}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Calendar Footer */}
                        <TouchableOpacity
                            style={[styles.closeCalendarBtn, { borderTopColor: theme.colors.border }]}
                            onPress={() => setCalendarModalVisible(false)}
                            activeOpacity={0.7}
                        >
                            <Text style={{ color: theme.colors.error, fontWeight: '700', fontSize: 14 }}>Close</Text>
                        </TouchableOpacity>
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* Search Option */}
            <View style={[styles.searchSection, { zIndex: 40, elevation: 40 }]}>
                <Text style={[styles.filterLabel, { color: theme.colors.subText }]}>Search Subordinates</Text>
                <View style={{ position: 'relative' }}>
                    <View style={[
                        styles.inputContainer,
                        {
                            backgroundColor: theme.colors.card,
                            borderColor: searchDropdownVisible ? theme.colors.primary : theme.colors.border,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingRight: 12
                        }
                    ]}>
                        <TextInput
                            style={[styles.textInputVal, { color: theme.colors.text, flex: 1 }]}
                            value={searchQuery}
                            onChangeText={(text) => {
                                setSearchQuery(text);
                                setSearchDropdownVisible(true);
                            }}
                            onFocus={() => setSearchDropdownVisible(true)}
                            placeholder="Search by name, ID, or department..."
                            placeholderTextColor={theme.colors.subText}
                        />
                        <TouchableOpacity
                            onPress={() => setSearchDropdownVisible(!searchDropdownVisible)}
                            activeOpacity={0.7}
                            style={[styles.chevronWrap, { backgroundColor: theme.colors.primary + '12' }]}
                        >
                            <Text style={{ fontSize: 10, color: theme.colors.primary, fontWeight: '800' }}>
                                {searchDropdownVisible ? '▲' : '▼'}
                            </Text>
                        </TouchableOpacity>
                    </View>

                </View>
            </View>

            {/* Filters Section (Dept & Designation in a row) */}
            <View style={[styles.filtersRow, { zIndex: 15 }]}>
                <View style={{ flex: 1, marginRight: 6, position: 'relative', zIndex: deptDropdownVisible ? 30 : 10 }}>
                    <Text style={[styles.filterLabel, { color: theme.colors.subText }]}>Department</Text>
                    <TouchableOpacity
                        style={[
                            styles.dropdownTrigger,
                            { backgroundColor: theme.colors.card, borderColor: deptDropdownVisible ? theme.colors.primary : theme.colors.border },
                        ]}
                        onPress={() => {
                            setDeptDropdownVisible(!deptDropdownVisible);
                            setDesgDropdownVisible(false);
                        }}
                        activeOpacity={0.8}
                    >
                        <Text style={[styles.dropdownTriggerText, { color: theme.colors.text }]} numberOfLines={1}>{selectedDept}</Text>
                        <View style={[styles.chevronWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                            <Text style={{ fontSize: 10, color: theme.colors.primary, fontWeight: '800' }}>
                                {deptDropdownVisible ? '▲' : '▼'}
                            </Text>
                        </View>
                    </TouchableOpacity>

                    {deptDropdownVisible && (
                        <View style={[styles.dropdownOptions, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                            <ScrollView nestedScrollEnabled style={styles.dropdownScroll}>
                                {departments.map((dept) => (
                                    <TouchableOpacity
                                        key={dept}
                                        style={[
                                            styles.dropdownItem,
                                            {
                                                borderBottomColor: theme.colors.border,
                                                backgroundColor: dept === selectedDept ? theme.colors.primary + '0C' : 'transparent',
                                            },
                                        ]}
                                        onPress={() => {
                                            setSelectedDept(dept);
                                            setDeptDropdownVisible(false);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <Text
                                            style={[
                                                styles.dropdownItemText,
                                                { color: dept === selectedDept ? theme.colors.primary : theme.colors.text },
                                            ]}
                                        >
                                            {dept}
                                        </Text>
                                        {dept === selectedDept && <Icon name="checkmark" color={theme.colors.primary} size={14} />}
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        </View>
                    )}
                </View>

                <View style={{ flex: 1, marginLeft: 6, position: 'relative', zIndex: desgDropdownVisible ? 30 : 10 }}>
                    <Text style={[styles.filterLabel, { color: theme.colors.subText }]}>Designation</Text>
                    <TouchableOpacity
                        style={[
                            styles.dropdownTrigger,
                            { backgroundColor: theme.colors.card, borderColor: desgDropdownVisible ? theme.colors.primary : theme.colors.border },
                        ]}
                        onPress={() => {
                            setDesgDropdownVisible(!desgDropdownVisible);
                            setDeptDropdownVisible(false);
                        }}
                        activeOpacity={0.8}
                    >
                        <Text style={[styles.dropdownTriggerText, { color: theme.colors.text }]} numberOfLines={1}>{selectedDesg}</Text>
                        <View style={[styles.chevronWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                            <Text style={{ fontSize: 10, color: theme.colors.primary, fontWeight: '800' }}>
                                {desgDropdownVisible ? '▲' : '▼'}
                            </Text>
                        </View>
                    </TouchableOpacity>

                    {desgDropdownVisible && (
                        <View style={[styles.dropdownOptions, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                            <ScrollView nestedScrollEnabled style={styles.dropdownScroll}>
                                {designations.map((desg) => (
                                    <TouchableOpacity
                                        key={desg}
                                        style={[
                                            styles.dropdownItem,
                                            {
                                                borderBottomColor: theme.colors.border,
                                                backgroundColor: desg === selectedDesg ? theme.colors.primary + '0C' : 'transparent',
                                            },
                                        ]}
                                        onPress={() => {
                                            setSelectedDesg(desg);
                                            setDesgDropdownVisible(false);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <Text
                                            style={[
                                                styles.dropdownItemText,
                                                { color: desg === selectedDesg ? theme.colors.primary : theme.colors.text },
                                            ]}
                                        >
                                            {desg}
                                        </Text>
                                        {desg === selectedDesg && <Icon name="checkmark" color={theme.colors.primary} size={14} />}
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        </View>
                    )}
                </View>
            </View>

            {/* Metrics Banner */}
            <View style={styles.infoBanner}>
                <View style={[styles.bannerCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                    <View style={[styles.bannerAccentBar, { backgroundColor: theme.colors.warning }]} />
                    <View style={[styles.infoIconWrapper, { backgroundColor: theme.colors.warning + '15' }]}>
                        <Icon name="late" color={theme.colors.warning} size={24} />
                    </View>
                    <View style={styles.bannerTextContainer}>
                        <Text style={[styles.bannerTitle, { color: theme.colors.text }]}>
                            {filteredLateRecords.length} Late Arrivals
                        </Text>
                        <Text style={[styles.bannerDesc, { color: theme.colors.subText }]}>
                            Shift Start Time: 09:40 AM • Calculated daily checking logs
                        </Text>
                    </View>
                </View>
            </View>

            {/* Report List */}
            {loading ? (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                </View>
            ) : (
                <FlatList
                    data={filteredLateRecords}
                    keyExtractor={(item) => item.employeeId}
                    renderItem={({ item }) => {
                        const isNotifying = notifyingMap[item.employeeId] || false;
                        const initials = item.employeeName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

                        return (
                            <View style={[styles.reportCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                <View style={styles.cardHeader}>
                                    <View style={[styles.avatar, { backgroundColor: theme.colors.primary + '14', borderColor: theme.colors.primary + '2A' }]}>
                                        <Text style={[styles.avatarText, { color: theme.colors.primary }]}>
                                            {initials}
                                        </Text>
                                    </View>
                                    <View style={styles.meta}>
                                        <Text style={[styles.empName, { color: theme.colors.text }]} numberOfLines={1}>{item.employeeName}</Text>
                                        <Text style={[styles.empDept, { color: theme.colors.subText }]} numberOfLines={1}>{item.employeeId} • {item.department}</Text>
                                        {filterType === 'monthly' && (
                                            <View style={styles.dateChipRow}>
                                                <View style={[styles.dateChipDot, { backgroundColor: theme.colors.accent }]} />
                                                <Text style={{ fontSize: 10, fontWeight: '700', color: theme.colors.accent }}>
                                                    Date: {item.date}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                    <View style={[styles.deviationContainer, { backgroundColor: theme.colors.error + '12' }]}>
                                        <Text style={[styles.deviationText, { color: theme.colors.error }]}>+{item.lateMinutes}m</Text>
                                        <Text style={[styles.deviationLabel, { color: theme.colors.subText }]}>late</Text>
                                    </View>
                                </View>

                                <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

                                <View style={styles.timeBreakdown}>
                                    <View style={[styles.timeCell, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}>
                                        <Text style={[styles.timeLabel, { color: theme.colors.subText }]}>Shift Check-In</Text>
                                        <Text style={[styles.timeVal, { color: theme.colors.text }]}>09:40 AM</Text>
                                    </View>
                                    <View style={[styles.timeCell, { backgroundColor: theme.colors.error + '0D', borderColor: theme.colors.error + '22' }]}>
                                        <Text style={[styles.timeLabel, { color: theme.colors.error }]}>Actual In</Text>
                                        <Text style={[styles.timeVal, { color: theme.colors.error }]}>{formatTimeString(item.firstIn)}</Text>
                                    </View>
                                    <View style={[styles.timeCell, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}>
                                        <Text style={[styles.timeLabel, { color: theme.colors.subText }]}>Verification</Text>
                                        <Text style={[styles.timeVal, { color: theme.colors.text }]}>Face</Text>
                                    </View>
                                </View>

                                {(() => {
                                    const permStatus = getPermissionStatusForDate(storedApplications, item.employeeId, item.date || selectedDate);
                                    if (permStatus.hasPermission) {
                                        const isApproved = permStatus.status === 'Approved';
                                        const isPending = permStatus.status === 'Pending';
                                        const statusColor = isApproved ? '#10B981' : isPending ? '#F59E0B' : '#EF4444';
                                        const statusBg = isApproved ? 'rgba(16, 185, 129, 0.1)' : isPending ? 'rgba(245, 158, 11, 0.1)' : 'rgba(239, 68, 68, 0.1)';
                                        const statusBorder = isApproved ? 'rgba(16, 185, 129, 0.3)' : isPending ? 'rgba(245, 158, 11, 0.3)' : 'rgba(239, 68, 68, 0.3)';

                                        return (
                                            <View style={[styles.permissionStatusRow, { backgroundColor: statusBg, borderColor: statusBorder }]}>
                                                <Icon
                                                    name={isApproved ? 'checkmark' : isPending ? 'alert' : 'close'}
                                                    color={statusColor}
                                                    size={14}
                                                />
                                                <View style={{ flex: 1, marginLeft: 8 }}>
                                                    <Text style={[styles.permissionStatusTitle, { color: statusColor }]}>
                                                        {isApproved
                                                            ? `Permission Approved • Late Punch Waived (${permStatus.record?.duration || '1.0 Hr'})`
                                                            : isPending
                                                            ? `Late Coming Permission Applied (${permStatus.record?.duration || '1.0 Hr'}) • Pending Approval`
                                                            : `Late Waiver Declined (${permStatus.record?.approverRemarks || 'Not approved'})`}
                                                    </Text>
                                                    {permStatus.record?.reason && (
                                                        <Text style={[styles.permissionStatusReason, { color: theme.colors.subText }]} numberOfLines={1}>
                                                            Reason: {permStatus.record.reason}
                                                        </Text>
                                                    )}
                                                </View>
                                            </View>
                                        );
                                    }

                                    return (
                                        <View style={[styles.cardActions, { borderTopColor: theme.colors.border }]}>
                                            <TouchableOpacity
                                                style={[
                                                    styles.applyLatePermBtn,
                                                    {
                                                        backgroundColor: theme.colors.primary + '10',
                                                        borderColor: theme.colors.primary + '30',
                                                    },
                                                ]}
                                                onPress={() => navigation.navigate('ApplyLeavePermission', {
                                                    initialTab: 'PERMISSION',
                                                    permissionType: 'Late Coming Permission',
                                                    date: item.date || selectedDate,
                                                    fromTime: '09:40 AM',
                                                    toTime: '10:40 AM',
                                                    durationHours: 1.0,
                                                    reason: `Late arrival punch waiver for ${item.employeeName} on ${item.date || selectedDate}`
                                                })}
                                                activeOpacity={0.8}
                                            >
                                                <Icon name="calendar" color={theme.colors.primary} size={14} />
                                                <Text style={[styles.applyLatePermText, { color: theme.colors.primary }]}>
                                                    Apply Late Exemption Permission
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                    );
                                })()}
                            </View>
                        );
                    }}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <View style={[styles.emptyIconWrap, { backgroundColor: theme.colors.success + '12' }]}>
                                <Icon name="checkmark" color={theme.colors.success} size={28} />
                            </View>
                            <Text style={[styles.emptyText, { color: theme.colors.text }]}>No late check-ins for this filter</Text>
                        </View>
                    }
                    contentContainerStyle={styles.listContainer}
                />
            )}
            {/* Search Dropdown list positioned absolute relative to the screen root! */}
            {searchDropdownVisible && (
                <ScrollView
                    keyboardShouldPersistTaps="handled"
                    style={[
                        styles.searchDropdownOptions,
                        {
                            backgroundColor: theme.colors.card,
                            borderColor: theme.colors.border,
                            top: 318, // Aligns perfectly below the search text input!
                            left: 20,
                            right: 20
                        }
                    ]}
                >
                    <TouchableOpacity
                        style={[
                            styles.dropdownItem,
                            {
                                borderBottomColor: theme.colors.border,
                                backgroundColor: searchQuery === '' ? theme.colors.primary + '0C' : 'transparent',
                            },
                        ]}
                        onPress={() => {
                            setSearchQuery('');
                            setSearchDropdownVisible(false);
                            setSelectedDept('All');
                            setSelectedDesg('All');
                        }}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.dropdownItemText, { color: searchQuery === '' ? theme.colors.primary : theme.colors.text }]}>
                            All Subordinates
                        </Text>
                    </TouchableOpacity>
                    {uniqueEmployees
                        .filter(emp =>
                            emp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            emp.id.toLowerCase().includes(searchQuery.toLowerCase())
                        )
                        .map((emp) => {
                            const empInitials = emp.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                            return (
                                <TouchableOpacity
                                    key={emp.id}
                                    style={[
                                        styles.dropdownItem,
                                        {
                                            borderBottomColor: theme.colors.border,
                                            backgroundColor: searchQuery === emp.name ? theme.colors.primary + '0C' : 'transparent',
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                        },
                                    ]}
                                    onPress={() => {
                                        setSearchQuery(emp.name);
                                        setSearchDropdownVisible(false);
                                        if (emp.department) setSelectedDept(emp.department);
                                        if (emp.designation) setSelectedDesg(emp.designation);
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                                        <View style={[
                                            styles.avatar,
                                            styles.avatarSmall,
                                            { backgroundColor: theme.colors.primary + '14', borderColor: theme.colors.primary + '2A' }
                                        ]}>
                                            <Text style={[styles.avatarTextSmall, { color: theme.colors.primary }]}>
                                                {empInitials}
                                            </Text>
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={[styles.dropdownItemText, { color: searchQuery === emp.name ? theme.colors.primary : theme.colors.text, fontWeight: '700' }]}>
                                                {emp.name}
                                            </Text>
                                            <Text style={{ fontSize: 11, color: theme.colors.subText, marginTop: 2 }}>
                                                ID: {emp.id}
                                            </Text>
                                        </View>
                                    </View>
                                    {searchQuery === emp.name && <Icon name="checkmark" color={theme.colors.primary} size={14} />}
                                </TouchableOpacity>
                            );
                        })}
                </ScrollView>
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
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingTop: 52,
        paddingBottom: 20,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 6,
        overflow: 'hidden',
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
        flex: 1,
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
    dateFilterSection: {
        paddingHorizontal: 20,
        paddingTop: 16,
    },
    inputContainer: {
        borderRadius: 16,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingVertical: 4,
    },
    textInputVal: {
        fontSize: 15,
        fontWeight: '700',
        padding: 0,
        height: 48,
    },
    filterSection: {
        paddingHorizontal: 20,
        paddingTop: 16,
    },
    filterLabel: {
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        marginBottom: 8,
    },
    deptScroll: {
        flexDirection: 'row',
    },
    filterTab: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        marginRight: 8,
        height: 36,
    },
    filterTabText: {
        fontSize: 13,
        fontWeight: '600',
    },
    infoBanner: {
        paddingHorizontal: 20,
        marginTop: 16,
    },
    bannerCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        overflow: 'hidden',
    },
    bannerAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: 4,
        bottom: 0,
    },
    infoIconWrapper: {
        width: 44,
        height: 44,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 6,
    },
    bannerTextContainer: {
        marginLeft: 16,
        flex: 1,
    },
    bannerTitle: {
        fontSize: 15,
        fontWeight: '800',
    },
    bannerDesc: {
        fontSize: 11,
        fontWeight: '600',
        marginTop: 2,
    },
    listContainer: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 40,
    },
    reportCard: {
        borderRadius: 20,
        borderWidth: 1,
        padding: 16,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.03,
        shadowRadius: 3,
        elevation: 1,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatar: {
        width: 42,
        height: 42,
        borderRadius: 21,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarSmall: {
        width: 32,
        height: 32,
        borderRadius: 16,
        marginRight: 10,
    },
    avatarText: {
        fontSize: 14,
        fontWeight: '800',
    },
    avatarTextSmall: {
        fontSize: 12,
        fontWeight: '800',
    },
    meta: {
        flex: 1,
        marginLeft: 12,
    },
    empName: {
        fontSize: 15,
        fontWeight: '800',
    },
    empDept: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 2,
    },
    dateChipRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginTop: 3,
    },
    dateChipDot: {
        width: 4,
        height: 4,
        borderRadius: 2,
    },
    deviationContainer: {
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 10,
    },
    deviationText: {
        fontSize: 15,
        fontWeight: '900',
    },
    deviationLabel: {
        fontSize: 9,
        fontWeight: '700',
        textTransform: 'uppercase',
        marginTop: 1,
    },
    divider: {
        height: 1,
        marginVertical: 12,
    },
    timeBreakdown: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 6,
    },
    timeCell: {
        flex: 1,
        borderRadius: 12,
        borderWidth: 0.5,
        paddingHorizontal: 8,
        paddingVertical: 8,
        alignItems: 'center',
    },
    timeLabel: {
        fontSize: 9,
        fontWeight: '700',
        textTransform: 'uppercase',
    },
    timeVal: {
        fontSize: 13,
        fontWeight: '800',
        marginTop: 4,
    },
    cardActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginTop: 14,
        borderTopWidth: 0.5,
        paddingTop: 12,
    },
    permissionStatusRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginTop: 12,
        padding: 10,
        borderRadius: 12,
        borderWidth: 1,
    },
    permissionStatusTitle: {
        fontSize: 12,
        fontWeight: '800',
    },
    permissionStatusReason: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 2,
    },
    applyLatePermBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 9,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
    },
    applyLatePermText: {
        fontSize: 12,
        fontWeight: '800',
    },
    actionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
    },
    actionBtnText: {
        marginLeft: 6,
        fontSize: 12,
        fontWeight: '700',
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    emptyIconWrap: {
        width: 60,
        height: 60,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    emptyText: {
        fontSize: 14,
        fontWeight: '600',
    },
    dateInputRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    calendarIconBtn: {
        width: 48,
        height: 48,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 12,
    },
    calendarModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    calendarCard: {
        width: 320,
        borderRadius: 24,
        padding: 20,
        borderWidth: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 10,
    },
    calendarHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    monthNavBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    calendarMonthText: {
        fontSize: 16,
        fontWeight: '800',
    },
    weekHeaders: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    weekDayText: {
        width: 36,
        textAlign: 'center',
        fontSize: 12,
        fontWeight: '700',
    },
    calendarGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'flex-start',
    },
    calendarDayCell: {
        width: 36,
        height: 36,
        justifyContent: 'center',
        alignItems: 'center',
        marginHorizontal: 2,
        marginVertical: 4,
    },
    calendarDayText: {
        fontSize: 14,
        fontWeight: '700',
    },
    closeCalendarBtn: {
        alignItems: 'center',
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 0.5,
    },
    searchSection: {
        paddingHorizontal: 20,
        paddingTop: 16,
    },
    filtersRow: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        paddingTop: 16,
    },
    dropdownTrigger: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderRadius: 16,
        borderWidth: 1,
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    dropdownTriggerText: {
        fontSize: 15,
        fontWeight: '700',
        flex: 1,
    },
    chevronWrap: {
        width: 28,
        height: 28,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    dropdownOptions: {
        position: 'absolute',
        top: '100%',
        left: 0,
        right: 0,
        borderRadius: 16,
        borderWidth: 1,
        marginTop: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 8,
        elevation: 8,
        zIndex: 20,
    },
    dropdownScroll: {
        maxHeight: 200,
    },
    dropdownItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 0.5,
    },
    dropdownItemText: {
        fontSize: 14,
        fontWeight: '600',
    },
    searchDropdownOptions: {
        position: 'absolute',
        top: '100%',
        left: 0,
        right: 0,
        borderRadius: 16,
        borderWidth: 1,
        marginTop: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 8,
        elevation: 50,
        zIndex: 100,
        maxHeight: 220,
        overflow: 'hidden',
    },
    toggleContainer: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        marginTop: 16,
        gap: 10,
    },
    toggleBtn: {
        flex: 1,
        height: 42,
        borderRadius: 12,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    toggleText: {
        fontSize: 13,
        fontWeight: '700',
    },
    monthSelectorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 4,
    },
    monthSelectorNavBtn: {
        width: 44,
        height: 44,
        borderRadius: 14,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    monthDisplayCard: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 14,
        borderWidth: 1,
        height: 44,
        marginHorizontal: 8,
        gap: 8,
    },
    monthText: {
        fontSize: 14,
        fontWeight: '700',
    },
});

export default LateComingReportScreen;