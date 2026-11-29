import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    Alert,
    ScrollView,
    Modal,
    ActivityIndicator,
    TextInput,
    Linking,
} from 'react-native';
import { useAppTheme } from '../core/theme';
import { useNavigation } from '@react-navigation/native';
import Icon from '../components/ui/AppIcon';

import { DailyAttendanceRecord } from '../api/types';
import { useAppSelector } from '../state/hooks';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';

export const AbsentReportScreen = () => {
    const { theme } = useAppTheme();
    const navigation = useNavigation<any>();

    const user = useAppSelector((state) => state.auth.user);
    const [filterType, setFilterType] = useState<'daily' | 'monthly'>('daily');
    const [selectedDept, setSelectedDept] = useState('All');
    const [selectedDesg, setSelectedDesg] = useState('All');
    const [dailyRecords, setDailyRecords] = useState<DailyAttendanceRecord[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
    const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().split('T')[0].substring(0, 7));

    const [departments, setDepartments] = useState<string[]>(['All']);
    const [designations, setDesignations] = useState<string[]>(['All']);
    const [calendarModalVisible, setCalendarModalVisible] = useState(false);
    const [calendarMonthDate, setCalendarMonthDate] = useState(new Date());
    const [searchQuery, setSearchQuery] = useState('');
    const [deptDropdownVisible, setDeptDropdownVisible] = useState(false);
    const [desgDropdownVisible, setDesgDropdownVisible] = useState(false);

    const [leaveModalVisible, setLeaveModalVisible] = useState(false);
    const [targetRec, setTargetRec] = useState<DailyAttendanceRecord | null>(null);
    const [leaveType, setLeaveType] = useState<'Casual' | 'Sick' | 'Earned' | 'Unpaid'>('Casual');
    const [applying, setApplying] = useState(false);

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
        const fetchAbsentReport = async () => {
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
                    setDailyRecords(resData.data);

                    const uniqueDepts = ['All', ...new Set(resData.data.map((r: any) => r.department).filter(Boolean) as string[])];
                    setDepartments(uniqueDepts);

                    const uniqueDesgs = ['All', ...new Set(resData.data.map((r: any) => r.designation).filter(Boolean) as string[])];
                    setDesignations(uniqueDesgs);
                } else {
                    Alert.alert('Error', resData.message || 'Failed to retrieve absent report');
                }
            } catch (error: any) {
                console.error('Fetch absent report error:', error);
                const errorMsg = error.response?.data?.detail?.message ||
                    error.response?.data?.detail ||
                    error.message ||
                    'Failed to fetch absent logs';
                Alert.alert('Network Error', errorMsg);
                setDailyRecords([]);
            } finally {
                setLoading(false);
            }
        };

        fetchAbsentReport();
    }, [user, selectedDate, selectedMonth, filterType]);

    const absentees = dailyRecords.filter((r) => r.status === 'Absent');

    const filteredAbsentees = absentees.filter((rec) => {
        const matchesDept = selectedDept === 'All' || rec.department === selectedDept;
        const matchesDesg = selectedDesg === 'All' || rec.designation === selectedDesg;
        const matchesSearch =
            rec.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
            rec.employeeId.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (rec.department && rec.department.toLowerCase().includes(searchQuery.toLowerCase())) ||
            (rec.designation && rec.designation.toLowerCase().includes(searchQuery.toLowerCase()));
        return matchesDept && matchesDesg && matchesSearch;
    });

    const handleApplyLeave = (rec: DailyAttendanceRecord) => {
        setTargetRec(rec);
        setLeaveType('Casual');
        setLeaveModalVisible(true);
    };

    const submitLeaveApplication = async () => {
        if (!targetRec) return;
        setApplying(true);
        try {
            const response = await apiClient.post('/apply-leave', {
                employeeCode: targetRec.employeeId,
                employeeName: targetRec.employeeName,
                leaveType: leaveType,
                date: targetRec.date || selectedDate
            });
            const resData = response.data;
            if (resData.success) {
                setLeaveModalVisible(false);
                const updated = dailyRecords.map((r) => {
                    const isSameEmp = r.employeeId === targetRec.employeeId;
                    const isSameDate = filterType === 'daily' || r.date === targetRec.date;
                    if (isSameEmp && isSameDate) {
                        return { ...r, status: 'On-Leave' as const };
                    }
                    return r;
                });
                setDailyRecords(updated);
                Alert.alert('Leave Applied', resData.message);
            } else {
                Alert.alert('Error', resData.message || 'Failed to apply leave');
            }
        } catch (error: any) {
            console.error('Apply leave error:', error);
            const errorMsg = error.response?.data?.detail?.message || error.message || 'Failed to submit leave application';
            Alert.alert('Error', errorMsg);
        } finally {
            setApplying(false);
        }
    };

    const handleContact = (rec: DailyAttendanceRecord, method: 'Call' | 'Email') => {
        const email = rec.email;
        const phone = rec.phone;
        if (method === 'Call') {
            if (phone) {
                Linking.openURL(`tel:${phone}`).catch(() => {
                    Alert.alert('Error', 'Unable to initiate call.');
                });
            } else {
                Alert.alert('No Number', 'This employee has no registered phone number.');
            }
        } else {
            if (email) {
                Linking.openURL(`mailto:${email}`).catch(() => {
                    Alert.alert('Error', 'Unable to open mail client.');
                });
            } else {
                Alert.alert('No Email', 'This employee has no registered email address.');
            }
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
                    <Text style={styles.title}>Absent Report</Text>
                    <View style={styles.headerSubRow}>
                        <View style={[styles.headerDot, { backgroundColor: theme.colors.accent }]} />
                        <Text style={[styles.headerSub, { color: theme.colors.accent }]}>
                            {filteredAbsentees.length} unaccounted {filterType === 'daily' ? 'today' : 'this month'}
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
            <View style={styles.searchSection}>
                <Text style={[styles.filterLabel, { color: theme.colors.subText }]}>Search Subordinates</Text>
                <View style={[styles.inputContainer, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                    <TextInput
                        style={[styles.textInputVal, { color: theme.colors.text }]}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        placeholder="Search by name, ID, or department..."
                        placeholderTextColor={theme.colors.subText}
                    />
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
                    <View style={[styles.bannerAccentBar, { backgroundColor: theme.colors.error }]} />
                    <View style={[styles.infoIconWrapper, { backgroundColor: theme.colors.error + '15' }]}>
                        <Icon name="absent" color={theme.colors.error} size={24} />
                    </View>
                    <View style={styles.bannerTextContainer}>
                        <Text style={[styles.bannerTitle, { color: theme.colors.text }]}>
                            {filteredAbsentees.length} Absent Employees
                        </Text>
                        <Text style={[styles.bannerDesc, { color: theme.colors.subText }]}>
                            Active staff members with zero biometric device punches {filterType === 'daily' ? 'today' : 'this month'}.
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
                    data={filteredAbsentees}
                    keyExtractor={(item) => item.employeeId}
                    renderItem={({ item }) => {
                        const initials = item.employeeName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

                        return (
                            <View style={[styles.reportCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                <View style={styles.cardHeader}>
                                    <View style={[styles.avatar, { backgroundColor: theme.colors.error + '12', borderColor: theme.colors.error + '28' }]}>
                                        <Text style={[styles.avatarText, { color: theme.colors.error }]}>
                                            {initials}
                                        </Text>
                                    </View>
                                    <View style={styles.meta}>
                                        <Text style={[styles.empName, { color: theme.colors.text }]} numberOfLines={1}>{item.employeeName}</Text>
                                        <Text style={[styles.empDept, { color: theme.colors.subText }]} numberOfLines={1}>{item.employeeId} • {item.department}</Text>
                                        <Text style={[styles.empDesignation, { color: theme.colors.subText }]} numberOfLines={1}>
                                            {item.designation || 'Staff Member'}
                                        </Text>
                                        {filterType === 'monthly' && (
                                            <View style={styles.dateChipRow}>
                                                <View style={[styles.dateChipDot, { backgroundColor: theme.colors.accent }]} />
                                                <Text style={{ fontSize: 10, fontWeight: '700', color: theme.colors.accent }}>
                                                    Date: {item.date}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                    <View style={[styles.absentBadge, { backgroundColor: theme.colors.error + '15' }]}>
                                        <Text style={[styles.absentBadgeText, { color: theme.colors.error }]}>Absent</Text>
                                    </View>
                                </View>

                                <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

                                <View style={styles.contactDetails}>
                                    <View style={styles.contactRow}>
                                        <Icon name="phone" color={theme.colors.subText} size={13} />
                                        <Text style={[styles.contactText, { color: theme.colors.subText }]}>{item.phone || 'N/A'}</Text>
                                    </View>
                                    <View style={styles.contactRow}>
                                        <Icon name="mail" color={theme.colors.subText} size={13} />
                                        <Text style={[styles.contactText, { color: theme.colors.subText }]}>{item.email || 'N/A'}</Text>
                                    </View>
                                </View>

                                {/* <View style={[styles.cardActions, { borderTopColor: theme.colors.border }]}>
                                    <TouchableOpacity
                                        style={[styles.contactBtn, { borderColor: theme.colors.border, backgroundColor: theme.colors.inputBackground }]}
                                        onPress={() => handleContact(item, 'Call')}
                                        activeOpacity={0.8}
                                    >
                                        <Icon name="phone" color={theme.colors.text} size={14} />
                                        <Text style={[styles.contactBtnText, { color: theme.colors.text }]}>Call</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[styles.contactBtn, { borderColor: theme.colors.border, backgroundColor: theme.colors.inputBackground }]}
                                        onPress={() => handleContact(item, 'Email')}
                                        activeOpacity={0.8}
                                    >
                                        <Icon name="mail" color={theme.colors.text} size={14} />
                                        <Text style={[styles.contactBtnText, { color: theme.colors.text }]}>Email</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[styles.applyLeaveBtn, { backgroundColor: theme.colors.primary }]}
                                        onPress={() => handleApplyLeave(item)}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.applyLeaveBtnText}>Apply Leave</Text>
                                    </TouchableOpacity>
                                </View> */}
                            </View>
                        );
                    }}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <View style={[styles.emptyIconWrap, { backgroundColor: theme.colors.success + '12' }]}>
                                <Icon name="checkmark" color={theme.colors.success} size={30} />
                            </View>
                            <Text style={[styles.emptyText, { color: theme.colors.text }]}>100% attendance achieved today</Text>
                        </View>
                    }
                    contentContainerStyle={styles.listContainer}
                />
            )}

            {/* Apply Leave Modal */}
            <Modal visible={leaveModalVisible} transparent animationType="slide">
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                        <View style={[styles.modalAccentBar, { backgroundColor: theme.colors.accent }]} />
                        <Text style={[styles.modalTitle, { color: theme.colors.text }]}>Apply Official Leave</Text>
                        <Text style={[styles.modalSub, { color: theme.colors.subText }]}>
                            Record leave of absence for {targetRec?.employeeName}
                        </Text>

                        {/* Leave Type Selectors */}
                        <View style={styles.leaveTypeGrid}>
                            {(['Casual', 'Sick', 'Earned', 'Unpaid'] as const).map((type) => (
                                <TouchableOpacity
                                    key={type}
                                    style={[
                                        styles.leaveTypeBtn,
                                        {
                                            backgroundColor: leaveType === type ? theme.colors.primary : theme.colors.inputBackground,
                                            borderColor: leaveType === type ? theme.colors.primary : theme.colors.border,
                                        },
                                    ]}
                                    onPress={() => setLeaveType(type)}
                                    activeOpacity={0.8}
                                >
                                    <Text style={[styles.leaveBtnText, { color: leaveType === type ? '#FFFFFF' : theme.colors.text }]}>
                                        {type}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={[styles.modalCancelBtn, { backgroundColor: theme.colors.inputBackground, borderColor: theme.colors.border }]}
                                onPress={() => setLeaveModalVisible(false)}
                                disabled={applying}
                                activeOpacity={0.8}
                            >
                                <Text style={[styles.modalCancelBtnText, { color: theme.colors.text }]}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.modalConfirmBtn, { backgroundColor: theme.colors.primary }]}
                                onPress={submitLeaveApplication}
                                disabled={applying}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.modalConfirmBtnText}>
                                    {applying ? 'Applying...' : 'Apply Leave'}
                                </Text>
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
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 12,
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
        alignItems: 'center',
    },
    title: {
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
    empDesignation: {
        fontSize: 11,
        fontWeight: '600',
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
    absentBadge: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 10,
    },
    absentBadgeText: {
        fontSize: 10,
        fontWeight: '800',
        textTransform: 'uppercase',
    },
    divider: {
        height: 1,
        marginVertical: 12,
    },
    contactDetails: {
        paddingHorizontal: 2,
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    contactRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 6,
    },
    contactText: {
        fontSize: 12,
        fontWeight: '700',
        marginLeft: 8,
    },
    cardActions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 14,
        borderTopWidth: 0.5,
        paddingTop: 12,
    },
    contactBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
    },
    contactBtnText: {
        fontSize: 12,
        fontWeight: '700',
        marginLeft: 6,
    },
    applyLeaveBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
        justifyContent: 'center',
    },
    applyLeaveBtnText: {
        color: '#FFFFFF',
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
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        width: '85%',
        borderRadius: 20,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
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
        textAlign: 'center',
        marginBottom: 20,
    },
    leaveTypeGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        width: '100%',
        marginBottom: 24,
    },
    leaveTypeBtn: {
        width: '46%',
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
        alignItems: 'center',
        marginVertical: 6,
    },
    leaveBtnText: {
        fontSize: 13,
        fontWeight: '700',
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%',
    },
    modalCancelBtn: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
        alignItems: 'center',
        marginRight: 6,
    },
    modalCancelBtnText: {
        fontSize: 14,
        fontWeight: '700',
    },
    modalConfirmBtn: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: 12,
        alignItems: 'center',
        marginLeft: 6,
    },
    modalConfirmBtnText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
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