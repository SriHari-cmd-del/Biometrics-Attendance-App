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
import { useAppTheme } from '../core/theme/theme';
import { useNavigation } from '@react-navigation/native';
import Icon from '../components/ui/AppIcon';
import { useAppSelector } from '../state/hooks';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';

interface LunchBreakRecord {
    employeeId: string;
    employeeName: string;
    department: string;
    designation: string;
    gender: string;
    lunchOut: string | null;
    lunchIn: string | null;
    duration: number;
    excessMinutes: number;
    status: string;
}



export const LunchBreakReportScreen = () => {
    const { theme } = useAppTheme();
    const navigation = useNavigation<any>();

    const user = useAppSelector((state) => state.auth.user);
    const [selectedDept, setSelectedDept] = useState('All');
    const [selectedDesg, setSelectedDesg] = useState('All');
    const [lunchRecords, setLunchRecords] = useState<LunchBreakRecord[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

    const [departments, setDepartments] = useState<string[]>(['All']);
    const [designations, setDesignations] = useState<string[]>(['All']);
    const [calendarModalVisible, setCalendarModalVisible] = useState(false);
    const [calendarMonthDate, setCalendarMonthDate] = useState(new Date());
    const [searchQuery, setSearchQuery] = useState('');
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

    const fetchLunchReport = async () => {
        const reportPersonId = user?.EmployeeCode || user?.EmployeeId || user?.id;
        if (!reportPersonId) return;

        setLoading(true);
        try {
            const response = await apiClient.get(
                `${ENDPOINTS.GET_LUNCH_BREAK_REPORT}?reportPersonId=${reportPersonId}&date=${selectedDate}`
            );
            const resData = response.data;
            if (resData.success && Array.isArray(resData.data)) {
                setLunchRecords(resData.data);

                const uniqueDepts = ['All', ...new Set(resData.data.map((r: any) => r.department).filter(Boolean) as string[])];
                setDepartments(uniqueDepts);

                const uniqueDesgs = ['All', ...new Set(resData.data.map((r: any) => r.designation).filter(Boolean) as string[])];
                setDesignations(uniqueDesgs);
            } else {
                Alert.alert('Error', resData.message || 'Failed to retrieve lunch break report');
            }
        } catch (error: any) {
            console.error('Fetch lunch report error:', error);
            const errorMsg = error.response?.data?.detail?.message ||
                error.response?.data?.detail ||
                error.message ||
                'Failed to fetch lunch break report';
            Alert.alert('Network Error', errorMsg);
            setLunchRecords([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLunchReport();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedDate, user]);

    const filteredRecords = lunchRecords.filter((rec) => {
        const matchesDept = selectedDept === 'All' || rec.department === selectedDept;
        const matchesDesg = selectedDesg === 'All' || rec.designation === selectedDesg;
        const matchesSearch =
            rec.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
            rec.employeeId.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesDept && matchesDesg && matchesSearch;
    });

    const activeCount = filteredRecords.length;
    const normalCount = filteredRecords.filter((r) => r.lunchOut && r.lunchIn && r.excessMinutes === 0).length;
    const excessCount = filteredRecords.filter((r) => r.excessMinutes > 0).length;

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

    const getMonthName = (monthIndex: number) => {
        const names = [
            'January', 'February', 'March', 'April', 'May', 'June',
            'July', 'August', 'September', 'October', 'November', 'December'
        ];
        return names[monthIndex];
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header */}
            <View style={[styles.header, { backgroundColor: theme.colors.primary }]}>
                <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
                    <Icon name="back" color="#FFFFFF" size={22} />
                </TouchableOpacity>
                <View style={styles.headerTitleWrap}>
                    <Text style={styles.title}>Lunch Break Report</Text>
                    <View style={styles.headerSubRow}>
                        <View style={[styles.headerDot, { backgroundColor: theme.colors.accent }]} />
                        <Text style={[styles.headerSub, { color: theme.colors.accent }]}>
                            {excessCount} exceeded limit today
                        </Text>
                    </View>
                </View>
                <View style={{ width: 40 }} />
            </View>

            {/* Filter Section */}
            <View style={styles.filterSection}>
                {/* Search Bar */}
                <View style={[styles.searchBar, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                    <Icon name="search" color={theme.colors.subText} size={16} />
                    <TextInput
                        placeholder="Search employee..."
                        placeholderTextColor={theme.colors.subText}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        style={[styles.searchInput, { color: theme.colors.text }]}
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                            <Icon name="close" color={theme.colors.subText} size={16} />
                        </TouchableOpacity>
                    )}
                </View>

                {/* Filters Row: Dept & Designation Dropdowns */}
                <View style={{ flexDirection: 'row', marginBottom: 5, marginTop: 10 }}>
                    <View style={{ flex: 1, marginRight: 6 }}>
                        <TouchableOpacity
                            style={[styles.dropdownTrigger, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                            onPress={() => {
                                setDeptDropdownVisible(!deptDropdownVisible);
                                setDesgDropdownVisible(false);
                            }}
                            activeOpacity={0.8}
                        >
                            <Text style={[styles.dropdownTriggerText, { color: theme.colors.text }]} numberOfLines={1}>
                                Dept: {selectedDept}
                            </Text>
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
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>
                        )}
                    </View>

                    <View style={{ flex: 1, marginLeft: 6 }}>
                        <TouchableOpacity
                            style={[styles.dropdownTrigger, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                            onPress={() => {
                                setDesgDropdownVisible(!desgDropdownVisible);
                                setDeptDropdownVisible(false);
                            }}
                            activeOpacity={0.8}
                        >
                            <Text style={[styles.dropdownTriggerText, { color: theme.colors.text }]} numberOfLines={1}>
                                Desg: {selectedDesg}
                            </Text>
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
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>
                        )}
                    </View>
                </View>

                {/* Click-to-Open Date Selector */}
                <View style={styles.dateFilterSection}>
                    <Text style={[styles.filterLabel, { color: theme.colors.subText }]}>Report Date</Text>
                    <TouchableOpacity
                        style={[styles.dateInputRow, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                        onPress={() => setCalendarModalVisible(true)}
                        activeOpacity={0.8}
                    >
                        <Text style={[styles.dateDisplayVal, { color: theme.colors.text }]}>{selectedDate}</Text>
                        <View style={[styles.calendarIconBtn, { backgroundColor: theme.colors.primary }]}>
                            <Icon name="calendar" color="#FFFFFF" size={14} />
                        </View>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Quick Metrics Bar */}
            <View style={styles.metricsContainer}>
                <View style={[styles.metricBox, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                    <View style={[styles.metricAccentBar, { backgroundColor: theme.colors.primary }]} />
                    <Text style={[styles.metricVal, { color: theme.colors.primary }]}>{activeCount}</Text>
                    <Text style={[styles.metricLabel, { color: theme.colors.subText }]}>Subordinates</Text>
                </View>
                <View style={[styles.metricBox, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                    <View style={[styles.metricAccentBar, { backgroundColor: theme.colors.success }]} />
                    <Text style={[styles.metricVal, { color: theme.colors.success }]}>{normalCount}</Text>
                    <Text style={[styles.metricLabel, { color: theme.colors.subText }]}>Normal Break</Text>
                </View>
                <View style={[styles.metricBox, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                    <View style={[styles.metricAccentBar, { backgroundColor: theme.colors.error }]} />
                    <Text style={[styles.metricVal, { color: theme.colors.error }]}>{excessCount}</Text>
                    <Text style={[styles.metricLabel, { color: theme.colors.subText }]}>Excess Break</Text>
                </View>
            </View>

            {/* Calendar Modal */}
            <Modal visible={calendarModalVisible} transparent animationType="fade" onRequestClose={() => setCalendarModalVisible(false)}>
                <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setCalendarModalVisible(false)}>
                    <View style={[styles.calendarCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                        <View style={styles.calendarHeader}>
                            <TouchableOpacity onPress={prevMonth} style={[styles.monthArrow, { backgroundColor: theme.colors.primary + '0F' }]}>
                                <Icon name="back" color={theme.colors.primary} size={15} />
                            </TouchableOpacity>
                            <Text style={[styles.calendarMonthText, { color: theme.colors.text }]}>
                                {getMonthName(calendarMonthDate.getMonth())} {calendarMonthDate.getFullYear()}
                            </Text>
                            <TouchableOpacity onPress={nextMonth} style={[styles.monthArrow, { backgroundColor: theme.colors.primary + '0F' }]}>
                                <Icon name="next" color={theme.colors.primary} size={15} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.weekRow}>
                            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                                <Text key={d} style={[styles.weekDayText, { color: theme.colors.subText }]}>{d}</Text>
                            ))}
                        </View>
                        <View style={styles.daysGrid}>
                            {daysArray.map((day, idx) => {
                                if (day === null) {
                                    return <View key={`empty-${idx}`} style={styles.dayCellEmpty} />;
                                }
                                const selected = isSelected(day);
                                return (
                                    <TouchableOpacity
                                        key={`day-${day}`}
                                        style={[
                                            styles.dayCell,
                                            selected && { backgroundColor: theme.colors.primary },
                                        ]}
                                        onPress={() => handleSelectDay(day)}
                                    >
                                        <Text style={[styles.dayText, { color: selected ? '#FFFFFF' : theme.colors.text }]}>{day}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* List */}
            {loading ? (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                </View>
            ) : (
                <FlatList
                    data={filteredRecords}
                    keyExtractor={(item) => item.employeeId}
                    renderItem={({ item }) => {
                        const hasExcess = item.excessMinutes > 0;
                        const hasNoPunch = !item.lunchOut && !item.lunchIn;
                        const initials = item.employeeName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                        const avatarTint = hasNoPunch ? theme.colors.subText : hasExcess ? theme.colors.error : theme.colors.success;

                        return (
                            <View style={[styles.reportCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                <View style={styles.cardHeader}>
                                    <View style={[styles.avatar, { backgroundColor: avatarTint + '14', borderColor: avatarTint + '2A' }]}>
                                        <Text style={[styles.avatarText, { color: avatarTint }]}>
                                            {initials}
                                        </Text>
                                    </View>
                                    <View style={styles.meta}>
                                        <Text style={[styles.empName, { color: theme.colors.text }]} numberOfLines={1}>{item.employeeName}</Text>
                                        <Text style={[styles.empDept, { color: theme.colors.subText }]} numberOfLines={1}>{item.employeeId} • {item.department}</Text>
                                    </View>

                                    {hasNoPunch ? (
                                        <View style={[styles.deviationContainer, { backgroundColor: theme.colors.subText + '18' }]}>
                                            <Text style={[styles.deviationText, { color: theme.colors.subText }]}>No Punch</Text>
                                        </View>
                                    ) : hasExcess ? (
                                        <View style={[styles.deviationContainer, { backgroundColor: theme.colors.error + '12' }]}>
                                            <Text style={[styles.deviationText, { color: theme.colors.error }]}>+{item.excessMinutes}m</Text>
                                            <Text style={[styles.deviationLabel, { color: theme.colors.subText }]}>excess</Text>
                                        </View>
                                    ) : (
                                        <View style={[styles.deviationContainer, { backgroundColor: theme.colors.success + '12' }]}>
                                            <Text style={[styles.deviationText, { color: theme.colors.success }]}>Normal</Text>
                                        </View>
                                    )}
                                </View>

                                <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />

                                <View style={styles.timeBreakdown}>
                                    <View style={[styles.timeCell, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}>
                                        <Text style={[styles.timeLabel, { color: theme.colors.subText }]}>Lunch Out</Text>
                                        <Text style={[styles.timeVal, { color: theme.colors.text }]}>{formatTimeString(item.lunchOut)}</Text>
                                    </View>
                                    <View style={[styles.timeCell, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}>
                                        <Text style={[styles.timeLabel, { color: theme.colors.subText }]}>Lunch In</Text>
                                        <Text style={[styles.timeVal, { color: theme.colors.text }]}>{formatTimeString(item.lunchIn)}</Text>
                                    </View>
                                    <View style={[
                                        styles.timeCell,
                                        {
                                            backgroundColor: hasExcess ? theme.colors.error + '0D' : theme.colors.primary + '0D',
                                            borderColor: hasExcess ? theme.colors.error + '22' : theme.colors.primary + '22',
                                        }
                                    ]}>
                                        <Text style={[styles.timeLabel, { color: hasExcess ? theme.colors.error : theme.colors.primary }]}>Break Taken</Text>
                                        <Text style={[styles.timeVal, { color: hasExcess ? theme.colors.error : theme.colors.primary }]}>
                                            {item.duration > 0 ? `${item.duration} mins` : '--'}
                                        </Text>
                                    </View>
                                    <View style={[styles.timeCell, { backgroundColor: theme.colors.background, borderColor: theme.colors.border }]}>
                                        <Text style={[styles.timeLabel, { color: theme.colors.subText }]}>Status</Text>
                                        <Text style={[
                                            styles.timeVal,
                                            { color: hasNoPunch ? theme.colors.subText : hasExcess ? theme.colors.error : theme.colors.success }
                                        ]}>
                                            {hasNoPunch ? 'No Punch' : hasExcess ? 'Overtime' : 'Normal'}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        );
                    }}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <View style={[styles.emptyIconWrap, { backgroundColor: theme.colors.primary + '12' }]}>
                                <Icon name="search" color={theme.colors.primary} size={24} />
                            </View>
                            <Text style={[styles.emptyText, { color: theme.colors.text }]}>No records match filters</Text>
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
        paddingBottom: 20,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 10,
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
    filterSection: {
        paddingHorizontal: 20,
        marginTop: 20,
        zIndex: 50,
    },
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        borderRadius: 16,
        borderWidth: 1,
        height: 46,
        marginBottom: 8,
    },
    searchInput: {
        flex: 1,
        marginLeft: 8,
        fontSize: 13,
        fontWeight: '600',
    },
    dropdownTrigger: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
        height: 40,
    },
    dropdownTriggerText: {
        fontSize: 12,
        fontWeight: '700',
        flex: 1,
    },
    chevronWrap: {
        width: 18,
        height: 18,
        borderRadius: 6,
        justifyContent: 'center',
        alignItems: 'center',
    },
    dropdownOptions: {
        position: 'absolute',
        top: 42,
        left: 0,
        right: 0,
        borderRadius: 12,
        borderWidth: 1,
        maxHeight: 180,
        elevation: 5,
        zIndex: 100,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
    },
    dropdownScroll: {
        paddingVertical: 4,
    },
    dropdownItem: {
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderBottomWidth: 0.5,
    },
    dropdownItemText: {
        fontSize: 12,
        fontWeight: '600',
    },
    dateFilterSection: {
        marginTop: 12,
    },
    filterLabel: {
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 6,
    },
    dateInputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        borderRadius: 14,
        borderWidth: 1,
        height: 44,
    },
    dateDisplayVal: {
        fontSize: 13,
        fontWeight: '700',
    },
    calendarIconBtn: {
        width: 28,
        height: 28,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    metricsContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        marginTop: 16,
        marginBottom: 8,
    },
    metricBox: {
        flex: 1,
        borderRadius: 16,
        borderWidth: 1,
        paddingVertical: 10,
        paddingHorizontal: 8,
        alignItems: 'center',
        marginHorizontal: 3,
        overflow: 'hidden',
    },
    metricAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 3,
    },
    metricVal: {
        fontSize: 18,
        fontWeight: '800',
        marginTop: 2,
    },
    metricLabel: {
        fontSize: 9,
        fontWeight: '700',
        marginTop: 2,
        textTransform: 'uppercase',
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    calendarCard: {
        width: 320,
        borderRadius: 24,
        borderWidth: 1,
        padding: 18,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.15,
        shadowRadius: 20,
        elevation: 10,
    },
    calendarHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    monthArrow: {
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
    },
    calendarMonthText: {
        fontSize: 15,
        fontWeight: '800',
    },
    weekRow: {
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
    daysGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'flex-start',
    },
    dayCell: {
        width: 36,
        height: 36,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 10,
        marginHorizontal: 2,
        marginVertical: 4,
    },
    dayCellEmpty: {
        width: 36,
        height: 36,
        marginHorizontal: 2,
        marginVertical: 4,
    },
    dayText: {
        fontSize: 12,
        fontWeight: '700',
    },
    listContent: {
        paddingHorizontal: 20,
        paddingBottom: 40,
        paddingTop: 10,
    },
    reportCard: {
        borderRadius: 20,
        borderWidth: 1,
        padding: 14,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.02,
        shadowRadius: 6,
        elevation: 1.5,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatar: {
        width: 38,
        height: 38,
        borderRadius: 12,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarText: {
        fontSize: 13,
        fontWeight: '800',
    },
    meta: {
        flex: 1,
        marginLeft: 12,
    },
    empName: {
        fontSize: 14,
        fontWeight: '800',
    },
    empDept: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 1,
    },
    deviationContainer: {
        paddingHorizontal: 8,
        paddingVertical: 5,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    deviationText: {
        fontSize: 10,
        fontWeight: '800',
    },
    deviationLabel: {
        fontSize: 7,
        fontWeight: '700',
        textTransform: 'uppercase',
        marginTop: 1,
    },
    divider: {
        height: 0.5,
        marginVertical: 12,
        opacity: 0.5,
    },
    timeBreakdown: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 6,
    },
    timeCell: {
        flex: 1,
        alignItems: 'center',
        borderRadius: 10,
        borderWidth: 0.5,
        paddingVertical: 6,
    },
    timeLabel: {
        fontSize: 8,
        fontWeight: '700',
        textTransform: 'uppercase',
    },
    timeVal: {
        fontSize: 11,
        fontWeight: '800',
        marginTop: 4,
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
});

export default LunchBreakReportScreen;