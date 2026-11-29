import React, { useState, useEffect } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity, FlatList, Alert, ScrollView, ActivityIndicator, TextInput,
    Modal,
} from 'react-native';
import { useAppTheme } from '../core/theme';
import { useNavigation } from '@react-navigation/native';
import Icon from '../components/ui/AppIcon';
import { DailyAttendanceRecord } from '../api/types';
import { useAppSelector } from '../state/hooks';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';

export const EarlyExitReportScreen = () => {
    const { theme } = useAppTheme();
    const navigation = useNavigation<any>();

    const user = useAppSelector((state) => state.auth.user);
    const [filterType, setFilterType] = useState<'daily' | 'monthly'>('daily');
    const [selectedDept, setSelectedDept] = useState('All');
    const [selectedDesg, setSelectedDesg] = useState('All');
    const [approvedMap, setApprovedMap] = useState<Record<string, boolean>>({});
    const [justifyingMap, setJustifyingMap] = useState<Record<string, boolean>>({});
    const [earlyRecords, setEarlyRecords] = useState<DailyAttendanceRecord[]>([]);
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
        const fetchEarlyReport = async () => {
            const reportPersonId = user?.EmployeeCode || user?.EmployeeId || user?.id;
            if (!reportPersonId) return;

            setLoading(true);
            try {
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
                    const earlys = resData.data.filter((r: any) => r.isEarlyExit);
                    setEarlyRecords(earlys);

                    const uniqueDepts = ['All', ...new Set(resData.data.map((r: any) => r.department).filter(Boolean) as string[])];
                    setDepartments(uniqueDepts);

                    const uniqueDesgs = ['All', ...new Set(resData.data.map((r: any) => r.designation).filter(Boolean) as string[])];
                    setDesignations(uniqueDesgs);
                } else {
                    Alert.alert('Error', resData.message || 'Failed to retrieve early exit report');
                }
            } catch (error: any) {
                console.error('Fetch early exit report error:', error);
                const errorMsg = error.response?.data?.detail?.message ||
                    error.response?.data?.detail ||
                    error.message ||
                    'Failed to fetch early exit logs';
                Alert.alert('Network Error', errorMsg);
                setEarlyRecords([]);
            } finally {
                setLoading(false);
            }
        };

        fetchEarlyReport();
    }, [user, selectedDate, selectedMonth, filterType]);

    const uniqueEmployees = Array.from(
        new Map(
            earlyRecords.map((r) => [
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

    const filteredEarlyRecords = earlyRecords.filter((p) => {
        const matchesDept = selectedDept === 'All' || p.department === selectedDept;
        const matchesDesg = selectedDesg === 'All' || p.designation === selectedDesg;
        const matchesSearch =
            p.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
            p.employeeId.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (p.department && p.department.toLowerCase().includes(searchQuery.toLowerCase())) ||
            (p.designation && p.designation.toLowerCase().includes(searchQuery.toLowerCase()));
        return matchesDept && matchesDesg && matchesSearch;
    });

    const handleApprove = async (rec: DailyAttendanceRecord) => {
        try {
            const response = await apiClient.post('/approve-early-exit', {
                employeeCode: rec.employeeId,
                employeeName: rec.employeeName,
                earlyExitMinutes: rec.earlyExitMinutes || 0,
                date: selectedDate
            });
            const resData = response.data;
            if (resData.success) {
                setApprovedMap((prev) => ({ ...prev, [rec.employeeId]: true }));
                Alert.alert('Deviation Approved', resData.message);
            } else {
                Alert.alert('Error', resData.message || 'Failed to approve early exit');
            }
        } catch (error: any) {
            console.error('Approve early exit error:', error);
            const errorMsg = error.response?.data?.detail?.message || error.message || 'Failed to waive/approve deviation';
            Alert.alert('Error', errorMsg);
        }
    };

    const handleJustify = async (rec: DailyAttendanceRecord) => {
        setJustifyingMap((prev) => ({ ...prev, [rec.employeeId]: true }));
        try {
            const response = await apiClient.post('/request-early-exit-justification', {
                employeeCode: rec.employeeId,
                employeeName: rec.employeeName,
                earlyExitMinutes: rec.earlyExitMinutes || 0,
                date: selectedDate
            });
            const resData = response.data;
            if (resData.success) {
                Alert.alert('Request Dispatched', resData.message);
            } else {
                Alert.alert('Error', resData.message || 'Failed to dispatch request');
            }
        } catch (error: any) {
            console.error('Justify request error:', error);
            const errorMsg = error.response?.data?.detail?.message || error.message || 'Failed to send justification request';
            Alert.alert('Error', errorMsg);
        } finally {
            setJustifyingMap((prev) => ({ ...prev, [rec.employeeId]: false }));
        }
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

    const getLastPunchTime = (rec: DailyAttendanceRecord) => {
        if (rec.rawPunches && rec.rawPunches.length > 0) {
            const sorted = [...rec.rawPunches].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
            return sorted[sorted.length - 1].timestamp;
        }
        return rec.lastOut;
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header — royal blue + gold */}
            <View style={[styles.header, { backgroundColor: theme.colors.primary }]}>
                <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
                    <Icon name="back" color="#FFFFFF" size={22} />
                </TouchableOpacity>
                <View style={styles.headerTitleWrap}>
                    <Text style={styles.title}>Early Exit Report</Text>
                    <Text style={[styles.headerSub, { color: theme.colors.accent }]}>
                        {filteredEarlyRecords.length} flagged {filterType === 'daily' ? 'today' : 'this month'}
                    </Text>
                </View>
                <View style={{ width: 40 }} />
            </View>

            {/* Filter Mode Selector (Daily vs Monthly) */}
            <View style={styles.toggleContainer}>
                <TouchableOpacity
                    style={[styles.toggleBtn, filterType === 'daily' && { backgroundColor: theme.colors.primary }]}
                    onPress={() => setFilterType('daily')}
                    activeOpacity={0.8}
                >
                    <Text style={[styles.toggleText, { color: filterType === 'daily' ? '#FFFFFF' : theme.colors.text }]}>
                        Daily Wise
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.toggleBtn, filterType === 'monthly' && { backgroundColor: theme.colors.primary }]}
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
                            <TouchableOpacity onPress={prevMonth} style={styles.monthNavBtn} activeOpacity={0.7}>
                                <Icon name="back" color={theme.colors.primary} size={18} />
                            </TouchableOpacity>
                            <Text style={[styles.calendarMonthText, { color: theme.colors.text }]}>
                                {calendarMonthDate.toLocaleString('default', { month: 'long' })} {calendarMonthDate.getFullYear()}
                            </Text>
                            <TouchableOpacity onPress={nextMonth} style={styles.monthNavBtn} activeOpacity={0.7}>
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
                    <View style={[styles.bannerAccentBar, { backgroundColor: theme.colors.info }]} />
                    <View style={[styles.infoIconWrapper, { backgroundColor: theme.colors.info + '15' }]}>
                        <Icon name="early" color={theme.colors.info} size={24} />
                    </View>
                    <View style={styles.bannerTextContainer}>
                        <Text style={[styles.bannerTitle, { color: theme.colors.text }]}>
                            {filteredEarlyRecords.length} Early Departures
                        </Text>
                        <Text style={[styles.bannerDesc, { color: theme.colors.subText }]}>
                            Standard Exit Threshold: 07:30 PM • Calculated daily checking logs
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
                    data={filteredEarlyRecords}
                    keyExtractor={(item) => item.employeeId}
                    renderItem={({ item }) => {
                        const isApproved = approvedMap[item.employeeId] || false;
                        const isJustified = justifyingMap[item.employeeId] || false;
                        const initials = item.employeeName.split(' ').map(n => n[0]).join('');

                        return (
                            <View style={[styles.reportCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                <View style={styles.cardHeader}>
                                    <View style={[styles.avatar, { backgroundColor: item.gender === 'Female' ? '#FEE2E2' : '#DBEAFE' }]}>
                                        <Text style={{ fontSize: 20 }}>
                                            {item.gender === 'Female' ? '👩' : '👨'}
                                        </Text>
                                    </View>
                                    <View style={styles.meta}>
                                        <Text style={[styles.empName, { color: theme.colors.text }]}>{item.employeeName}</Text>
                                        <Text style={[styles.empDept, { color: theme.colors.subText }]}>{item.employeeId} • {item.department}</Text>
                                        {filterType === 'monthly' && (
                                            <Text style={{ fontSize: 10, fontWeight: '700', color: theme.colors.accent, marginTop: 2 }}>
                                                Date: {item.date}
                                            </Text>
                                        )}
                                    </View>
                                    <View style={[styles.deviationContainer, { backgroundColor: theme.colors.info + '12' }]}>
                                        <Text style={[styles.deviationText, { color: theme.colors.info }]}>-{item.earlyExitMinutes}m</Text>
                                        <Text style={[styles.deviationLabel, { color: theme.colors.subText }]}>early</Text>
                                    </View>
                                </View>

                                <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

                                <View style={styles.timeBreakdown}>
                                    <View style={styles.timeCell}>
                                        <Text style={[styles.timeLabel, { color: theme.colors.subText }]}>Actual In</Text>
                                        <Text style={[styles.timeVal, { color: theme.colors.text }]}>{formatTimeString(item.firstIn)}</Text>
                                    </View>
                                    <View style={styles.timeCell}>
                                        <Text style={[styles.timeLabel, { color: theme.colors.subText }]}>Actual Out</Text>
                                        <Text style={[styles.timeVal, { color: theme.colors.primary }]}>{formatTimeString(getLastPunchTime(item))}</Text>
                                    </View>
                                    <View style={styles.timeCell}>
                                        <Text style={[styles.timeLabel, { color: theme.colors.subText }]}>Shift Exit</Text>
                                        <Text style={[styles.timeVal, { color: theme.colors.text }]}>06:45 PM</Text>
                                    </View>
                                    {/* <View style={styles.timeCell}>
                                        <Text style={[styles.timeLabel, { color: theme.colors.subText }]}>Exception</Text>
                                        <Text style={[
                                            styles.timeVal,
                                            { color: isApproved ? theme.colors.success : theme.colors.warning }
                                        ]}>
                                            {isApproved ? 'Approved' : 'Pending'}
                                        </Text>
                                    </View> */}
                                </View>

                                {/* <View style={[styles.cardActions, { borderTopColor: theme.colors.border }]}>
                                    {!isApproved && (
                                        <>
                                            <TouchableOpacity
                                                style={[styles.secondaryActionBtn, { borderColor: theme.colors.border, backgroundColor: theme.colors.inputBackground }]}
                                                onPress={() => handleJustify(item)}
                                                disabled={isJustified}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={[styles.secondaryBtnText, { color: theme.colors.text }]}>
                                                    {isJustified ? 'Requesting...' : 'Request Reason'}
                                                </Text>
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                style={[styles.primaryActionBtn, { backgroundColor: theme.colors.success }]}
                                                onPress={() => handleApprove(item)}
                                                activeOpacity={0.85}
                                            >
                                                <Icon name="checkmark" color="#FFFFFF" size={14} />
                                                <Text style={styles.primaryBtnText}>Waive / Approve</Text>
                                            </TouchableOpacity>
                                        </>
                                    )}
                                    {isApproved && (
                                        <View style={[styles.approvedLabelContainer, { backgroundColor: theme.colors.success + '12' }]}>
                                            <Icon name="checkmark" color={theme.colors.success} size={16} />
                                            <Text style={[styles.approvedLabelText, { color: theme.colors.success }]}>Marked as Approved</Text>
                                        </View>
                                    )}
                                </View> */}
                            </View>
                        );
                    }}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <View style={[styles.emptyIconWrap, { backgroundColor: theme.colors.success + '12' }]}>
                                <Icon name="checkmark" color={theme.colors.success} size={28} />
                            </View>
                            <Text style={[styles.emptyText, { color: theme.colors.text }]}>No early exits registered today</Text>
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
                        .map((emp) => (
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
                                        {
                                            width: 32,
                                            height: 32,
                                            borderRadius: 16,
                                            backgroundColor: emp.gender === 'Female' ? '#FEE2E2' : '#DBEAFE',
                                            marginRight: 10,
                                        }
                                    ]}>
                                        <Text style={{ fontSize: 16 }}>
                                            {emp.gender === 'Female' ? '👩' : '👨'}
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
                        ))}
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

    backBtn: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitleWrap: {
        alignItems: 'center',
    },
    title: {
        fontSize: 17,
        fontWeight: '800',
        color: '#FFFFFF',
    },
    headerSub: {
        fontSize: 11,
        fontWeight: '600',
        marginTop: 2,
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
        padding: 8,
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
    filterLabel: {
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        marginBottom: 8,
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
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatar: {
        width: 42,
        height: 42,
        borderRadius: 21,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarText: {
        fontSize: 14,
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
        paddingHorizontal: 2,
    },
    timeCell: {
        flex: 1,
    },
    timeLabel: {
        fontSize: 10,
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
    secondaryActionBtn: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        marginRight: 8,
    },
    secondaryBtnText: {
        fontSize: 12,
        fontWeight: '700',
    },
    primaryActionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
    },
    primaryBtnText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '700',
        marginLeft: 6,
    },
    approvedLabelContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
    },
    approvedLabelText: {
        marginLeft: 6,
        fontSize: 13,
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
    toggleContainer: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        marginTop: 16,
        gap: 10,
    },
    toggleBtn: {
        flex: 1,
        height: 40,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.08)',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.02)',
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
});

export default EarlyExitReportScreen;