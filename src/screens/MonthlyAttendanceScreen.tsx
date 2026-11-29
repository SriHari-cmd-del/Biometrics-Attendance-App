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
    Modal,
    TextInput,
} from 'react-native';
import { useAppTheme } from '../core/theme/theme';
import { useNavigation } from '@react-navigation/native';
import Icon from '../components/ui/AppIcon';
import { Employee } from '../api/types';
import { DailyAttendanceRecord } from '../api/types';
import { useAppSelector } from '../state/hooks';
import { apiClient } from '../api/client';
import { ENDPOINTS } from '../api/endpoint';
import { ApplicationRecord, getAllStoredApplications, getPermissionStatusForDate } from '../libs/storage/leavePermissionStorage';

const getCurrentMonthString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
};

export const MonthlyAttendanceScreen = () => {
    const { theme } = useAppTheme();
    const navigation = useNavigation<any>();
    const goBack = () => navigation.goBack();

    const user = useAppSelector((state) => state.auth.user);
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [selectedEmp, setSelectedEmp] = useState<Employee | null>(null);
    const [empModalVisible, setEmpModalVisible] = useState(false);
    const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthString());
    const [storedApplications, setStoredApplications] = useState<ApplicationRecord[]>([]);
    const [loadingEmployees, setLoadingEmployees] = useState(false);
    const [loadingSummary, setLoadingSummary] = useState(false);
    const [searchText, setSearchText] = useState('');

    const filteredEmployees = employees.filter((emp) => {
        const query = searchText.toLowerCase();
        return (
            emp.name.toLowerCase().includes(query) ||
            emp.id.toLowerCase().includes(query) ||
            emp.department.toLowerCase().includes(query)
        );
    });

    const closeEmpModal = () => {
        setSearchText('');
        setEmpModalVisible(false);
    };

    const [monthlySummary, setMonthlySummary] = useState<{
        presentCount: number;
        absentCount: number;
        lateCount: number;
        earlyCount: number;
        totalWorkingMinutes: number;
        dailyRecords: DailyAttendanceRecord[];
    }>({
        presentCount: 0,
        absentCount: 0,
        lateCount: 0,
        earlyCount: 0,
        totalWorkingMinutes: 0,
        dailyRecords: [],
    });

    const monthlyStatus = monthlySummary.dailyRecords;

    const getAvatarColor = (name: string) => {
        const colors = ['#F87171', '#60A5FA', '#34D399', '#FBBF24', '#818CF8', '#A78BFA'];
        let hash = 0;
        for (let i = 0; i < name.length; i++) {
            hash = name.charCodeAt(i) + ((hash << 5) - hash);
        }
        const index = Math.abs(hash % colors.length);
        return colors[index];
    };

    // Fetch subordinates list on mount
    useEffect(() => {
        const fetchSubordinates = async () => {
            const reportPersonId = user?.EmployeeCode || user?.EmployeeId || user?.id;
            if (!reportPersonId) return;

            setLoadingEmployees(true);
            try {
                const response = await apiClient.get(
                    `${ENDPOINTS.GET_SUBORDINATES}/${reportPersonId}`
                );
                const resData = response.data;
                if (resData.success && Array.isArray(resData.data)) {
                    const mappedEmployees: Employee[] = resData.data.map((emp: any) => ({
                        id: emp.EmployeeCode || emp.EmployeeId?.toString() || '',
                        name: emp.EmployeeName || 'N/A',
                        designation: emp.Designation || 'Staff',
                        department: emp.DepartmentSName || 'Operations',
                        status: emp.Status === 'Working' ? 'Active' : 'Inactive',
                        email: emp.Email || 'N/A',
                        phone: emp.ContactNo || 'N/A',
                        avatarColor: getAvatarColor(emp.EmployeeName || ''),
                        verificationMode: emp.EmployeeRFIDNumber ? 'RFID' : 'Face',
                        gender: emp.Gender || 'Male',
                    }));
                    setEmployees(mappedEmployees);
                    if (mappedEmployees.length > 0) {
                        setSelectedEmp(mappedEmployees[0]);
                    }
                }
            } catch (error) {
                console.error('Fetch subordinates error in monthly timesheet:', error);
                Alert.alert('Error', 'Failed to fetch subordinates list');
                setEmployees([]);
                setSelectedEmp(null);
            } finally {
                setLoadingEmployees(false);
            }
        };

        fetchSubordinates();
    }, [user]);

    // Fetch monthly attendance summary when selected employee or selected month changes
    useEffect(() => {
        const fetchMonthlyAttendance = async () => {
            if (!selectedEmp) return;

            setLoadingSummary(true);
            try {
                // Fetch stored permission applications
                const apps = await getAllStoredApplications();
                setStoredApplications(apps);

                const response = await apiClient.get(
                    `${ENDPOINTS.GET_MONTHLY_ATTENDANCE}?employeeCode=${selectedEmp.id}&month=${selectedMonth}`
                );
                const resData = response.data;
                if (resData.success) {
                    setMonthlySummary({
                        presentCount: resData.presentCount || 0,
                        absentCount: resData.absentCount || 0,
                        lateCount: resData.lateCount || 0,
                        earlyCount: resData.earlyCount || 0,
                        totalWorkingMinutes: resData.totalWorkingMinutes || 0,
                        dailyRecords: resData.dailyRecords || [],
                    });
                }
            } catch (error: any) {
                console.error('Fetch monthly attendance error:', error);
                const errorMsg = error.response?.data?.detail?.message ||
                    error.response?.data?.detail ||
                    error.message ||
                    'Failed to fetch monthly attendance logs';
                Alert.alert('Network Error', errorMsg);
                setMonthlySummary({
                    presentCount: 0,
                    absentCount: 0,
                    lateCount: 0,
                    earlyCount: 0,
                    totalWorkingMinutes: 0,
                    dailyRecords: [],
                });
            } finally {
                setLoadingSummary(false);
            }
        };

        fetchMonthlyAttendance();
    }, [selectedEmp, selectedMonth]);

    const getStatusColor = (rec: DailyAttendanceRecord) => {
        if (rec.status === 'Absent') return theme.colors.error;
        if (rec.status === 'Weekly-Off') return theme.colors.subText;
        if (rec.status === 'On-Leave') return theme.colors.info;
        if (rec.isLate) {
            const permStatus = getPermissionStatusForDate(storedApplications, selectedEmp?.id || '', rec.date);
            if (permStatus.hasPermission && permStatus.status === 'Approved') return '#10B981';
            return theme.colors.warning;
        }
        if (rec.isEarlyExit) return theme.colors.info;
        return theme.colors.success;
    };

    const getStatusLetter = (rec: DailyAttendanceRecord) => {
        if (rec.status === 'Absent') return 'A';
        if (rec.status === 'Weekly-Off') return 'WO';
        if (rec.status === 'On-Leave') return 'L';
        if (rec.isLate) {
            const permStatus = getPermissionStatusForDate(storedApplications, selectedEmp?.id || '', rec.date);
            if (permStatus.hasPermission && permStatus.status === 'Approved') return 'PW'; // Permission Waived
            return 'LT';
        }
        if (rec.isEarlyExit) return 'EE';
        return 'P';
    };

    const getStatusLabel = (rec: DailyAttendanceRecord) => {
        if (rec.status === 'Absent') return 'Absent';
        if (rec.status === 'Weekly-Off') return 'Weekly Off';
        if (rec.status === 'On-Leave') return 'On Leave';

        const permStatus = getPermissionStatusForDate(storedApplications, selectedEmp?.id || '', rec.date);
        if (rec.isLate) {
            if (permStatus.hasPermission && permStatus.status === 'Approved') return 'Late Entry (Permission Approved - Waived)';
            if (permStatus.hasPermission && permStatus.status === 'Pending') return 'Late Entry (Permission Pending Approval)';
            if (rec.isEarlyExit) return 'Late Entry & Early Exit';
            return 'Late Entry';
        }
        if (rec.isEarlyExit) return 'Early Exit';
        return 'Present';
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

    const handleMonthChange = (offset: number) => {
        try {
            const [year, monthNum] = selectedMonth.split('-').map(Number);
            let newMonth = monthNum + offset;
            let newYear = year;
            if (newMonth > 12) {
                newMonth = 1;
                newYear += 1;
            } else if (newMonth < 1) {
                newMonth = 12;
                newYear -= 1;
            }
            setSelectedMonth(`${newYear}-${String(newMonth).padStart(2, '0')}`);
        } catch (e) {
            console.error('Error shifting month:', e);
        }
    };

    const formatDisplayMonth = (monthStr: string) => {
        try {
            const [year, monthNum] = monthStr.split('-').map(Number);
            const date = new Date(year, monthNum - 1, 1);
            return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        } catch (e) {
            return monthStr;
        }
    };

    const handleCellPress = (rec: DailyAttendanceRecord, dayNum: number) => {
        if (!selectedEmp) return;
        const formattedDate = new Date(rec.date).toLocaleDateString('en-US', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });

        const permStatus = getPermissionStatusForDate(storedApplications, selectedEmp.id, rec.date);
        let permNote = '';
        if (permStatus.hasPermission) {
            permNote = `\nPermission: ${permStatus.status === 'Approved' ? 'Approved (Late Waived)' : 'Pending Review'} (${permStatus.record?.duration || '1 hr'})`;
        }

        if (rec.status === 'Weekly-Off') {
            Alert.alert(`Date: ${formattedDate}`, `Status: Weekly Off\nNo biometric transactions recorded.`);
        } else if (rec.status === 'Absent') {
            Alert.alert(`Date: ${formattedDate}`, `Status: Absent\nZero biometric punch-ins logged.`);
        } else {
            const workedHours = rec.totalWorkMinutes > 0
                ? `${Math.floor(rec.totalWorkMinutes / 60)}h ${rec.totalWorkMinutes % 60}m`
                : '0h 0m (Missed Checkout)';

            Alert.alert(
                `Date: ${formattedDate}`,
                `Employee: ${selectedEmp.name}\nStatus: ${getStatusLabel(rec)}${permNote}\n\nFirst In: ${formatTimeString(rec.firstIn)}\nLast Out: ${formatTimeString(rec.lastOut)}\nWork Hours: ${workedHours}\nLate Check: ${rec.isLate ? `Yes (+${rec.lateMinutes}m)` : 'No'}\nEarly Checkout: ${rec.isEarlyExit ? `Yes (-${rec.earlyExitMinutes}m)` : 'No'}`
            );
        }
    };

    const getStartDayOfWeek = (monthStr: string) => {
        try {
            const date = new Date(`${monthStr}-01`);
            return date.getDay();
        } catch (e) {
            return 0;
        }
    };

    const startDayOffset = getStartDayOfWeek(selectedMonth);
    const gridData: (DailyAttendanceRecord | null)[] = [];
    for (let i = 0; i < startDayOffset; i++) {
        gridData.push(null);
    }
    monthlyStatus.forEach((rec) => {
        gridData.push(rec);
    });

    const renderMetricCard = (label: string, value: string | number, iconName: string, color: string, suffix?: string) => {
        return (
            <View style={[styles.summaryCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                <View style={[styles.summaryAccentBar, { backgroundColor: color }]} />
                <View style={styles.metricCardHeader}>
                    <Text style={[styles.summaryLabel, { color: theme.colors.subText }]} numberOfLines={1}>
                        {label}
                    </Text>
                    <View style={[styles.metricIconWrap, { backgroundColor: color + '12' }]}>
                        <Icon name={iconName} color={color} size={14} />
                    </View>
                </View>
                <View style={styles.metricValRow}>
                    <Text style={[styles.summaryVal, { color: theme.colors.text }]}>
                        {value}
                    </Text>
                    {suffix && (
                        <Text style={[styles.metricSuffix, { color: theme.colors.subText }]}>
                            {` ${suffix}`}
                        </Text>
                    )}
                </View>
            </View>
        );
    };

    return (
        <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
            {/* Header */}
            <View style={[styles.header, { backgroundColor: theme.colors.primary }]}>
                <TouchableOpacity style={styles.backBtn} onPress={goBack} activeOpacity={0.7}>
                    <Icon name="back" color="#FFFFFF" size={20} />
                </TouchableOpacity>
                <View style={styles.headerTitleWrap}>
                    <Text style={styles.title}>Monthly Timesheets</Text>
                    <View style={styles.headerSubRow}>
                        <View style={[styles.headerDot, { backgroundColor: theme.colors.accent }]} />
                        <Text style={[styles.headerSub, { color: theme.colors.accent }]} numberOfLines={1}>
                            {selectedEmp?.name || 'Loading...'}
                        </Text>
                    </View>
                </View>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Selection Area */}
                <View style={styles.selectorContainer}>
                    {/* Selected Employee Profile Card */}
                    <View style={[styles.profileCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                        <View style={[styles.profileAccentStrip, { backgroundColor: theme.colors.primary }]} />
                        <View style={styles.profileHeader}>
                            <View style={[styles.avatarLarge, { backgroundColor: selectedEmp?.avatarColor || theme.colors.subText }]}>
                                <Text style={styles.avatarLargeText}>
                                    {selectedEmp?.name ? selectedEmp.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase() : 'EE'}
                                </Text>
                            </View>
                            <View style={styles.profileInfo}>
                                <View style={styles.nameRow}>
                                    <Text style={[styles.profileName, { color: theme.colors.text }]} numberOfLines={1}>
                                        {selectedEmp?.name || 'Select Employee'}
                                    </Text>
                                    {selectedEmp && (
                                        <View style={[
                                            styles.statusBadge,
                                            { backgroundColor: selectedEmp.status === 'Active' ? theme.colors.success + '15' : theme.colors.subText + '15' }
                                        ]}>
                                            <View style={[
                                                styles.statusDot,
                                                { backgroundColor: selectedEmp.status === 'Active' ? theme.colors.success : theme.colors.subText }
                                            ]} />
                                            <Text style={[
                                                styles.statusText,
                                                { color: selectedEmp.status === 'Active' ? theme.colors.success : theme.colors.subText }
                                            ]}>
                                                {selectedEmp.status}
                                            </Text>
                                        </View>
                                    )}
                                </View>
                                <Text style={[styles.profileDesignation, { color: theme.colors.subText }]}>
                                    {selectedEmp?.designation || 'Staff Member'}
                                </Text>
                                <Text style={[styles.profileMeta, { color: theme.colors.subText }]}>
                                    {selectedEmp ? `${selectedEmp.department}  •  ID: ${selectedEmp.id}` : 'Select a subordinate to view records'}
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            style={[styles.changeEmpBtn, { backgroundColor: theme.colors.primary + '0D', borderColor: theme.colors.primary + '22' }]}
                            onPress={() => setEmpModalVisible(true)}
                            activeOpacity={0.8}
                        >
                            <Icon name="employee" color={theme.colors.primary} size={16} />
                            <Text style={[styles.changeEmpBtnText, { color: theme.colors.primary }]}>Change Subordinate</Text>
                            <Icon name="arrow-right" color={theme.colors.primary} size={14} style={{ marginLeft: 'auto' }} />
                        </TouchableOpacity>
                    </View>

                    {/* Employee Picker Modal */}
                    <Modal
                        visible={empModalVisible}
                        transparent={true}
                        animationType="fade"
                        onRequestClose={closeEmpModal}
                    >
                        <TouchableOpacity
                            style={styles.modalOverlay}
                            activeOpacity={1}
                            onPress={closeEmpModal}
                        >
                            <TouchableOpacity
                                style={[styles.modalContent, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                                activeOpacity={1}
                            >
                                <View style={[styles.modalHeader, { borderBottomColor: theme.colors.border }]}>
                                    <Text style={[styles.modalTitle, { color: theme.colors.text }]}>Select Subordinate</Text>
                                    <TouchableOpacity onPress={closeEmpModal} style={[styles.modalCloseBtn, { backgroundColor: theme.colors.background }]}>
                                        <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: 'bold' }}>×</Text>
                                    </TouchableOpacity>
                                </View>

                                {/* Search Bar input inside Modal */}
                                <View style={[
                                    styles.searchBarContainer,
                                    {
                                        backgroundColor: theme.colors.inputBackground,
                                        borderColor: theme.colors.border,
                                    }
                                ]}>
                                    <Icon name="search" color={theme.colors.subText} size={16} style={{ marginRight: 8 }} />
                                    <TextInput
                                        placeholder="Search subordinate name, ID..."
                                        placeholderTextColor={theme.colors.subText}
                                        value={searchText}
                                        onChangeText={setSearchText}
                                        style={[styles.searchInput, { color: theme.colors.text }]}
                                    />
                                    {searchText.length > 0 && (
                                        <TouchableOpacity onPress={() => setSearchText('')}>
                                            <Icon name="close" color={theme.colors.subText} size={16} />
                                        </TouchableOpacity>
                                    )}
                                </View>

                                <FlatList
                                    data={filteredEmployees}
                                    keyExtractor={(item) => item.id}
                                    renderItem={({ item }) => {
                                        const itemInitials = item.name.split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase();
                                        return (
                                            <TouchableOpacity
                                                style={[styles.modalDropdownItem, { borderBottomColor: theme.colors.border }]}
                                                onPress={() => {
                                                    setSelectedEmp(item);
                                                    closeEmpModal();
                                                }}
                                                activeOpacity={0.7}
                                            >
                                                <View style={[styles.avatarMini, { backgroundColor: theme.colors.primary + '14', borderColor: theme.colors.primary + '2A' }]}>
                                                    <Text style={[styles.avatarMiniText, { color: theme.colors.primary }]}>
                                                        {itemInitials}
                                                    </Text>
                                                </View>
                                                <View style={{ marginLeft: 12, flex: 1 }}>
                                                    <Text style={[styles.itemEmpName, { color: theme.colors.text }]}>{item.name}</Text>
                                                    <Text style={[styles.itemEmpId, { color: theme.colors.subText }]}>{item.id} • {item.department}</Text>
                                                </View>
                                            </TouchableOpacity>
                                        );
                                    }}
                                    contentContainerStyle={styles.modalListContent}
                                />
                            </TouchableOpacity>
                        </TouchableOpacity>
                    </Modal>

                    {/* Month Selector Display */}
                    <View style={styles.monthSelectorContainer}>
                        <TouchableOpacity
                            style={[styles.monthNavBtn, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                            activeOpacity={0.8}
                            onPress={() => handleMonthChange(-1)}
                        >
                            <Icon name="back" color={theme.colors.text} size={16} />
                        </TouchableOpacity>
                        <View style={[styles.monthDisplayCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                            <Icon name="calendar" color={theme.colors.primary} size={16} />
                            <Text style={[styles.monthText, { color: theme.colors.text }]}>{formatDisplayMonth(selectedMonth)}</Text>
                        </View>
                        <TouchableOpacity
                            style={[styles.monthNavBtn, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                            activeOpacity={0.8}
                            onPress={() => handleMonthChange(1)}
                        >
                            <Icon name="arrow-right" color={theme.colors.text} size={16} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Calendar Grid Section */}
                <View style={styles.calendarSection}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={[styles.sectionTitle, { color: theme.colors.subText }]}>Attendance Calendar</Text>
                    </View>
                    <View style={[styles.gridCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                        {loadingSummary ? (
                            <View style={styles.gridLoader}>
                                <ActivityIndicator size="large" color={theme.colors.primary} />
                                <Text style={[styles.gridLoaderText, { color: theme.colors.subText }]}>Loading timesheet...</Text>
                            </View>
                        ) : (
                            <View>
                                {/* Weekday Headers */}
                                <View style={styles.weekHeaders}>
                                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dayName) => (
                                        <Text key={dayName} style={[styles.weekDayText, { color: theme.colors.subText }]}>
                                            {dayName}
                                        </Text>
                                    ))}
                                </View>

                                {/* Days Grid rendered in rows of 7 */}
                                <View style={styles.daysGridContainer}>
                                    {Array.from({ length: Math.ceil(gridData.length / 7) }).map((_, rowIndex) => (
                                        <View key={`row-${rowIndex}`} style={styles.gridRow}>
                                            {gridData.slice(rowIndex * 7, (rowIndex + 1) * 7).map((item, colIndex) => {
                                                const overallIndex = rowIndex * 7 + colIndex;
                                                if (item === null) {
                                                    return <View key={`empty-${overallIndex}`} style={styles.emptyGridCell} />;
                                                }

                                                const dayNum = parseInt(item.date.split('-')[2], 10);
                                                const today = new Date();
                                                const isTodayMonth = selectedMonth === `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
                                                const isSelectedDay = isTodayMonth && dayNum === today.getDate();
                                                const cellBg = getStatusColor(item);

                                                // Custom style indicator flags
                                                const isAbsent = item.status === 'Absent';
                                                const isOff = item.status === 'Weekly-Off';
                                                const isLeave = item.status === 'On-Leave';
                                                const isLate = item.isLate;
                                                const isEarly = item.isEarlyExit;

                                                return (
                                                    <TouchableOpacity
                                                        key={`day-${item.date}`}
                                                        style={[
                                                            styles.gridCell,
                                                            {
                                                                borderColor: isSelectedDay ? theme.colors.accent : 'transparent',
                                                                borderWidth: isSelectedDay ? 2 : 0,
                                                            },
                                                        ]}
                                                        onPress={() => handleCellPress(item, dayNum)}
                                                        activeOpacity={0.7}
                                                    >
                                                        <View style={[styles.cellCircle, { backgroundColor: cellBg + '12' }]}>
                                                            <Text style={[
                                                                styles.cellDayText,
                                                                {
                                                                    color: isOff ? theme.colors.subText : theme.colors.text,
                                                                    fontWeight: isSelectedDay ? 'bold' : '600'
                                                                }
                                                            ]}>
                                                                {dayNum}
                                                            </Text>

                                                            {/* Clean indicators at the bottom */}
                                                            <View style={styles.indicatorRow}>
                                                                {isLate && <View style={[styles.indicatorDot, { backgroundColor: theme.colors.warning }]} />}
                                                                {isEarly && <View style={[styles.indicatorDot, { backgroundColor: theme.colors.info }]} />}
                                                                {isAbsent && <View style={[styles.indicatorDot, { backgroundColor: theme.colors.error }]} />}
                                                                {isLeave && <View style={[styles.indicatorDot, { backgroundColor: theme.colors.info }]} />}
                                                                {!isLate && !isEarly && !isAbsent && !isLeave && !isOff && (
                                                                    <View style={[styles.indicatorDot, { backgroundColor: theme.colors.success }]} />
                                                                )}
                                                            </View>
                                                        </View>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                            {/* Pad row if it has less than 7 elements */}
                                            {gridData.slice(rowIndex * 7, (rowIndex + 1) * 7).length < 7 &&
                                                Array.from({ length: 7 - gridData.slice(rowIndex * 7, (rowIndex + 1) * 7).length }).map((_, padIndex) => (
                                                    <View key={`pad-${padIndex}`} style={styles.emptyGridCell} />
                                                ))
                                            }
                                        </View>
                                    ))}
                                </View>
                            </View>
                        )}
                    </View>
                </View>

                {/* Legend */}
                <View style={styles.legendContainer}>
                    {([
                        ['P', theme.colors.success, 'Present'],
                        ['LT', theme.colors.warning, 'Late Entry'],
                        ['EE', theme.colors.info, 'Early Exit'],
                        ['A', theme.colors.error, 'Absent'],
                        ['WO', theme.colors.subText, 'Weekly Off']
                    ] as const).map(([code, color, labelText]) => (
                        <View key={code} style={[styles.legendChip, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                            <View style={[styles.legendDot, { backgroundColor: color }]} />
                            <Text style={[styles.legendText, { color: theme.colors.text }]}>{labelText}</Text>
                        </View>
                    ))}
                </View>

                {/* Analytics Summary */}
                <View style={styles.summarySection}>
                    <Text style={[styles.sectionTitle, { color: theme.colors.subText, marginBottom: 12 }]}>Monthly Analytics</Text>

                    {/* Attendance Rate Progress Card */}
                    {(() => {
                        const totalWorkdays = monthlySummary.presentCount + monthlySummary.lateCount + monthlySummary.earlyCount + monthlySummary.absentCount;
                        const presentDays = monthlySummary.presentCount + monthlySummary.lateCount + monthlySummary.earlyCount;
                        const attendanceRate = totalWorkdays > 0 ? Math.round((presentDays / totalWorkdays) * 100) : 0;

                        return (
                            <View style={[styles.progressCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
                                <View style={styles.progressHeader}>
                                    <View>
                                        <Text style={[styles.progressTitle, { color: theme.colors.text }]}>Attendance Rate</Text>
                                        <Text style={[styles.progressSubtitle, { color: theme.colors.subText }]}>
                                            {presentDays} active days / {totalWorkdays} total workdays
                                        </Text>
                                    </View>
                                    <Text style={[styles.progressPercentage, { color: theme.colors.primary }]}>
                                        {attendanceRate}%
                                    </Text>
                                </View>
                                <View style={[styles.progressBarTrack, { backgroundColor: theme.colors.border }]}>
                                    <View style={[
                                        styles.progressBarFill,
                                        {
                                            backgroundColor: attendanceRate > 80 ? theme.colors.success : attendanceRate > 60 ? theme.colors.warning : theme.colors.error,
                                            width: `${attendanceRate}%`
                                        }
                                    ]} />
                                </View>
                            </View>
                        );
                    })()}

                    <View style={styles.metricsGrid}>
                        <View style={styles.metricsRow}>
                            {renderMetricCard('Days Present', monthlySummary.presentCount, 'check', theme.colors.success, 'Days')}
                            {renderMetricCard('Late Check-ins', monthlySummary.lateCount, 'late', theme.colors.warning, 'Times')}
                        </View>

                        <View style={styles.metricsRow}>
                            {renderMetricCard('Early Exits', monthlySummary.earlyCount, 'early', theme.colors.info, 'Times')}
                            {renderMetricCard('Days Absent', monthlySummary.absentCount, 'absent', theme.colors.error, 'Days')}
                        </View>

                        <View style={styles.metricsRow}>
                            {renderMetricCard(
                                'Logged Time',
                                `${Math.round(monthlySummary.totalWorkingMinutes / 60)} hrs`,
                                'monthly',
                                theme.colors.primary,
                                'Total'
                            )}
                        </View>
                    </View>
                </View>
            </ScrollView>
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
        shadowOpacity: 0.14,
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
        flex: 1,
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
        fontSize: 12,
        fontWeight: '700',
        maxWidth: 220,
    },
    scrollContent: {
        paddingBottom: 40,
    },
    selectorContainer: {
        paddingHorizontal: 20,
        paddingTop: 20,
    },
    profileCard: {
        borderRadius: 20,
        borderWidth: 1,
        padding: 16,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
        marginBottom: 16,
    },
    profileAccentStrip: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 3,
    },
    profileHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
    },
    avatarLarge: {
        width: 54,
        height: 54,
        borderRadius: 27,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 2,
    },
    avatarLargeText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '800',
    },
    profileInfo: {
        marginLeft: 14,
        flex: 1,
    },
    nameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
    },
    profileName: {
        fontSize: 16,
        fontWeight: '800',
        maxWidth: '65%',
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 12,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        marginRight: 5,
    },
    statusText: {
        fontSize: 10,
        fontWeight: '700',
    },
    profileDesignation: {
        fontSize: 12,
        fontWeight: '600',
        marginTop: 2,
    },
    profileMeta: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 4,
    },
    changeEmpBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        marginTop: 14,
    },
    changeEmpBtnText: {
        fontSize: 12,
        fontWeight: '700',
        marginLeft: 8,
    },
    monthSelectorContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    monthNavBtn: {
        width: 44,
        height: 44,
        borderRadius: 14,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
        elevation: 1,
    },
    monthDisplayCard: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 44,
        borderRadius: 14,
        borderWidth: 1,
        marginHorizontal: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
        elevation: 1,
    },
    monthText: {
        marginLeft: 10,
        fontWeight: '800',
        fontSize: 14,
    },
    calendarSection: {
        paddingHorizontal: 20,
        marginTop: 10,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    sectionTitle: {
        fontSize: 11,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 1.2,
    },
    gridCard: {
        borderRadius: 24,
        borderWidth: 1,
        padding: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },
    weekHeaders: {
        flexDirection: 'row',
        paddingHorizontal: 4,
        marginBottom: 12,
    },
    weekDayText: {
        width: `${100 / 7}%`,
        textAlign: 'center',
        fontSize: 11,
        fontWeight: '800',
        textTransform: 'uppercase',
    },
    daysGridContainer: {
        marginTop: 4,
    },
    gridRow: {
        flexDirection: 'row',
        marginBottom: 6,
    },
    gridCell: {
        width: `${100 / 7}%`,
        aspectRatio: 1,
        padding: 3,
    },
    emptyGridCell: {
        width: `${100 / 7}%`,
        aspectRatio: 1,
    },
    cellCircle: {
        flex: 1,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
    },
    cellDayText: {
        fontSize: 13,
    },
    indicatorRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        position: 'absolute',
        bottom: 6,
        left: 0,
        right: 0,
    },
    indicatorDot: {
        width: 4,
        height: 4,
        borderRadius: 2,
        marginHorizontal: 1,
    },
    legendContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        paddingHorizontal: 20,
        marginTop: 14,
        gap: 6,
    },
    legendChip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 12,
        borderWidth: 1,
    },
    legendDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginRight: 6,
    },
    legendText: {
        fontSize: 11,
        fontWeight: '700',
    },
    summarySection: {
        paddingHorizontal: 20,
        marginTop: 24,
    },
    progressCard: {
        borderRadius: 20,
        borderWidth: 1,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },
    progressHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    progressTitle: {
        fontSize: 14,
        fontWeight: '800',
    },
    progressSubtitle: {
        fontSize: 11,
        fontWeight: '600',
        marginTop: 2,
    },
    progressPercentage: {
        fontSize: 20,
        fontWeight: '800',
    },
    progressBarTrack: {
        height: 8,
        borderRadius: 4,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        borderRadius: 4,
    },
    metricsGrid: {
        marginTop: 4,
    },
    metricsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 10,
        gap: 10,
    },
    summaryCard: {
        flex: 1,
        borderRadius: 18,
        borderWidth: 1,
        padding: 14,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
    },
    summaryAccentBar: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 3,
    },
    metricCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    summaryLabel: {
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        flex: 1,
    },
    metricIconWrap: {
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    metricValRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        marginTop: 8,
    },
    summaryVal: {
        fontSize: 18,
        fontWeight: '800',
    },
    metricSuffix: {
        fontSize: 10,
        fontWeight: '600',
    },
    gridLoader: {
        paddingVertical: 50,
        justifyContent: 'center',
        alignItems: 'center',
    },
    gridLoaderText: {
        fontSize: 12,
        fontWeight: '600',
        marginTop: 8,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 20,
    },
    modalContent: {
        width: '100%',
        maxHeight: '65%',
        borderRadius: 24,
        padding: 20,
        borderWidth: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 10,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
        paddingBottom: 10,
        borderBottomWidth: 0.5,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
    },
    modalCloseBtn: {
        width: 28,
        height: 28,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalDropdownItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 0.5,
    },
    modalListContent: {
        paddingBottom: 10,
    },
    searchBarContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 14,
        paddingHorizontal: 12,
        height: 44,
        marginBottom: 12,
    },
    searchInput: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
        paddingVertical: 8,
    },
    avatarMini: {
        width: 40,
        height: 40,
        borderRadius: 20,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarMiniText: {
        fontSize: 13,
        fontWeight: '800',
    },
    itemEmpName: {
        fontSize: 14,
        fontWeight: '700',
    },
    itemEmpId: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 1,
    },
});

export default MonthlyAttendanceScreen;